<?php

namespace App\Services;

use App\Models\ShippingPinRule;
use App\Models\ShippingTariff;
use App\Models\SiteSetting;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

class ShippingService
{
    public const COURIER_NAME = 'DTDC B2C Smart Express';

    public const DEFAULT_ESTIMATES = [
        'kolhapur_sangli_satara' => '2 days',
        'rest_of_maharashtra' => '3–4 days',
        'outside_maharashtra' => '5–6 days',
    ];

    /**
     * Exact DTDC B2C Smart Express rate chart (values in integer paise).
     * Checkout shipping charges apply ONLY the First 500 GM rate per order.
     */
    public static function defaultTariffs(): array
    {
        return [
            [
                'code' => 'city',
                'label' => 'Ichalkaranji City',
                'description' => 'City / Local: Ichalkaranji City',
                'first_500g_paise' => 2800,
                'additional_500g_paise' => 2100,
                'sort_order' => 1,
            ],
            [
                'code' => 'regional',
                'label' => 'Regional – Maharashtra',
                'description' => 'All Maharashtra except Mumbai, Raigad, Nagpur & Vidarbha (includes Kolhapur, Sangli, Satara)',
                'first_500g_paise' => 3000,
                'additional_500g_paise' => 2400,
                'sort_order' => 2,
            ],
            [
                'code' => 'zonal',
                'label' => 'Zonal',
                'description' => 'Mumbai, Raigad, Vidarbha (Nagpur), Madhya Pradesh, Gujarat & Chhattisgarh',
                'first_500g_paise' => 3300,
                'additional_500g_paise' => 2600,
                'sort_order' => 3,
            ],
            [
                'code' => 'metro',
                'label' => 'Metro',
                'description' => 'Delhi, Hyderabad, Chennai, Kolkata & Bangalore',
                'first_500g_paise' => 4600,
                'additional_500g_paise' => 3400,
                'sort_order' => 4,
            ],
            [
                'code' => 'roi',
                'label' => 'ROI',
                'description' => 'Rest of India (all remaining Indian cities)',
                'first_500g_paise' => 4900,
                'additional_500g_paise' => 3500,
                'sort_order' => 5,
            ],
            [
                'code' => 'special',
                'label' => 'Special Destination',
                'description' => 'Tripura, Meghalaya, Assam, Nagaland, Orissa (Odisha), Jammu & Kashmir, Himachal Pradesh & North-East states',
                'first_500g_paise' => 5800,
                'additional_500g_paise' => 4400,
                'sort_order' => 6,
            ],
        ];
    }

    /**
     * Baseline India PIN-code prefix mappings. Longest prefix matches first.
     * Admins can edit or override any 6-digit PIN or prefix from the dashboard.
     */
    public static function defaultPinRules(): array
    {
        $rules = [];
        $push = static function (
            string $pattern,
            string $district,
            string $state,
            string $tariff,
            string $estimateGroup,
            string $daysLabel,
            int $priority = 0,
            string $notes = '',
        ) use (&$rules): void {
            $rules[] = [
                'pin_pattern' => $pattern,
                'district' => $district,
                'state' => $state,
                'tariff_code' => $tariff,
                'estimate_group' => $estimateGroup,
                'estimated_days_label' => $daysLabel,
                'priority' => $priority,
                'notes' => $notes,
                'is_active' => true,
            ];
        };

        // 1. Ichalkaranji City (Exact 6-digit PINs) -> City ₹28, 2 days
        foreach (['416115', '416116', '416121'] as $pin) {
            $push($pin, 'Ichalkaranji', 'Maharashtra', 'city', 'kolhapur_sangli_satara', '2 days', 100, 'Ichalkaranji City tariff');
        }

        // 2. Kolhapur / Sangli / Satara (Regional ₹30, 2 days)
        foreach (['4160', '4161', '4162', '4163', '4164'] as $prefix) {
            $district = in_array($prefix, ['4163', '4164'], true) ? 'Sangli / Kolhapur' : 'Kolhapur';
            $push($prefix, $district, 'Maharashtra', 'regional', 'kolhapur_sangli_satara', '2 days', 40, 'Kolhapur/Sangli regional corridor');
        }
        foreach (['4150', '4151', '4152', '4153', '4154', '4155'] as $prefix) {
            $district = in_array($prefix, ['4153', '4154'], true) ? 'Sangli / Satara' : 'Satara';
            $push($prefix, $district, 'Maharashtra', 'regional', 'kolhapur_sangli_satara', '2 days', 40, 'Satara/Sangli regional corridor');
        }

        // 3. Mumbai, Thane, Raigad & Navi Mumbai -> Zonal ₹33, Rest of Maharashtra 3–4 days
        foreach (['400', '401'] as $prefix) {
            $push($prefix, 'Mumbai / MMR', 'Maharashtra', 'zonal', 'rest_of_maharashtra', '3–4 days', 30);
        }
        foreach (['402', '410'] as $prefix) {
            $push($prefix, 'Raigad / Navi Mumbai', 'Maharashtra', 'zonal', 'rest_of_maharashtra', '3–4 days', 30);
        }

        // 4. Nagpur & Vidarbha -> Zonal ₹33, Rest of Maharashtra 3–4 days
        foreach (range(440, 445) as $prefix) {
            $push((string) $prefix, 'Vidarbha / Nagpur', 'Maharashtra', 'zonal', 'rest_of_maharashtra', '3–4 days', 30);
        }

        // 5. Remaining Maharashtra -> Regional ₹30, 3–4 days
        foreach (array_merge(range(411, 414), range(417, 431)) as $prefix) {
            $push((string) $prefix, 'Maharashtra Regional', 'Maharashtra', 'regional', 'rest_of_maharashtra', '3–4 days', 20);
        }
        foreach (['4156', '4157', '4158', '4159', '4165', '4166', '4167', '4168'] as $prefix) {
            $push($prefix, 'Konkan Maharashtra', 'Maharashtra', 'regional', 'rest_of_maharashtra', '3–4 days', 35);
        }

        // 6. Goa (403) -> ROI ₹49, Outside Maharashtra 5–6 days
        $push('403', 'Goa', 'Goa', 'roi', 'outside_maharashtra', '5–6 days', 25);

        // 7. Zonal neighboring states: Gujarat (360-396), MP (450-488), Chhattisgarh (490-497) -> Zonal ₹33, 5–6 days
        foreach (range(360, 396) as $prefix) {
            $push((string) $prefix, 'Gujarat Region', 'Gujarat', 'zonal', 'outside_maharashtra', '5–6 days', 15);
        }
        foreach (range(450, 488) as $prefix) {
            $push((string) $prefix, 'Madhya Pradesh Region', 'Madhya Pradesh', 'zonal', 'outside_maharashtra', '5–6 days', 15);
        }
        foreach (range(490, 497) as $prefix) {
            $push((string) $prefix, 'Chhattisgarh Region', 'Chhattisgarh', 'zonal', 'outside_maharashtra', '5–6 days', 15);
        }

        // 8. Metro Cities: Delhi (110), Bangalore (560), Hyderabad (500), Chennai (600), Kolkata (700) -> Metro ₹46, 5–6 days
        $metros = [
            '110' => ['New Delhi', 'Delhi'],
            '500' => ['Hyderabad', 'Telangana'],
            '560' => ['Bengaluru', 'Karnataka'],
            '600' => ['Chennai', 'Tamil Nadu'],
            '700' => ['Kolkata', 'West Bengal'],
        ];
        foreach ($metros as $prefix => [$city, $state]) {
            $push((string) $prefix, $city, $state, 'metro', 'outside_maharashtra', '5–6 days', 30);
        }

        // 9. Special Destinations -> Special ₹58, 5–6 days
        // Himachal Pradesh (171-177), Jammu & Kashmir / Ladakh (180-194), Sikkim (737), Odisha/Orissa (751-770), Assam & NE (781-799)
        foreach (range(171, 177) as $prefix) {
            $push((string) $prefix, 'Himachal Pradesh', 'Himachal Pradesh', 'special', 'outside_maharashtra', '5–6 days', 20);
        }
        foreach (range(180, 194) as $prefix) {
            $push((string) $prefix, 'Jammu & Kashmir / Ladakh', 'Jammu & Kashmir', 'special', 'outside_maharashtra', '5–6 days', 20);
        }
        $push('737', 'Sikkim', 'Sikkim', 'special', 'outside_maharashtra', '5–6 days', 20);
        foreach (range(751, 770) as $prefix) {
            $push((string) $prefix, 'Odisha (Orissa)', 'Odisha', 'special', 'outside_maharashtra', '5–6 days', 20);
        }
        foreach (range(781, 788) as $prefix) {
            $push((string) $prefix, 'Assam', 'Assam', 'special', 'outside_maharashtra', '5–6 days', 20);
        }
        foreach (range(790, 799) as $prefix) {
            $stateName = match ((int) $prefix) {
                793, 794 => 'Meghalaya',
                797, 798 => 'Nagaland',
                799 => 'Tripura',
                795 => 'Manipur',
                796 => 'Mizoram',
                default => 'Arunachal Pradesh',
            };
            $push((string) $prefix, $stateName, $stateName, 'special', 'outside_maharashtra', '5–6 days', 20);
        }

        return $rules;
    }

    public static function ensureDefaultsSeeded(): void
    {
        if (! Schema::hasTable('shipping_tariffs') || ! Schema::hasTable('shipping_pin_rules')) {
            return;
        }

        if (ShippingTariff::count() === 0) {
            foreach (self::defaultTariffs() as $tariff) {
                ShippingTariff::updateOrCreate(['code' => $tariff['code']], $tariff);
            }
        }

        if (ShippingPinRule::count() === 0) {
            $now = now();
            $rows = array_map(static fn (array $r) => array_merge($r, [
                'created_at' => $now,
                'updated_at' => $now,
            ]), self::defaultPinRules());
            foreach (array_chunk($rows, 100) as $chunk) {
                ShippingPinRule::insertOrIgnore($chunk);
            }
        }
    }

    public static function clearCache(): void
    {
        Cache::forget('shipping:tariffs');
        Cache::forget('shipping:tariffs:v2');
        Cache::forget('site_settings:shipping');
    }

    public function getEstimatesConfig(?SiteSetting $settings = null): array
    {
        $s = $settings ?? SiteSetting::first();
        $custom = is_array($s?->shipping_estimates_config) ? $s->shipping_estimates_config : [];

        return [
            'kolhapur_sangli_satara' => trim((string) ($custom['kolhapur_sangli_satara'] ?? '')) ?: self::DEFAULT_ESTIMATES['kolhapur_sangli_satara'],
            'rest_of_maharashtra' => trim((string) ($custom['rest_of_maharashtra'] ?? '')) ?: self::DEFAULT_ESTIMATES['rest_of_maharashtra'],
            'outside_maharashtra' => trim((string) ($custom['outside_maharashtra'] ?? '')) ?: self::DEFAULT_ESTIMATES['outside_maharashtra'],
        ];
    }

    /**
     * Calculate server-side DTDC B2C Smart Express (First 500 GM rate only, once per order)
     * and Dr. Magdum delivery estimate for a destination PIN / state / city.
     */
    public function calculateForDestination(
        ?string $pinCode,
        ?string $state = null,
        ?string $city = null,
        ?int $subtotalPaise = null,
    ): array {
        self::ensureDefaultsSeeded();

        $cleanPin = preg_replace('/\D+/', '', (string) $pinCode) ?? '';
        $cleanState = strtolower(trim((string) $state));
        $cleanCity = strtolower(trim((string) $city));
        $settings = SiteSetting::first();
        $estimates = $this->getEstimatesConfig($settings);

        /** @var array<string, array{code: string, label: string, first_500g_paise: int}> $tariffs */
        $tariffs = Cache::remember('shipping:tariffs:v2', 60, function (): array {
            return ShippingTariff::where('is_active', true)
                ->orderBy('sort_order')
                ->get(['code', 'label', 'first_500g_paise'])
                ->keyBy('code')
                ->map(fn (ShippingTariff $t) => [
                    'code' => (string) $t->code,
                    'label' => (string) $t->label,
                    'first_500g_paise' => (int) $t->first_500g_paise,
                ])
                ->all();
        });

        $matchedRule = null;
        if (strlen($cleanPin) >= 3 && Schema::hasTable('shipping_pin_rules')) {
            // Candidate prefixes in decreasing specificity (6, 5, 4, 3, 2)
            $candidates = [];
            for ($len = min(6, strlen($cleanPin)); $len >= 2; $len--) {
                $candidates[] = substr($cleanPin, 0, $len);
            }

            $matchedRule = ShippingPinRule::query()
                ->where('is_active', true)
                ->whereIn('pin_pattern', $candidates)
                ->orderByRaw('LENGTH(pin_pattern) DESC')
                ->orderByDesc('priority')
                ->first();
        }

        $tariffCode = $matchedRule?->tariff_code;
        $estimateGroup = $matchedRule?->estimate_group;
        $ruleEstimateLabel = $matchedRule?->estimated_days_label;
        $matchedDistrict = $matchedRule?->district;
        $matchedState = $matchedRule?->state;

        // City / State semantic override for Ichalkaranji when exact 6-digit PIN isn't in rules
        if ($matchedRule === null || strlen($matchedRule->pin_pattern) < 6) {
            if (str_contains($cleanCity, 'ichalkaranji')) {
                $tariffCode = 'city';
                $estimateGroup = 'kolhapur_sangli_satara';
                $matchedDistrict = 'Ichalkaranji';
                $matchedState = 'Maharashtra';
            }
        }

        if ($tariffCode === null) {
            [$tariffCode, $estimateGroup] = $this->classifyByStateOrCity($cleanState, $cleanCity);
        }

        $tariff = $tariffs[$tariffCode] ?? ($tariffs['roi'] ?? null);
        $baseShippingPaise = $tariff ? (int) $tariff['first_500g_paise'] : 4900;
        $surchargePaise = max(0, (int) ($settings?->shipping_surcharge_paise ?? 0));
        $taxPercent = max(0.0, (float) ($settings?->shipping_tax_percent ?? 0));
        $taxPaise = $taxPercent > 0 ? (int) round((($baseShippingPaise + $surchargePaise) * $taxPercent) / 100) : 0;
        $totalShippingPaise = $baseShippingPaise + $surchargePaise + $taxPaise;

        $estimatedDelivery = $ruleEstimateLabel && $ruleEstimateLabel !== ''
            ? $ruleEstimateLabel
            : ($estimates[$estimateGroup] ?? $estimates['outside_maharashtra']);

        if (isset($estimates[$estimateGroup])) {
            $estimatedDelivery = $estimates[$estimateGroup];
        }

        return [
            'validPin' => strlen($cleanPin) === 6 && preg_match('/^[1-9]\d{5}$/', $cleanPin) === 1,
            'pinCode' => $cleanPin,
            'courierName' => self::COURIER_NAME,
            'tariffCode' => $tariff['code'] ?? $tariffCode,
            'tariffLabel' => $tariff['label'] ?? ucfirst($tariffCode),
            'baseShippingPaise' => $baseShippingPaise,
            'surchargePaise' => $surchargePaise,
            'taxPaise' => $taxPaise,
            'shippingPaise' => $totalShippingPaise,
            'estimateGroup' => $estimateGroup,
            'estimatedDelivery' => $estimatedDelivery,
            'matchedDistrict' => $matchedDistrict ?: ($city ?: ''),
            'matchedState' => $matchedState ?: ($state ?: ''),
            'matchedPinPattern' => $matchedRule?->pin_pattern,
            'subtotalPaise' => $subtotalPaise,
        ];
    }

    /**
     * @return array{0: string, 1: string} [tariffCode, estimateGroup]
     */
    private function classifyByStateOrCity(string $state, string $city): array
    {
        if (str_contains($city, 'ichalkaranji')) {
            return ['city', 'kolhapur_sangli_satara'];
        }
        if (str_contains($city, 'kolhapur') || str_contains($city, 'sangli') || str_contains($city, 'satara')) {
            return ['regional', 'kolhapur_sangli_satara'];
        }
        if (
            str_contains($city, 'mumbai') ||
            str_contains($city, 'navi mumbai') ||
            str_contains($city, 'raigad') ||
            str_contains($city, 'nagpur') ||
            str_contains($city, 'amravati') ||
            str_contains($city, 'akola') ||
            str_contains($city, 'wardha') ||
            str_contains($city, 'chandrapur')
        ) {
            return ['zonal', 'rest_of_maharashtra'];
        }
        if (str_contains($state, 'maharashtra')) {
            return ['regional', 'rest_of_maharashtra'];
        }
        if (
            str_contains($state, 'gujarat') ||
            str_contains($state, 'madhya pradesh') ||
            str_contains($state, 'chhattisgarh')
        ) {
            return ['zonal', 'outside_maharashtra'];
        }
        if (
            in_array($city, ['delhi', 'new delhi', 'hyderabad', 'chennai', 'kolkata', 'bangalore', 'bengaluru'], true) ||
            str_contains($state, 'delhi')
        ) {
            return ['metro', 'outside_maharashtra'];
        }
        foreach (['tripura', 'meghalaya', 'assam', 'nagaland', 'orissa', 'odisha', 'jammu', 'kashmir', 'ladakh', 'himachal', 'arunachal', 'manipur', 'mizoram', 'sikkim'] as $special) {
            if (str_contains($state, $special)) {
                return ['special', 'outside_maharashtra'];
            }
        }

        return ['roi', 'outside_maharashtra'];
    }
}
