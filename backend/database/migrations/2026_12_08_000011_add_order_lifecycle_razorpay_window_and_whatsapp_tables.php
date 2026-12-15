<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->boolean('is_confirmed')->default(true)->after('fulfillment_status');
            $table->string('checkout_source', 20)->default('cart')->after('is_confirmed');
            $table->timestamp('payment_window_expires_at')->nullable()->after('payment_captured_at');
            $table->string('shipping_tariff_code', 32)->nullable()->after('shipping_paise');
            $table->string('shipping_tariff_label', 100)->nullable()->after('shipping_tariff_code');
            $table->string('estimated_delivery', 80)->nullable()->after('shipping_tariff_label');
            $table->boolean('whatsapp_opt_in')->default(false)->after('shipping_address');
            $table->string('whatsapp_phone', 30)->nullable()->after('whatsapp_opt_in');
            $table->timestamp('whatsapp_admin_notified_at')->nullable()->after('whatsapp_phone');
            $table->timestamp('accepted_at')->nullable()->after('whatsapp_admin_notified_at');
            $table->timestamp('declined_at')->nullable()->after('accepted_at');
            $table->string('decline_reason', 500)->nullable()->after('declined_at');
            $table->string('last_status_actor_type', 40)->nullable()->after('decline_reason');
            $table->string('last_status_actor_label', 120)->nullable()->after('last_status_actor_type');
            $table->timestamp('stock_deducted_at')->nullable()->after('last_status_actor_label');
            $table->timestamp('cart_cleared_at')->nullable()->after('stock_deducted_at');

            $table->index(['is_confirmed', 'created_at']);
        });

        Schema::table('site_settings', function (Blueprint $table) {
            $table->json('whatsapp_config')->nullable()->after('shipping_estimates_config');
        });

        Schema::create('whatsapp_webhook_events', function (Blueprint $table) {
            $table->id();
            $table->string('message_id', 160)->nullable()->unique();
            $table->string('event_hash', 64)->unique();
            $table->string('sender_phone', 32)->nullable();
            $table->string('event_type', 60);
            $table->string('action_payload', 160)->nullable();
            $table->foreignId('order_id')->nullable()->constrained('orders')->nullOnDelete();
            $table->string('processing_status', 32)->default('processed');
            $table->string('error_message', 500)->nullable();
            $table->json('payload')->nullable();
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('whatsapp_message_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->nullable()->constrained('orders')->nullOnDelete();
            $table->string('direction', 16); // outbound | inbound
            $table->string('recipient_role', 24); // admin | customer
            $table->string('recipient_phone', 32)->nullable();
            $table->string('message_type', 40);
            $table->string('template_or_action', 120)->nullable();
            $table->string('provider_message_id', 160)->nullable();
            $table->string('status', 32); // sent | failed | skipped | received
            $table->string('error_message', 500)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_message_logs');
        Schema::dropIfExists('whatsapp_webhook_events');

        Schema::table('site_settings', function (Blueprint $table) {
            $table->dropColumn('whatsapp_config');
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['is_confirmed', 'created_at']);
            $table->dropColumn([
                'is_confirmed',
                'checkout_source',
                'payment_window_expires_at',
                'shipping_tariff_code',
                'shipping_tariff_label',
                'estimated_delivery',
                'whatsapp_opt_in',
                'whatsapp_phone',
                'whatsapp_admin_notified_at',
                'accepted_at',
                'declined_at',
                'decline_reason',
                'last_status_actor_type',
                'last_status_actor_label',
                'stock_deducted_at',
                'cart_cleared_at',
            ]);
        });
    }
};
