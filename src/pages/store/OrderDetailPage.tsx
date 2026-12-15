import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Check, Clock, CreditCard, Info, RefreshCw, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { ProductVisual } from '../../components/product';
import { Badge, Button, EmptyState, Modal, Skeleton, StatusBadge, Textarea } from '../../components/ui';
import { useOrder } from '../../hooks';
import { getOrderService, getPaymentService } from '../../services';
import { useAuthStore } from '../../stores';
import { openRazorpayCheckout } from '../../utils/razorpayCheckout';
import {
  canCustomerCancelOrder, canCustomerRequestReturn, cn, formatDateTime, formatPrice,
  FULFILLMENT_FLOW, FULFILLMENT_LABELS, getOrderPaymentLabel, normalizeFulfillmentStatus,
  REFUND_STATUS_LABELS,
} from '../../utils';

export const OrderDetailPage: React.FC = () => {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { customer } = useAuthStore();
  const { data: order, isLoading } = useOrder(id);

  const [actionModal, setActionModal] = useState<'cancel' | 'return' | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [retryingPayment, setRetryingPayment] = useState(false);

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-4">
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState title="Order not found" description="Check your order number and try again." />
      </div>
    );
  }

  const normalizedStatus = normalizeFulfillmentStatus(order.fulfillmentStatus);
  const currentFlowIndex = FULFILLMENT_FLOW.indexOf(normalizedStatus);
  const isSpecialState =
    normalizedStatus === 'declined' ||
    normalizedStatus === 'cancelled' ||
    normalizedStatus === 'return_requested' ||
    normalizedStatus === 'returned';
  const latestUpdateTimestamp =
    order.statusHistory.length > 0
      ? order.statusHistory[order.statusHistory.length - 1].timestamp
      : order.updatedAt;

  const canRetryPayment =
    order.paymentMethod === 'razorpay' &&
    (order.paymentStatus === 'pending' || order.paymentStatus === 'failed') &&
    order.fulfillmentStatus !== 'cancelled';

  const handleRetryPayment = async () => {
    if (retryingPayment || !canRetryPayment) return;
    setRetryingPayment(true);
    const paymentService = getPaymentService();
    try {
      const rzpOrder = await paymentService.createRazorpayOrder(order.id);
      const outcome = await openRazorpayCheckout({
        orderConfig: rzpOrder,
        customerFallback: {
          name: order.shippingAddress.name,
          email: order.shippingAddress.email || customer?.email,
          contact: order.shippingAddress.phone,
        },
        onPaymentFailed: (details) => {
          void paymentService
            .recordPaymentFailure({
              orderId: order.id,
              razorpay_order_id: details.razorpay_order_id ?? rzpOrder.razorpayOrderId,
              razorpay_payment_id: details.razorpay_payment_id,
              reason: details.description ?? details.reason ?? 'Payment failed at Razorpay.',
              code: details.code,
              source: details.source ?? 'order_detail_retry',
            })
            .catch(() => {});
        },
      });

      if (outcome.outcome === 'captured') {
        await paymentService.verifyPayment({
          orderId: order.id,
          razorpay_order_id: outcome.response.razorpay_order_id,
          razorpay_payment_id: outcome.response.razorpay_payment_id,
          razorpay_signature: outcome.response.razorpay_signature,
        });
        toast.success('Payment verified successfully!');
      } else if (outcome.outcome === 'failed') {
        const failMsg =
          outcome.error.description ?? outcome.error.reason ?? 'Payment failed at Razorpay.';
        await paymentService.recordPaymentFailure({
          orderId: order.id,
          razorpay_order_id: outcome.error.razorpay_order_id ?? rzpOrder.razorpayOrderId,
          razorpay_payment_id: outcome.error.razorpay_payment_id,
          reason: failMsg,
          code: outcome.error.code,
          source: outcome.error.source ?? 'order_detail_retry',
        });
        toast.error(failMsg);
      } else {
        toast('Checkout closed before payment completed.', { icon: '⚠️' });
      }

      await queryClient.invalidateQueries({ queryKey: ['order', id] });
      await queryClient.invalidateQueries({ queryKey: ['orders', 'mine'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to process Razorpay retry.');
    } finally {
      setRetryingPayment(false);
    }
  };

  const handleAction = async () => {
    if (!actionModal) return;
    const trimmed = reason.trim();
    if (actionModal === 'cancel' && trimmed.length < 3) {
      setReasonError('Please enter a cancellation reason (minimum 3 characters).');
      return;
    }
    if (actionModal === 'return' && trimmed.length < 3) {
      setReasonError('Please enter a return reason (minimum 3 characters).');
      return;
    }
    setReasonError('');
    setSubmitting(true);
    try {
      const svc = getOrderService();
      if (actionModal === 'cancel') {
        await svc.requestCancellation(order.id, trimmed);
        toast.success('Cancellation request submitted for admin review');
      } else {
        await svc.requestReturn(order.id, trimmed);
        toast.success('Return request submitted');
      }
      await queryClient.invalidateQueries({ queryKey: ['order', id] });
      await queryClient.invalidateQueries({ queryKey: ['orders', 'mine'] });
      setActionModal(null);
      setReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <Link
        to="/account/orders"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Back to My Orders
      </Link>

      {/* Header */}
      <div className="bg-white border border-border rounded-2xl p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary">{order.orderNumber}</h1>
            <StatusBadge status={order.fulfillmentStatus} />
            {order.isDemoOrder && <Badge variant="gold">Demo Order</Badge>}
          </div>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Placed on {formatDateTime(order.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canRetryPayment && (
            <Button
              size="sm"
              loading={retryingPayment}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void handleRetryPayment()}
            >
              {order.paymentStatus === 'failed' ? 'Retry Payment' : 'Pay Now'}
            </Button>
          )}
          {canCustomerRequestReturn(order.fulfillmentStatus) && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => {
                setReason('');
                setReasonError('');
                setActionModal('return');
              }}
            >
              Request Return
            </Button>
          )}
        </div>
      </div>

      {/* Manual Tracking Timeline */}
      <div className="bg-white border border-border rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-text-primary font-sans">Order Tracking Progress</h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Current Status: <strong className="text-text-primary">{FULFILLMENT_LABELS[normalizedStatus]}</strong>
              {' · '}Updated {formatDateTime(latestUpdateTimestamp)}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-primary bg-cream px-3 py-1 rounded-full border border-border">
            <Info className="h-3.5 w-3.5 shrink-0" />
            Manually updated by Yoginee Healthcare (Not live DTDC GPS)
          </span>
        </div>

        {order.estimatedDelivery && (
          <div className="rounded-xl bg-[#f7f4ec] border border-[#e3dac6] px-4 py-2.5 text-xs sm:text-sm text-text-primary flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Estimated Delivery:</strong> {order.estimatedDelivery}{' '}
              <span className="text-text-secondary">(estimated duration, not a guaranteed delivery date)</span>
            </span>
            {order.shippingTariffLabel && (
              <span className="text-xs text-primary font-medium">
                DTDC {order.shippingTariffLabel}
              </span>
            )}
          </div>
        )}

        {isSpecialState ? (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-3 text-sm text-amber-900">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                Current Fulfillment Status: {FULFILLMENT_LABELS[normalizedStatus]}
              </p>
              {order.declineReason && <p className="text-xs mt-0.5">Reason: {order.declineReason}</p>}
              {order.refundNote && <p className="text-xs mt-0.5">Note: {order.refundNote}</p>}
            </div>
          </div>
        ) : (
          <div className="relative pt-2 pb-4 overflow-x-auto">
            <div className="min-w-[660px] flex items-start justify-between relative">
              {/* Background Line */}
              <div className="absolute top-4 left-6 right-6 h-1 bg-gray-200 rounded-full" />
              {/* Animated Progress Line */}
              <motion.div
                initial={{ width: 0 }}
                animate={{
                  width: `${
                    currentFlowIndex <= 0
                      ? 0
                      : (currentFlowIndex / (FULFILLMENT_FLOW.length - 1)) * 100
                  }%`,
                }}
                transition={{ duration: 0.5 }}
                className="absolute top-4 left-6 h-1 bg-primary rounded-full max-w-[calc(100%-3rem)]"
              />

              {FULFILLMENT_FLOW.map((step, idx) => {
                const completed = idx <= currentFlowIndex;
                const isCurrent = idx === currentFlowIndex;
                return (
                  <div key={step} className="relative z-10 flex flex-col items-center text-center w-24">
                    <motion.div
                      initial={{ scale: 0.85 }}
                      animate={{ scale: isCurrent ? 1.1 : 1 }}
                      className={cn(
                        'h-8 w-8 rounded-full flex items-center justify-center border-2 transition-colors',
                        completed
                          ? 'bg-primary border-primary text-white'
                          : 'bg-white border-gray-300 text-gray-400',
                      )}
                    >
                      {completed ? <Check className="h-4 w-4" /> : <Clock className="h-3.5 w-3.5" />}
                    </motion.div>
                    <span
                      className={cn(
                        'mt-2 text-xs font-medium leading-tight',
                        completed ? 'text-text-primary font-semibold' : 'text-text-secondary',
                      )}
                    >
                      {FULFILLMENT_LABELS[step]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Status History Log */}
        <div className="border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-text-primary mb-3 font-sans">
            Status Update History
          </h3>
          <div className="space-y-3">
            {[...order.statusHistory].reverse().map((entry, idx) => (
              <div key={idx} className="flex items-start gap-3 text-sm">
                <div className="h-2.5 w-2.5 rounded-full bg-primary mt-1.5 shrink-0" />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-text-primary">
                      {FULFILLMENT_LABELS[entry.toStatus]}
                    </span>
                    <span className="text-xs text-text-secondary">
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </div>
                  {entry.note && <p className="text-xs text-text-secondary mt-0.5">{entry.note}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Payment, Refund & Delivery Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-border rounded-2xl p-5 space-y-2 text-sm">
          <h3 className="font-bold text-base text-text-primary font-sans mb-2">
            Delivery Address
          </h3>
          <p className="font-semibold">{order.shippingAddress.name}</p>
          <p className="text-text-secondary">
            {order.shippingAddress.houseNumber}, {order.shippingAddress.street},{' '}
            {order.shippingAddress.area}
          </p>
          <p className="text-text-secondary">
            {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
            {order.shippingAddress.pinCode}
          </p>
          <p className="text-text-secondary">Phone: {order.shippingAddress.phone}</p>
        </div>

        <div className="bg-white border border-border rounded-2xl p-5 space-y-2.5 text-sm">
          <h3 className="font-bold text-base text-text-primary font-sans mb-2">
            Payment &amp; Refund Summary
          </h3>
          <div className="flex justify-between">
            <span className="text-text-secondary">Payment Method</span>
            <span className="font-medium uppercase">
              {order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Razorpay'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-text-secondary">Payment Status</span>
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
              {getOrderPaymentLabel(order)}
            </Badge>
          </div>
          {order.paymentMode && (
            <div className="flex justify-between">
              <span className="text-text-secondary">Gateway Mode</span>
              <span className="font-medium uppercase">{order.paymentMode}</span>
            </div>
          )}
          {order.razorpayOrderId && (
            <div className="flex justify-between gap-2">
              <span className="text-text-secondary">Razorpay Order ID</span>
              <span className="font-mono text-xs break-all text-right">{order.razorpayOrderId}</span>
            </div>
          )}
          {order.razorpayPaymentId && (
            <div className="flex justify-between gap-2">
              <span className="text-text-secondary">Razorpay Payment ID</span>
              <span className="font-mono text-xs break-all text-right">{order.razorpayPaymentId}</span>
            </div>
          )}
          {order.paymentFailureReason && order.paymentStatus !== 'paid' && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
              {order.paymentFailureReason}
            </div>
          )}
          {canRetryPayment && (
            <div className="pt-2">
              <Button
                size="sm"
                fullWidth
                loading={retryingPayment}
                leftIcon={<CreditCard className="h-4 w-4" />}
                onClick={() => void handleRetryPayment()}
              >
                {order.paymentStatus === 'failed' ? 'Retry Razorpay Payment' : 'Pay Now with Razorpay'}
              </Button>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-text-secondary">Refund Status</span>
            <span className="font-medium">
              {REFUND_STATUS_LABELS[order.refundStatus ?? 'none']}
            </span>
          </div>
        </div>
      </div>

      {/* Items & Totals */}
      <div className="bg-white border border-border rounded-2xl p-5 sm:p-6">
        <h3 className="font-bold text-base text-text-primary font-sans mb-4">Purchased Items</h3>
        <div className="divide-y divide-border">
          {order.items.map((item, idx) => (
            <div key={idx} className="py-3 flex items-center gap-4">
              <div className="h-14 w-14 rounded-lg overflow-hidden border border-border shrink-0">
                <ProductVisual image={item.image} name={item.productName} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-text-primary truncate">
                  {item.productName}
                </p>
                <p className="text-xs text-text-secondary">
                  {item.variantName ? `${item.variantName} • ` : ''}Qty: {item.quantity}
                </p>
              </div>
              <span className="font-bold text-sm">
                {formatPrice(item.pricePaise * item.quantity)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-border space-y-1.5 text-sm max-w-sm ml-auto">
          <div className="flex justify-between text-text-secondary">
            <span>Subtotal</span>
            <span>{formatPrice(order.subtotalPaise)}</span>
          </div>
          {order.couponDiscountPaise > 0 && (
            <div className="flex justify-between text-success">
              <span>Discount ({order.couponCode})</span>
              <span>-{formatPrice(order.couponDiscountPaise)}</span>
            </div>
          )}
          <div className="flex justify-between text-text-secondary">
            <span>Shipping</span>
            <span>{order.shippingPaise === 0 ? 'FREE' : formatPrice(order.shippingPaise)}</span>
          </div>
          {(order.codChargePaise ?? 0) > 0 && (
            <div className="flex justify-between text-text-secondary">
              <span>COD Fee</span>
              <span>{formatPrice(order.codChargePaise!)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base text-text-primary pt-2 border-t border-border">
            <span>Total</span>
            <span>{formatPrice(order.totalPaise)}</span>
          </div>
        </div>

        {order.cancellationRequest && (
          <div className="mt-6 pt-4 border-t border-border space-y-1.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-text-primary">Order Cancellation Request</span>
              <Badge
                size="sm"
                variant={
                  order.cancellationRequest.status === 'approved'
                    ? 'error'
                    : order.cancellationRequest.status === 'rejected'
                      ? 'info'
                      : 'warning'
                }
              >
                {order.cancellationRequest.statusLabel}
              </Badge>
            </div>
            <p className="text-xs text-text-secondary">
              Reason: {order.cancellationRequest.reason} (Submitted{' '}
              {formatDateTime(order.cancellationRequest.requestedAt)})
            </p>
            {order.cancellationRequest.adminResponse && (
              <p className="text-xs text-text-primary">
                Admin Response: {order.cancellationRequest.adminResponse}
              </p>
            )}
          </div>
        )}

        {canCustomerCancelOrder(order.fulfillmentStatus) &&
          order.cancellationRequest?.status !== 'requested' &&
          order.cancellationRequest?.status !== 'approved' && (
            <div className="mt-6 pt-3 border-t border-border/60 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setReason('');
                  setReasonError('');
                  setActionModal('cancel');
                }}
                className="text-xs text-text-secondary hover:text-text-primary underline underline-offset-2 cursor-pointer"
              >
                Request Order Cancellation
              </button>
            </div>
          )}
      </div>

      {/* Cancel / Return Modal */}
      <Modal
        isOpen={actionModal !== null}
        onClose={() => {
          setActionModal(null);
          setReasonError('');
        }}
        title={actionModal === 'cancel' ? 'Request Order Cancellation' : 'Request Return & Refund'}
      >
        <div className="space-y-4">
          {actionModal === 'cancel' && (
            <p className="text-xs text-text-secondary">
              Submitting this form sends a cancellation request for admin review. Your order remains active unless approved.
            </p>
          )}
          <Textarea
            label={actionModal === 'cancel' ? 'Reason for cancellation *' : 'Reason *'}
            placeholder={
              actionModal === 'cancel'
                ? 'Please explain why you want to cancel this order...'
                : 'Share a brief reason...'
            }
            value={reason}
            error={reasonError}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonError) setReasonError('');
            }}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setActionModal(null);
                setReasonError('');
              }}
            >
              Close
            </Button>
            <Button
              variant={actionModal === 'cancel' ? 'danger' : 'primary'}
              loading={submitting}
              onClick={() => void handleAction()}
            >
              {actionModal === 'cancel' ? 'Submit Cancellation Request' : 'Submit Return Request'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
