import type { CartItem, Coupon, Paise, Product } from '../../types';
import { calculateCouponDiscount, delay, formatPrice, generateId } from '../../utils';
import type { IAdminCouponService, ICouponService } from '../contracts';
import { logAdminActivity } from './mockActivityLog';
import { seedCoupons, seedProducts } from './seedData';
import { broadcastChange, getStored, setStored } from './storage';

const KEY = 'coupons';

function loadCoupons(): Coupon[] {
  return getStored<Coupon[]>(KEY, seedCoupons);
}

function saveCoupons(list: Coupon[]): void {
  setStored(KEY, list);
  broadcastChange('coupons');
}

export class MockCouponService implements ICouponService, IAdminCouponService {
  async getActive(): Promise<Coupon[]> {
    await delay(100);
    const now = Date.now();
    return loadCoupons().filter(
      (c) =>
        c.isActive &&
        c.usedCount < c.usageLimit &&
        (!c.startDate || new Date(c.startDate).getTime() <= now) &&
        (!c.expiryDate || new Date(c.expiryDate).getTime() >= now),
    );
  }

  async validate(
    code: string,
    subtotalPaise: Paise,
    items?: CartItem[],
  ): Promise<{ valid: boolean; discount: Paise; message: string }> {
    await delay(150);
    const normalized = code.trim().toUpperCase();
    if (!normalized) {
      return { valid: false, discount: 0, message: 'Please enter a coupon code.' };
    }

    const coupon = loadCoupons().find((c) => c.code.toUpperCase() === normalized);
    if (!coupon) {
      return { valid: false, discount: 0, message: 'Invalid coupon code.' };
    }
    if (!coupon.isActive) {
      return { valid: false, discount: 0, message: 'This coupon is currently disabled.' };
    }

    const now = Date.now();
    if (now < new Date(coupon.startDate).getTime()) {
      return { valid: false, discount: 0, message: 'This coupon is not active yet.' };
    }
    if (now > new Date(coupon.expiryDate).getTime()) {
      return { valid: false, discount: 0, message: 'This coupon has expired.' };
    }
    if (coupon.usedCount >= coupon.usageLimit) {
      return { valid: false, discount: 0, message: 'This coupon has reached its usage limit.' };
    }

    // Calculate eligible subtotal if restricted by productIds or categoryIds
    let eligibleSubtotal = subtotalPaise;
    const hasProductRestrict = (coupon.productIds?.length ?? 0) > 0;
    const hasCategoryRestrict = (coupon.categoryIds?.length ?? 0) > 0;

    if ((hasProductRestrict || hasCategoryRestrict) && items && items.length > 0) {
      const products = getStored<Product[]>('products', seedProducts);
      eligibleSubtotal = items.reduce((sum, item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return sum;
        const matchProd = hasProductRestrict && coupon.productIds!.includes(prod.id);
        const matchCat = hasCategoryRestrict && coupon.categoryIds!.includes(prod.categoryId);
        if ((hasProductRestrict && !hasCategoryRestrict && matchProd) ||
            (!hasProductRestrict && hasCategoryRestrict && matchCat) ||
            (hasProductRestrict && hasCategoryRestrict && (matchProd || matchCat))) {
          return sum + item.pricePaise * item.quantity;
        }
        return sum;
      }, 0);

      if (eligibleSubtotal === 0) {
        return {
          valid: false,
          discount: 0,
          message: 'Coupon is not applicable to the items in your cart.',
        };
      }
    }

    if (eligibleSubtotal < coupon.minOrderPaise) {
      return {
        valid: false,
        discount: 0,
        message: `Minimum order of ${formatPrice(coupon.minOrderPaise)} required for this coupon.`,
      };
    }

    const discount = calculateCouponDiscount(
      eligibleSubtotal,
      coupon.discountType,
      coupon.discountValue,
      coupon.maxDiscountPaise,
    );

    return {
      valid: true,
      discount,
      message: `Coupon ${coupon.code} applied! You save ${formatPrice(discount)}.`,
    };
  }

  async getAll(): Promise<Coupon[]> {
    await delay(120);
    return loadCoupons();
  }

  async create(
    data: Omit<Coupon, 'id' | 'usedCount' | 'createdAt' | 'updatedAt'>,
  ): Promise<Coupon> {
    await delay(180);
    const all = loadCoupons();
    const normalizedCode = data.code.trim().toUpperCase();
    if (all.some((c) => c.code.toUpperCase() === normalizedCode)) {
      throw new Error(`Coupon code "${normalizedCode}" already exists.`);
    }
    const now = new Date().toISOString();
    const coupon: Coupon = {
      ...data,
      code: normalizedCode,
      id: `coup-${generateId().slice(0, 8)}`,
      usedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    saveCoupons([coupon, ...all]);
    logAdminActivity('Coupon Created', `Created coupon ${coupon.code}`);
    return coupon;
  }

  async update(id: string, data: Partial<Coupon>): Promise<Coupon> {
    await delay(180);
    const all = loadCoupons();
    const idx = all.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Coupon not found');
    const updated: Coupon = {
      ...all[idx],
      ...data,
      code: data.code ? data.code.trim().toUpperCase() : all[idx].code,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    saveCoupons(all);
    logAdminActivity('Coupon Updated', `Updated coupon ${updated.code}`);
    return updated;
  }

  async delete(id: string): Promise<void> {
    await delay(150);
    const all = loadCoupons();
    const target = all.find((c) => c.id === id);
    saveCoupons(all.filter((c) => c.id !== id));
    if (target) logAdminActivity('Coupon Deleted', `Deleted coupon ${target.code}`);
  }
}
