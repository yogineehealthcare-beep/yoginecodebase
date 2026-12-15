import type {
  Address, CartItem, Coupon, Customer, FulfillmentStatus, Order, OrderItem,
  PaginatedResponse, PaymentStatus, Product, RefundStatus, SiteSettings,
} from '../../types';
import {
  canCustomerCancelOrder, canCustomerRequestReturn, canTransitionOrderStatus,
  delay, generateId, generateOrderNumber, lineTotal,
} from '../../utils';
import type {
  CheckoutPreviewResult,
  CheckoutValidationResult,
  IAdminOrderService,
  IOrderService,
  OrderFilters,
} from '../contracts';
import { logAdminActivity } from './mockActivityLog';
import { MockCartService } from './mockCartService';
import { seedCoupons, seedCustomers, seedOrders, seedProducts, seedSettings } from './seedData';
import { broadcastChange, getStored, setStored } from './storage';

const ORDERS_KEY = 'orders';

function loadOrders(): Order[] {
  return getStored<Order[]>(ORDERS_KEY, seedOrders);
}

function saveOrders(list: Order[]): void {
  setStored(ORDERS_KEY, list);
  broadcastChange('orders');
}

export class MockOrderService implements IOrderService, IAdminOrderService {
  private cartService = new MockCartService();

  async getMyOrders(): Promise<Order[]> {
    await delay(150);
    const activeCustomer = getStored<Customer | null>('auth_customer', null);
    const all = loadOrders();
    if (!activeCustomer) return [];
    return all
      .filter((o) => o.customerId === activeCustomer.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async previewCheckout(data: {
    items: { productId: string; variantId?: string | null; quantity: number }[];
    pinCode?: string;
    state?: string;
    city?: string;
    couponCode?: string;
    paymentMethod?: 'razorpay' | 'cod';
  }): Promise<CheckoutPreviewResult> {
    await delay(100);
    const products = getStored<Product[]>('products', seedProducts);
    const settings = getStored<SiteSettings>('settings', seedSettings);
    const items = data.items.map((line) => {
      const p = products.find((x) => x.id === line.productId);
      const v = line.variantId ? p?.variants.find((vx) => vx.id === line.variantId) : undefined;
      return {
        productId: line.productId,
        variantId: line.variantId ?? null,
        productName: p?.name ?? 'Product',
        variantName: v?.name ?? null,
        quantity: line.quantity,
        pricePaise: v?.pricePaise ?? p?.pricePaise ?? 0,
        mrpPaise: v?.mrpPaise ?? p?.mrpPaise ?? 0,
        stock: v?.stock ?? p?.stock ?? 0,
        image: p?.images[0] ?? '',
      };
    });
    const subtotalPaise = items.reduce((s, i) => s + i.pricePaise * i.quantity, 0);
    const mrpTotalPaise = items.reduce((s, i) => s + Math.max(i.pricePaise, i.mrpPaise) * i.quantity, 0);
    const shippingPaise = data.pinCode ? 3000 : 0;
    const codChargePaise = data.paymentMethod === 'cod' ? settings.codChargePaise : 0;
    return {
      valid: items.length > 0,
      errors: [],
      items,
      subtotalPaise,
      mrpTotalPaise,
      couponCode: data.couponCode ?? null,
      couponDiscountPaise: 0,
      shippingQuote: data.pinCode
        ? {
            validPin: true,
            pinCode: data.pinCode,
            courierName: 'DTDC B2C Smart Express',
            tariffCode: 'regional',
            tariffLabel: 'Regional – Maharashtra',
            baseShippingPaise: 3000,
            surchargePaise: 0,
            taxPaise: 0,
            shippingPaise: 3000,
            estimateGroup: 'rest_of_maharashtra',
            estimatedDelivery: '3–4 days',
            matchedDistrict: data.city ?? '',
            matchedState: data.state ?? 'Maharashtra',
          }
        : null,
      shippingPaise,
      codChargePaise,
      totalPaise: subtotalPaise + shippingPaise + codChargePaise,
    };
  }

  async getAttempts(filters: OrderFilters = {}): Promise<PaginatedResponse<Order>> {
    return this.getAll(filters);
  }

  async getOrderById(id: string): Promise<Order | null> {
    await delay(100);
    const all = loadOrders();
    return all.find((o) => o.id === id || o.orderNumber === id) ?? null;
  }

  async validateCheckout(couponCode?: string): Promise<CheckoutValidationResult> {
    await delay(150);
    const cart = await this.cartService.revalidateCart();
    const errors: string[] = [];

    if (cart.items.length === 0) {
      errors.push('Your cart is empty.');
    }
    if (couponCode && !cart.couponCode) {
      errors.push(`Coupon "${couponCode}" is no longer valid for this cart.`);
    }

    return {
      valid: errors.length === 0,
      cart,
      errors,
      priceChanged: Boolean(cart.priceChanges && cart.priceChanges.length > 0),
    };
  }

  async createOrder(data: {
    items: CartItem[];
    shippingAddress: Address;
    paymentMethod: 'razorpay' | 'cod';
    couponCode?: string;
  }): Promise<Order> {
    await delay(250);
    const products = getStored<Product[]>('products', seedProducts);
    const settings = getStored<SiteSettings>('settings', seedSettings);
    const activeCustomer = getStored<Customer | null>('auth_customer', seedCustomers[0]);

    if (data.paymentMethod === 'cod' && !settings.codAvailable) {
      throw new Error('Cash on Delivery is currently disabled.');
    }

    const revalidated = await this.cartService.revalidateCart();
    if (revalidated.items.length === 0) {
      throw new Error('Cannot place an order with an empty cart.');
    }

    const orderItems: OrderItem[] = [];
    for (const item of revalidated.items) {
      const product = products.find((p) => p.id === item.productId && p.status === 'published');
      if (!product) throw new Error('One of the products in your cart is unavailable.');

      const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
      const availableStock = variant ? variant.stock : product.stock;
      if (availableStock < item.quantity) {
        throw new Error(`Insufficient stock for ${product.name}. Available: ${availableStock}`);
      }

      const unitPrice = variant ? variant.pricePaise : product.pricePaise;
      const unitMrp = variant ? variant.mrpPaise : product.mrpPaise;

      orderItems.push({
        productId: product.id,
        variantId: variant?.id,
        productName: product.name,
        variantName: variant?.name?.trim() || undefined,
        quantity: item.quantity,
        pricePaise: unitPrice,
        mrpPaise: unitMrp,
        image: product.images[0] ?? '',
      });

      // Deduct stock in local demo store
      if (variant) {
        variant.stock = Math.max(0, variant.stock - item.quantity);
        product.stock = product.variants.reduce((acc, v) => acc + v.stock, 0);
      } else {
        product.stock = Math.max(0, product.stock - item.quantity);
      }
    }

    setStored('products', products);
    broadcastChange('products');

    // Increment coupon usage if applied
    if (revalidated.couponCode) {
      const coupons = getStored<Coupon[]>('coupons', seedCoupons);
      const couponIdx = coupons.findIndex((c) => c.code === revalidated.couponCode);
      if (couponIdx >= 0) {
        coupons[couponIdx] = {
          ...coupons[couponIdx],
          usedCount: coupons[couponIdx].usedCount + 1,
        };
        setStored('coupons', coupons);
        broadcastChange('coupons');
      }
    }

    const subtotalPaise = orderItems.reduce((sum, i) => sum + lineTotal(i.pricePaise, i.quantity), 0);
    const codChargePaise = data.paymentMethod === 'cod' ? settings.codChargePaise : 0;
    const totalPaise =
      Math.max(0, subtotalPaise - revalidated.couponDiscountPaise) +
      revalidated.shippingPaise +
      codChargePaise;

    const now = new Date().toISOString();
    const order: Order = {
      id: `ord-${generateId().slice(0, 8)}`,
      orderNumber: generateOrderNumber(),
      customerId: activeCustomer?.id ?? 'cust-demo-1',
      items: orderItems,
      subtotalPaise,
      shippingPaise: revalidated.shippingPaise,
      codChargePaise,
      couponCode: revalidated.couponCode,
      couponDiscountPaise: revalidated.couponDiscountPaise,
      totalPaise,
      paymentMethod: data.paymentMethod,
      paymentStatus: data.paymentMethod === 'razorpay' ? 'paid' : 'pending',
      refundStatus: 'none',
      fulfillmentStatus: 'placed',
      statusHistory: [
        {
          fromStatus: '',
          toStatus: 'placed',
          timestamp: now,
          note:
            data.paymentMethod === 'razorpay'
              ? 'Demo order placed (Simulated Razorpay payment — live gateway pending).'
              : 'Demo order placed with Cash on Delivery.',
        },
      ],
      shippingAddress: data.shippingAddress,
      razorpayOrderId: data.paymentMethod === 'razorpay' ? `order_demo_${Date.now()}` : undefined,
      razorpayPaymentId: data.paymentMethod === 'razorpay' ? `pay_demo_${Date.now()}` : undefined,
      isDemoOrder: true,
      createdAt: now,
      updatedAt: now,
    };

    const existing = loadOrders();
    saveOrders([order, ...existing]);
    await this.cartService.clearCart();
    return order;
  }

  async requestCancellation(orderId: string, reason: string): Promise<Order> {
    await delay(180);
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      throw new Error('Please enter a valid cancellation reason (at least 3 characters).');
    }
    const all = loadOrders();
    const idx = all.findIndex((o) => o.id === orderId);
    if (idx === -1) throw new Error('Order not found');
    const order = all[idx];
    if (!canCustomerCancelOrder(order.fulfillmentStatus)) {
      throw new Error('This order can no longer be requested for cancellation.');
    }
    if (order.cancellationRequest?.status === 'requested') {
      throw new Error('A cancellation request is already pending admin review for this order.');
    }
    const now = new Date().toISOString();
    const updated: Order = {
      ...order,
      cancellationRequest: {
        id: `cr-${order.id}`,
        orderId: order.id,
        customerId: order.customerId,
        reason: trimmed,
        status: 'requested',
        statusLabel: 'Cancellation Requested',
        requestedAt: now,
      },
      statusHistory: [
        ...order.statusHistory,
        {
          fromStatus: order.fulfillmentStatus,
          toStatus: order.fulfillmentStatus,
          timestamp: now,
          note: `Cancellation Requested: ${trimmed}`,
          actorType: 'customer',
        },
      ],
      updatedAt: now,
    };
    all[idx] = updated;
    saveOrders(all);
    return updated;
  }

  async requestReturn(orderId: string, reason: string): Promise<Order> {
    await delay(180);
    const all = loadOrders();
    const idx = all.findIndex((o) => o.id === orderId);
    if (idx === -1) throw new Error('Order not found');
    const order = all[idx];
    if (!canCustomerRequestReturn(order.fulfillmentStatus)) {
      throw new Error('Return can only be requested for delivered orders.');
    }
    const now = new Date().toISOString();
    const updated: Order = {
      ...order,
      fulfillmentStatus: 'return_requested',
      refundStatus: 'requested',
      refundNote: reason,
      statusHistory: [
        ...order.statusHistory,
        {
          fromStatus: order.fulfillmentStatus,
          toStatus: 'return_requested',
          timestamp: now,
          note: reason ? `Return requested: ${reason}` : 'Return requested by customer.',
        },
      ],
      updatedAt: now,
    };
    all[idx] = updated;
    saveOrders(all);
    return updated;
  }

  // ── Admin methods ─────────────────────────────
  async getAll(filters: OrderFilters = {}): Promise<PaginatedResponse<Order>> {
    await delay(150);
    let list = [...loadOrders()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    if (filters.status) {
      list = list.filter((o) => o.fulfillmentStatus === filters.status);
    }
    if (filters.paymentStatus) {
      list = list.filter((o) => o.paymentStatus === filters.paymentStatus);
    }
    if (filters.cancellationStatus) {
      if (filters.cancellationStatus === 'any') {
        list = list.filter((o) => Boolean(o.cancellationRequest));
      } else {
        list = list.filter((o) => o.cancellationRequest?.status === filters.cancellationStatus);
      }
    }
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.shippingAddress.name.toLowerCase().includes(q) ||
          o.shippingAddress.phone.includes(q),
      );
    }
    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom).getTime();
      list = list.filter((o) => new Date(o.createdAt).getTime() >= from);
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo).getTime() + 86400000;
      list = list.filter((o) => new Date(o.createdAt).getTime() <= to);
    }

    const page = filters.page ?? 1;
    const perPage = filters.perPage ?? 15;
    const total = list.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const safePage = Math.min(Math.max(1, page), lastPage);
    const start = (safePage - 1) * perPage;

    return {
      data: list.slice(start, start + perPage),
      meta: { currentPage: safePage, lastPage, perPage, total },
    };
  }

  async getById(id: string): Promise<Order | null> {
    return this.getOrderById(id);
  }

  async updateStatus(id: string, status: FulfillmentStatus, note?: string): Promise<Order> {
    await delay(180);
    const all = loadOrders();
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('Order not found');

    const current = all[idx];
    if (!canTransitionOrderStatus(current.fulfillmentStatus, status)) {
      throw new Error(
        `Invalid status transition from "${current.fulfillmentStatus}" to "${status}".`,
      );
    }

    const now = new Date().toISOString();
    const updated: Order = {
      ...current,
      fulfillmentStatus: status,
      statusHistory: [
        ...current.statusHistory,
        {
          fromStatus: current.fulfillmentStatus,
          toStatus: status,
          timestamp: now,
          note: note?.trim() || undefined,
          adminId: 'admin-1',
        },
      ],
      updatedAt: now,
    };

    all[idx] = updated;
    saveOrders(all);
    logAdminActivity(
      'Order Status Updated',
      `Order ${updated.orderNumber}: ${current.fulfillmentStatus} → ${status}`,
    );
    return updated;
  }

  async updatePaymentStatus(id: string, status: PaymentStatus): Promise<Order> {
    await delay(150);
    const all = loadOrders();
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('Order not found');
    const current = all[idx];

    if (current.paymentMethod === 'razorpay' && status !== 'refunded') {
      throw new Error(
        'Razorpay payment status is controlled by backend signature/webhook verification.',
      );
    }

    const updated: Order = {
      ...current,
      paymentStatus: status,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    saveOrders(all);
    logAdminActivity(
      'Payment Status Updated',
      `Order ${updated.orderNumber} payment marked ${status}`,
    );
    return updated;
  }

  async updateRefundStatus(id: string, status: RefundStatus, note?: string): Promise<Order> {
    await delay(150);
    const all = loadOrders();
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('Order not found');
    const current = all[idx];
    const updated: Order = {
      ...current,
      refundStatus: status,
      refundNote: note ?? current.refundNote,
      paymentStatus: status === 'refunded' ? 'refunded' : current.paymentStatus,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    saveOrders(all);
    logAdminActivity('Refund Status Updated', `Order ${updated.orderNumber} refund: ${status}`);
    return updated;
  }

  async approveCancellationRequest(id: string, adminResponse?: string): Promise<Order> {
    await delay(150);
    const all = loadOrders();
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('Order not found');
    const current = all[idx];
    if (!current.cancellationRequest || current.cancellationRequest.status !== 'requested') {
      throw new Error('No pending cancellation request exists for this order.');
    }
    const now = new Date().toISOString();
    const note = adminResponse?.trim() || 'Cancellation approved by store admin.';
    const updated: Order = {
      ...current,
      fulfillmentStatus: 'cancelled',
      refundStatus:
        current.paymentStatus === 'paid' && current.refundStatus === 'none'
          ? 'requested'
          : current.refundStatus,
      cancellationRequest: {
        ...current.cancellationRequest,
        status: 'approved',
        statusLabel: 'Approved',
        adminResponse: note,
        reviewedAt: now,
      },
      statusHistory: [
        ...current.statusHistory,
        {
          fromStatus: current.fulfillmentStatus,
          toStatus: 'cancelled',
          timestamp: now,
          note: `Cancellation request approved: ${note}`,
          actorType: 'admin_dashboard',
        },
      ],
      updatedAt: now,
    };
    all[idx] = updated;
    saveOrders(all);
    return updated;
  }

  async rejectCancellationRequest(id: string, adminResponse?: string): Promise<Order> {
    await delay(150);
    const all = loadOrders();
    const idx = all.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('Order not found');
    const current = all[idx];
    if (!current.cancellationRequest || current.cancellationRequest.status !== 'requested') {
      throw new Error('No pending cancellation request exists for this order.');
    }
    const now = new Date().toISOString();
    const note = adminResponse?.trim() || 'Cancellation request declined; order remains active.';
    const updated: Order = {
      ...current,
      cancellationRequest: {
        ...current.cancellationRequest,
        status: 'rejected',
        statusLabel: 'Rejected',
        adminResponse: note,
        reviewedAt: now,
      },
      statusHistory: [
        ...current.statusHistory,
        {
          fromStatus: current.fulfillmentStatus,
          toStatus: current.fulfillmentStatus,
          timestamp: now,
          note: `Cancellation request rejected: ${note}`,
          actorType: 'admin_dashboard',
        },
      ],
      updatedAt: now,
    };
    all[idx] = updated;
    saveOrders(all);
    return updated;
  }
}
