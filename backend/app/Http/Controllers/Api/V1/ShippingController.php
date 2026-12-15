<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ShippingPinRule;
use App\Models\ShippingTariff;
use App\Models\SiteSetting;
use App\Services\ShippingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ShippingController extends Controller
{
    public function __construct(
        protected ShippingService $shipping,
    ) {}

    public function quote(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'pinCode' => ['required', 'string', 'regex:/^\d{6}$/'],
            'state' => ['nullable', 'string', 'max:120'],
            'city' => ['nullable', 'string', 'max:120'],
            'subtotalPaise' => ['nullable', 'integer', 'min:0'],
        ]);

        $quote = $this->shipping->calculateForDestination(
            $validated['pinCode'],
            $validated['state'] ?? null,
            $validated['city'] ?? null,
            isset($validated['subtotalPaise']) ? (int) $validated['subtotalPaise'] : null,
        );

        return response()->json(['data' => $quote]);
    }

    public function adminConfig(): JsonResponse
    {
        ShippingService::ensureDefaultsSeeded();
        $settings = SiteSetting::first();
        $tariffs = ShippingTariff::orderBy('sort_order')->get();

        return response()->json([
            'data' => [
                'courierName' => ShippingService::COURIER_NAME,
                'tariffs' => $tariffs->map(fn (ShippingTariff $t) => $t->toApiArray())->values(),
                'surchargePaise' => (int) ($settings?->shipping_surcharge_paise ?? 0),
                'taxPercent' => (float) ($settings?->shipping_tax_percent ?? 0),
                'estimatesConfig' => $this->shipping->getEstimatesConfig($settings),
            ],
        ]);
    }

    public function updateTariff(Request $request, string $code): JsonResponse
    {
        ShippingService::ensureDefaultsSeeded();
        $tariff = ShippingTariff::where('code', $code)->firstOrFail();
        $validated = $request->validate([
            'label' => ['sometimes', 'string', 'max:100'],
            'description' => ['nullable', 'string', 'max:400'],
            'first500gPaise' => ['required', 'integer', 'min:0', 'max:500000'],
            'additional500gPaise' => ['sometimes', 'integer', 'min:0', 'max:500000'],
            'isActive' => ['sometimes', 'boolean'],
        ]);

        $tariff->update([
            'label' => $validated['label'] ?? $tariff->label,
            'description' => array_key_exists('description', $validated) ? $validated['description'] : $tariff->description,
            'first_500g_paise' => (int) $validated['first500gPaise'],
            'additional_500g_paise' => array_key_exists('additional500gPaise', $validated)
                ? (int) $validated['additional500gPaise']
                : $tariff->additional_500g_paise,
            'is_active' => $validated['isActive'] ?? $tariff->is_active,
        ]);
        ShippingService::clearCache();

        return response()->json(['data' => $tariff->fresh()->toApiArray()]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'surchargePaise' => ['required', 'integer', 'min:0', 'max:100000'],
            'taxPercent' => ['required', 'numeric', 'min:0', 'max:50'],
            'estimatesConfig' => ['required', 'array'],
            'estimatesConfig.kolhapur_sangli_satara' => ['required', 'string', 'max:60'],
            'estimatesConfig.rest_of_maharashtra' => ['required', 'string', 'max:60'],
            'estimatesConfig.outside_maharashtra' => ['required', 'string', 'max:60'],
        ]);

        $settings = SiteSetting::firstOrFail();
        $settings->update([
            'shipping_surcharge_paise' => (int) $validated['surchargePaise'],
            'shipping_tax_percent' => (float) $validated['taxPercent'],
            'shipping_estimates_config' => $validated['estimatesConfig'],
        ]);
        ShippingService::clearCache();

        return response()->json([
            'data' => [
                'surchargePaise' => (int) $settings->shipping_surcharge_paise,
                'taxPercent' => (float) $settings->shipping_tax_percent,
                'estimatesConfig' => $this->shipping->getEstimatesConfig($settings),
            ],
        ]);
    }

    public function pinRules(Request $request): JsonResponse
    {
        ShippingService::ensureDefaultsSeeded();
        $query = ShippingPinRule::query()->orderByRaw('LENGTH(pin_pattern) DESC')->orderBy('pin_pattern');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search): void {
                $q->where('pin_pattern', 'like', "%{$search}%")
                    ->orWhere('district', 'like', "%{$search}%")
                    ->orWhere('state', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%");
            });
        }

        if ($tariff = trim((string) $request->query('tariffCode', ''))) {
            $query->where('tariff_code', $tariff);
        }

        $paginated = $query->paginate(max(1, min(100, (int) ($request->query('perPage') ?? 30))));

        return response()->json([
            'data' => collect($paginated->items())->map(fn (ShippingPinRule $r) => $r->toApiArray())->values(),
            'meta' => [
                'currentPage' => $paginated->currentPage(),
                'lastPage' => $paginated->lastPage(),
                'perPage' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    public function storePinRule(Request $request): JsonResponse
    {
        $validated = $this->validatePinRule($request);
        $rule = ShippingPinRule::create($validated);
        ShippingService::clearCache();

        return response()->json(['data' => $rule->toApiArray()], 201);
    }

    public function updatePinRule(Request $request, int $id): JsonResponse
    {
        $rule = ShippingPinRule::findOrFail($id);
        $validated = $this->validatePinRule($request, $rule->id);
        $rule->update($validated);
        ShippingService::clearCache();

        return response()->json(['data' => $rule->fresh()->toApiArray()]);
    }

    public function destroyPinRule(int $id): JsonResponse
    {
        ShippingPinRule::whereKey($id)->delete();
        ShippingService::clearCache();

        return response()->json(null, 204);
    }

    private function validatePinRule(Request $request, ?int $ignoreId = null): array
    {
        $uniqueRule = 'unique:shipping_pin_rules,pin_pattern'.($ignoreId ? ','.$ignoreId : '');
        $v = $request->validate([
            'pinPattern' => ['required', 'string', 'regex:/^\d{2,6}$/', $uniqueRule],
            'district' => ['nullable', 'string', 'max:120'],
            'state' => ['nullable', 'string', 'max:120'],
            'tariffCode' => ['required', 'in:city,regional,zonal,metro,roi,special'],
            'estimateGroup' => ['required', 'in:kolhapur_sangli_satara,rest_of_maharashtra,outside_maharashtra'],
            'estimatedDaysLabel' => ['nullable', 'string', 'max:60'],
            'notes' => ['nullable', 'string', 'max:255'],
            'isActive' => ['sometimes', 'boolean'],
            'priority' => ['sometimes', 'integer', 'min:0', 'max:1000'],
        ]);

        $defaultLabel = $this->shipping->getEstimatesConfig()[$v['estimateGroup']] ?? '5–6 days';

        return [
            'pin_pattern' => $v['pinPattern'],
            'district' => trim((string) ($v['district'] ?? '')),
            'state' => trim((string) ($v['state'] ?? '')),
            'tariff_code' => $v['tariffCode'],
            'estimate_group' => $v['estimateGroup'],
            'estimated_days_label' => trim((string) ($v['estimatedDaysLabel'] ?? '')) ?: $defaultLabel,
            'notes' => trim((string) ($v['notes'] ?? '')),
            'is_active' => $v['isActive'] ?? true,
            'priority' => $v['priority'] ?? (strlen($v['pinPattern']) === 6 ? 100 : 50),
        ];
    }
}
