<?php

namespace Database\Seeders;

use App\Models\Product;
use App\Models\SiteSetting;
use Illuminate\Database\Seeder;

class ProductCertificateSeeder extends Seeder
{
    /**
     * Associate the Government of Karnataka Approved Drug List certification
     * strictly with Yoginee Bhringa Hair Oil only, and ensure SiteSetting navigation
     * brand text reflects Yoginee Healthcare rather than legacy Yoginee Haircare.
     */
    public function run(): void
    {
        $bhringa = Product::where('slug', 'yoginee-bhringa-hair-oil-100ml')
            ->orWhere('sku', 'YH-BHRINGA-100')
            ->first();

        if ($bhringa && empty($bhringa->certificate_number)) {
            $bhringa->update([
                'certificate_enabled' => true,
                'certificate_title' => 'Approved Drug List',
                'certificate_authority' => 'Government of Karnataka – Food Safety and Drugs Administration, Office of the Drugs Licensing Authority (AUS)',
                'certificate_number' => 'AUS-1044 KA/FDA-AUS/APM-01-2025',
                'certificate_issue_date' => '26-11-2025',
            ]);
        }

        $settings = SiteSetting::first();
        if ($settings && is_array($settings->cms_config)) {
            $cms = $settings->cms_config;
            $navBrand = trim((string) ($cms['navigation']['brandText'] ?? ''));
            if ($navBrand !== '' && preg_match('/^yoginee\s+haircare$/i', $navBrand)) {
                $cms['navigation']['brandText'] = 'Yoginee Healthcare';
                $settings->cms_config = $cms;
                $settings->save();
            }
        }
    }
}
