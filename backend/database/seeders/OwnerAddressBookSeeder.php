<?php

namespace Database\Seeders;

use App\Models\Customer;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class OwnerAddressBookSeeder extends Seeder
{
    public const OWNER_EMAILS = [
        'yogineehealthcare@gmail.com',
        'demo@yogineehealthcare.com',
    ];

    public function run(): void
    {
        $demoCustomer = Customer::firstOrCreate(
            ['email' => 'demo@yogineehealthcare.com'],
            [
                'name' => 'Demo Customer',
                'phone' => '9876543210',
                'password' => Hash::make('DemoCustomer123!'),
            ],
        );
        if ($demoCustomer->status !== 'active') {
            $demoCustomer->status = 'active';
            $demoCustomer->save();
        }

        self::seedForOwnerIfEligible($demoCustomer);

        $ownerCustomer = Customer::where('email', 'yogineehealthcare@gmail.com')->first();
        if ($ownerCustomer) {
            self::seedForOwnerIfEligible($ownerCustomer);
        }
    }

    /**
     * Preserve any existing Shri Shailam addresses untouched and ensure the separate
     * Kolhapur Office entry (from Dr. Amol Magadum's business card) is saved ONLY on
     * eligible owner/business accounts without setting it as default or inventing a PIN.
     */
    public static function seedForOwnerIfEligible(Customer $customer): void
    {
        if (! in_array(strtolower(trim((string) $customer->email)), self::OWNER_EMAILS, true)) {
            return;
        }

        // Preserve any existing Shri Shailam address entries if present; create one only if absent.
        $hasShriShailam = $customer->addresses()
            ->where(function ($q): void {
                $q->where('label', 'like', '%Shailam%')
                    ->orWhere('area', 'like', '%Shailam%');
            })
            ->exists();

        if (! $hasShriShailam) {
            $hasDefault = $customer->addresses()->where('is_default', true)->exists();
            $customer->addresses()->create([
                'label' => 'Shri Shailam',
                'address_type' => 'office',
                'name' => $customer->name ?: 'Dr. Amol Magadum',
                'phone' => $customer->phone ?: '9270145446',
                'email' => $customer->email,
                'house_number' => 'Plot No. 111',
                'street' => 'The Nippani Co-operative Industrial Estate Ltd.',
                'area' => 'Shri Shailam Ayurvedic Pharmacy',
                'landmark' => 'Nippani Industrial Estate',
                'city' => 'Nippani',
                'state' => 'Karnataka',
                'pin_code' => '591237',
                'is_default' => ! $hasDefault,
            ]);
        }

        $existingOffice = $customer->addresses()
            ->where('label', 'Office')
            ->where('city', 'Kolhapur')
            ->first();

        if (! $existingOffice) {
            $customer->addresses()->create([
                'label' => 'Office',
                'address_type' => 'office',
                'name' => $customer->name ?: 'Dr. Amol Magadum',
                'phone' => $customer->phone ?: '9270145446',
                'email' => $customer->email,
                'house_number' => 'Unit 304, Third Floor',
                'street' => 'Indu Dreams Building, Kansal Hotel Road',
                'area' => 'Above Aero Showroom, Rajarampuri 3rd Lane',
                'landmark' => null,
                'city' => 'Kolhapur',
                'state' => 'Maharashtra',
                'pin_code' => '',
                'notes' => 'Marathi card: युनिट ३०४, तिसरा मजला, इंदु ड्रीम्स बिल्डिंग, कॅन्सल हॉटेल रोड, अॅरो शोरूमच्या वरती, राजारामपुरी ३ री गल्ली, कोल्हापूर. Please verify English spelling and enter confirmed 6-digit PIN code before using for live deliveries.',
                'is_default' => false,
            ]);
        } elseif ($existingOffice->landmark === 'Above Aero Showroom, Kansal Hotel Road') {
            $existingOffice->landmark = null;
            $existingOffice->save();
        }
    }
}
