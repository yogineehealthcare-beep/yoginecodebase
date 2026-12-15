<?php

namespace Database\Seeders;

use App\Models\BotanicalIngredient;
use App\Models\DoctorProfile;
use App\Models\SiteSetting;
use Illuminate\Database\Seeder;

class FinalConsolidationSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Update authentic 10 packaging ingredients (always sync brief descriptions if using legacy placeholder strings)
        BotanicalIngredient::query()->delete();
        foreach (BotanicalAndDoctorSeeder::PACKAGING_INGREDIENTS as $item) {
            BotanicalIngredient::create($item);
        }

        // 2. Align DoctorProfile role & qualifications with Doctor card requirements
        $doctor = DoctorProfile::first();
        if ($doctor) {
            $doctor->update([
                'section_heading' => 'Doctor Profile',
                'designation' => 'DOCTOR',
                'qualifications' => 'B.A.M.S. | M.D. (Ayurveda)',
                'specializations' => 'Specialist in Ayurvedic healthcare & holistic wellness.',
                'biography' => $doctor->biography ?: 'Formulator behind Yoginee Bhringa Hair Oil at Shri Shailam Ayurvedic Pharmacy.',
            ]);
        }

        // 3. Seed configurable Dosage, Contact Icons & separate Office / Pharmacy addresses inside cms_config
        $settings = SiteSetting::first();
        if ($settings) {
            $cms = is_array($settings->cms_config) ? $settings->cms_config : [];
            $cms['botanicalsSection'] = [
                'eyebrow' => 'AUTHENTIC PACKAGING FORMULA',
                'title' => 'Yoginee Bhringa Oil Composition',
                'subtitle' => 'Composition: Each 10 ml contains',
            ];
            $cms['dosageSection'] = [
                'heading' => 'DOSAGE & HOW TO USE',
                'applicationTitle' => 'Application',
                'applicationBody' => 'Apply gently to the scalp and massage.',
                'recommendedTitle' => 'Recommended use',
                'recommendedBody' => 'Apply at night and wash in the morning, as directed on the label.',
                'guidanceTitle' => 'Hair-care guidance',
                'guidanceBody' => 'Avoid regular soaps & shampoos; use herbal bath & shampoo powders instead.',
                'benefitsTitle' => 'KEY BENEFITS',
                'benefits' => [
                    'Helps control hair fall',
                    'Promotes healthy hair growth',
                    'Reduces dandruff & scalp itching',
                    'Improves texture, thickness & natural shine',
                ],
            ];
            if (! isset($cms['contactChannels'])) {
                $cms['contactChannels'] = [
                    'youtube' => [
                        'url' => '',
                        'enabled' => false,
                        'sortOrder' => 1,
                    ],
                    'instagram' => [
                        'url' => 'https://www.instagram.com/yoginee_bhringa_hair_oil?gwpx=ZDNlZDc0MzIxNw==',
                        'enabled' => true,
                        'sortOrder' => 2,
                    ],
                    'email' => [
                        'url' => 'yogineehealthcare@gmail.com',
                        'enabled' => true,
                        'sortOrder' => 3,
                    ],
                ];
            }
            if (! isset($cms['businessAddresses'])) {
                $cms['businessAddresses'] = [
                    'officeLabel' => 'Office',
                    'officeAddress' => 'Unit 304, Third Floor, Indu Dreams Building, Kansal Hotel Road, Above Aero Showroom, Rajarampuri 3rd Lane, Kolhapur, Maharashtra, India.',
                    'officePin' => '',
                    'pharmacyLabel' => 'Pharmacy',
                    'pharmacyName' => 'M/s. Shri Shailam Ayurvedic Pharmacy',
                    'pharmacyAddress' => 'Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani – 591237, Karnataka, India.',
                ];
            }
            $settings->cms_config = $cms;
            $settings->save();
        }
    }
}
