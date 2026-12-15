<?php

namespace App\Services;

use Razorpay\Api\Api;
use Razorpay\Api\Errors\SignatureVerificationError;
use RuntimeException;

/**
 * Server-side wrapper around the official Razorpay PHP SDK.
 * Keeps secrets strictly server-side and enforces configurable Test/Live mode guardrails.
 */
class RazorpayGateway
{
    public function mode(): string
    {
        $configured = strtolower(trim((string) config('services.razorpay.mode', 'test')));

        return $configured === 'live' ? 'live' : 'test';
    }

    public function keyId(): string
    {
        return trim((string) config('services.razorpay.key_id', ''));
    }

    public function keySecret(): string
    {
        return trim((string) config('services.razorpay.key_secret', ''));
    }

    public function webhookSecret(): string
    {
        return trim((string) config('services.razorpay.webhook_secret', ''));
    }

    public function ensureConfiguredForMode(): void
    {
        $keyId = $this->keyId();
        $secret = $this->keySecret();
        if ($keyId === '' || $secret === '') {
            throw new RuntimeException('Razorpay API credentials are not configured on this server.');
        }

        if ($this->mode() === 'test' && ! str_starts_with($keyId, 'rzp_test_')) {
            throw new RuntimeException('Razorpay is restricted to Test Mode; non-test credentials are rejected.');
        }

        if ($this->mode() === 'live' && ! str_starts_with($keyId, 'rzp_live_')) {
            throw new RuntimeException('Razorpay Live Mode requires live credentials.');
        }
    }

    protected function sdk(): Api
    {
        $this->ensureConfiguredForMode();

        return new Api($this->keyId(), $this->keySecret());
    }

    /**
     * Create a Razorpay order via the official Orders API using integer INR paise.
     *
     * @return array<string, mixed>
     */
    public function createOrder(int $amountPaise, string $receipt, array $notes = []): array
    {
        $api = $this->sdk();
        $order = $api->order->create([
            'amount' => $amountPaise,
            'currency' => 'INR',
            'receipt' => mb_substr($receipt, 0, 40),
            'notes' => $notes,
        ]);

        return is_array($order) ? $order : $order->toArray();
    }

    /**
     * Fetch authoritative payment state directly from Razorpay's Payments API.
     *
     * @return array<string, mixed>
     */
    public function fetchPayment(string $paymentId): array
    {
        $api = $this->sdk();
        $payment = $api->payment->fetch($paymentId);

        return is_array($payment) ? $payment : $payment->toArray();
    }

    /**
     * Fetch Razorpay order details directly from Orders API.
     *
     * @return array<string, mixed>
     */
    public function fetchOrder(string $razorpayOrderId): array
    {
        $api = $this->sdk();
        $order = $api->order->fetch($razorpayOrderId);

        return is_array($order) ? $order : $order->toArray();
    }

    /**
     * Fetch all payments attempted against a Razorpay order ID for reconciliation
     * when a customer closes checkout, presses Back, or returns after payment.
     *
     * @return array<int, array<string, mixed>>
     */
    public function fetchOrderPayments(string $razorpayOrderId): array
    {
        $api = $this->sdk();
        $collection = $api->order->fetch($razorpayOrderId)->payments();
        $raw = is_array($collection) ? $collection : $collection->toArray();
        $items = $raw['items'] ?? [];

        return array_values(array_map(
            static fn ($item) => is_array($item) ? $item : (method_exists($item, 'toArray') ? $item->toArray() : (array) $item),
            is_array($items) ? $items : [],
        ));
    }

    /**
     * Verify checkout payment signature using Key Secret HMAC-SHA256.
     */
    public function verifyPaymentSignature(
        string $razorpayOrderId,
        string $razorpayPaymentId,
        string $razorpaySignature,
    ): bool {
        $secret = $this->keySecret();
        if ($secret === '' || $razorpayOrderId === '' || $razorpayPaymentId === '' || $razorpaySignature === '') {
            return false;
        }

        try {
            $this->sdk()->utility->verifyPaymentSignature([
                'razorpay_order_id' => $razorpayOrderId,
                'razorpay_payment_id' => $razorpayPaymentId,
                'razorpay_signature' => $razorpaySignature,
            ]);

            return true;
        } catch (SignatureVerificationError) {
            return false;
        }
    }

    /**
     * Verify raw webhook payload against X-Razorpay-Signature using the webhook secret.
     */
    public function verifyWebhookSignature(string $rawBody, string $signature): bool
    {
        $webhookSecret = $this->webhookSecret();
        if ($webhookSecret === '' || $signature === '' || $rawBody === '') {
            return false;
        }

        try {
            $this->sdk()->utility->verifyWebhookSignature($rawBody, $signature, $webhookSecret);

            return true;
        } catch (SignatureVerificationError) {
            return false;
        }
    }
}
