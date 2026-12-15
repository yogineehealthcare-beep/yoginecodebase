<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('reviews')) {
            Schema::table('reviews', function (Blueprint $table): void {
                if (! Schema::hasColumn('reviews', 'order_id')) {
                    $table->foreignId('order_id')
                        ->nullable()
                        ->after('product_id')
                        ->constrained('orders')
                        ->nullOnDelete();
                }
                if (! Schema::hasColumn('reviews', 'is_verified_purchase')) {
                    $table->boolean('is_verified_purchase')
                        ->default(false)
                        ->after('is_pinned');
                }
                $table->index(['customer_id', 'product_id', 'order_id'], 'reviews_customer_product_order_idx');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('reviews')) {
            Schema::table('reviews', function (Blueprint $table): void {
                $table->dropIndex('reviews_customer_product_order_idx');
                if (Schema::hasColumn('reviews', 'is_verified_purchase')) {
                    $table->dropColumn('is_verified_purchase');
                }
                if (Schema::hasColumn('reviews', 'order_id')) {
                    $table->dropConstrainedForeignId('order_id');
                }
            });
        }
    }
};
