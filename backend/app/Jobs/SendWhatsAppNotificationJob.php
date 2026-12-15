<?php

namespace App\Jobs;

use App\Models\Customer;
use App\Models\Order;
use App\Services\WhatsAppCloudService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class SendWhatsAppNotificationJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [5, 15, 45];

    public function __construct(
        public readonly string $kind,
        public readonly ?int $orderId = null,
        public readonly ?int $customerId = null,
    ) {}

    public function handle(WhatsAppCloudService $whatsapp): void
    {
        if ($this->kind === 'welcome' && $this->customerId) {
            $customer = Customer::find($this->customerId);
            if ($customer) {
                $whatsapp->sendCustomerWelcomeNotification($customer);
            }

            return;
        }

        if ($this->kind === 'order_confirmed' && $this->orderId) {
            $order = Order::with('items')->find($this->orderId);
            if ($order) {
                $whatsapp->sendCustomerOrderConfirmation($order);
            }
        }
    }
}
