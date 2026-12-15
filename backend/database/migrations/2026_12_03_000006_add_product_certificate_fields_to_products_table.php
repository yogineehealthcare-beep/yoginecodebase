<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->boolean('certificate_enabled')->default(false)->after('status');
            $table->string('certificate_title', 191)->nullable()->after('certificate_enabled');
            $table->string('certificate_authority', 255)->nullable()->after('certificate_title');
            $table->string('certificate_number', 191)->nullable()->after('certificate_authority');
            $table->string('certificate_issue_date', 80)->nullable()->after('certificate_number');
            $table->string('certificate_file_path', 500)->nullable()->after('certificate_issue_date');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->dropColumn([
                'certificate_enabled',
                'certificate_title',
                'certificate_authority',
                'certificate_number',
                'certificate_issue_date',
                'certificate_file_path',
            ]);
        });
    }
};
