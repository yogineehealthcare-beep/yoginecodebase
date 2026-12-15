import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Check, Package, ShieldCheck, Truck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../ui';
import type { Order } from '../../types';
import { formatPrice, getOrderPaymentLabel } from '../../utils';

export interface OrderConfirmationCardProps {
  order: Order;
}

export const OrderConfirmationCard: React.FC<OrderConfirmationCardProps> = ({ order }) => {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 sm:py-14">
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.35, ease: 'easeOut' }}
        className="rounded-2xl border border-border bg-white p-6 sm:p-8 shadow-sm space-y-6"
      >
        <div className="text-center space-y-3">
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 260, damping: 18, delay: 0.08 }
            }
            className="h-16 w-16 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center ring-4 ring-emerald-50"
            aria-hidden="true"
          >
            <motion.div
              initial={prefersReducedMotion ? false : { scale: 0, rotate: -20 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 320, damping: 20, delay: 0.18 }
              }
            >
              <Check className="h-9 w-9 stroke-[2.75]" />
            </motion.div>
          </motion.div>

          {order.isDemoOrder && (
            <div className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
              DEMONSTRATION ORDER — NO REAL PAYMENT CHARGED
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              {order.paymentMethod === 'razorpay'
                ? `Razorpay ${getOrderPaymentLabel(order)}${order.paymentMode === 'test' ? ' (Test Mode)' : ''}`
                : `Cash on Delivery · ${getOrderPaymentLabel(order)}`}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary tracking-tight">
            ORDER PLACED SUCCESSFULLY
          </h1>

          <p className="text-sm text-text-secondary">
            Unique Order ID:{' '}
            <strong className="font-mono text-text-primary text-base">{order.orderNumber}</strong>
          </p>
        </div>

        {/* Summary breakdown */}
        <div className="rounded-xl bg-[#faf8f4] border border-[#e7dfd1] p-4 sm:p-5 space-y-3 text-sm">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider font-semibold text-text-secondary border-b border-[#e7dfd1] pb-2">
            <span className="inline-flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" /> Product Summary
            </span>
            <span>Amount</span>
          </div>

          <div className="space-y-2">
            {order.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-text-primary">{item.productName}</p>
                  <p className="text-xs text-text-secondary">
                    {item.variantName ? `${item.variantName} · ` : ''}Qty {item.quantity}
                  </p>
                </div>
                <span className="font-medium text-text-primary shrink-0">
                  {formatPrice(item.pricePaise * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-[#e7dfd1] pt-3 space-y-1.5 text-xs sm:text-sm">
            {order.couponDiscountPaise > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Coupon Discount ({order.couponCode})</span>
                <span>−{formatPrice(order.couponDiscountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between text-text-secondary">
              <span>
                DTDC Delivery{order.shippingTariffLabel ? ` (${order.shippingTariffLabel})` : ''}
              </span>
              <span>{formatPrice(order.shippingPaise)}</span>
            </div>
            {(order.codChargePaise ?? 0) > 0 && (
              <div className="flex justify-between text-text-secondary">
                <span>COD Handling Fee</span>
                <span>{formatPrice(order.codChargePaise!)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-base text-text-primary pt-1.5 border-t border-[#e7dfd1]">
              <span>Total {order.paymentStatus === 'paid' ? 'Paid' : 'Payable'}</span>
              <span className="text-primary">{formatPrice(order.totalPaise)}</span>
            </div>
          </div>

          {order.estimatedDelivery && (
            <div className="rounded-lg bg-white border border-[#e7dfd1] px-3 py-2.5 flex items-start gap-2 text-xs text-text-secondary">
              <Truck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-text-primary">
                  Estimated Delivery: {order.estimatedDelivery}
                </p>
                <p>
                  Estimate for PIN {order.shippingAddress.pinCode} (not a guaranteed delivery date).
                </p>
              </div>
            </div>
          )}

          {order.razorpayPaymentId && (
            <p className="text-[11px] text-text-secondary font-mono">
              Razorpay Payment ID: {order.razorpayPaymentId}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
          <Button
            onClick={() => navigate(`/account/orders/${order.id}`)}
            rightIcon={<ArrowRight className="h-4 w-4" />}
          >
            View My Orders
          </Button>
          <Button variant="outline" onClick={() => navigate('/shop')}>
            Continue Shopping
          </Button>
        </div>
      </motion.div>
    </div>
  );
};
