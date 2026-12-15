/**
 * Centralized Order Status & Transition Rules
 * Synchronized across Storefront timeline, Admin Dashboard, and WhatsApp Cloud API.
 */

import type { FulfillmentStatus, Order, PaymentStatus, RefundStatus } from '../types';

export const FULFILLMENT_FLOW: FulfillmentStatus[] = [
  'placed',
  'accepted',
  'packed',
  'dispatched',
  'reached_nearest_hub',
  'out_for_delivery',
  'delivered',
];

export function normalizeFulfillmentStatus(status: FulfillmentStatus | string): FulfillmentStatus {
  const s = String(status).toLowerCase().trim();
  if (s === 'confirmed') return 'accepted';
  if (s === 'shipped') return 'dispatched';
  return s as FulfillmentStatus;
}

export const FULFILLMENT_LABELS: Record<FulfillmentStatus, string> = {
  placed: 'Order Placed',
  accepted: 'Accepted',
  confirmed: 'Accepted',
  packed: 'Packed',
  dispatched: 'Dispatched',
  shipped: 'Dispatched',
  reached_nearest_hub: 'Reached Nearest Hub',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  declined: 'Declined',
  cancelled: 'Cancelled',
  return_requested: 'Return Requested',
  returned: 'Returned',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  failed: 'Failed',
  refunded: 'Refunded',
};

export function getOrderPaymentLabel(order: Pick<Order, 'paymentMethod' | 'paymentStatus'>): string {
  if (order.paymentMethod === 'cod' && order.paymentStatus === 'pending') {
    return 'COD / Payment Due';
  }
  if (order.paymentMethod === 'razorpay' && order.paymentStatus === 'paid') {
    return 'Verified Paid';
  }
  return PAYMENT_STATUS_LABELS[order.paymentStatus] ?? String(order.paymentStatus);
}

export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  none: 'No Refund',
  requested: 'Refund Requested',
  processing: 'Refund Processing',
  refunded: 'Refunded',
};

/** Valid next fulfillment statuses from a given status */
export const ALLOWED_STATUS_TRANSITIONS: Record<FulfillmentStatus, FulfillmentStatus[]> = {
  placed: ['accepted', 'declined', 'cancelled'],
  accepted: ['packed', 'declined', 'cancelled'],
  confirmed: ['packed', 'declined', 'cancelled'],
  packed: ['dispatched', 'cancelled'],
  dispatched: ['reached_nearest_hub', 'out_for_delivery', 'delivered'],
  shipped: ['reached_nearest_hub', 'out_for_delivery', 'delivered'],
  reached_nearest_hub: ['out_for_delivery', 'delivered'],
  out_for_delivery: ['delivered'],
  delivered: ['return_requested'],
  return_requested: ['returned'],
  declined: [],
  cancelled: [],
  returned: [],
};

export function canTransitionOrderStatus(
  from: FulfillmentStatus,
  to: FulfillmentStatus,
): boolean {
  const normFrom = normalizeFulfillmentStatus(from);
  const normTo = normalizeFulfillmentStatus(to);
  if (normFrom === normTo) return false;
  return ALLOWED_STATUS_TRANSITIONS[normFrom]?.includes(normTo) ?? false;
}

export function canCustomerCancelOrder(status: FulfillmentStatus): boolean {
  const norm = normalizeFulfillmentStatus(status);
  return norm === 'placed' || norm === 'accepted' || norm === 'packed';
}

export function canCustomerRequestReturn(status: FulfillmentStatus): boolean {
  return normalizeFulfillmentStatus(status) === 'delivered';
}
