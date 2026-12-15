<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('banners', function (Blueprint $table): void {
            if (! Schema::hasColumn('banners', 'desktop_backup_image')) {
                $table->string('desktop_backup_image', 500)->nullable()->after('mobile_image');
            }
            if (! Schema::hasColumn('banners', 'mobile_backup_image')) {
                $table->string('mobile_backup_image', 500)->nullable()->after('desktop_backup_image');
            }
            if (! Schema::hasColumn('banners', 'adaptation_report')) {
                $table->json('adaptation_report')->nullable()->after('mobile_backup_image');
            }
        });
    }

    public function down(): void
    {
        Schema::table('banners', function (Blueprint $table): void {
            $cols = array_filter([
                Schema::hasColumn('banners', 'desktop_backup_image') ? 'desktop_backup_image' : null,
                Schema::hasColumn('banners', 'mobile_backup_image') ? 'mobile_backup_image' : null,
                Schema::hasColumn('banners', 'adaptation_report') ? 'adaptation_report' : null,
            ]);
            if ($cols !== []) {
                $table->dropColumn($cols);
            }
        });
    }
};
