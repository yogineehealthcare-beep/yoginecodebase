<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('doctor_profiles')
            ->where(function ($query): void {
                $query->whereNull('specializations')->orWhere('specializations', '');
            })
            ->update([
                'specializations' => 'Specialist in Ayurvedic healthcare, with expertise in traditional Ayurvedic principles and holistic wellness.',
                'updated_at' => now(),
            ]);
    }

    public function down(): void
    {
        // Data enrichment migration: leave any edited admin values intact on rollback.
    }
};
