<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\RazorpayWebhookEvent;
use App\Services\OrderLifecycleService;
use App\Services\RazorpayGateway;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class RazorpayWebhookController extends Controller
{
    public function __construct(
        protected RazorpayGateway $gateway,
        protected OrderLifecycleService $lifecycle,
    ) {}

    public function handle(Request $request): JsonResponse
    {
        if ($this->gateway->webhookSecret() === '') {
            Log::warning('Razorpay webhook received but RAZORPAY_WEBHOOK_SECRET is not configured.');

            return response()->json([
                'message' => 'Razorpay webhook verification is not configured.',
            ], 503);
        }

        // Must inspect the raw, unmodified body bytes for HMAC verification.
        $rawBody = (string) $request->getContent();
        $signature = (string) $request->header('X-Razorpay-Signature', '');

        if (! $this->gateway->verifyWebhookSignature($rawBody, $signature)) {
            Log::warning('Rejected Razorpay webhook with invalid signature.');

            return response()->json([
                'message' => 'Invalid Razorpay webhook signature.',
            ], 401);
        }

        $payload = json_decode($rawBody, true);
        if (! is_array($payload)) {
            return response()->json(['message' => 'Malformed webhook JSON payload.'], 400);
        }

        $eventName = (string) ($payload['event'] ?? '');
        $payloadHash = hash('sha256', $rawBody);
        $headerEventId = trim((string) $request->header('X-Razorpay-Event-Id', ''));
        $eventId = $headerEventId !== '' ? $headerEventId : 'hash_'.$payloadHash;

        $paymentEntity = data_get($payload, 'payload.payment.entity');
        $orderEntity = data_get($payload, 'payload.order.entity');

        $razorpayPaymentId = is_array($paymentEntity) ? (string) ($paymentEntity['id'] ?? '') : '';
        $razorpayOrderId = is_array($orderEntity)
            ? (string) ($orderEntity['id'] ?? '')
            : (is_array($paymentEntity) ? (string) ($paymentEntity['order_id'] ?? '') : '');

        $captureConfirmRequest = null;

        $result = DB::transaction(function () use (
            $eventId,
            $payloadHash,
            $eventName,
            $payload,
            $paymentEntity,
            $orderEntity,
            $razorpayOrderId,
            $razorpayPaymentId,
            &$captureConfirmRequest,
        ): array {
            $existing = RazorpayWebhookEvent::query()
                ->where('event_id', $eventId)
                ->lockForUpdate()
                ->first();

            if ($existing && in_array($existing->processing_status, ['processed', 'ignored'], true)) {
                return [
                    'duplicate' => true,
                    'status' => $existing->processing_status,
                ];
            }

            $order = null;
            if ($razorpayOrderId !== '') {
                $order = Order::query()
                    ->where('razorpay_order_id', $razorpayOrderId)
                    ->lockForUpdate()
                    ->first();
            }

            if (! $order) {
                $localOrderId = data_get($paymentEntity, 'notes.local_order_id')
                    ?? data_get($orderEntity, 'notes.local_order_id');
                if (is_numeric($localOrderId)) {
                    $order = Order::query()
                        ->whereKey((int) $localOrderId)
                        ->lockForUpdate()
                        ->first();
                }
            }

            $processingStatus = 'ignored';
            $errorMessage = null;

            if (! $order) {
                $errorMessage = 'No matching local order found for Razorpay webhook event.';
            } elseif ($eventName === 'payment.captured' && is_array($paymentEntity)) {
                $entityOrderId = (string) ($paymentEntity['order_id'] ?? $razorpayOrderId);
                $entityAmount = (int) ($paymentEntity['amount'] ?? 0);
                $entityCurrency = strtoupper((string) ($paymentEntity['currency'] ?? ''));

                if ($order->razorpay_order_id && $entityOrderId !== $order->razorpay_order_id) {
                    $processingStatus = 'failed';
                    $errorMessage = 'Razorpay order ID mismatch.';
                } elseif ($entityCurrency !== 'INR' || $entityAmount !== (int) $order->total_paise) {
                    $processingStatus = 'failed';
                    $errorMessage = 'Payment amount or currency mismatch.';
                } elseif (
                    $order->payment_status === 'paid'
                    && $order->razorpay_payment_id
                    && $razorpayPaymentId !== ''
                    && $order->razorpay_payment_id !== $razorpayPaymentId
                ) {
                    $processingStatus = 'ignored';
                    $errorMessage = 'Order already paid under a different Razorpay payment ID.';
                } else {
                    $captureConfirmRequest = [
                        'order' => $order,
                        'order_id' => $entityOrderId,
                        'payment_id' => $razorpayPaymentId,
                        'data' => $paymentEntity,
                    ];
                    $processingStatus = 'processed';
                }
            } elseif ($eventName === 'order.paid' && is_array($orderEntity)) {
                $entityOrderId = (string) ($orderEntity['id'] ?? $razorpayOrderId);
                $entityAmountPaid = (int) ($orderEntity['amount_paid'] ?? $orderEntity['amount'] ?? 0);
                $entityCurrency = strtoupper((string) ($orderEntity['currency'] ?? ''));

                if ($order->razorpay_order_id && $entityOrderId !== $order->razorpay_order_id) {
                    $processingStatus = 'failed';
                    $errorMessage = 'Razorpay order ID mismatch.';
                } elseif ($entityCurrency !== 'INR' || $entityAmountPaid !== (int) $order->total_paise) {
                    $processingStatus = 'failed';
                    $errorMessage = 'Order paid amount or currency mismatch.';
                } else {
                    $captureConfirmRequest = [
                        'order' => $order,
                        'order_id' => $entityOrderId,
                        'payment_id' => $razorpayPaymentId ?: ($order->razorpay_payment_id ?: "order_paid_{$entityOrderId}"),
                        'data' => is_array($paymentEntity) ? $paymentEntity : [
                            'amount' => $entityAmountPaid,
                            'currency' => $entityCurrency,
                            'status' => 'captured',
                        ],
                    ];
                    $processingStatus = 'processed';
                }
            } elseif ($eventName === 'payment.failed' && is_array($paymentEntity)) {
                if ($order->payment_status === 'paid') {
                    $processingStatus = 'ignored';
                    $errorMessage = 'Order is already paid; ignoring payment.failed event.';
                } else {
                    $reason = trim((string) (
                        $paymentEntity['error_description']
                        ?? $paymentEntity['error_reason']
                        ?? $paymentEntity['error_code']
                        ?? 'Payment failed at Razorpay.'
                    ));
                    $metadata = is_array($order->payment_metadata) ? $order->payment_metadata : [];
                    $metadata['last_failure'] = [
                        'source' => 'webhook',
                        'event_id' => $eventId,
                        'payment_id' => $razorpayPaymentId !== '' ? $razorpayPaymentId : null,
                        'code' => $paymentEntity['error_code'] ?? null,
                        'reason' => mb_substr($reason, 0, 500),
                    ];

                    $order->update([
                        'razorpay_order_id' => $order->razorpay_order_id ?: ($razorpayOrderId !== '' ? $razorpayOrderId : null),
                        'razorpay_payment_id' => $razorpayPaymentId !== '' ? $razorpayPaymentId : $order->razorpay_payment_id,
                        'payment_status' => 'failed',
                        'payment_mode' => $this->gateway->mode(),
                        'payment_failure_reason' => mb_substr($reason, 0, 500),
                        'payment_metadata' => $metadata,
                    ]);
                    $processingStatus = 'processed';
                }
            }

            RazorpayWebhookEvent::query()->updateOrCreate(
                ['event_id' => $eventId],
                [
                    'payload_hash' => $payloadHash,
                    'event_name' => $eventName !== '' ? $eventName : 'unknown',
                    'razorpay_order_id' => $razorpayOrderId !== '' ? $razorpayOrderId : null,
                    'razorpay_payment_id' => $razorpayPaymentId !== '' ? $razorpayPaymentId : null,
                    'order_id' => $order?->id,
                    'processing_status' => $processingStatus,
                    'error_message' => $errorMessage,
                    'payload' => $payload,
                    'processed_at' => now(),
                ],
            );

            return [
                'duplicate' => false,
                'status' => $processingStatus,
            ];
        });

        if ($captureConfirmRequest !== null) {
            $this->lifecycle->confirmCapturedPayment(
                $captureConfirmRequest['order'],
                $captureConfirmRequest['order_id'],
                $captureConfirmRequest['payment_id'],
                $captureConfirmRequest['data'],
                $this->gateway->mode(),
                'webhook',
            );
        }

        return response()->json([
            'received' => true,
            'duplicate' => $result['duplicate'],
            'status' => $result['status'],
            'eventId' => $eventId,
        ]);
    }
}
