import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  Building2,
  Clock,
  CreditCard,
  Edit3,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { OrderConfirmationCard } from '../../components/checkout/OrderConfirmationCard';
import { ProductVisual } from '../../components/product';
import { Button, EmptyState, Input, Select } from '../../components/ui';
import { env } from '../../config';
import { useProducts, useSettings } from '../../hooks';
import { getOrderService, getPaymentService } from '../../services';
import type { CheckoutPreviewResult } from '../../services/contracts';
import { useAuthStore, useCartStore } from '../../stores';
import type { Address, AddressType, CartItem, Order, PaymentMethod } from '../../types';
import { calcDiscountPercent, formatPrice } from '../../utils';
import { openRazorpayCheckout } from '../../utils/razorpayCheckout';

const ACTIVE_RZP_ATTEMPT_KEY = 'yh_active_razorpay_attempt';
const BUY_NOW_STATE_KEY = 'yh_buy_now_checkout';
const PAYMENT_WINDOW_SECONDS = 600; // 10 minutes

const INDIAN_STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
].map((s) => ({ value: s, label: s }));

const addressSchema = z.object({
  addressType: z.enum(['home', 'office', 'other']),
  label: z.string().max(60).optional().or(z.literal('')),
  name: z.string().min(2, 'Full name is required'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  email: z.string().email('Valid email required').optional().or(z.literal('')),
  houseNumber: z.string().min(1, 'House / Flat / Unit number is required'),
  street: z.string().min(2, 'Building / Street is required'),
  area: z.string().min(2, 'Area / Locality is required'),
  landmark: z.string().max(191).optional().or(z.literal('')),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  pinCode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
});

type AddressFormValues = z.infer<typeof addressSchema>;

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    customer,
    isAuthenticated,
    isCustomerHydrated,
    addAddress,
    updateAddress,
    setDefaultAddress,
    removeAddress,
    updateCustomerProfile,
  } = useAuthStore();
  const {
    items,
    couponCode,
    couponDiscountPaise,
    priceChanges,
    revalidateCart,
    loadCart,
    addItem,
    updateQuantity,
    removeItem,
    applyCoupon,
    removeCoupon,
  } = useCartStore();
  const { data: settings } = useSettings();
  const { data: productsRes } = useProducts({ perPage: 100 });
  const productMap = new Map(productsRes?.data.map((p) => [p.id, p]) ?? []);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [submitting, setSubmitting] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState<Order | null>(null);
  const [paymentIssue, setPaymentIssue] = useState<{
    status: 'failed' | 'cancelled' | 'processing' | 'timeout_pending';
    message: string;
  } | null>(null);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [reconcilingPayment, setReconcilingPayment] = useState(false);
  const [razorpayModalOpen, setRazorpayModalOpen] = useState(false);
  const [paymentWindowExpiresAt, setPaymentWindowExpiresAt] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(PAYMENT_WINDOW_SECONDS);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  // Separate Buy Now checkout state (never merges into or clears customer's normal Cart)
  const isBuyNowUrl =
    searchParams.get('mode') === 'buy_now' || searchParams.get('buyNow') === '1';
  const [buyNowItem, setBuyNowItem] = useState<CartItem | null>(() => {
    if (isBuyNowUrl) {
      const pid = searchParams.get('productId');
      if (pid) {
        return {
          id: `buy-now-${pid}`,
          productId: pid,
          variantId: searchParams.get('variantId') || undefined,
          quantity: Math.max(1, Number(searchParams.get('qty') || 1)),
          pricePaise: 0,
          mrpPaise: 0,
        };
      }
    }
    try {
      const saved = sessionStorage.getItem(BUY_NOW_STATE_KEY);
      if (saved && isBuyNowUrl) return JSON.parse(saved) as CartItem;
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const isBuyNowMode = Boolean(buyNowItem);
  const [buyNowCouponCode, setBuyNowCouponCode] = useState<string | undefined>(undefined);
  const [serverPreview, setServerPreview] = useState<CheckoutPreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // WhatsApp notification opt-in
  const [whatsappOptIn, setWhatsappOptIn] = useState(true);
  const [whatsappPhone, setWhatsappPhone] = useState('');

  const savedAddresses = useMemo(() => customer?.addresses ?? [], [customer?.addresses]);
  const defaultAddr = useMemo(
    () => savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0],
    [savedAddresses],
  );
  const [selectedAddressId, setSelectedAddressId] = useState<string | undefined>(defaultAddr?.id);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressEditing, setAddressEditing] = useState<boolean>(savedAddresses.length === 0);
  const [saveToAddressBook, setSaveToAddressBook] = useState<boolean>(true);
  const [makeDefaultAddress, setMakeDefaultAddress] = useState<boolean>(false);
  const [syncProfileOnSubmit, setSyncProfileOnSubmit] = useState<boolean>(false);
  const [savingAddrInline, setSavingAddrInline] = useState<boolean>(false);

  const submitLockRef = useRef(false);
  const initializedFromCustomerRef = useRef(false);
  const autoReconciledTimerRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      addressType: defaultAddr?.addressType ?? 'home',
      label: defaultAddr?.label ?? 'Home',
      name: customer?.name || defaultAddr?.name || '',
      phone: customer?.phone || defaultAddr?.phone || '',
      email: defaultAddr?.email ?? customer?.email ?? '',
      houseNumber: defaultAddr?.houseNumber ?? '',
      street: defaultAddr?.street ?? '',
      area: defaultAddr?.area ?? '',
      landmark: defaultAddr?.landmark ?? '',
      city: defaultAddr?.city ?? '',
      state: defaultAddr?.state ?? 'Maharashtra',
      pinCode: defaultAddr?.pinCode ?? '',
    },
  });

  const liveAddress = watch();
  const profileDiffers = Boolean(
    customer &&
      ((liveAddress.name && liveAddress.name.trim() !== customer.name.trim()) ||
        (liveAddress.phone && liveAddress.phone.trim() !== (customer.phone || '').trim())),
  );

  // When customer session hydrates or signs in cleanly after Buy Now redirect, prefill defaults
  useEffect(() => {
    if (!customer || initializedFromCustomerRef.current) return;
    initializedFromCustomerRef.current = true;
    const def = customer.addresses.find((a) => a.isDefault) ?? customer.addresses[0];
    setSelectedAddressId(def?.id);
    if (def) {
      reset({
        addressType: def.addressType ?? 'home',
        label: def.label ?? 'Home',
        name: customer.name || def.name,
        phone: customer.phone || def.phone,
        email: def.email ?? customer.email,
        houseNumber: def.houseNumber,
        street: def.street,
        area: def.area,
        landmark: def.landmark ?? '',
        city: def.city,
        state: def.state,
        pinCode: def.pinCode ?? '',
      });
      setAddressEditing(!def.pinCode || !customer.phone);
      if (!def.pinCode) {
        setEditingAddressId(def.id ?? null);
      }
    } else {
      reset({
        addressType: 'home',
        label: 'Home',
        name: customer.name ?? '',
        phone: customer.phone ?? '',
        email: customer.email ?? '',
        houseNumber: '',
        street: '',
        area: '',
        landmark: '',
        city: '',
        state: 'Maharashtra',
        pinCode: '',
      });
      setAddressEditing(true);
    }
  }, [customer, reset]);

  const activeCouponCode = isBuyNowMode ? buyNowCouponCode : couponCode;
  const activeItems = useMemo<CartItem[]>(() => {
    if (!isBuyNowMode || !buyNowItem) return items;
    const prod = productMap.get(buyNowItem.productId);
    const variant = buyNowItem.variantId
      ? prod?.variants.find((v) => v.id === buyNowItem.variantId)
      : prod?.variants.find((v) => v.isDefault) ?? prod?.variants[0];
    const previewItem = serverPreview?.items.find((i) => i.productId === buyNowItem.productId);
    return [
      {
        ...buyNowItem,
        pricePaise: previewItem?.pricePaise ?? variant?.pricePaise ?? prod?.pricePaise ?? buyNowItem.pricePaise,
        mrpPaise: previewItem?.mrpPaise ?? variant?.mrpPaise ?? prod?.mrpPaise ?? buyNowItem.mrpPaise,
      },
    ];
  }, [isBuyNowMode, buyNowItem, items, productMap, serverPreview]);

  // Persist Buy Now direct purchase across refreshes without altering normal Cart
  useEffect(() => {
    if (isBuyNowUrl) {
      const pid = searchParams.get('productId');
      if (pid) {
        const nextItem: CartItem = {
          id: `buy-now-${pid}`,
          productId: pid,
          variantId: searchParams.get('variantId') || undefined,
          quantity: Math.max(1, Number(searchParams.get('qty') || 1)),
          pricePaise: 0,
          mrpPaise: 0,
        };
        setBuyNowItem((prev) => (prev && prev.productId === pid && prev.variantId === nextItem.variantId ? prev : nextItem));
        try {
          sessionStorage.setItem(BUY_NOW_STATE_KEY, JSON.stringify(nextItem));
        } catch {
          // Ignore storage error
        }
      }
    }
  }, [isBuyNowUrl, searchParams]);

  useEffect(() => {
    if (!isBuyNowMode) {
      void revalidateCart();
    }
  }, [isBuyNowMode, revalidateCart]);

  // Keep WhatsApp phone prefilled cleanly from delivery mobile unless customized
  useEffect(() => {
    if (!whatsappPhone && liveAddress.phone) {
      setWhatsappPhone(liveAddress.phone);
    }
  }, [liveAddress.phone, whatsappPhone]);

  // Server-authoritative preview: selling prices from DB, coupons, DTDC First 500 GM rate & estimate
  useEffect(() => {
    if (activeItems.length === 0) {
      setServerPreview(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setPreviewLoading(true);
      void getOrderService()
        .previewCheckout({
          items: activeItems.map((i) => ({
            productId: i.productId,
            variantId: i.variantId ?? null,
            quantity: i.quantity,
          })),
          pinCode: liveAddress.pinCode || undefined,
          state: liveAddress.state || undefined,
          city: liveAddress.city || undefined,
          couponCode: activeCouponCode || undefined,
          paymentMethod,
        })
        .then((res) => {
          if (!cancelled) {
            setServerPreview(res);
          }
        })
        .catch(() => {
          // Keep previous snapshot cleanly on transient network hiccup
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeItems,
    liveAddress.pinCode,
    liveAddress.state,
    liveAddress.city,
    activeCouponCode,
    paymentMethod,
  ]);

  const clearAttemptStorage = () => {
    try {
      sessionStorage.removeItem(ACTIVE_RZP_ATTEMPT_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const reconcileOrderStatus = async (orderId: string, fromTimerEnd = false) => {
    if (reconcilingPayment) return;
    setReconcilingPayment(true);
    try {
      const res = await getPaymentService().reconcilePayment(orderId);
      if (res.status === 'captured' && res.order.paymentStatus === 'paid') {
        clearAttemptStorage();
        if (res.order.checkoutSource !== 'buy_now') {
          await loadCart();
        } else {
          try {
            sessionStorage.removeItem(BUY_NOW_STATE_KEY);
          } catch {
            // Ignore
          }
        }
        setPendingPaymentOrder(null);
        setPaymentIssue(null);
        setPaymentWindowExpiresAt(null);
        setPlacedOrder(res.order);
        toast.success(`Payment verified! Order ${res.order.orderNumber} confirmed.`);
      } else if (res.status === 'failed') {
        setPendingPaymentOrder(res.order);
        setPaymentIssue({
          status: 'failed',
          message:
            res.order.paymentFailureReason ||
            'Payment did not complete. Your cart items remain saved and you can safely retry.',
        });
      } else {
        setPendingPaymentOrder(res.order);
        setPaymentIssue({
          status: fromTimerEnd ? 'timeout_pending' : 'cancelled',
          message: fromTimerEnd
            ? 'The 10-minute payment window elapsed while payment is still pending confirmation. Check status again or safely retry payment.'
            : 'Payment is still awaiting confirmation from Razorpay. Check status again or complete your payment below.',
        });
      }
    } catch {
      if (fromTimerEnd) {
        setPaymentIssue({
          status: 'timeout_pending',
          message:
            'Unable to reach Razorpay status verification yet. Your payment attempt remains pending and will continue reconciling.',
        });
      }
    } finally {
      setReconcilingPayment(false);
    }
  };

  // Reconcile automatically if customer returned unexpectedly via Back button / reload after paying
  useEffect(() => {
    if (!customer || placedOrder) return;
    try {
      const raw = sessionStorage.getItem(ACTIVE_RZP_ATTEMPT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { orderId?: string; expiresAtMs?: number };
      if (!parsed.orderId) return;
      if (parsed.expiresAtMs) {
        setPaymentWindowExpiresAt(parsed.expiresAtMs);
      }
      void reconcileOrderStatus(parsed.orderId, false);
    } catch {
      // Ignore malformed storage
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer]);

  // Listen to browser Back (popstate) and tab focus changes while an attempt is active
  useEffect(() => {
    const activeId = pendingPaymentOrder?.id;
    if (!activeId || placedOrder) return;

    const handleUnexpectedReturn = () => {
      void reconcileOrderStatus(activeId, false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void reconcileOrderStatus(activeId, false);
      }
    };

    window.addEventListener('popstate', handleUnexpectedReturn);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('popstate', handleUnexpectedReturn);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPaymentOrder?.id, placedOrder]);

  // 10-minute countdown clock (never marks failed locally on 00:00 — queries backend!)
  useEffect(() => {
    if (!paymentWindowExpiresAt || placedOrder) return;
    autoReconciledTimerRef.current = false;

    const tick = () => {
      const secs = Math.max(0, Math.ceil((paymentWindowExpiresAt - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs === 0 && !autoReconciledTimerRef.current && pendingPaymentOrder?.id) {
        autoReconciledTimerRef.current = true;
        void reconcileOrderStatus(pendingPaymentOrder.id, true);
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentWindowExpiresAt, pendingPaymentOrder?.id, placedOrder]);

  // If COD is disabled in settings, auto-fallback cleanly to razorpay
  useEffect(() => {
    if (settings && settings.codAvailable === false && paymentMethod === 'cod') {
      setPaymentMethod('razorpay');
    }
  }, [settings, paymentMethod]);

  const effectiveSubtotalPaise =
    serverPreview?.subtotalPaise ??
    activeItems.reduce((sum, i) => sum + i.pricePaise * i.quantity, 0);
  const effectiveCouponCode = serverPreview?.couponCode ?? (serverPreview ? undefined : activeCouponCode);
  const effectiveCouponDiscountPaise = serverPreview?.couponDiscountPaise ?? (isBuyNowMode ? 0 : couponDiscountPaise);
  const effectiveShippingQuote = serverPreview?.shippingQuote ?? null;
  const effectiveShippingPaise = serverPreview?.shippingPaise ?? 0;
  const codFee = paymentMethod === 'cod' ? (serverPreview?.codChargePaise ?? settings?.codChargePaise ?? 0) : 0;
  const finalTotal =
    serverPreview?.totalPaise ??
    Math.max(0, effectiveSubtotalPaise - effectiveCouponDiscountPaise + effectiveShippingPaise + codFee);

  // Compute authentic catalog MRP vs selling price savings
  const totalMrpPaise = useMemo(
    () =>
      serverPreview?.mrpTotalPaise ??
      activeItems.reduce((sum, item) => {
        const mrp = Math.max(item.pricePaise, item.mrpPaise || item.pricePaise);
        return sum + mrp * item.quantity;
      }, 0),
    [serverPreview?.mrpTotalPaise, activeItems],
  );
  const catalogSavingsPaise = Math.max(0, totalMrpPaise - effectiveSubtotalPaise);
  const totalSavingsPaise = catalogSavingsPaise + effectiveCouponDiscountPaise;

  const recommendedProducts = useMemo(() => {
    const inCartProductIds = new Set(activeItems.map((i) => i.productId));
    return (productsRes?.data ?? []).filter(
      (p) =>
        p.status === 'published' &&
        !p.name.includes('[Demo Placeholder]') &&
        p.stock > 0 &&
        !inCartProductIds.has(p.id),
    );
  }, [productsRes?.data, activeItems]);

  const applyAddressToForm = (addr: Address) => {
    reset({
      addressType: addr.addressType ?? 'home',
      label: addr.label ?? 'Home',
      name: addr.name || customer?.name || '',
      phone: addr.phone || customer?.phone || '',
      email: addr.email ?? customer?.email ?? '',
      houseNumber: addr.houseNumber,
      street: addr.street,
      area: addr.area,
      landmark: addr.landmark ?? '',
      city: addr.city,
      state: addr.state,
      pinCode: addr.pinCode ?? '',
    });
  };

  const handleSelectSavedAddress = (addrId: string | undefined, idx: number) => {
    const picked = savedAddresses.find((a, i) => (a.id ?? String(i)) === (addrId ?? String(idx)));
    if (!picked) return;
    setSelectedAddressId(picked.id ?? String(idx));
    applyAddressToForm(picked);
    if (!picked.pinCode || !/^\d{6}$/.test(picked.pinCode)) {
      setEditingAddressId(picked.id ?? null);
      setAddressEditing(true);
      toast('Please confirm the 6-digit PIN code and street spelling for this address before delivery.', {
        icon: '📍',
      });
    } else {
      setEditingAddressId(null);
      setAddressEditing(false);
    }
  };

  const handleStartEditAddress = (addr: Address) => {
    setSelectedAddressId(addr.id);
    setEditingAddressId(addr.id ?? null);
    setMakeDefaultAddress(Boolean(addr.isDefault));
    applyAddressToForm(addr);
    setAddressEditing(true);
  };

  const handleStartAddNewAddress = () => {
    setSelectedAddressId(undefined);
    setEditingAddressId(null);
    setSaveToAddressBook(true);
    setMakeDefaultAddress(savedAddresses.length === 0);
    reset({
      addressType: 'home',
      label: 'Home',
      name: customer?.name ?? '',
      phone: customer?.phone ?? '',
      email: customer?.email ?? '',
      houseNumber: '',
      street: '',
      area: '',
      landmark: '',
      city: '',
      state: 'Maharashtra',
      pinCode: '',
    });
    setAddressEditing(true);
  };

  const handleSaveAddressInline = async (vals: AddressFormValues) => {
    if (!customer || savingAddrInline) return;
    setSavingAddrInline(true);
    try {
      const payload = {
        ...vals,
        label: vals.label?.trim() || (vals.addressType[0].toUpperCase() + vals.addressType.slice(1)),
        email: vals.email || customer.email,
      };
      let updatedCustomer;
      if (editingAddressId) {
        updatedCustomer = await updateAddress(editingAddressId, {
          ...payload,
          isDefault: makeDefaultAddress || undefined,
        });
        toast.success('Address updated');
      } else {
        updatedCustomer = await addAddress({
          ...payload,
          isDefault: makeDefaultAddress || savedAddresses.length === 0,
        });
        const newest = updatedCustomer.addresses[updatedCustomer.addresses.length - 1];
        if (newest?.id) setSelectedAddressId(newest.id);
        toast.success('New address saved to your address book');
      }
      if (syncProfileOnSubmit) {
        await updateCustomerProfile({ name: vals.name, phone: vals.phone });
        setSyncProfileOnSubmit(false);
      }
      setEditingAddressId(null);
      setAddressEditing(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save address');
    } finally {
      setSavingAddrInline(false);
    }
  };

  const handleApplyCoupon = async (overrideCode?: string) => {
    const code = (overrideCode ?? couponInput).trim().toUpperCase();
    if (!code || applyingCoupon) return;
    setApplyingCoupon(true);
    setCouponError(null);
    try {
      if (isBuyNowMode) {
        const preview = await getOrderService().previewCheckout({
          items: activeItems.map((i) => ({
            productId: i.productId,
            variantId: i.variantId ?? null,
            quantity: i.quantity,
          })),
          pinCode: liveAddress.pinCode || undefined,
          state: liveAddress.state || undefined,
          city: liveAddress.city || undefined,
          couponCode: code,
          paymentMethod,
        });
        if (!preview.couponCode || preview.couponDiscountPaise <= 0) {
          throw new Error(preview.couponMessage || 'Invalid or ineligible coupon code');
        }
        setBuyNowCouponCode(preview.couponCode);
        setServerPreview(preview);
      } else {
        await applyCoupon(code);
      }
      toast.success(`Coupon ${code} applied`);
      setCouponInput('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid or ineligible coupon code';
      setCouponError(msg);
      toast.error(msg);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    if (applyingCoupon) return;
    setApplyingCoupon(true);
    setCouponError(null);
    try {
      if (isBuyNowMode) {
        setBuyNowCouponCode(undefined);
      } else {
        await removeCoupon();
      }
      toast.success('Coupon removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove coupon');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleItemQtyChange = async (itemId: string, nextQty: number) => {
    if (busyItemId) return;
    if (isBuyNowMode && buyNowItem) {
      const bounded = Math.max(1, Math.min(50, nextQty));
      const updated = { ...buyNowItem, quantity: bounded };
      setBuyNowItem(updated);
      try {
        sessionStorage.setItem(BUY_NOW_STATE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return;
    }
    setBusyItemId(itemId);
    try {
      await updateQuantity(itemId, nextQty);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update quantity');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleItemRemove = async (itemId: string) => {
    if (busyItemId) return;
    if (isBuyNowMode) {
      setBuyNowItem(null);
      try {
        sessionStorage.removeItem(BUY_NOW_STATE_KEY);
      } catch {
        // Ignore storage error
      }
      navigate('/shop');
      return;
    }
    setBusyItemId(itemId);
    try {
      await removeItem(itemId);
      toast.success('Item removed from checkout');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove item');
    } finally {
      setBusyItemId(null);
    }
  };

  const onInvalidSubmit = () => {
    setAddressEditing(true);
    toast.error('Please review your delivery address details.');
  };

  const runRazorpayCheckout = async (
    targetOrder: Order,
    customerFallback: { name?: string; email?: string; contact?: string },
  ) => {
    const paymentService = getPaymentService();
    const rzpOrder = await paymentService.createRazorpayOrder(targetOrder.id);

    const serverExpiryMs = rzpOrder.paymentWindowExpiresAt
      ? new Date(rzpOrder.paymentWindowExpiresAt).getTime()
      : Date.now() + PAYMENT_WINDOW_SECONDS * 1000;

    setPaymentWindowExpiresAt(serverExpiryMs);
    setPendingPaymentOrder({ ...targetOrder, razorpayOrderId: rzpOrder.razorpayOrderId });
    setPaymentIssue({
      status: 'processing',
      message: 'Please complete your payment in the Razorpay Checkout window.',
    });
    setRazorpayModalOpen(true);

    try {
      sessionStorage.setItem(
        ACTIVE_RZP_ATTEMPT_KEY,
        JSON.stringify({ orderId: targetOrder.id, expiresAtMs: serverExpiryMs }),
      );
    } catch {
      // Ignore storage error
    }

    let outcome;
    try {
      outcome = await openRazorpayCheckout({
        orderConfig: rzpOrder,
        customerFallback,
        onPaymentFailed: (details) => {
          void paymentService
            .recordPaymentFailure({
              orderId: targetOrder.id,
              razorpay_order_id: details.razorpay_order_id ?? rzpOrder.razorpayOrderId,
              razorpay_payment_id: details.razorpay_payment_id,
              reason: details.description ?? details.reason ?? 'Payment failed at Razorpay.',
              code: details.code,
              source: details.source ?? 'checkout',
            })
            .then((failedOrder) => {
              setPendingPaymentOrder(failedOrder);
            })
            .catch(() => {});
        },
      });
    } finally {
      setRazorpayModalOpen(false);
    }

    if (outcome.outcome === 'captured') {
      try {
        const verified = await paymentService.verifyPayment({
          orderId: targetOrder.id,
          razorpay_order_id: outcome.response.razorpay_order_id,
          razorpay_payment_id: outcome.response.razorpay_payment_id,
          razorpay_signature: outcome.response.razorpay_signature,
        });
        clearAttemptStorage();
        if (targetOrder.checkoutSource !== 'buy_now' && !isBuyNowMode) {
          await loadCart();
        } else {
          try {
            sessionStorage.removeItem(BUY_NOW_STATE_KEY);
          } catch {
            // Ignore
          }
        }
        setPendingPaymentOrder(null);
        setPaymentIssue(null);
        setPaymentWindowExpiresAt(null);
        setPlacedOrder(verified.order);
        toast.success(`Payment verified! Order ${verified.order.orderNumber} confirmed.`);
      } catch (verifyErr) {
        const reason =
          verifyErr instanceof Error
            ? verifyErr.message
            : 'Unable to verify Razorpay payment signature.';
        setPendingPaymentOrder({ ...targetOrder, razorpayOrderId: rzpOrder.razorpayOrderId });
        setPaymentIssue({ status: 'failed', message: reason });
        toast.error(reason);
      }
      return;
    }

    if (outcome.outcome === 'failed') {
      const reason =
        outcome.error.description ?? outcome.error.reason ?? 'Payment failed or was declined.';
      try {
        const failedOrder = await paymentService.recordPaymentFailure({
          orderId: targetOrder.id,
          razorpay_order_id: outcome.error.razorpay_order_id ?? rzpOrder.razorpayOrderId,
          razorpay_payment_id: outcome.error.razorpay_payment_id,
          reason,
          code: outcome.error.code,
          source: outcome.error.source ?? 'checkout',
        });
        setPendingPaymentOrder(failedOrder);
      } catch {
        setPendingPaymentOrder({
          ...targetOrder,
          paymentStatus: 'failed',
          razorpayOrderId: rzpOrder.razorpayOrderId,
          paymentFailureReason: reason,
        });
      }
      setPaymentIssue({ status: 'failed', message: reason });
      toast.error(reason);
      return;
    }

    // Customer closed modal: immediately reconcile once with backend in case capture completed!
    await reconcileOrderStatus(targetOrder.id, false);
  };

  const handleRetryRazorpay = async () => {
    if (!pendingPaymentOrder || retryingPayment || reconcilingPayment || razorpayModalOpen) return;
    setRetryingPayment(true);
    try {
      await runRazorpayCheckout(pendingPaymentOrder, {
        name: pendingPaymentOrder.shippingAddress.name,
        email: pendingPaymentOrder.shippingAddress.email || customer?.email,
        contact: pendingPaymentOrder.shippingAddress.phone,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to open Razorpay Checkout.';
      setPaymentIssue({ status: 'failed', message });
      toast.error(message);
    } finally {
      setRetryingPayment(false);
    }
  };

  const onSubmit = async (address: AddressFormValues) => {
    if (submitting || submitLockRef.current || activeItems.length === 0) return;

    if (whatsappOptIn) {
      const cleanWa = (whatsappPhone || address.phone || '').replace(/\D+/g, '');
      if (!/^[6-9]\d{9}$/.test(cleanWa)) {
        toast.error('Enter a valid 10-digit WhatsApp mobile number or uncheck WhatsApp notifications.');
        return;
      }
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      if (customer) {
        const cleanLabel =
          address.label?.trim() ||
          (address.addressType[0].toUpperCase() + address.addressType.slice(1));

        if (editingAddressId) {
          await updateAddress(editingAddressId, {
            ...address,
            label: cleanLabel,
            isDefault: makeDefaultAddress || undefined,
          });
        } else if (!selectedAddressId && saveToAddressBook) {
          await addAddress({
            ...address,
            label: cleanLabel,
            isDefault: makeDefaultAddress || savedAddresses.length === 0,
          });
        }

        if (syncProfileOnSubmit) {
          await updateCustomerProfile({ name: address.name, phone: address.phone });
        }
      }

      const orderService = getOrderService();
      const preview = await orderService.previewCheckout({
        items: activeItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId ?? null,
          quantity: i.quantity,
        })),
        pinCode: address.pinCode,
        state: address.state,
        city: address.city,
        couponCode: effectiveCouponCode,
        paymentMethod,
      });

      if (!preview.valid) {
        toast.error(preview.errors[0] ?? 'Please review your order items before checkout.');
        if (!isBuyNowMode) await loadCart();
        return;
      }
      setServerPreview(preview);

      const order = await orderService.createOrder({
        items: activeItems,
        shippingAddress: address,
        paymentMethod,
        couponCode: preview.couponCode ?? undefined,
        checkoutSource: isBuyNowMode ? 'buy_now' : 'cart',
        whatsappOptIn,
        whatsappPhone: whatsappOptIn ? (whatsappPhone.trim() || address.phone) : undefined,
      });

      if (paymentMethod === 'razorpay') {
        // Keep Cart untouched until payment capture is verified by backend!
        await runRazorpayCheckout(order, {
          name: address.name,
          email: address.email || customer?.email,
          contact: address.phone,
        });
        return;
      }

      // COD confirmed immediately on server
      if (!isBuyNowMode) {
        await loadCart();
      } else {
        try {
          sessionStorage.removeItem(BUY_NOW_STATE_KEY);
        } catch {
          // Ignore
        }
      }
      setPlacedOrder(order);
      toast.success(`Order ${order.orderNumber} placed!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
      submitLockRef.current = false;
    }
  };

  if (placedOrder) {
    return <OrderConfirmationCard order={placedOrder} />;
  }

  if (pendingPaymentOrder) {
    const isFailed = paymentIssue?.status === 'failed' || pendingPaymentOrder.paymentStatus === 'failed';
    const isProcessing = paymentIssue?.status === 'processing' || razorpayModalOpen || reconcilingPayment;
    const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
    const secs = String(remainingSeconds % 60).padStart(2, '0');

    return (
      <div className="max-w-2xl mx-auto px-4 py-10 sm:py-12">
        <div className="rounded-2xl border border-border bg-white p-6 sm:p-8 text-center space-y-5 shadow-sm">
          <div
            className={`h-16 w-16 rounded-full mx-auto flex items-center justify-center ${
              isFailed
                ? 'bg-red-50 text-error'
                : isProcessing
                  ? 'bg-emerald-50 text-primary'
                  : 'bg-amber-50 text-amber-700'
            }`}
          >
            {reconcilingPayment || razorpayModalOpen ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : (
              <AlertTriangle className="h-8 w-8" />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span
              className={`inline-block px-3 py-1 rounded-full border text-xs font-semibold ${
                isFailed
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : isProcessing
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {isFailed
                ? 'PAYMENT FAILED'
                : isProcessing
                  ? 'PROCESSING RAZORPAY PAYMENT'
                  : 'PAYMENT PENDING VERIFICATION'}
            </span>

            {paymentWindowExpiresAt && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cream border border-border text-xs font-mono font-bold text-primary"
                aria-label="10-minute payment window countdown"
              >
                <Clock className="h-3.5 w-3.5" />
                {mins}:{secs}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">
            {isFailed
              ? 'Complete Your Razorpay Payment'
              : isProcessing
                ? 'Razorpay Payment Window Active'
                : 'Finish Paying for Your Order'}
          </h1>

          <div className="rounded-xl bg-[#eef4ef] border border-[#cde0d1] px-4 py-3 text-xs sm:text-sm text-[#1f3b26] text-left">
            Please do not press Back or close this page while your payment is processing. If you
            return unexpectedly, we will automatically check your payment status.
          </div>

          <p className="text-sm text-text-secondary max-w-lg mx-auto">
            Order Reference:{' '}
            <strong className="font-mono text-text-primary">{pendingPaymentOrder.orderNumber}</strong>
            <br />
            Payable Amount:{' '}
            <strong className="text-primary">{formatPrice(pendingPaymentOrder.totalPaise)}</strong>
            {pendingPaymentOrder.razorpayOrderId && (
              <>
                <br />
                Razorpay Order ID:{' '}
                <strong className="font-mono text-text-primary">
                  {pendingPaymentOrder.razorpayOrderId}
                </strong>
              </>
            )}
          </p>

          {(paymentIssue?.message || pendingPaymentOrder.paymentFailureReason) && (
            <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-950 text-left">
              {paymentIssue?.message || pendingPaymentOrder.paymentFailureReason}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Button
              onClick={() => void handleRetryRazorpay()}
              loading={retryingPayment}
              disabled={reconcilingPayment || razorpayModalOpen}
              leftIcon={<RefreshCw className="h-4 w-4" />}
            >
              {isFailed ? 'Retry Razorpay Payment' : 'Pay Now with Razorpay'}
            </Button>
            <Button
              variant="outline"
              loading={reconcilingPayment}
              disabled={retryingPayment || razorpayModalOpen}
              onClick={() => void reconcileOrderStatus(pendingPaymentOrder.id, false)}
            >
              Check Payment Status
            </Button>
            <Button variant="ghost" onClick={() => navigate('/shop')}>
              Continue Shopping
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (activeItems.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <EmptyState
          title="Your bag is empty"
          description="Add products to your bag before proceeding to checkout."
          actionLabel="Continue Shopping"
          onAction={() => navigate('/shop')}
        />
      </div>
    );
  }

  const checkoutRedirectUrl = `/checkout${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;

  if ((env.dataMode === 'api' && isCustomerHydrated && !customer) || (isBuyNowUrl && isCustomerHydrated && !isAuthenticated)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-text-primary">Sign in to confirm delivery &amp; checkout</h1>
        <p className="text-sm text-text-secondary">
          Sign in or register so your selected product, saved delivery addresses, and order tracking stay linked securely to your account.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button onClick={() => navigate(`/login?redirect=${encodeURIComponent(checkoutRedirectUrl)}`)}>
            Sign In / Google
          </Button>
          <Button variant="outline" onClick={() => navigate(`/signup?redirect=${encodeURIComponent(checkoutRedirectUrl)}`)}>
            Create Account
          </Button>
        </div>
      </div>
    );
  }

  const hasAddressPreview = Boolean(
    liveAddress.name && liveAddress.houseNumber && liveAddress.city && liveAddress.pinCode,
  );
  const totalQtyCount = activeItems.reduce((s, i) => s + i.quantity, 0);

  return (
    <main className="chk-page-shell">
      <div className="chk-header-wrap">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span aria-hidden="true"> / </span>
          <Link to="/cart">Bag</Link>
          <span aria-hidden="true"> / </span>
          <span>Checkout</span>
        </nav>

        <div className="chk-title-bar">
          <div>
            <h1>Secure Checkout</h1>
            <p>
              {totalQtyCount} {totalQtyCount === 1 ? 'item' : 'items'} · Server-verified pricing,
              stock &amp; coupons
            </p>
          </div>
          <span className="chk-secure-pill">
            <ShieldCheck size={15} /> Protected Checkout
          </span>
        </div>
      </div>

      {customer && !customer.phone && (
        <div className="chk-alert-banner">
          <span>
            Your account does not have a mobile number saved yet. Complete your profile or enter your
            10-digit mobile number below before placing the order.
          </span>
          <Link to="/account?complete_profile=1&next=/checkout" className="text-link">
            Complete profile
          </Link>
        </div>
      )}

      {priceChanges && priceChanges.length > 0 && (
        <div className="chk-alert-banner">
          <AlertTriangle size={18} />
          <div>
            <strong>Some product prices changed since you added them:</strong>
            <ul>
              {priceChanges.map((p) => (
                <li key={p.itemId}>
                  {p.productName}: {formatPrice(p.oldPricePaise)} &rarr;{' '}
                  <strong>{formatPrice(p.newPricePaise)}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit, onInvalidSubmit)} className="chk-grid" noValidate>
        {/* ── LEFT COLUMN (Desktop: Address, Offers, Delivery, Cart Items) ── */}
        <div className="chk-left">
          {/* 1. Delivery Address & Address Book (Amazon / Flipkart Style) */}
          <section className="chk-card chk-card-address" aria-labelledby="chk-addr-heading">
            <div className="chk-card-head">
              <div className="chk-card-title">
                <MapPin size={17} />
                <h2 id="chk-addr-heading">Delivery Address</h2>
              </div>
              <div className="flex items-center gap-2">
                {savedAddresses.length > 0 && (
                  <button
                    type="button"
                    className="chk-change-btn"
                    onClick={handleStartAddNewAddress}
                  >
                    + Add New Address
                  </button>
                )}
                {hasAddressPreview && (
                  <button
                    type="button"
                    className="chk-change-btn"
                    onClick={() => setAddressEditing((v) => !v)}
                  >
                    {addressEditing ? 'Show Summary' : 'Edit'}
                  </button>
                )}
              </div>
            </div>

            {hasAddressPreview && !addressEditing && (
              <div className="chk-addr-preview">
                <div className="chk-addr-preview-top">
                  <div className="flex items-center gap-2">
                    <span className="chk-addr-type-badge">
                      {liveAddress.label || (liveAddress.addressType ? liveAddress.addressType.toUpperCase() : 'HOME')}
                    </span>
                    <strong>{liveAddress.name}</strong>
                  </div>
                  <span className="chk-addr-pin-tag">PIN {liveAddress.pinCode}</span>
                </div>
                <p>
                  {liveAddress.houseNumber}, {liveAddress.street}, {liveAddress.area}
                  {liveAddress.landmark ? `, ${liveAddress.landmark}` : ''}
                </p>
                <p>
                  {liveAddress.city}, {liveAddress.state} - {liveAddress.pinCode}
                </p>
                <p className="chk-addr-phone">Mobile: {liveAddress.phone}</p>
                {effectiveShippingQuote && (
                  <p className="text-xs text-primary font-medium pt-1">
                    DTDC {effectiveShippingQuote.tariffLabel} ({formatPrice(effectiveShippingPaise)})
                    {' · '}Estimated delivery: <strong>{effectiveShippingQuote.estimatedDelivery}</strong>
                  </p>
                )}
              </div>
            )}

            {savedAddresses.length > 0 && (
              <div className="chk-saved-list mt-3">
                <span className="chk-sub-label">Saved Delivery Addresses</span>
                <div className="chk-saved-grid">
                  {savedAddresses.map((addr, idx) => {
                    const key = addr.id ?? String(idx);
                    const isActive = (selectedAddressId ?? String(idx)) === key;
                    return (
                      <div
                        key={key}
                        className={`chk-saved-btn ${isActive ? 'is-active' : ''}`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr.id, idx)}
                          className="w-full text-left space-y-1 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="chk-addr-type-badge inline-flex items-center gap-1">
                              {addr.addressType === 'office' ? <Building2 size={11} /> : <Home size={11} />}
                              {addr.label || (addr.addressType ? addr.addressType.toUpperCase() : 'HOME')}
                            </span>
                            {addr.isDefault && <span className="chk-default-badge">Default</span>}
                          </div>
                          <span className="chk-saved-name block">{addr.name} · {addr.phone}</span>
                          <span className="block">
                            {addr.houseNumber}, {addr.street}, {addr.area}
                            {addr.landmark ? `, ${addr.landmark}` : ''}
                          </span>
                          <span className="block">
                            {addr.city}, {addr.state}
                            {addr.pinCode ? ` - ${addr.pinCode}` : ' · PIN to be confirmed'}
                          </span>
                          {(!addr.pinCode || addr.notes) && (
                            <span className="block text-[11px] text-[#8a5d19] pt-0.5">
                              {addr.pinCode ? addr.notes : 'PIN & spelling verification needed before live delivery'}
                            </span>
                          )}
                        </button>
                        <div className="flex flex-wrap items-center gap-3 pt-2 mt-2 border-t border-[var(--line)] text-[11.5px] font-medium">
                          <button
                            type="button"
                            className="text-[#7c5b27] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            onClick={() => handleStartEditAddress(addr)}
                          >
                            <Edit3 size={11} /> Edit
                          </button>
                          {!addr.isDefault && addr.id && (
                            <button
                              type="button"
                              className="text-[#5b5044] hover:underline cursor-pointer"
                              onClick={() => void setDefaultAddress(addr.id!).then(() => toast.success('Default address updated'))}
                            >
                              Set Default
                            </button>
                          )}
                          {addr.id && (
                            <button
                              type="button"
                              className="text-[#8b2f24] hover:underline inline-flex items-center gap-1 ml-auto cursor-pointer"
                              onClick={() =>
                                void removeAddress(addr.id!).then(() => {
                                  if (selectedAddressId === addr.id) setSelectedAddressId(undefined);
                                  toast.success('Address removed');
                                })
                              }
                            >
                              <Trash2 size={11} /> Delete
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={hasAddressPreview && !addressEditing ? 'hidden' : 'space-y-3 mt-4 pt-3 border-t border-[var(--line)]'}>
              <div className="flex items-center justify-between">
                <span className="chk-sub-label">
                  {editingAddressId ? 'Edit Delivery Address' : 'Enter Delivery & Recipient Details'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <span className="block text-xs font-medium mb-1">Address Type</span>
                  <div className="chk-addr-type-pills">
                    {(['home', 'office', 'other'] as AddressType[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        className={`chk-addr-type-pill ${liveAddress.addressType === t ? 'is-selected' : ''}`}
                        onClick={() => {
                          setValue('addressType', t);
                          if (!getValues('label')) {
                            setValue('label', t[0].toUpperCase() + t.slice(1));
                          }
                        }}
                      >
                        {t[0].toUpperCase() + t.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  label="Address Label (e.g. Home, Office)"
                  placeholder="Home / Office / Other"
                  {...register('label')}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Full Name *" {...register('name')} error={errors.name?.message} />
                <Input
                  label="Mobile Number *"
                  placeholder="10-digit mobile number"
                  {...register('phone')}
                  error={errors.phone?.message}
                />
              </div>

              {profileDiffers && (
                <label className="flex items-center gap-2 text-xs text-[#61523f] bg-[#f8f3e8] border border-[#e2d4b8] px-3 py-2 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncProfileOnSubmit}
                    onChange={(e) => setSyncProfileOnSubmit(e.target.checked)}
                    className="accent-primary"
                  />
                  <span>Also update my account profile name/mobile number with these details</span>
                </label>
              )}

              <Input
                label="Account Email (optional)"
                type="email"
                {...register('email')}
                error={errors.email?.message}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="House / Flat / Unit No. *"
                  {...register('houseNumber')}
                  error={errors.houseNumber?.message}
                />
                <Input
                  label="Building / Street *"
                  {...register('street')}
                  error={errors.street?.message}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Area / Locality *"
                  {...register('area')}
                  error={errors.area?.message}
                />
                <Input
                  label="Landmark (optional)"
                  placeholder="Near showroom, crossroad, etc."
                  {...register('landmark')}
                  error={errors.landmark?.message}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="City *" {...register('city')} error={errors.city?.message} />
                <Select
                  label="State *"
                  options={INDIAN_STATES}
                  {...register('state')}
                  error={errors.state?.message}
                />
                <Input
                  label="PIN Code *"
                  maxLength={6}
                  {...register('pinCode')}
                  error={errors.pinCode?.message}
                />
              </div>

              {customer && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#554c41]">
                    {!editingAddressId && (
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveToAddressBook}
                          onChange={(e) => setSaveToAddressBook(e.target.checked)}
                          className="accent-primary"
                        />
                        <span>Save to my address book</span>
                      </label>
                    )}
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={makeDefaultAddress}
                        onChange={(e) => setMakeDefaultAddress(e.target.checked)}
                        className="accent-primary"
                      />
                      <span>Set as default address</span>
                    </label>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={savingAddrInline}
                    onClick={() => void handleSubmit(handleSaveAddressInline, onInvalidSubmit)()}
                  >
                    {editingAddressId ? 'Update Saved Address' : 'Save Address'}
                  </Button>
                </div>
              )}
            </div>
          </section>

          {/* 2. Delivery Estimate */}
          <section className="chk-card chk-card-delivery" aria-labelledby="chk-delivery-heading">
            <div className="chk-card-head">
              <div className="chk-card-title">
                <Truck size={17} />
                <h2 id="chk-delivery-heading">DTDC Delivery Estimate</h2>
              </div>
              <span className="chk-shipping-pill">
                {effectiveShippingQuote
                  ? `${effectiveShippingQuote.tariffLabel} · ${formatPrice(effectiveShippingPaise)}`
                  : previewLoading
                    ? 'Calculating…'
                    : 'Enter PIN (₹28–₹58)'}
              </span>
            </div>
            {effectiveShippingQuote ? (
              <p className="chk-delivery-copy">
                Courier: <strong>{effectiveShippingQuote.courierName}</strong> ({effectiveShippingQuote.tariffLabel})
                {liveAddress.pinCode ? ` for PIN ${liveAddress.pinCode}` : ''}. Estimated delivery:{' '}
                <strong>{effectiveShippingQuote.estimatedDelivery}</strong> (estimated duration, not a guaranteed delivery date).
              </p>
            ) : (
              <p className="chk-delivery-copy">
                Enter your 6-digit delivery PIN code above to calculate your exact DTDC B2C Smart
                Express delivery charge and estimated delivery duration.
              </p>
            )}
          </section>

          {/* 4. Cart or Buy Now Items with Quantity & Removal Controls */}
          <section className="chk-card chk-card-items" aria-labelledby="chk-items-heading">
            <div className="chk-card-head">
              <div className="chk-card-title">
                <h2 id="chk-items-heading">
                  {isBuyNowMode ? 'Buy Now Item' : 'Order Items'} ({totalQtyCount})
                </h2>
              </div>
              {isBuyNowMode ? (
                <span className="text-xs text-text-secondary">
                  Direct purchase (your saved cart stays unchanged)
                </span>
              ) : (
                <Link to="/cart" className="chk-link-subtle">
                  Edit in Bag
                </Link>
              )}
            </div>

            <div className="chk-items-list">
              {activeItems.map((item) => {
                const prod = productMap.get(item.productId);
                const variant = item.variantId
                  ? prod?.variants.find((v) => v.id === item.variantId)
                  : undefined;
                const unitMrp = item.mrpPaise || variant?.mrpPaise || prod?.mrpPaise || item.pricePaise;
                const disc = calcDiscountPercent(unitMrp, item.pricePaise);
                const maxStock = variant?.stock ?? prod?.stock ?? 50;
                const isBusy = busyItemId === item.id;

                return (
                  <article key={item.id} className="chk-item-row">
                    <div className="chk-item-thumb">
                      {prod?.images[0] ? (
                        <img src={prod.images[0]} alt={prod.name} width={88} height={88} />
                      ) : (
                        <ProductVisual
                          name={prod?.name ?? 'Product'}
                          categoryId={prod?.categoryId}
                          variantLabel={variant?.name?.trim() || undefined}
                        />
                      )}
                    </div>

                    <div className="chk-item-info">
                      <div className="chk-item-top">
                        <div>
                          {prod?.slug ? (
                            <Link to={`/product/${prod.slug}`} className="chk-item-title">
                              {prod.name}
                            </Link>
                          ) : (
                            <p className="chk-item-title">{prod?.name ?? 'Ayurvedic Product'}</p>
                          )}
                          <p className="chk-item-variant">
                            {variant?.name?.trim()
                              ? `${variant.name.trim()} · Qty ${item.quantity}`
                              : `Qty ${item.quantity}`}
                          </p>
                        </div>

                        <div className="chk-item-line-total">
                          {formatPrice(item.pricePaise * item.quantity)}
                        </div>
                      </div>

                      <div className="chk-item-price-row">
                        <span className="chk-item-selling">{formatPrice(item.pricePaise)}</span>
                        {unitMrp > item.pricePaise && disc > 0 && (
                          <>
                            <span className="chk-item-mrp">{formatPrice(unitMrp)}</span>
                            <span className="chk-item-disc">{disc}% OFF</span>
                          </>
                        )}
                      </div>

                      <div className="chk-item-controls">
                        <div className="pdp-qty-stepper chk-qty-stepper">
                          <button
                            type="button"
                            className="pdp-qty-step-btn"
                            aria-label={`Decrease quantity for ${prod?.name ?? 'item'}`}
                            disabled={isBusy || item.quantity <= 1}
                            onClick={() => void handleItemQtyChange(item.id, item.quantity - 1)}
                          >
                            <Minus size={13} />
                          </button>
                          <span className="chk-qty-val" aria-label="Item quantity">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            className="pdp-qty-step-btn"
                            aria-label={`Increase quantity for ${prod?.name ?? 'item'}`}
                            disabled={isBusy || item.quantity >= maxStock}
                            onClick={() => void handleItemQtyChange(item.id, item.quantity + 1)}
                          >
                            <Plus size={13} />
                          </button>
                        </div>

                        <button
                          type="button"
                          className="chk-remove-btn"
                          disabled={isBusy}
                          onClick={() => void handleItemRemove(item.id)}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* ── RIGHT COLUMN (Desktop: Savings, Coupons, Add-on, Summary, Payment, CTA) ── */}
        <div className="chk-right">
          {/* 1. Savings Summary Banner */}
          {totalSavingsPaise > 0 && (
            <div className="chk-savings-banner chk-card-savings" role="status">
              <Sparkles size={16} />
              <span>
                You save <strong>{formatPrice(totalSavingsPaise)}</strong> on this order
              </span>
            </div>
          )}

          {/* 2. Offer Code Input (manual entry only, no suggested coupons) */}
          <section className="chk-card chk-card-coupons" aria-labelledby="chk-coupon-heading">
            <div className="chk-card-title mb-2.5">
              <Tag size={15} />
              <strong id="chk-coupon-heading">Offer Code</strong>
            </div>

            {effectiveCouponCode ? (
              <div className="chk-coupon-applied-box">
                <div>
                  <span className="chk-applied-code">{effectiveCouponCode}</span>
                  <span className="chk-applied-saved">
                    Saved {formatPrice(effectiveCouponDiscountPaise)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={applyingCoupon}
                  onClick={() => void handleRemoveCoupon()}
                  className="chk-coupon-remove-btn"
                >
                  <X size={14} /> Remove
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="chk-coupon-input-row">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value);
                      setCouponError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleApplyCoupon();
                      }
                    }}
                    placeholder="Enter offer code"
                    aria-label="Offer code"
                  />
                  <button
                    type="button"
                    disabled={applyingCoupon || !couponInput.trim()}
                    onClick={() => void handleApplyCoupon()}
                    className="chk-coupon-apply-btn"
                  >
                    {applyingCoupon ? 'Checking…' : 'Apply Code'}
                  </button>
                </div>

                {couponError && (
                  <p className="chk-coupon-error" role="alert">
                    {couponError}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 4. Optional Authentic Product Add-on (if published product not in cart) */}
          {recommendedProducts.length > 0 && (
            <section className="chk-card chk-card-upsell" aria-label="Recommended addition">
              <span className="chk-sub-label">Complete Your Ritual</span>
              {recommendedProducts.slice(0, 1).map((rec) => {
                const defVar = rec.variants.find((v) => v.isDefault) ?? rec.variants[0];
                const recPrice = defVar?.pricePaise ?? rec.pricePaise;
                return (
                  <div key={rec.id} className="chk-upsell-row">
                    {rec.images[0] && (
                      <img src={rec.images[0]} alt={rec.name} width={52} height={52} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="chk-upsell-name">{rec.name}</p>
                      <span className="chk-upsell-price">{formatPrice(recPrice)}</span>
                    </div>
                    <button
                      type="button"
                      className="chk-chip-apply-btn"
                      onClick={() =>
                        void addItem(rec.id, defVar?.id, 1, {
                          pricePaise: recPrice,
                          mrpPaise: defVar?.mrpPaise ?? rec.mrpPaise,
                        }).then(() => toast.success(`Added ${rec.name}`))
                      }
                    >
                      + Add
                    </button>
                  </div>
                );
              })}
            </section>
          )}

          {/* 5, 6, 7, 8, 9. Complete Order Summary */}
          <section
            className="chk-card chk-card-summary"
            id="chk-price-summary"
            aria-labelledby="chk-summary-heading"
          >
            <div className="chk-card-head">
              <div className="chk-card-title">
                <h2 id="chk-summary-heading">Order Summary</h2>
              </div>
            </div>

            <div className="chk-summary-rows">
              {catalogSavingsPaise > 0 && (
                <>
                  <div className="chk-summary-line">
                    <span>Total MRP</span>
                    <span>{formatPrice(totalMrpPaise)}</span>
                  </div>
                  <div className="chk-summary-line is-discount">
                    <span>Discount on MRP</span>
                    <span>−{formatPrice(catalogSavingsPaise)}</span>
                  </div>
                </>
              )}

              <div className="chk-summary-line">
                <span>Subtotal ({totalQtyCount} {totalQtyCount === 1 ? 'item' : 'items'})</span>
                <span>{formatPrice(effectiveSubtotalPaise)}</span>
              </div>

              {effectiveCouponDiscountPaise > 0 && (
                <div className="chk-summary-line is-discount">
                  <span>Coupon Discount ({effectiveCouponCode})</span>
                  <span>−{formatPrice(effectiveCouponDiscountPaise)}</span>
                </div>
              )}

              <div className="chk-summary-line">
                <span>
                  DTDC Delivery{effectiveShippingQuote ? ` (${effectiveShippingQuote.tariffLabel})` : ''}
                </span>
                <span>
                  {effectiveShippingQuote
                    ? formatPrice(effectiveShippingPaise)
                    : 'Enter PIN'}
                </span>
              </div>

              {effectiveShippingQuote && (
                <div className="chk-summary-line">
                  <span>Estimated Delivery</span>
                  <span>{effectiveShippingQuote.estimatedDelivery}</span>
                </div>
              )}

              {codFee > 0 && (
                <div className="chk-summary-line">
                  <span>COD Handling Fee</span>
                  <span>{formatPrice(codFee)}</span>
                </div>
              )}

              <div className="chk-summary-total">
                <span>Final Payable Amount</span>
                <strong>{formatPrice(finalTotal)}</strong>
              </div>
            </div>
          </section>

          {/* 9b. WhatsApp Order & Delivery Updates Opt-In */}
          <section className="chk-card" aria-labelledby="chk-whatsapp-heading">
            <div className="chk-card-head">
              <div className="chk-card-title">
                <MessageCircle size={17} />
                <h2 id="chk-whatsapp-heading">WhatsApp Updates</h2>
              </div>
            </div>
            <label className="flex items-start gap-2.5 text-xs sm:text-sm text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
                className="mt-0.5 accent-primary"
              />
              <span>
                Send order acceptance &amp; DTDC delivery updates on WhatsApp
              </span>
            </label>
            {whatsappOptIn && (
              <div className="mt-3">
                <Input
                  label="WhatsApp Mobile Number"
                  placeholder="10-digit WhatsApp number"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  helperText="We send updates only for your confirmed order milestones."
                />
              </div>
            )}
          </section>

          {/* 10. Payment Method Selection */}
          <section className="chk-card chk-card-payment" aria-labelledby="chk-payment-heading">
            <div className="chk-card-head">
              <div className="chk-card-title">
                <CreditCard size={17} />
                <h2 id="chk-payment-heading">Payment Method</h2>
              </div>
            </div>

            <div className="space-y-3">
              {settings?.codAvailable !== false && (
                <label
                  className={`chk-payment-option ${paymentMethod === 'cod' ? 'is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                  />
                  <div className="flex-1">
                    <div className="chk-payment-title-row">
                      <span>
                        <Truck size={15} /> Cash on Delivery (COD)
                      </span>
                      {(settings?.codChargePaise ?? 0) > 0 && (
                        <small>+{formatPrice(settings!.codChargePaise)} fee</small>
                      )}
                    </div>
                    <p>Pay securely in cash or UPI upon delivery.</p>
                  </div>
                </label>
              )}

              <label
                className={`chk-payment-option ${paymentMethod === 'razorpay' ? 'is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => setPaymentMethod('razorpay')}
                />
                <div className="flex-1">
                  <div className="chk-payment-title-row">
                    <span>
                      <CreditCard size={15} /> Online Payment (Razorpay)
                    </span>
                    <small className="chk-razorpay-tag">Verified Checkout</small>
                  </div>
                  <p>
                    Server creates and verifies your Razorpay order for {formatPrice(finalTotal)}.
                  </p>
                </div>
              </label>
            </div>
          </section>

          {/* 11. Desktop Place Order / Pay Now CTA */}
          <div className="chk-desktop-submit-wrap">
            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="chk-submit-btn"
            >
              {submitting
                ? 'Processing Order…'
                : paymentMethod === 'razorpay'
                  ? `Pay Now · ${formatPrice(finalTotal)}`
                  : `Place Order · ${formatPrice(finalTotal)}`}
            </button>
            <p className="chk-trust-footnote">
              <ShieldCheck size={15} />
              <span>
                {env.dataMode === 'api'
                  ? 'All prices, coupons & inventory are verified server-side prior to confirmation.'
                  : 'Demonstration mode: orders save locally in your browser.'}
              </span>
            </p>
          </div>
        </div>

        {/* ── Mobile Fixed Bottom Checkout Bar (Flipkart-style) ─── */}
        <div className="chk-mobile-sticky-bar" role="region" aria-label="Mobile checkout total and place order">
          <a href="#chk-price-summary" className="chk-mobile-total-link">
            <strong>{formatPrice(finalTotal)}</strong>
            <span>View Price Details</span>
          </a>

          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className="chk-mobile-place-btn"
          >
            {submitting
              ? 'Processing…'
              : paymentMethod === 'razorpay'
                ? 'Pay Now'
                : 'Place Order'}
          </button>
        </div>
      </form>
    </main>
  );
};
