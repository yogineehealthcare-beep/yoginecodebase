<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customer_addresses', function (Blueprint $table): void {
            if (! Schema::hasColumn('customer_addresses', 'label')) {
                $table->string('label', 60)->nullable()->after('customer_id');
            }
            if (! Schema::hasColumn('customer_addresses', 'address_type')) {
                $table->enum('address_type', ['home', 'office', 'other'])
                    ->default('home')
                    ->after('label');
            }
            if (! Schema::hasColumn('customer_addresses', 'landmark')) {
                $table->string('landmark', 191)->nullable()->after('area');
            }
            if (! Schema::hasColumn('customer_addresses', 'notes')) {
                $table->text('notes')->nullable()->after('pin_code');
            }
            $table->string('pin_code', 12)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('customer_addresses', function (Blueprint $table): void {
            $cols = array_filter(
                ['label', 'address_type', 'landmark', 'notes'],
                fn (string $c) => Schema::hasColumn('customer_addresses', $c)
            );
            if (! empty($cols)) {
                $table->dropColumn($cols);
            }
            $table->string('pin_code', 12)->nullable(false)->change();
        });
    }
};
