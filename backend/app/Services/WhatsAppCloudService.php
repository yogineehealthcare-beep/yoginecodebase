<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\Order;
use App\Models\OrderCancellationRequest;
use App\Models\SiteSetting;
use App\Models\WhatsAppMessageLog;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class WhatsAppCloudService
{
    public static function normalizePhone(?string $raw): string
    {
        $digits = preg_replace('/\D+/', '', (string) $raw) ?? '';
        if ($digits === '') {
            return '';
        }
        // Convert standard 10-digit Indian mobile number cleanly to E.164 digits without '+'
        if (strlen($digits) === 10 && preg_match('/^[6-9]\d{9}$/', $digits) === 1) {
            return '91'.$digits;
        }
        if (str_starts_with($digits, '0') && strlen($digits) === 11) {
            return '91'.substr($digits, 1);
        }

        return (strlen($digits) >= 10 && strlen($digits) <= 15) ? $digits : '';
    }

    public function runtimeConfig(): array
    {
        $settings = SiteSetting::first();
        $dbCfg = is_array($settings?->whatsapp_config) ? $settings->whatsapp_config : [];

        $envEnabled = (bool) config('services.whatsapp.enabled', false);
        $enabled = array_key_exists('enabled', $dbCfg) ? (bool) $dbCfg['enabled'] : $envEnabled;

        $adminPhoneRaw = trim((string) ($dbCfg['adminPhone'] ?? '')) ?: (string) config('services.whatsapp.admin_phone', '');
        $additionalAdmins = is_array($dbCfg['additionalAdminPhones'] ?? null) ? $dbCfg['additionalAdminPhones'] : [];
        $authorizedPhones = array_values(array_unique(array_filter(array_map(
            fn ($p) => self::normalizePhone((string) $p),
            array_merge([$adminPhoneRaw], $additionalAdmins),
        ))));

        return [
            'enabled' => $enabled,
            'accessToken' => trim((string) config('services.whatsapp.access_token', '')),
            'phoneNumberId' => trim((string) config('services.whatsapp.phone_number_id', '')),
            'businessAccountId' => trim((string) config('services.whatsapp.business_account_id', '')),
            'apiVersion' => trim((string) config('services.whatsapp.api_version', 'v21.0')) ?: 'v21.0',
            'verifyToken' => trim((string) config('services.whatsapp.verify_token', '')),
            'appSecret' => trim((string) config('services.whatsapp.app_secret', '')),
            'adminPhone' => self::normalizePhone($adminPhoneRaw),
            'authorizedAdminPhones' => $authorizedPhones,
            'templateLanguage' => trim((string) ($dbCfg['templateLanguage'] ?? '')) ?: (string) config('services.whatsapp.template_language', 'en'),
            'adminOrderTemplate' => trim((string) ($dbCfg['adminOrderTemplate'] ?? '')) ?: (string) config('services.whatsapp.admin_order_template', ''),
            'customerStatusTemplate' => trim((string) ($dbCfg['customerStatusTemplate'] ?? '')) ?: (string) config('services.whatsapp.customer_status_template', ''),
            'customerOrderTemplate' => trim((string) ($dbCfg['customerOrderTemplate'] ?? '')) ?: (string) config('services.whatsapp.customer_order_template', ''),
            'welcomeTemplate' => trim((string) ($dbCfg['welcomeTemplate'] ?? '')) ?: (string) config('services.whatsapp.welcome_template', ''),
            'sendCustomerUpdates' => array_key_exists('sendCustomerUpdates', $dbCfg) ? (bool) $dbCfg['sendCustomerUpdates'] : true,
        ];
    }

    public function isApiReady(array $cfg): bool
    {
        return $cfg['enabled']
            && $cfg['accessToken'] !== ''
            && $cfg['phoneNumberId'] !== '';
    }

    public function verifyWebhookChallenge(?string $mode, ?string $token): bool
    {
        $expected = trim((string) config('services.whatsapp.verify_token', ''));

        return $mode === 'subscribe' && $expected !== '' && $token !== null && hash_equals($expected, $token);
    }

    public function verifyWebhookSignature(string $rawBody, string $signatureHeader): bool
    {
        $secret = trim((string) config('services.whatsapp.app_secret', ''));
        if ($secret === '' || $signatureHeader === '' || $rawBody === '') {
            return false;
        }

        $expected = 'sha256='.hash_hmac('sha256', $rawBody, $secret);

        return hash_equals($expected, trim($signatureHeader));
    }

    public function isAuthorizedAdminPhone(?string $senderPhone): bool
    {
        $normalized = self::normalizePhone($senderPhone);
        if ($normalized === '') {
            return false;
        }
        $cfg = $this->runtimeConfig();

        return in_array($normalized, $cfg['authorizedAdminPhones'], true);
    }

    public function formatPaiseAsInr(int $paise): string
    {
        $rupees = $paise / 100;

        return '₹'.($paise % 100 === 0 ? number_format($rupees, 0) : number_format($rupees, 2));
    }

    public function sendAdminNewOrderNotification(Order $order): bool
    {
        $cfg = $this->runtimeConfig();
        $adminPhone = $cfg['adminPhone'];
        if ($adminPhone === '') {
            $this->logMessage($order->id, 'outbound', 'admin', '', 'interactive', 'new_order_alert', null, 'skipped', 'Admin WhatsApp number not configured.');

            return false;
        }

        $order->loadMissing('items');
        $addr = is_array($order->shipping_address) ? $order->shipping_address : [];
        $customerName = trim((string) ($addr['name'] ?? 'Customer'));
        $mobile = trim((string) ($addr['phone'] ?? ''));
        $paymentType = $order->payment_method === 'razorpay' ? 'RAZORPAY PAID' : 'COD';
        $paymentStatus = $order->payment_status === 'paid'
            ? 'Paid'
            : ($order->payment_method === 'cod' ? 'COD / Payment Due' : ucfirst($order->payment_status));

        $itemLines = $order->items->map(function ($item) {
            $variant = trim((string) ($item->variant_name ?? ''));
            $label = $variant !== '' ? "{$item->product_name} ({$variant})" : $item->product_name;

            return "• {$label} × {$item->quantity}";
        })->implode("\n");
        $totalQty = $order->items->sum('quantity');

        $shippingAddr = collect([
            $addr['houseNumber'] ?? null,
            $addr['street'] ?? null,
            $addr['area'] ?? null,
            $addr['landmark'] ?? null,
            $addr['city'] ?? null,
            $addr['state'] ?? null,
        ])->filter(fn ($v) => trim((string) $v) !== '')->implode(', ');
        $pin = trim((string) ($addr['pinCode'] ?? ''));
        $estimate = $order->estimated_delivery ?: 'As per DTDC destination schedule';
        $tariffLabel = $order->shipping_tariff_label ? " ({$order->shipping_tariff_label})" : '';

        $bodyText = implode("\n", [
            "*Yoginee Healthcare – New Order*",
            "Order ID: *{$order->order_number}*",
            "Customer: {$customerName}",
            "Mobile: {$mobile}",
            "Payment Type: {$paymentType}",
            "Payment Status: {$paymentStatus}",
            "Items (Qty {$totalQty}):",
            $itemLines,
            "Delivery Charges{$tariffLabel}: {$this->formatPaiseAsInr((int) $order->shipping_paise)}",
            "Order Total: *{$this->formatPaiseAsInr((int) $order->total_paise)}*",
            "Address: {$shippingAddr}",
            "PIN Code: {$pin}",
            "Est. Delivery: {$estimate} (estimated)",
        ]);

        // Interactive quick replies support max 3 buttons, max 20 chars each
        $payload = [
            'messaging_product' => 'whatsapp',
            'to' => $adminPhone,
            'type' => 'interactive',
            'interactive' => [
                'type' => 'button',
                'body' => ['text' => mb_substr($bodyText, 0, 1024)],
                'footer' => ['text' => 'Tap Accept or Decline below'],
                'action' => [
                    'buttons' => [
                        [
                            'type' => 'reply',
                            'reply' => ['id' => "order:{$order->id}:accept", 'title' => 'ACCEPT ORDER'],
                        ],
                        [
                            'type' => 'reply',
                            'reply' => ['id' => "order:{$order->id}:decline", 'title' => 'DECLINE ORDER'],
                        ],
                    ],
                ],
            ],
        ];

        $sent = $this->dispatch($cfg, $order->id, 'admin', $adminPhone, 'interactive', 'new_order_alert', $payload);

        // If Meta rejects interactive session message outside 24h window & utility template is configured, fallback cleanly
        if (! $sent && $cfg['adminOrderTemplate'] !== '') {
            $tplPayload = [
                'messaging_product' => 'whatsapp',
                'to' => $adminPhone,
                'type' => 'template',
                'template' => [
                    'name' => $cfg['adminOrderTemplate'],
                    'language' => ['code' => $cfg['templateLanguage']],
                    'components' => [[
                        'type' => 'body',
                        'parameters' => [
                            ['type' => 'text', 'text' => $order->order_number],
                            ['type' => 'text', 'text' => $customerName],
                            ['type' => 'text', 'text' => "{$paymentType} · {$this->formatPaiseAsInr((int) $order->total_paise)}"],
                            ['type' => 'text', 'text' => "{$pin} ({$estimate})"],
                        ],
                    ]],
                ],
            ];
            $sent = $this->dispatch($cfg, $order->id, 'admin', $adminPhone, 'template', $cfg['adminOrderTemplate'], $tplPayload);
        }

        return $sent;
    }

    public function sendAdminStatusMenu1(Order $order, ?string $toPhone = null): bool
    {
        $cfg = $this->runtimeConfig();
        $target = self::normalizePhone($toPhone ?: $cfg['adminPhone']);
        if ($target === '') {
            return false;
        }

        $payload = [
            'messaging_product' => 'whatsapp',
            'to' => $target,
            'type' => 'interactive',
            'interactive' => [
                'type' => 'button',
                'body' => [
                    'text' => "Order *{$order->order_number}* — Current status: *{$order->fulfillment_status}*.\nSelect next shipment update (Menu 1/2):",
                ],
                'action' => [
                    'buttons' => [
                        ['type' => 'reply', 'reply' => ['id' => "order:{$order->id}:packed", 'title' => 'Packed']],
                        ['type' => 'reply', 'reply' => ['id' => "order:{$order->id}:dispatched", 'title' => 'Dispatched']],
                        ['type' => 'reply', 'reply' => ['id' => "order:{$order->id}:menu:more", 'title' => 'More Statuses']],
                    ],
                ],
            ],
        ];

        return $this->dispatch($cfg, $order->id, 'admin', $target, 'interactive', 'status_menu_1', $payload);
    }

    public function sendAdminStatusMenu2(Order $order, ?string $toPhone = null): bool
    {
        $cfg = $this->runtimeConfig();
        $target = self::normalizePhone($toPhone ?: $cfg['adminPhone']);
        if ($target === '') {
            return false;
        }

        $payload = [
            'messaging_product' => 'whatsapp',
            'to' => $target,
            'type' => 'interactive',
            'interactive' => [
                'type' => 'button',
                'body' => [
                    'text' => "Order *{$order->order_number}* — Current status: *{$order->fulfillment_status}*.\nSelect delivery milestone (Menu 2/2):",
                ],
                'action' => [
                    'buttons' => [
                        ['type' => 'reply', 'reply' => ['id' => "order:{$order->id}:reached_nearest_hub", 'title' => 'Reached Nearest Hub']],
                        ['type' => 'reply', 'reply' => ['id' => "order:{$order->id}:out_for_delivery", 'title' => 'Out for Delivery']],
                        ['type' => 'reply', 'reply' => ['id' => "order:{$order->id}:delivered", 'title' => 'Delivered']],
                    ],
                ],
            ],
        ];

        return $this->dispatch($cfg, $order->id, 'admin', $target, 'interactive', 'status_menu_2', $payload);
    }

    public function sendAdminActionNotice(Order $order, string $text, ?string $toPhone = null): bool
    {
        $cfg = $this->runtimeConfig();
        $target = self::normalizePhone($toPhone ?: $cfg['adminPhone']);
        if ($target === '') {
            return false;
        }

        $payload = [
            'messaging_product' => 'whatsapp',
            'to' => $target,
            'type' => 'text',
            'text' => ['preview_url' => false, 'body' => $text],
        ];

        return $this->dispatch($cfg, $order->id, 'admin', $target, 'text', 'admin_feedback', $payload);
    }

    public function sendAdminCancellationRequestAlert(Order $order, OrderCancellationRequest $req, ?string $toPhone = null): bool
    {
        $cfg = $this->runtimeConfig();
        $target = self::normalizePhone($toPhone ?: $cfg['adminPhone']);
        if ($target === '') {
            return false;
        }

        $addr = is_array($order->shipping_address) ? $order->shipping_address : [];
        $customerName = (string) ($addr['fullName'] ?? ($order->customer?->name ?? 'Customer'));
        $body = "*Yoginee Healthcare – Cancellation Requested*\n"
            ."Order ID: *{$order->order_number}*\n"
            ."Customer: {$customerName}\n"
            ."Reason: {$req->reason}\n"
            ."Please review and Approve or Reject in the Admin Orders Dashboard.";

        $payload = [
            'messaging_product' => 'whatsapp',
            'to' => $target,
            'type' => 'text',
            'text' => ['preview_url' => false, 'body' => $body],
        ];

        return $this->dispatch($cfg, $order->id, 'admin', $target, 'text', 'cancellation_requested', $payload);
    }

    /**
     * Send an approved Meta template welcome message after new customer registration
     * only when a welcome template is configured (policy-compliant outside 24h window).
     */
    public function sendCustomerWelcomeNotification(Customer $customer): bool
    {
        $cfg = $this->runtimeConfig();
        if (! $this->isApiReady($cfg) || ! $cfg['sendCustomerUpdates'] || $cfg['welcomeTemplate'] === '') {
            return false;
        }

        $phone = self::normalizePhone($customer->phone);
        if ($phone === '') {
            return false;
        }

        $alreadySent = WhatsAppMessageLog::query()
            ->where('recipient_role', 'customer')
            ->where('recipient_phone', $phone)
            ->where('template_or_action', 'customer_welcome')
            ->whereIn('status', ['sent', 'delivered', 'read'])
            ->exists();

        if ($alreadySent) {
            return false;
        }

        $firstName = trim(explode(' ', trim((string) $customer->name))[0] ?? '') ?: 'Customer';
        $payload = [
            'messaging_product' => 'whatsapp',
            'to' => $phone,
            'type' => 'template',
            'template' => [
                'name' => $cfg['welcomeTemplate'],
                'language' => ['code' => $cfg['templateLanguage']],
                'components' => [[
                    'type' => 'body',
                    'parameters' => [
                        ['type' => 'text', 'text' => $firstName],
                    ],
                ]],
            ],
        ];

        return $this->dispatch($cfg, null, 'customer', $phone, 'template', 'customer_welcome', $payload);
    }

    /**
     * Send a policy-compliant order/payment confirmation template upon COD placement or
     * verified Razorpay capture (idempotent per order).
     */
    public function sendCustomerOrderConfirmation(Order $order): bool
    {
        if (! $order->whatsapp_opt_in) {
            return false;
        }

        $cfg = $this->runtimeConfig();
        $templateName = $cfg['customerOrderTemplate'] ?: $cfg['customerStatusTemplate'];
        if (! $this->isApiReady($cfg) || ! $cfg['sendCustomerUpdates'] || $templateName === '') {
            return false;
        }

        $customerPhone = self::normalizePhone($order->whatsapp_phone ?: ($order->shipping_address['phone'] ?? ''));
        if ($customerPhone === '') {
            return false;
        }

        $alreadySent = WhatsAppMessageLog::query()
            ->where('order_id', $order->id)
            ->where('recipient_role', 'customer')
            ->where('template_or_action', 'customer_order_confirmed')
            ->whereIn('status', ['sent', 'delivered', 'read'])
            ->exists();

        if ($alreadySent) {
            return false;
        }

        $summary = $order->payment_method === 'razorpay'
            ? "Paid ({$this->formatPaiseAsInr((int) $order->total_paise)})"
            : "COD ({$this->formatPaiseAsInr((int) $order->total_paise)})";
        $estimate = $order->estimated_delivery ?: 'standard courier schedule';

        $tplPayload = [
            'messaging_product' => 'whatsapp',
            'to' => $customerPhone,
            'type' => 'template',
            'template' => [
                'name' => $templateName,
                'language' => ['code' => $cfg['templateLanguage']],
                'components' => [[
                    'type' => 'body',
                    'parameters' => [
                        ['type' => 'text', 'text' => $order->order_number],
                        ['type' => 'text', 'text' => $summary],
                        ['type' => 'text', 'text' => $estimate],
                    ],
                ]],
            ],
        ];

        return $this->dispatch($cfg, $order->id, 'customer', $customerPhone, 'template', 'customer_order_confirmed', $tplPayload);
    }

    public function sendCustomerStatusUpdate(Order $order, string $status): bool
    {
        if (! $order->whatsapp_opt_in) {
            return false;
        }

        $customerPhone = self::normalizePhone($order->whatsapp_phone ?: ($order->shipping_address['phone'] ?? ''));
        if ($customerPhone === '') {
            return false;
        }

        $cfg = $this->runtimeConfig();
        if (! $cfg['sendCustomerUpdates']) {
            return false;
        }

        $estimate = $order->estimated_delivery ?: 'standard courier schedule';
        $message = match ($status) {
            'accepted' => "Your Yoginee Healthcare order {$order->order_number} has been accepted. Your estimated delivery is {$estimate}. Thank you for shopping with us.",
            'packed' => "Update for your Yoginee Healthcare order {$order->order_number}: Your order has been packed and is getting ready for dispatch. Estimated delivery: {$estimate}.",
            'dispatched' => "Update for your Yoginee Healthcare order {$order->order_number}: Your order has been dispatched via DTDC. Estimated delivery: {$estimate}.",
            'reached_nearest_hub' => "Update for your Yoginee Healthcare order {$order->order_number}: Your parcel has reached the nearest delivery hub. Estimated delivery remains {$estimate}.",
            'out_for_delivery' => "Update for your Yoginee Healthcare order {$order->order_number}: Your order is out for delivery today. Estimated delivery: {$estimate}.",
            'delivered' => "Your Yoginee Healthcare order {$order->order_number} has been delivered. Thank you for choosing Yoginee Healthcare!",
            'declined' => $order->payment_status === 'paid' || $order->refund_status === 'requested'
                ? "Your Yoginee Healthcare order {$order->order_number} could not be fulfilled and was declined".($order->decline_reason ? " ({$order->decline_reason})" : '').'. Because this order was prepaid, we have flagged your payment for refund processing (not yet completed). Our team will update you once the refund is processed.'
                : "Your Yoginee Healthcare order {$order->order_number} was declined".($order->decline_reason ? " ({$order->decline_reason})" : '').'. Please contact us if you need assistance.',
            'cancelled' => $order->payment_status === 'paid' || $order->refund_status === 'requested'
                ? "Your cancellation request for Yoginee Healthcare order {$order->order_number} has been approved. Because this order was prepaid, your refund has been queued for processing."
                : "Your cancellation request for Yoginee Healthcare order {$order->order_number} has been approved and the order is now cancelled.",
            default => null,
        };

        if ($message === null) {
            return false;
        }

        // Business-initiated utility template required when no customer-service session window is open.
        if ($cfg['customerStatusTemplate'] !== '') {
            $tplPayload = [
                'messaging_product' => 'whatsapp',
                'to' => $customerPhone,
                'type' => 'template',
                'template' => [
                    'name' => $cfg['customerStatusTemplate'],
                    'language' => ['code' => $cfg['templateLanguage']],
                    'components' => [[
                        'type' => 'body',
                        'parameters' => [
                            ['type' => 'text', 'text' => $order->order_number],
                            ['type' => 'text', 'text' => $status],
                            ['type' => 'text', 'text' => $estimate],
                        ],
                    ]],
                ],
            ];

            return $this->dispatch($cfg, $order->id, 'customer', $customerPhone, 'template', "customer_{$status}", $tplPayload);
        }

        $textPayload = [
            'messaging_product' => 'whatsapp',
            'to' => $customerPhone,
            'type' => 'text',
            'text' => ['preview_url' => false, 'body' => $message],
        ];

        return $this->dispatch($cfg, $order->id, 'customer', $customerPhone, 'text', "customer_{$status}", $textPayload);
    }

    private function dispatch(
        array $cfg,
        ?int $orderId,
        string $role,
        string $phone,
        string $type,
        string $actionName,
        array $payload,
    ): bool {
        if (! $this->isApiReady($cfg)) {
            $this->logMessage($orderId, 'outbound', $role, $phone, $type, $actionName, null, 'skipped', 'WhatsApp Cloud API credentials or toggle not active.');

            return false;
        }

        $endpoint = "https://graph.facebook.com/{$cfg['apiVersion']}/{$cfg['phoneNumberId']}/messages";

        try {
            $response = Http::withToken($cfg['accessToken'])
                ->acceptJson()
                ->timeout(10)
                ->post($endpoint, $payload);

            if ($response->successful()) {
                $msgId = (string) ($response->json('messages.0.id') ?? '');
                $this->logMessage($orderId, 'outbound', $role, $phone, $type, $actionName, $msgId ?: null, 'sent', null);

                return true;
            }

            $errMsg = mb_substr((string) ($response->json('error.message') ?? $response->body()), 0, 480);
            Log::warning('WhatsApp Cloud API delivery failed.', [
                'order_id' => $orderId,
                'role' => $role,
                'action' => $actionName,
                'status' => $response->status(),
                'error' => $errMsg,
            ]);
            $this->logMessage($orderId, 'outbound', $role, $phone, $type, $actionName, null, 'failed', $errMsg);

            return false;
        } catch (\Throwable $e) {
            Log::warning('WhatsApp Cloud API exception.', [
                'order_id' => $orderId,
                'role' => $role,
                'action' => $actionName,
                'error' => $e->getMessage(),
            ]);
            $this->logMessage($orderId, 'outbound', $role, $phone, $type, $actionName, null, 'failed', mb_substr($e->getMessage(), 0, 480));

            return false;
        }
    }

    public function logMessage(
        ?int $orderId,
        string $direction,
        string $role,
        string $phone,
        string $type,
        string $action,
        ?string $providerMessageId,
        string $status,
        ?string $errorMessage,
    ): void {
        try {
            WhatsAppMessageLog::create([
                'order_id' => $orderId,
                'direction' => $direction,
                'recipient_role' => $role,
                'recipient_phone' => $phone ? mb_substr($phone, 0, 32) : null,
                'message_type' => $type,
                'template_or_action' => $action,
                'provider_message_id' => $providerMessageId,
                'status' => $status,
                'error_message' => $errorMessage ? mb_substr($errorMessage, 0, 500) : null,
            ]);
        } catch (\Throwable) {
            // Never break order flow on diagnostic log persistence failure
        }
    }
}
