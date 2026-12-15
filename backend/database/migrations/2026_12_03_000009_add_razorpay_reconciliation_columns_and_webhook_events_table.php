<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('payment_mode', 20)->nullable()->after('payment_method');
            $table->timestamp('payment_captured_at')->nullable()->after('razorpay_payment_id');
            $table->string('payment_failure_reason', 500)->nullable()->after('payment_captured_at');
            $table->json('payment_metadata')->nullable()->after('payment_failure_reason');
        });

        Schema::create('razorpay_webhook_events', function (Blueprint $table) {
            $table->id();
            $table->string('event_id', 120)->nullable()->unique();
            $table->char('payload_hash', 64)->index();
            $table->string('event_name', 100)->index();
            $table->string('razorpay_order_id', 120)->nullable()->index();
            $table->string('razorpay_payment_id', 120)->nullable()->index();
            $table->foreignId('order_id')->nullable()->constrained('orders')->nullOnDelete();
            $table->string('processing_status', 40)->default('processed');
            $table->string('error_message', 500)->nullable();
            $table->json('payload');
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();

            $table->index(['event_name', 'payload_hash'], 'rzp_webhook_event_payload_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('razorpay_webhook_events');

        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn([
                'payment_mode',
                'payment_captured_at',
                'payment_failure_reason',
                'payment_metadata',
            ]);
        });
    }
};
