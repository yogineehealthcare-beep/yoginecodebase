import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { ProductVisual } from '../../components/product';
import {
  Badge, Button, EmptyState, Select, Skeleton, StatusBadge, Textarea,
} from '../../components/ui';
import { getAdminOrderService } from '../../services';
import type { FulfillmentStatus, RefundStatus } from '../../types';
import {
  ALLOWED_STATUS_TRANSITIONS, formatDateTime, formatPrice, FULFILLMENT_LABELS,
  getOrderPaymentLabel, normalizeFulfillmentStatus, PAYMENT_STATUS_LABELS, REFUND_STATUS_LABELS,
} from '../../utils';

export const AdminOrderDetailPage: React.FC = () => {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();

  const { data: order, isLoading } = useQuery({
    queryKey: ['admin', 'order', id],
    queryFn: () => getAdminOrderService().getById(id),
    enabled: Boolean(id),
  });

  const [nextStatus, setNextStatus] = useState<FulfillmentStatus | ''>('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [cancelResponse, setCancelResponse] = useState('');
  const [reviewingCancel, setReviewingCancel] = useState(false);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'order', id] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
    await queryClient.invalidateQueries({ queryKey: ['order', id] });
    await queryClient.invalidateQueries({ queryKey: ['orders', 'mine'] });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!order) {
    return <EmptyState title="Order not found" />;
  }

  const normalizedStatus = normalizeFulfillmentStatus(order.fulfillmentStatus);
  const allowedNext = ALLOWED_STATUS_TRANSITIONS[normalizedStatus] ?? [];

  const handleQuickStatus = async (target: FulfillmentStatus, customNote?: string) => {
    setSaving(true);
    try {
      await getAdminOrderService().updateStatus(order.id, target, customNote ?? note);
      toast.success(`Order updated to ${FULFILLMENT_LABELS[target]}`);
      setNextStatus('');
      setNote('');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nextStatus) return toast.error('Select a target fulfillment status');
    await handleQuickStatus(nextStatus);
  };

  const markCodPaid = async () => {
    try {
      await getAdminOrderService().updatePaymentStatus(order.id, 'paid');
      toast.success('COD payment marked as Paid');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  };

  const handleRefundChange = async (status: RefundStatus) => {
    await getAdminOrderService().updateRefundStatus(order.id, status);
    toast.success(`Refund status set to ${REFUND_STATUS_LABELS[status]}`);
    await refresh();
  };

  const handleCancelDecision = async (decision: 'approve' | 'reject') => {
    setReviewingCancel(true);
    try {
      if (decision === 'approve') {
        await getAdminOrderService().approveCancellationRequest(order.id, cancelResponse);
        toast.success('Cancellation request approved and order cancelled.');
      } else {
        await getAdminOrderService().rejectCancellationRequest(order.id, cancelResponse);
        toast.success('Cancellation request rejected.');
      }
      setCancelResponse('');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to process cancellation request');
    } finally {
      setReviewingCancel(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <Link
        to="/admin/orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Orders
      </Link>

      <div className="bg-white border border-border rounded-xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary">{order.orderNumber}</h1>
            <StatusBadge status={order.fulfillmentStatus} />
          </div>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Placed {formatDateTime(order.createdAt)} &bull; Total:{' '}
            <strong className="text-primary">{formatPrice(order.totalPaise)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              order.paymentStatus === 'paid'
                ? 'success'
                : order.paymentStatus === 'failed'
                  ? 'error'
                  : order.paymentStatus === 'refunded'
                    ? 'info'
                    : 'warning'
            }
          >
            Payment: {getOrderPaymentLabel(order)}
          </Badge>
          {order.paymentMethod === 'cod' && order.paymentStatus === 'pending' && (
            <Button
              size="sm"
              variant="primary"
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => void markCodPaid()}
            >
              Mark COD Collected (Paid)
            </Button>
          )}
          {order.paymentMethod === 'razorpay' && (
            <span className="inline-flex items-center gap-1 text-xs text-text-secondary bg-gray-100 px-2.5 py-1 rounded-full">
              <Lock className="h-3 w-3" />{' '}
              {order.paymentStatus === 'paid'
                ? `Razorpay verified${order.paymentMode ? ` (${order.paymentMode})` : ''}`
                : `Razorpay (${PAYMENT_STATUS_LABELS[order.paymentStatus]})`}
            </span>
          )}
        </div>
      </div>

      {order.cancellationRequest && (
        <div
          className={`border rounded-xl p-5 space-y-3 ${
            order.cancellationRequest.status === 'requested'
              ? 'bg-amber-50/70 border-amber-200'
              : order.cancellationRequest.status === 'approved'
                ? 'bg-red-50/60 border-red-200'
                : 'bg-gray-50 border-border'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold font-sans text-text-primary">
              Customer Cancellation Request
            </h2>
            <Badge
              variant={
                order.cancellationRequest.status === 'requested'
                  ? 'warning'
                  : order.cancellationRequest.status === 'approved'
                    ? 'error'
                    : 'info'
              }
            >
              {order.cancellationRequest.statusLabel}
            </Badge>
          </div>
          <p className="text-sm text-text-primary">
            <strong>Customer Reason:</strong> {order.cancellationRequest.reason}
          </p>
          <p className="text-xs text-text-secondary">
            Requested on {formatDateTime(order.cancellationRequest.requestedAt)}
          </p>
          {order.cancellationRequest.adminResponse && (
            <p className="text-sm text-text-secondary">
              <strong>Admin Response:</strong> {order.cancellationRequest.adminResponse}
            </p>
          )}
          {order.cancellationRequest.status === 'requested' && (
            <div className="pt-2 border-t border-amber-200/70 space-y-3">
              <Textarea
                label="Admin Decision Note (visible to customer)"
                rows={2}
                placeholder="Optional note explaining approval or rejection..."
                value={cancelResponse}
                onChange={(e) => setCancelResponse(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="danger"
                  loading={reviewingCancel}
                  onClick={() => void handleCancelDecision('approve')}
                >
                  Approve Cancellation
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={reviewingCancel}
                  onClick={() => void handleCancelDecision('reject')}
                >
                  Reject Request
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Manual Status Progression Control (Synchronized with WhatsApp) */}
        <div className="lg:col-span-6 bg-white border border-border rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold font-sans">Update Fulfillment Status</h2>
            {order.lastStatusActorType && (
              <span className="text-[11px] text-text-secondary bg-cream px-2 py-0.5 rounded-full border border-border">
                Last via {order.lastStatusActorType === 'whatsapp_admin' ? 'WhatsApp' : 'Dashboard'}
              </span>
            )}
          </div>
          {order.estimatedDelivery && (
            <p className="text-xs text-text-secondary">
              DTDC Delivery Estimate: <strong className="text-text-primary">{order.estimatedDelivery}</strong>
              {order.shippingTariffLabel ? ` (${order.shippingTariffLabel})` : ''}
            </p>
          )}
          {allowedNext.length === 0 ? (
            <p className="text-sm text-text-secondary">
              This order is in a terminal fulfillment state ({FULFILLMENT_LABELS[normalizedStatus]}).
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {allowedNext.map((st) => (
                  <Button
                    key={st}
                    size="sm"
                    variant={st === 'declined' || st === 'cancelled' ? 'danger' : 'outline'}
                    disabled={saving}
                    onClick={() => void handleQuickStatus(st)}
                  >
                    {st === 'accepted'
                      ? 'Accept Order'
                      : st === 'declined'
                        ? 'Decline Order'
                        : FULFILLMENT_LABELS[st]}
                  </Button>
                ))}
              </div>
              <form onSubmit={handleStatusUpdate} className="space-y-3 pt-2 border-t border-border">
                <Select
                  label="Or choose status with custom note"
                  placeholder="Choose status..."
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as FulfillmentStatus)}
                  options={allowedNext.map((st) => ({
                    value: st,
                    label: FULFILLMENT_LABELS[st],
                  }))}
                />
                <Textarea
                  label="Customer-visible Note (optional)"
                  rows={2}
                  placeholder="e.g. Dispatched via DTDC B2C Smart Express..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button type="submit" fullWidth loading={saving}>
                  Record Status Update
                </Button>
              </form>
            </>
          )}

          {/* Separate Refund Status Control */}
          {(normalizedStatus === 'declined' ||
            normalizedStatus === 'cancelled' ||
            normalizedStatus === 'return_requested' ||
            normalizedStatus === 'returned' ||
            (order.refundStatus && order.refundStatus !== 'none')) && (
            <div className="border-t border-border pt-4 space-y-2">
              <Select
                label="Refund Status (Independent of Fulfillment)"
                value={order.refundStatus ?? 'none'}
                onChange={(e) => void handleRefundChange(e.target.value as RefundStatus)}
                options={[
                  { value: 'none', label: 'No Refund' },
                  { value: 'requested', label: 'Refund Requested' },
                  { value: 'processing', label: 'Refund Processing' },
                  { value: 'refunded', label: 'Refunded' },
                ]}
              />
            </div>
          )}
        </div>

        {/* Customer & Address */}
        <div className="lg:col-span-6 bg-white border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold font-sans">Customer &amp; Delivery Address</h2>
          <div className="text-sm space-y-1">
            <p className="font-semibold">{order.shippingAddress.name}</p>
            <p className="text-text-secondary">Phone: {order.shippingAddress.phone}</p>
            {order.shippingAddress.email && (
              <p className="text-text-secondary">Email: {order.shippingAddress.email}</p>
            )}
            <p className="text-text-secondary pt-1">
              {order.shippingAddress.houseNumber}, {order.shippingAddress.street},{' '}
              {order.shippingAddress.area}
              <br />
              {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
              {order.shippingAddress.pinCode}
            </p>
          </div>
          <div className="border-t border-border pt-3 text-sm space-y-1">
            <div className="flex justify-between text-text-secondary">
              <span>Subtotal</span>
              <span>{formatPrice(order.subtotalPaise)}</span>
            </div>
            {order.couponDiscountPaise > 0 && (
              <div className="flex justify-between text-success">
                <span>Coupon ({order.couponCode})</span>
                <span>-{formatPrice(order.couponDiscountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between text-text-secondary">
              <span>Shipping</span>
              <span>{formatPrice(order.shippingPaise)}</span>
            </div>
            {(order.codChargePaise ?? 0) > 0 && (
              <div className="flex justify-between text-text-secondary">
                <span>COD Fee</span>
                <span>{formatPrice(order.codChargePaise!)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-base pt-2 border-t border-border">
              <span>Order Total</span>
              <span>{formatPrice(order.totalPaise)}</span>
            </div>
          </div>

          {order.paymentMethod === 'razorpay' && (
            <div className="border-t border-border pt-3 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-text-secondary">Gateway Mode</span>
                <span className="font-semibold uppercase">
                  {order.paymentMode ?? 'test'}
                </span>
              </div>
              {order.razorpayOrderId && (
                <div className="flex justify-between gap-2">
                  <span className="text-text-secondary">Razorpay Order ID</span>
                  <span className="font-mono break-all text-right">{order.razorpayOrderId}</span>
                </div>
              )}
              {order.razorpayPaymentId && (
                <div className="flex justify-between gap-2">
                  <span className="text-text-secondary">Razorpay Payment ID</span>
                  <span className="font-mono break-all text-right">{order.razorpayPaymentId}</span>
                </div>
              )}
              {order.paymentCapturedAt && (
                <div className="flex justify-between gap-2">
                  <span className="text-text-secondary">Captured At</span>
                  <span className="text-right">{formatDateTime(order.paymentCapturedAt)}</span>
                </div>
              )}
              {order.paymentFailureReason && order.paymentStatus !== 'paid' && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-red-800">
                  Failure reason: {order.paymentFailureReason}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Items */}
      <div className="bg-white border border-border rounded-xl p-5">
        <h2 className="text-base font-bold font-sans mb-3">Ordered Products</h2>
        <div className="divide-y divide-border">
          {order.items.map((item, idx) => (
            <div key={idx} className="py-3 flex items-center gap-3">
              <div className="h-12 w-12 rounded-lg overflow-hidden border border-border shrink-0">
                <ProductVisual image={item.image} name={item.productName} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{item.productName}</p>
                <p className="text-xs text-text-secondary">
                  {item.variantName ? `${item.variantName} • ` : ''}
                  {formatPrice(item.pricePaise)} × {item.quantity}
                </p>
              </div>
              <span className="font-bold text-sm">
                {formatPrice(item.pricePaise * item.quantity)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* History */}
      <div className="bg-white border border-border rounded-xl p-5">
        <h2 className="text-base font-bold font-sans mb-3">Status History Log</h2>
        <div className="space-y-3">
          {[...order.statusHistory].reverse().map((h, i) => (
            <div key={i} className="text-sm border-l-2 border-primary pl-3 py-0.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {h.fromStatus ? `${FULFILLMENT_LABELS[h.fromStatus]} → ` : ''}
                  {FULFILLMENT_LABELS[h.toStatus]}
                </span>
                <span className="text-xs text-text-secondary">{formatDateTime(h.timestamp)}</span>
              </div>
              {h.note && <p className="text-xs text-text-secondary mt-0.5">{h.note}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
