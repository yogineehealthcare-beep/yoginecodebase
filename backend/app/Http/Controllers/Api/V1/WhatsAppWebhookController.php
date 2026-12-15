<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppWebhookEvent;
use App\Services\OrderLifecycleService;
use App\Services\WhatsAppCloudService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class WhatsAppWebhookController extends Controller
{
    public function __construct(
        protected WhatsAppCloudService $whatsapp,
        protected OrderLifecycleService $lifecycle,
    ) {}

    public function verify(Request $request): Response|JsonResponse
    {
        $mode = $request->query('hub_mode') ?? $request->query('hub.mode');
        $token = $request->query('hub_verify_token') ?? $request->query('hub.verify_token');
        $challenge = (string) ($request->query('hub_challenge') ?? $request->query('hub.challenge') ?? '');

        if (! $this->whatsapp->verifyWebhookChallenge($mode ? (string) $mode : null, $token ? (string) $token : null)) {
            return response()->json(['message' => 'Invalid WhatsApp webhook verification token.'], 403);
        }

        return response($challenge, 200)->header('Content-Type', 'text/plain');
    }

    public function handle(Request $request): JsonResponse
    {
        $cfg = $this->whatsapp->runtimeConfig();
        if ($cfg['appSecret'] === '') {
            Log::warning('WhatsApp webhook rejected: WHATSAPP_APP_SECRET is not configured.');

            return response()->json(['message' => 'WhatsApp webhook secret is not configured.'], 503);
        }

        $rawBody = (string) $request->getContent();
        $signature = (string) $request->header('X-Hub-Signature-256', '');

        if (! $this->whatsapp->verifyWebhookSignature($rawBody, $signature)) {
            Log::warning('Rejected WhatsApp webhook with invalid X-Hub-Signature-256.');

            return response()->json(['message' => 'Invalid WhatsApp webhook signature.'], 401);
        }

        $payload = json_decode($rawBody, true);
        if (! is_array($payload)) {
            return response()->json(['message' => 'Malformed WhatsApp webhook payload.'], 400);
        }

        $processedCount = 0;
        $statusCount = 0;
        $duplicateCount = 0;

        foreach ((array) ($payload['entry'] ?? []) as $entry) {
            foreach ((array) ($entry['changes'] ?? []) as $change) {
                $value = $change['value'] ?? [];
                foreach ((array) ($value['messages'] ?? []) as $msg) {
                    if (! is_array($msg)) {
                        continue;
                    }
                    $outcome = $this->processInboundMessage($msg, $payload);
                    if ($outcome === 'duplicate') {
                        $duplicateCount++;
                    } else {
                        $processedCount++;
                    }
                }
                foreach ((array) ($value['statuses'] ?? []) as $st) {
                    if (! is_array($st)) {
                        continue;
                    }
                    $outcome = $this->processDeliveryStatus($st);
                    if ($outcome === 'duplicate') {
                        $duplicateCount++;
                    } else {
                        $statusCount++;
                    }
                }
            }
        }

        return response()->json([
            'received' => true,
            'processed' => $processedCount,
            'statuses' => $statusCount,
            'duplicates' => $duplicateCount,
        ]);
    }

    private function processDeliveryStatus(array $st): string
    {
        $statusId = trim((string) ($st['id'] ?? ''));
        $statusVal = strtolower(trim((string) ($st['status'] ?? 'unknown')));
        $recipientPhone = WhatsAppCloudService::normalizePhone((string) ($st['recipient_id'] ?? ''));
        $eventHash = hash('sha256', 'status|'.($statusId !== '' ? $statusId : json_encode($st)).'|'.$statusVal.'|'.$recipientPhone);

        $sanitizedPayload = [
            'status_id' => $statusId !== '' ? $statusId : null,
            'status' => $statusVal,
            'timestamp' => $st['timestamp'] ?? null,
            'error_code' => data_get($st, 'errors.0.code'),
        ];

        $isDuplicate = DB::transaction(function () use ($eventHash, $statusVal, $statusId, $sanitizedPayload): bool {
            $dup = WhatsAppWebhookEvent::query()
                ->where('event_hash', $eventHash)
                ->lockForUpdate()
                ->first();

            if ($dup) {
                return true;
            }

            WhatsAppWebhookEvent::create([
                'message_id' => null,
                'event_hash' => $eventHash,
                'sender_phone' => null,
                'event_type' => 'status_'.$statusVal,
                'action_payload' => $statusId !== '' ? mb_substr($statusId, 0, 160) : null,
                'processing_status' => 'processed',
                'payload' => $sanitizedPayload,
                'processed_at' => now(),
            ]);

            return false;
        });

        if ($isDuplicate) {
            return 'duplicate';
        }

        if ($statusId !== '') {
            $log = WhatsAppMessageLog::where('provider_message_id', $statusId)->first();
            if ($log) {
                $rank = ['queued' => 0, 'skipped' => 0, 'sent' => 1, 'delivered' => 2, 'read' => 3];
                $currentRank = $rank[$log->status] ?? 0;

                if ($statusVal === 'failed') {
                    $errTitle = trim((string) data_get($st, 'errors.0.title', ''));
                    $errMsg = trim((string) data_get($st, 'errors.0.message', ''));
                    $summary = trim($errTitle.($errMsg !== '' && $errMsg !== $errTitle ? ": {$errMsg}" : ''));
                    $log->update([
                        'status' => 'failed',
                        'error_message' => $summary !== '' ? mb_substr($summary, 0, 500) : 'WhatsApp delivery failed.',
                    ]);
                } elseif (isset($rank[$statusVal]) && $rank[$statusVal] >= $currentRank) {
                    $log->update(['status' => $statusVal]);
                }

                if ($log->order_id) {
                    WhatsAppWebhookEvent::where('event_hash', $eventHash)->update(['order_id' => $log->order_id]);
                }
            }
        }

        return 'processed';
    }

    private function processInboundMessage(array $msg, array $fullPayload): string
    {
        $messageId = trim((string) ($msg['id'] ?? ''));
        $senderPhone = WhatsAppCloudService::normalizePhone((string) ($msg['from'] ?? ''));
        $msgType = (string) ($msg['type'] ?? 'unknown');
        $buttonId = trim((string) data_get($msg, 'interactive.button_reply.id', ''));
        $eventHash = hash('sha256', ($messageId !== '' ? $messageId : json_encode($msg)).'|'.$senderPhone);

        $existing = DB::transaction(function () use ($messageId, $eventHash, $senderPhone, $msgType, $buttonId, $fullPayload): ?WhatsAppWebhookEvent {
            $dup = WhatsAppWebhookEvent::query()
                ->when($messageId !== '', fn ($q) => $q->where('message_id', $messageId))
                ->orWhere('event_hash', $eventHash)
                ->lockForUpdate()
                ->first();

            if ($dup) {
                return $dup;
            }

            WhatsAppWebhookEvent::create([
                'message_id' => $messageId !== '' ? $messageId : null,
                'event_hash' => $eventHash,
                'sender_phone' => $senderPhone !== '' ? $senderPhone : null,
                'event_type' => $msgType,
                'action_payload' => $buttonId !== '' ? $buttonId : null,
                'processing_status' => 'processing',
                'payload' => $fullPayload,
            ]);

            return null;
        });

        if ($existing !== null) {
            return 'duplicate';
        }

        $eventRecord = WhatsAppWebhookEvent::where('event_hash', $eventHash)->first();

        // Only interactive button replies bound to `order:{id}:{action}` mutate order status
        if ($msgType !== 'interactive' || ! preg_match('/^order:(\d+):(accept|decline|packed|dispatched|reached_nearest_hub|out_for_delivery|delivered|menu:more)$/', $buttonId, $matches)) {
            $eventRecord?->update([
                'processing_status' => 'ignored',
                'error_message' => 'Non-order interactive payload.',
                'processed_at' => now(),
            ]);

            return 'ignored';
        }

        $orderId = (int) $matches[1];
        $action = $matches[2];
        $order = Order::with('items')->find($orderId);

        if (! $this->whatsapp->isAuthorizedAdminPhone($senderPhone)) {
            $this->whatsapp->logMessage($orderId, 'inbound', 'admin', $senderPhone, $msgType, $buttonId, $messageId ?: null, 'rejected', 'Unauthorized sender WhatsApp number.');
            $eventRecord?->update([
                'order_id' => $order?->id,
                'processing_status' => 'rejected',
                'error_message' => 'Unauthorized sender WhatsApp number.',
                'processed_at' => now(),
            ]);

            return 'rejected';
        }

        if (! $order) {
            $eventRecord?->update([
                'processing_status' => 'rejected',
                'error_message' => 'Order not found.',
                'processed_at' => now(),
            ]);

            return 'rejected';
        }

        $this->whatsapp->logMessage($order->id, 'inbound', 'admin', $senderPhone, $msgType, $buttonId, $messageId ?: null, 'received', null);

        if ($action === 'menu:more') {
            $this->whatsapp->sendAdminStatusMenu2($order, $senderPhone);
            $eventRecord?->update([
                'order_id' => $order->id,
                'processing_status' => 'processed',
                'processed_at' => now(),
            ]);

            return 'processed';
        }

        try {
            $updated = $this->lifecycle->transitionStatus(
                $order,
                $action,
                'whatsapp_admin',
                'WhatsApp Admin ('.$senderPhone.')',
                null,
                null,
            );

            $eventRecord?->update([
                'order_id' => $updated->id,
                'processing_status' => 'processed',
                'processed_at' => now(),
            ]);

            if ($action === 'decline') {
                $refundNote = $updated->payment_status === 'paid'
                    ? ' Prepaid payment has been flagged for refund processing.'
                    : '';
                $this->whatsapp->sendAdminActionNotice(
                    $updated,
                    "Order *{$updated->order_number}* marked *Declined*.{$refundNote}",
                    $senderPhone,
                );
            }

            return 'processed';
        } catch (ValidationException $e) {
            $msgText = collect($e->errors())->flatten()->first() ?? 'Invalid status transition.';
            $eventRecord?->update([
                'order_id' => $order->id,
                'processing_status' => 'rejected',
                'error_message' => mb_substr((string) $msgText, 0, 500),
                'processed_at' => now(),
            ]);
            $this->whatsapp->sendAdminActionNotice(
                $order,
                "Action not applied to *{$order->order_number}*: {$msgText}",
                $senderPhone,
            );

            return 'rejected';
        }
    }
}
