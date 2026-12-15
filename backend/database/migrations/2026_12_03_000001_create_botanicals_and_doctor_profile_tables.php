<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('botanical_ingredients')) {
            Schema::create('botanical_ingredients', function (Blueprint $table): void {
                $table->id();
                $table->string('name', 120);
                $table->string('scientific_name', 160);
                $table->string('tagline', 191);
                $table->text('description');
                $table->integer('sort_order')->default(1);
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->index(['is_active', 'sort_order']);
            });
        }

        if (! Schema::hasTable('doctor_profiles')) {
            Schema::create('doctor_profiles', function (Blueprint $table): void {
                $table->id();
                $table->string('section_heading', 191)->nullable();
                $table->text('intro_text')->nullable();
                $table->string('full_name', 191);
                $table->string('designation', 191)->nullable();
                $table->string('qualifications', 255)->nullable();
                $table->text('specializations')->nullable();
                $table->string('experience', 191)->nullable();
                $table->text('biography')->nullable();
                $table->text('formulation_role')->nullable();
                $table->text('credentials')->nullable();
                $table->string('photo_path', 500)->nullable();
                $table->boolean('is_visible')->default(true);
                $table->timestamps();
            });
        }

        if (Schema::hasTable('site_settings') && ! Schema::hasColumn('site_settings', 'cms_config')) {
            Schema::table('site_settings', function (Blueprint $table): void {
                $table->json('cms_config')->nullable()->after('brand_content');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('site_settings') && Schema::hasColumn('site_settings', 'cms_config')) {
            Schema::table('site_settings', function (Blueprint $table): void {
                $table->dropColumn('cms_config');
            });
        }
        Schema::dropIfExists('doctor_profiles');
        Schema::dropIfExists('botanical_ingredients');
    }
};
