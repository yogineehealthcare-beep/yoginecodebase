<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SiteSetting extends Model
{
    protected $fillable = [
        'business_name',
        'business_email',
        'business_phone',
        'business_address',
        'logo_url',
        'shipping_charge_paise',
        'free_shipping_threshold_paise',
        'cod_available',
        'cod_charge_paise',
        'shipping_surcharge_paise',
        'shipping_tax_percent',
        'shipping_estimates_config',
        'whatsapp_config',
        'promo_text',
        'announcement_enabled',
        'brand_content',
        'cms_config',
    ];

    protected function casts(): array
    {
        return [
            'shipping_charge_paise' => 'integer',
            'free_shipping_threshold_paise' => 'integer',
            'cod_available' => 'boolean',
            'cod_charge_paise' => 'integer',
            'shipping_surcharge_paise' => 'integer',
            'shipping_tax_percent' => 'float',
            'shipping_estimates_config' => 'array',
            'whatsapp_config' => 'array',
            'announcement_enabled' => 'boolean',
            'brand_content' => 'array',
            'cms_config' => 'array',
        ];
    }

    public function toApiArray(): array
    {
        return [
            'businessName' => $this->business_name,
            'businessEmail' => $this->business_email,
            'businessPhone' => $this->business_phone,
            'businessAddress' => $this->business_address,
            'logoUrl' => $this->logo_url ?? '',
            'shippingChargePaise' => (int) $this->shipping_charge_paise,
            'freeShippingThresholdPaise' => (int) $this->free_shipping_threshold_paise,
            'codAvailable' => (bool) $this->cod_available,
            'codChargePaise' => (int) $this->cod_charge_paise,
            'shippingSurchargePaise' => (int) $this->shipping_surcharge_paise,
            'shippingTaxPercent' => (float) $this->shipping_tax_percent,
            'shippingEstimatesConfig' => $this->shipping_estimates_config ?? null,
            'promoText' => $this->promo_text ?? '',
            'announcementEnabled' => (bool) $this->announcement_enabled,
            'cmsConfig' => $this->cms_config ?? null,
        ];
    }
}
