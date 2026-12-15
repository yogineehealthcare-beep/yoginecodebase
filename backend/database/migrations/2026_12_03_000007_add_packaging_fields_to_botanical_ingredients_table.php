<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('botanical_ingredients', function (Blueprint $table): void {
            $table->string('part_used', 120)->nullable()->after('scientific_name');
            $table->string('quantity', 60)->nullable()->after('part_used');
            $table->string('tagline', 191)->nullable()->change();
            $table->text('description')->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('botanical_ingredients', function (Blueprint $table): void {
            $table->dropColumn(['part_used', 'quantity']);
        });
    }
};
