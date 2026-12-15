import type { IRazorpayCreateOrderResponse } from '@/services/contracts';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
const SCRIPT_LOAD_TIMEOUT_MS = 15000;

export interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailureDetails {
  code?: string;
  description?: string;
  reason?: string;
  source?: string;
  step?: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
}

interface RazorpayCheckoutInstance {
  open: () => void;
  on: (event: 'payment.failed', handler: (payload: { error?: Record<string, unknown> }) => void) => void;
}

interface RazorpayCheckoutConstructor {
  new (options: Record<string, unknown>): RazorpayCheckoutInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayCheckoutConstructor;
  }
}

let scriptPromise: Promise<RazorpayCheckoutConstructor> | null = null;

export function loadRazorpayCheckoutScript(): Promise<RazorpayCheckoutConstructor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout can only run in a browser environment.'));
  }

  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise<RazorpayCheckoutConstructor>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`,
    );

    const timer = window.setTimeout(() => {
      scriptPromise = null;
      reject(new Error('Timed out loading Razorpay Checkout. Please check your connection and retry.'));
    }, SCRIPT_LOAD_TIMEOUT_MS);

    const handleLoaded = () => {
      window.clearTimeout(timer);
      if (window.Razorpay) {
        resolve(window.Razorpay);
      } else {
        scriptPromise = null;
        reject(new Error('Razorpay Checkout SDK failed to initialize.'));
      }
    };

    const handleError = () => {
      window.clearTimeout(timer);
      scriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout. Please retry or use Cash on Delivery.'));
    };

    if (existingScript) {
      existingScript.addEventListener('load', handleLoaded, { once: true });
      existingScript.addEventListener('error', handleError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = handleLoaded;
    script.onerror = handleError;
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export type RazorpayModalOutcome =
  | { outcome: 'captured'; response: RazorpaySuccessResponse }
  | { outcome: 'failed'; error: RazorpayFailureDetails }
  | { outcome: 'dismissed' };

export interface OpenRazorpayCheckoutParams {
  orderConfig: IRazorpayCreateOrderResponse;
  customerFallback?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  onPaymentFailed?: (details: RazorpayFailureDetails) => void;
}

export async function openRazorpayCheckout({
  orderConfig,
  customerFallback,
  onPaymentFailed,
}: OpenRazorpayCheckoutParams): Promise<RazorpayModalOutcome> {
  const RazorpayCtor = await loadRazorpayCheckoutScript();

  const prefillName = orderConfig.prefill?.name || customerFallback?.name || '';
  const prefillEmail = orderConfig.prefill?.email || customerFallback?.email || '';
  const prefillContact = (orderConfig.prefill?.contact || customerFallback?.contact || '').trim();

  return new Promise<RazorpayModalOutcome>((resolve) => {
    let settled = false;
    let lastFailure: RazorpayFailureDetails | null = null;

    const finish = (result: RazorpayModalOutcome) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const instance = new RazorpayCtor({
      key: orderConfig.keyId,
      amount: orderConfig.amountPaise,
      currency: orderConfig.currency,
      name: 'Yoginee Healthcare',
      description: `Order ${orderConfig.orderNumber}`,
      order_id: orderConfig.razorpayOrderId,
      prefill: {
        ...(prefillName ? { name: prefillName } : {}),
        ...(prefillEmail ? { email: prefillEmail } : {}),
        ...(prefillContact ? { contact: prefillContact } : {}),
      },
      notes: {
        order_number: orderConfig.orderNumber,
      },
      theme: {
        color: '#2E5A36',
      },
      handler: (response: RazorpaySuccessResponse) => {
        finish({
          outcome: 'captured',
          response: {
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          },
        });
      },
      modal: {
        ondismiss: () => {
          if (lastFailure) {
            finish({ outcome: 'failed', error: lastFailure });
            return;
          }
          finish({ outcome: 'dismissed' });
        },
      },
    });

    instance.on('payment.failed', (payload) => {
      const err = payload?.error ?? {};
      const metadata = (err.metadata as Record<string, unknown> | undefined) ?? {};
      const details: RazorpayFailureDetails = {
        code: typeof err.code === 'string' ? err.code : undefined,
        description: typeof err.description === 'string' ? err.description : 'Payment failed at Razorpay.',
        reason: typeof err.reason === 'string' ? err.reason : undefined,
        source: typeof err.source === 'string' ? err.source : undefined,
        step: typeof err.step === 'string' ? err.step : undefined,
        razorpay_order_id:
          typeof metadata.order_id === 'string' ? metadata.order_id : orderConfig.razorpayOrderId,
        razorpay_payment_id: typeof metadata.payment_id === 'string' ? metadata.payment_id : undefined,
      };
      lastFailure = details;
      onPaymentFailed?.(details);
    });

    instance.open();
  });
}
