<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shipping_tariffs', function (Blueprint $table) {
            $table->id();
            $table->string('code', 32)->unique(); // city, regional, zonal, metro, roi, special
            $table->string('label', 100);
            $table->text('description')->nullable();
            $table->unsignedInteger('first_500g_paise');
            $table->unsignedInteger('additional_500g_paise')->default(0);
            $table->boolean('is_active')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('shipping_pin_rules', function (Blueprint $table) {
            $table->id();
            $table->string('pin_pattern', 12); // e.g. '416115' or '4161' or '400'
            $table->string('district', 120)->nullable();
            $table->string('state', 120)->nullable();
            $table->string('tariff_code', 32); // city, regional, zonal, metro, roi, special
            $table->string('estimate_group', 40); // kolhapur_sangli_satara, rest_of_maharashtra, outside_maharashtra
            $table->string('estimated_days_label', 60); // 2 days, 3–4 days, 5–6 days
            $table->string('notes', 255)->nullable();
            $table->boolean('is_active')->default(true);
            $table->integer('priority')->default(0);
            $table->timestamps();

            $table->unique('pin_pattern');
            $table->index(['tariff_code', 'is_active']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->unsignedInteger('weight_grams')->nullable()->after('stock');
        });

        Schema::table('product_variants', function (Blueprint $table) {
            $table->unsignedInteger('weight_grams')->nullable()->after('stock');
        });

        Schema::table('site_settings', function (Blueprint $table) {
            $table->unsignedInteger('shipping_surcharge_paise')->default(0)->after('cod_charge_paise');
            $table->decimal('shipping_tax_percent', 5, 2)->default(0)->after('shipping_surcharge_paise');
            $table->json('shipping_estimates_config')->nullable()->after('shipping_tax_percent');
        });
    }

    public function down(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->dropColumn(['shipping_surcharge_paise', 'shipping_tax_percent', 'shipping_estimates_config']);
        });

        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropColumn('weight_grams');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('weight_grams');
        });

        Schema::dropIfExists('shipping_pin_rules');
        Schema::dropIfExists('shipping_tariffs');
    }
};
