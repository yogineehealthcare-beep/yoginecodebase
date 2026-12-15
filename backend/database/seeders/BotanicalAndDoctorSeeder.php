<?php

namespace Database\Seeders;

use App\Models\BotanicalIngredient;
use App\Models\DoctorProfile;
use Illuminate\Database\Seeder;

class BotanicalAndDoctorSeeder extends Seeder
{
    public const PACKAGING_INGREDIENTS = [
        [
            'name' => 'Bhringaraja',
            'scientific_name' => 'Eclipta alba',
            'part_used' => 'Whole plant Churna',
            'quantity' => '2.0 mg',
            'tagline' => 'Whole plant Churna · 2.0 mg',
            'description' => 'Primary Ayurvedic botanical infusion traditionally valued for daily scalp nourishment.',
            'sort_order' => 1,
            'is_active' => true,
        ],
        [
            'name' => 'Brahmi',
            'scientific_name' => 'Bacopa monnieri',
            'part_used' => 'Whole plant Churna',
            'quantity' => '1.0 mg',
            'tagline' => 'Whole plant Churna · 1.0 mg',
            'description' => 'Classic soothing herb included in traditional hair oils to cool and calm the scalp.',
            'sort_order' => 2,
            'is_active' => true,
        ],
        [
            'name' => 'Yashtimadhu',
            'scientific_name' => 'Glycyrrhiza glabra',
            'part_used' => 'Stem and root Churna',
            'quantity' => '0.5 mg',
            'tagline' => 'Stem and root Churna · 0.5 mg',
            'description' => 'Aromatic sweet root botanical blended to keep the oil mild and conditioning.',
            'sort_order' => 3,
            'is_active' => true,
        ],
        [
            'name' => 'Amalaki',
            'scientific_name' => 'Emblica officinalis',
            'part_used' => 'Fruit Churna',
            'quantity' => '1.0 mg',
            'tagline' => 'Fruit Churna · 1.0 mg',
            'description' => 'Indian gooseberry fruit churna traditionally used for natural hair softness and lustre.',
            'sort_order' => 4,
            'is_active' => true,
        ],
        [
            'name' => 'Haritaki',
            'scientific_name' => 'Terminalia chebula',
            'part_used' => 'Fruit churna',
            'quantity' => '0.1 mg',
            'tagline' => 'Fruit churna · 0.1 mg',
            'description' => 'Classical Triphala fruit extract aiding gentle scalp conditioning and care.',
            'sort_order' => 5,
            'is_active' => true,
        ],
        [
            'name' => 'Vibhitaki',
            'scientific_name' => 'Terminalia belerica',
            'part_used' => 'Fruit churna',
            'quantity' => '0.1 mg',
            'tagline' => 'Fruit churna · 0.1 mg',
            'description' => 'Complementary Triphala botanical included to support balanced hair texture.',
            'sort_order' => 6,
            'is_active' => true,
        ],
        [
            'name' => 'Mustha',
            'scientific_name' => 'Cyperus rotundus',
            'part_used' => 'Rhizome Churna',
            'quantity' => '0.1 mg',
            'tagline' => 'Rhizome Churna · 0.1 mg',
            'description' => 'Fragrant aromatic rhizome traditionally used to keep herbal oil blends fresh.',
            'sort_order' => 7,
            'is_active' => true,
        ],
        [
            'name' => 'Usheera',
            'scientific_name' => 'Vetiveria zizanioides',
            'part_used' => 'Root churna',
            'quantity' => '0.1 mg',
            'tagline' => 'Root churna · 0.1 mg',
            'description' => 'Cooling vetiver root offering an earthy aroma and soothing scalp comfort.',
            'sort_order' => 8,
            'is_active' => true,
        ],
        [
            'name' => 'Thila Taila',
            'scientific_name' => 'Sesamum indicum',
            'part_used' => 'Seed Oil',
            'quantity' => '5.0 ml',
            'tagline' => 'Seed Oil · 5.0 ml',
            'description' => 'Warming sesame seed base oil carrying herbal extracts to the scalp roots.',
            'sort_order' => 9,
            'is_active' => true,
        ],
        [
            'name' => 'Narikela Taila',
            'scientific_name' => 'Coccus nucifera',
            'part_used' => 'Kernel Oil',
            'quantity' => '5.0 ml',
            'tagline' => 'Kernel Oil · 5.0 ml',
            'description' => 'Pure coconut kernel oil base leaving strands soft and naturally conditioned.',
            'sort_order' => 10,
            'is_active' => true,
        ],
    ];

    public function run(): void
    {
        if (BotanicalIngredient::count() === 0) {
            foreach (self::PACKAGING_INGREDIENTS as $item) {
                BotanicalIngredient::create($item);
            }
        }

        if (DoctorProfile::count() === 0) {
            DoctorProfile::create([
                'section_heading' => 'Doctor Profile',
                'intro_text' => null,
                'full_name' => 'Dr. Amol Magadum',
                'designation' => 'DOCTOR',
                'qualifications' => 'B.A.M.S. | M.D. (Ayurveda)',
                'specializations' => 'Specialist in Ayurvedic healthcare & traditional holistic wellness.',
                'experience' => null,
                'biography' => 'Formulator behind Yoginee Bhringa Hair Oil at Shri Shailam Ayurvedic Pharmacy.',
                'formulation_role' => null,
                'credentials' => null,
                'photo_path' => 'doctor/dr-amol-magadum.jpg',
                'is_visible' => true,
            ]);
        }
    }
}
