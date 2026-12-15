/**
 * Service Contracts — Interfaces that both mock and API implementations follow.
 * UI components import ONLY through the service factory and hooks, never mock or API modules directly.
 */

import type {
  Product, Category, Banner, BannerPlacement, Cart, CartItem, Coupon, Order,
  Customer, AdminUser, SiteSettings, AnnouncementBar, HomepageSection,
  FAQ, PolicyPage, BrandContent, DashboardStats, RevenueDataPoint, TopProduct,
  AdminActivity, PaginatedResponse, Address, FulfillmentStatus,
  PaymentStatus, RefundStatus, Paise, Review, ReviewStatus, ReviewsResponse,
  Certificate, BotanicalIngredient, DoctorProfile, ReviewEligibility,
  ShippingTariffCode, ShippingTariff, ShippingPinRule, ShippingQuote,
  WhatsAppAdminSettings, WhatsAppMessageLogItem,
} from '../../types';

// ── Filters & Params ────────────────────────
export interface ProductFilters {
  categoryId?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  hasDiscount?: boolean;
  status?: Product['status'];
  sort?: 'price_asc' | 'price_desc' | 'newest' | 'popular';
  page?: number;
  perPage?: number;
}

export interface OrderFilters {
  status?: FulfillmentStatus;
  paymentStatus?: PaymentStatus;
  cancellationStatus?: 'requested' | 'approved' | 'rejected' | 'any';
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  perPage?: number;
}

// ── Auth Service ────────────────────────────
export interface IAuthService {
  login(email: string, password: string): Promise<Customer>;
  register(data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    passwordConfirmation?: string;
  }): Promise<Customer>;
  logout(): Promise<void>;
  getProfile(): Promise<Customer | null>;
  updateProfile(data: Partial<Customer>): Promise<Customer>;
  addAddress(address: Omit<Address, 'id'>): Promise<Customer>;
  updateAddress(id: string, address: Partial<Address>): Promise<Customer>;
  setDefaultAddress(id: string): Promise<Customer>;
  removeAddress(id: string): Promise<Customer>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
  getGoogleStatus(): Promise<{ configured: boolean }>;
  getPendingGoogleLink(): Promise<{ pending: boolean; email?: string }>;
  confirmGoogleLink(password: string): Promise<{ customer: Customer; redirect?: string }>;
  cancelGoogleLink(): Promise<void>;
}

export interface IAdminAuthService {
  login(identifier: string, password: string): Promise<AdminUser>;
  logout(): Promise<void>;
  getProfile(): Promise<AdminUser | null>;
  isSessionExpired(): boolean;
}

// ── Product Service ─────────────────────────
export interface IProductService {
  getAll(filters?: ProductFilters): Promise<PaginatedResponse<Product>>;
  getBySlug(slug: string): Promise<Product | null>;
  getById(id: string): Promise<Product | null>;
  getFeatured(): Promise<Product[]>;
  getBestSellers(): Promise<Product[]>;
  getNewArrivals(): Promise<Product[]>;
  getRelated(productId: string): Promise<Product[]>;
  search(query: string): Promise<Product[]>;
}

export interface IAdminProductService extends IProductService {
  create(data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product>;
  update(id: string, data: Partial<Product>): Promise<Product>;
  delete(id: string): Promise<void>;
  updateStock(id: string, stock: number): Promise<Product>;
  toggleVisibility(id: string): Promise<Product>;
}

// ── Category Service ────────────────────────
export interface ICategoryService {
  getAll(): Promise<Category[]>;
  getBySlug(slug: string): Promise<Category | null>;
}

export interface IAdminCategoryService extends ICategoryService {
  getAllAdmin(): Promise<Category[]>;
  create(data: Omit<Category, 'id' | 'createdAt' | 'updatedAt' | 'productCount'>): Promise<Category>;
  update(id: string, data: Partial<Category>): Promise<Category>;
  delete(id: string): Promise<void>;
  reorder(ids: string[]): Promise<void>;
}

// ── Cart Service ────────────────────────────
export interface ICartService {
  getCart(): Promise<Cart>;
  addItem(productId: string, variantId?: string, quantity?: number): Promise<Cart>;
  updateQuantity(itemId: string, quantity: number): Promise<Cart>;
  removeItem(itemId: string): Promise<Cart>;
  applyCoupon(code: string): Promise<Cart>;
  removeCoupon(): Promise<Cart>;
  clearCart(): Promise<Cart>;
  revalidateCart(): Promise<Cart>;
}

// ── Wishlist Service ────────────────────────
export interface IWishlistService {
  getAll(): Promise<Product[]>;
  getIds(): Promise<string[]>;
  add(productId: string): Promise<void>;
  remove(productId: string): Promise<void>;
  isInWishlist(productId: string): Promise<boolean>;
}

// ── Order Service ───────────────────────────
export interface CheckoutValidationResult {
  valid: boolean;
  cart: Cart;
  errors: string[];
  priceChanged: boolean;
}

export interface CheckoutPreviewResult {
  valid: boolean;
  errors: string[];
  items: {
    productId: string;
    variantId?: string | null;
    productName: string;
    variantName?: string | null;
    quantity: number;
    pricePaise: Paise;
    mrpPaise: Paise;
    stock: number;
    weightGrams?: number | null;
    image: string;
  }[];
  subtotalPaise: Paise;
  mrpTotalPaise: Paise;
  couponCode?: string | null;
  couponDiscountPaise: Paise;
  couponMessage?: string | null;
  shippingQuote: ShippingQuote | null;
  shippingPaise: Paise;
  codChargePaise: Paise;
  totalPaise: Paise;
}

export interface IOrderService {
  getMyOrders(): Promise<Order[]>;
  getOrderById(id: string): Promise<Order | null>;
  validateCheckout(couponCode?: string): Promise<CheckoutValidationResult>;
  previewCheckout(data: {
    items: { productId: string; variantId?: string | null; quantity: number }[];
    pinCode?: string;
    state?: string;
    city?: string;
    couponCode?: string;
    paymentMethod?: 'razorpay' | 'cod';
  }): Promise<CheckoutPreviewResult>;
  createOrder(data: {
    items: CartItem[];
    shippingAddress: Address;
    paymentMethod: 'razorpay' | 'cod';
    couponCode?: string;
    checkoutSource?: 'cart' | 'buy_now';
    whatsappOptIn?: boolean;
    whatsappPhone?: string;
  }): Promise<Order>;
  requestCancellation(orderId: string, reason: string): Promise<Order>;
  requestReturn(orderId: string, reason: string): Promise<Order>;
}

export interface IAdminOrderService {
  getAll(filters?: OrderFilters): Promise<PaginatedResponse<Order>>;
  getAttempts(filters?: OrderFilters): Promise<PaginatedResponse<Order>>;
  getById(id: string): Promise<Order | null>;
  updateStatus(id: string, status: FulfillmentStatus, note?: string): Promise<Order>;
  updatePaymentStatus(id: string, status: PaymentStatus): Promise<Order>;
  updateRefundStatus(id: string, status: RefundStatus, note?: string): Promise<Order>;
  approveCancellationRequest(id: string, adminResponse?: string): Promise<Order>;
  rejectCancellationRequest(id: string, adminResponse?: string): Promise<Order>;
}

// ── Coupon Service ──────────────────────────
export interface ICouponService {
  getActive(): Promise<Coupon[]>;
  validate(
    code: string,
    subtotalPaise: Paise,
    items?: CartItem[],
  ): Promise<{ valid: boolean; discount: Paise; message: string }>;
}

export interface IAdminCouponService {
  getAll(): Promise<Coupon[]>;
  create(data: Omit<Coupon, 'id' | 'usedCount' | 'createdAt' | 'updatedAt'>): Promise<Coupon>;
  update(id: string, data: Partial<Coupon>): Promise<Coupon>;
  delete(id: string): Promise<void>;
}

// ── Banner Service ──────────────────────────
export interface IBannerService {
  getActive(placement?: BannerPlacement): Promise<Banner[]>;
}

export interface IAdminBannerService {
  getAll(placement?: BannerPlacement): Promise<Banner[]>;
  create(data: Omit<Banner, 'id' | 'createdAt' | 'updatedAt'>): Promise<Banner>;
  update(id: string, data: Partial<Banner>): Promise<Banner>;
  delete(id: string): Promise<void>;
  reorder(ids: string[]): Promise<void>;
}

export type { ReviewStatus, Review, ReviewsResponse } from '../../types';

// ── Customer Reviews Service ────────────────
export interface ReviewFilters {
  productId?: string;
  featuredOnly?: boolean;
  status?: ReviewStatus;
  search?: string;
  page?: number;
  perPage?: number;
}

export interface ReviewSubmitData {
  productId?: string;
  orderId?: string;
  displayName: string;
  rating: number;
  title: string;
  body: string;
  media?: File[];
}

export interface IReviewService {
  getAll(filters?: ReviewFilters): Promise<ReviewsResponse>;
  getEligibility(productId?: string): Promise<ReviewEligibility>;
  submit(data: ReviewSubmitData): Promise<Review>;
  getMyReviews(): Promise<Review[]>;
}

export interface IAdminReviewService {
  getAll(filters?: ReviewFilters): Promise<{
    data: Review[];
    counts: Record<string, number>;
    meta: { currentPage: number; lastPage: number; perPage: number; total: number };
  }>;
  getById(id: string): Promise<Review | null>;
  updateStatus(id: string, status: ReviewStatus, adminNotes?: string): Promise<Review>;
  update(id: string, data: Partial<Review>): Promise<Review>;
  delete(id: string): Promise<void>;
}

// ── Content Service ─────────────────────────
export interface IContentService {
  getAnnouncements(): Promise<AnnouncementBar[]>;
  getHomepageSections(): Promise<HomepageSection[]>;
  getFAQs(): Promise<FAQ[]>;
  getPolicy(slug: string): Promise<PolicyPage | null>;
  getAllPolicies(): Promise<PolicyPage[]>;
  getBrandContent(): Promise<BrandContent>;
}

export interface IAdminContentService extends IContentService {
  getAllAnnouncements(): Promise<AnnouncementBar[]>;
  updateAnnouncement(id: string, data: Partial<AnnouncementBar>): Promise<AnnouncementBar>;
  createAnnouncement(data: Omit<AnnouncementBar, 'id'>): Promise<AnnouncementBar>;
  deleteAnnouncement(id: string): Promise<void>;
  updateHomepageSection(id: string, data: Partial<HomepageSection>): Promise<HomepageSection>;
  reorderHomepageSections(ids: string[]): Promise<void>;
  getAllFAQs(): Promise<FAQ[]>;
  updateFAQ(id: string, data: Partial<FAQ>): Promise<FAQ>;
  createFAQ(data: Omit<FAQ, 'id'>): Promise<FAQ>;
  deleteFAQ(id: string): Promise<void>;
  updatePolicy(slug: string, data: Partial<PolicyPage>): Promise<PolicyPage>;
  updateBrandContent(data: Partial<BrandContent>): Promise<BrandContent>;
}

// ── Settings Service ────────────────────────
export interface ISettingsService {
  getPublic(): Promise<SiteSettings>;
}

export interface IAdminSettingsService extends ISettingsService {
  update(data: Partial<SiteSettings>): Promise<SiteSettings>;
}

// ── Payment Service ─────────────────────────
export interface IRazorpayCreateOrderResponse {
  razorpayOrderId: string;
  amountPaise: Paise;
  currency: 'INR';
  keyId: string;
  mode?: 'test' | 'live';
  orderNumber: string;
  paymentWindowExpiresAt?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
}

export interface IRazorpayVerifyPayload {
  orderId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface IRazorpayFailedPayload {
  orderId: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  reason?: string;
  code?: string;
  source?: string;
}

export interface IRazorpayReconcileResponse {
  status: 'captured' | 'failed' | 'pending';
  reconciled?: boolean;
  order: Order;
}

export interface IPaymentService {
  createRazorpayOrder(orderId: string): Promise<IRazorpayCreateOrderResponse>;
  verifyPayment(data: IRazorpayVerifyPayload): Promise<{ verified: boolean; order: Order }>;
  reconcilePayment(orderId: string): Promise<IRazorpayReconcileResponse>;
  recordPaymentFailure(data: IRazorpayFailedPayload): Promise<Order>;
}

// ── DTDC Shipping Service ──────────────────
export interface IAdminShippingConfig {
  courierName: string;
  tariffs: ShippingTariff[];
  surchargePaise: Paise;
  taxPercent: number;
  estimatesConfig: {
    kolhapur_sangli_satara: string;
    rest_of_maharashtra: string;
    outside_maharashtra: string;
  };
}

export interface IShippingService {
  getQuote(params: {
    pinCode: string;
    state?: string;
    city?: string;
    subtotalPaise?: Paise;
  }): Promise<ShippingQuote>;
}

export interface IAdminShippingService extends IShippingService {
  getConfig(): Promise<IAdminShippingConfig>;
  updateTariff(
    code: ShippingTariffCode,
    data: {
      label?: string;
      description?: string;
      first500gPaise: Paise;
      additional500gPaise?: Paise;
      isActive?: boolean;
    },
  ): Promise<ShippingTariff>;
  updateSettings(data: {
    surchargePaise: Paise;
    taxPercent: number;
    estimatesConfig: IAdminShippingConfig['estimatesConfig'];
  }): Promise<Omit<IAdminShippingConfig, 'courierName' | 'tariffs'>>;
  getPinRules(filters?: {
    search?: string;
    tariffCode?: string;
    page?: number;
    perPage?: number;
  }): Promise<PaginatedResponse<ShippingPinRule>>;
  createPinRule(data: Omit<ShippingPinRule, 'id'>): Promise<ShippingPinRule>;
  updatePinRule(id: string, data: Omit<ShippingPinRule, 'id'>): Promise<ShippingPinRule>;
  deletePinRule(id: string): Promise<void>;
}

// ── WhatsApp Admin Service ─────────────────
export interface IWhatsAppAdminService {
  getConfig(): Promise<WhatsAppAdminSettings>;
  updateConfig(data: {
    enabled?: boolean;
    adminPhone?: string;
    sendCustomerUpdates?: boolean;
    templateLanguage?: string;
    adminOrderTemplate?: string;
    customerStatusTemplate?: string;
  }): Promise<WhatsAppAdminSettings>;
  getLogs(limit?: number): Promise<WhatsAppMessageLogItem[]>;
}

// ── Customer Service (Admin) ────────────────
export interface IAdminCustomerService {
  getAll(filters?: { search?: string; page?: number; perPage?: number }): Promise<PaginatedResponse<Customer>>;
  getById(id: string): Promise<Customer | null>;
}

// ── Dashboard Service ───────────────────────
export interface IDashboardService {
  getStats(dateFrom?: string, dateTo?: string): Promise<DashboardStats>;
  getRevenueChart(dateFrom?: string, dateTo?: string): Promise<RevenueDataPoint[]>;
  getTopProducts(limit?: number): Promise<TopProduct[]>;
  getRecentActivity(limit?: number): Promise<AdminActivity[]>;
}

// ── Certificates Service ────────────────────
export interface ICertificateService {
  getPublished(): Promise<Certificate[]>;
}

export interface IAdminCertificateService {
  getAll(): Promise<Certificate[]>;
  create(data: Omit<Certificate, 'id' | 'createdAt' | 'updatedAt'>): Promise<Certificate>;
  update(id: string, data: Partial<Certificate>): Promise<Certificate>;
  delete(id: string): Promise<void>;
  reorder(ids: string[]): Promise<void>;
}

// ── Botanicals Service ──────────────────────
export interface IBotanicalService {
  getActive(): Promise<BotanicalIngredient[]>;
}

export interface IAdminBotanicalService {
  getAll(): Promise<BotanicalIngredient[]>;
  create(
    data: Omit<BotanicalIngredient, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<BotanicalIngredient>;
  update(id: string, data: Partial<BotanicalIngredient>): Promise<BotanicalIngredient>;
  delete(id: string): Promise<void>;
  reorder(ids: string[]): Promise<void>;
}

// ── Doctor Profile Service ──────────────────
export interface IDoctorProfileService {
  getPublic(): Promise<DoctorProfile | null>;
}

export interface IAdminDoctorProfileService {
  getAdmin(): Promise<DoctorProfile>;
  update(data: Partial<DoctorProfile>): Promise<DoctorProfile>;
}

// ── Media Service ───────────────────────────
export interface MediaUploadOptions {
  folder?:
    | 'banners'
    | 'products'
    | 'categories'
    | 'brand'
    | 'certificates'
    | 'doctor'
    | 'botanicals'
    | 'uploads';
  target?: 'desktop' | 'mobile' | 'poster';
  placement?: 'banner_1' | 'banner_2';
  targetWidth?: number;
  targetHeight?: number;
  onProgress?: (percent: number) => void;
}

export interface MediaUploadResult {
  url: string;
  path?: string;
  width?: number | null;
  height?: number | null;
  mimeType?: string;
  sizeBytes?: number;
  dimensionWarning?: string | null;
}

export interface IMediaService {
  upload(file: File, options?: MediaUploadOptions): Promise<string>;
  uploadDetailed?(file: File, options?: MediaUploadOptions): Promise<MediaUploadResult>;
  delete(url: string): Promise<void>;
}
