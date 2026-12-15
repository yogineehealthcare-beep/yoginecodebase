<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('desktop_card_image', 500)->nullable()->after('images');
            $table->string('mobile_card_image', 500)->nullable()->after('desktop_card_image');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn(['desktop_card_image', 'mobile_card_image']);
        });
    }
};
