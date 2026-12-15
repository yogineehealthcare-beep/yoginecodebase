/* ─────────────────────────────────────────────
 * Yoginee Healthcare — Core Domain Types
 * All TypeScript interfaces shared between storefront,
 * admin, mock services, and future Laravel API services.
 * ───────────────────────────────────────────── */

/** Price in paise (integer) to avoid floating-point errors */
export type Paise = number;

export type ISO8601 = string;
export type Slug = string;
export type UUID = string;

// ── Product ─────────────────────────────────
export interface ProductVariant {
  id: string;
  name?: string | null;
  sku: string;
  mrpPaise: Paise;
  pricePaise: Paise;
  discountPercent?: number;
  stock: number;
  weightGrams?: number | null;
  isDefault?: boolean;
}

export type ProductStatus = 'published' | 'draft' | 'archived';
export type ProductBadge = 'new' | 'bestseller' | 'limited' | 'sale' | '';
export type ProductMediaType = 'image' | 'video';

export interface ProductMediaItem {
  id: string;
  type: ProductMediaType;
  url: string;
  sortOrder: number;
  isEnabled: boolean;
  isPrimary?: boolean;
}

export interface ProductCertificate {
  enabled: boolean;
  title: string;
  authority?: string;
  number: string;
  issueDate?: string;
  filePath?: string | null;
  fileUrl?: string | null;
}

export interface Product {
  id: string;
  name: string;
  slug: Slug;
  sku: string;
  categoryId: string;
  description: string;
  shortDescription: string;
  ingredients: string;
  usage: string;
  safetyInfo: string;
  additionalDetails?: string;
  mrpPaise: Paise;
  pricePaise: Paise;
  discountPercent?: number;
  stock: number;
  weightGrams?: number | null;
  lowStockThreshold: number;
  variants: ProductVariant[];
  images: string[];
  desktopCardImage?: string | null;
  mobileCardImage?: string | null;
  desktopCardImagePath?: string | null;
  mobileCardImagePath?: string | null;
  videoUrl?: string;
  mediaItems?: ProductMediaItem[];
  badge: ProductBadge;
  isFeatured: boolean;
  isBestSeller: boolean;
  status: ProductStatus;
  certificate?: ProductCertificate | null;
  averageRating?: number;
  reviewCount?: number;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

// ── Category ────────────────────────────────
export interface Category {
  id: string;
  name: string;
  slug: Slug;
  description: string;
  image: string;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

// ── Banner ──────────────────────────────────
export type BannerPlacement = 'banner_1' | 'banner_2';
export type BannerMediaType = 'image' | 'video';

export interface Banner {
  id: string;
  placement?: BannerPlacement;
  mediaType?: BannerMediaType;
  title: string;
  subheading?: string;
  subtitle: string;
  description?: string;
  desktopImagePath?: string;
  mobileImagePath?: string;
  desktopImage: string;
  mobileImage: string;
  desktopImageUrl?: string;
  mobileImageUrl?: string;
  desktopBackupImagePath?: string | null;
  desktopBackupImage?: string | null;
  mobileBackupImagePath?: string | null;
  mobileBackupImage?: string | null;
  adaptationReport?: Record<string, unknown> | null;
  videoUrl?: string;
  posterImage?: string;
  focalPoint?: string;
  indexCaption?: string;
  buttonText: string;
  buttonLink: string;
  secondaryButtonText?: string;
  secondaryButtonLink?: string;
  sortOrder: number;
  durationSeconds?: number;
  isActive: boolean;
  startDate?: ISO8601;
  endDate?: ISO8601;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

// ── Cart ────────────────────────────────────
export interface CartItem {
  id: string;
  productId: string;
  variantId?: string;
  quantity: number;
  /** Snapshot at time of add — revalidated before checkout */
  pricePaise: Paise;
  mrpPaise: Paise;
}

export interface CartPriceChangeNotice {
  itemId: string;
  productName: string;
  oldPricePaise: Paise;
  newPricePaise: Paise;
}

export interface Cart {
  items: CartItem[];
  couponCode?: string;
  couponDiscountPaise: Paise;
  subtotalPaise: Paise;
  shippingPaise: Paise;
  totalPaise: Paise;
  priceChanges?: CartPriceChangeNotice[];
}

// ── Coupon ──────────────────────────────────
export type DiscountType = 'percentage' | 'fixed';

export interface Coupon {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderPaise: Paise;
  maxDiscountPaise?: Paise;
  startDate: ISO8601;
  expiryDate: ISO8601;
  usageLimit: number;
  usedCount: number;
  productIds?: string[];
  categoryIds?: string[];
  isActive: boolean;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

// ── Order ───────────────────────────────────
export type FulfillmentStatus =
  | 'placed'
  | 'accepted'
  | 'confirmed'
  | 'packed'
  | 'dispatched'
  | 'shipped'
  | 'reached_nearest_hub'
  | 'out_for_delivery'
  | 'delivered'
  | 'declined'
  | 'cancelled'
  | 'return_requested'
  | 'returned';

export type PaymentMethod = 'razorpay' | 'cod';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type RefundStatus = 'none' | 'requested' | 'processing' | 'refunded';

export interface OrderItem {
  productId: string;
  variantId?: string;
  productName: string;
  variantName?: string;
  quantity: number;
  pricePaise: Paise;
  mrpPaise: Paise;
  image: string;
}

export interface StatusHistoryEntry {
  fromStatus: FulfillmentStatus | '';
  toStatus: FulfillmentStatus;
  timestamp: ISO8601;
  note?: string;
  actorType?: 'admin_dashboard' | 'whatsapp_admin' | 'customer' | 'system';
  actorLabel?: string;
  adminId?: string;
}

export type CancellationRequestStatus = 'requested' | 'approved' | 'rejected';

export interface OrderCancellationRequest {
  id: string;
  orderId: string;
  customerId: string;
  reason: string;
  status: CancellationRequestStatus;
  statusLabel: string;
  adminResponse?: string | null;
  reviewedByAdminId?: string | null;
  requestedAt: ISO8601;
  reviewedAt?: ISO8601 | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  items: OrderItem[];
  subtotalPaise: Paise;
  shippingPaise: Paise;
  shippingTariffCode?: string;
  shippingTariffLabel?: string;
  estimatedDelivery?: string;
  codChargePaise?: Paise;
  couponCode?: string;
  couponDiscountPaise: Paise;
  totalPaise: Paise;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  refundStatus?: RefundStatus;
  refundNote?: string;
  fulfillmentStatus: FulfillmentStatus;
  isConfirmed?: boolean;
  checkoutSource?: 'cart' | 'buy_now';
  statusHistory: StatusHistoryEntry[];
  shippingAddress: Address;
  whatsappOptIn?: boolean;
  whatsappPhone?: string;
  acceptedAt?: ISO8601;
  declinedAt?: ISO8601;
  declineReason?: string;
  lastStatusActorType?: string;
  lastStatusActorLabel?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  paymentMode?: 'test' | 'live';
  paymentCapturedAt?: ISO8601;
  paymentWindowExpiresAt?: ISO8601;
  paymentFailureReason?: string;
  cancellationRequest?: OrderCancellationRequest | null;
  isDemoOrder?: boolean;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

export type ShippingTariffCode = 'city' | 'regional' | 'zonal' | 'metro' | 'roi' | 'special';
export type ShippingEstimateGroup = 'kolhapur_sangli_satara' | 'rest_of_maharashtra' | 'outside_maharashtra';

export interface ShippingTariff {
  id: string;
  code: ShippingTariffCode;
  label: string;
  description: string;
  first500gPaise: Paise;
  additional500gPaise: Paise;
  isActive: boolean;
  sortOrder: number;
}

export interface ShippingPinRule {
  id: string;
  pinPattern: string;
  district: string;
  state: string;
  tariffCode: ShippingTariffCode;
  estimateGroup: ShippingEstimateGroup;
  estimatedDaysLabel: string;
  notes: string;
  isActive: boolean;
  priority: number;
}

export interface ShippingQuote {
  validPin: boolean;
  pinCode: string;
  courierName: string;
  tariffCode: ShippingTariffCode;
  tariffLabel: string;
  baseShippingPaise: Paise;
  surchargePaise: Paise;
  taxPaise: Paise;
  shippingPaise: Paise;
  estimateGroup: ShippingEstimateGroup;
  estimatedDelivery: string;
  matchedDistrict: string;
  matchedState: string;
  matchedPinPattern?: string;
}

export interface WhatsAppAdminSettings {
  enabled: boolean;
  adminPhone: string;
  sendCustomerUpdates: boolean;
  templateLanguage: string;
  adminOrderTemplate: string;
  customerStatusTemplate: string;
  apiConfigured: boolean;
  verifyTokenConfigured: boolean;
  appSecretConfigured: boolean;
  apiVersion: string;
  phoneNumberIdMasked: string;
}

export interface WhatsAppMessageLogItem {
  id: string;
  orderId: string | null;
  direction: 'outbound' | 'inbound';
  recipientRole: 'admin' | 'customer';
  recipientPhone: string | null;
  messageType: string;
  templateOrAction: string | null;
  providerMessageId: string | null;
  status: string;
  errorMessage: string | null;
  createdAt: ISO8601 | null;
}

// ── Customer / Auth ─────────────────────────
export type AddressType = 'home' | 'office' | 'other';

export interface Address {
  id?: string;
  label?: string;
  addressType?: AddressType;
  name: string;
  phone: string;
  email?: string;
  houseNumber: string;
  street: string;
  area: string;
  landmark?: string;
  city: string;
  state: string;
  pinCode: string;
  notes?: string;
  isDefault?: boolean;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string | null;
  emailVerifiedAt?: ISO8601 | null;
  hasPassword?: boolean;
  googleConnected?: boolean;
  addresses: Address[];
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'superadmin';
}

// ── Homepage Content ────────────────────────
export interface AnnouncementBar {
  id: string;
  text: string;
  isActive: boolean;
  sortOrder: number;
}

export interface PromoCard {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  videoUrl?: string;
  buttonText: string;
  buttonLink: string;
  isActive: boolean;
}

export interface HomepageSection {
  id: string;
  type: 'featured' | 'bestSellers' | 'newArrivals' | 'promotional' | 'categories' | 'brandIntro' | 'faq';
  title: string;
  subtitle?: string;
  isVisible: boolean;
  sortOrder: number;
  data?: Record<string, unknown>;
}

export interface FAQ {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
}

export interface PolicyPage {
  id: string;
  slug: string;
  title: string;
  content: string;
  updatedAt: ISO8601;
}

export interface AyurvedicIngredient {
  name: string;
  botanical: string;
  role: string;
  description: string;
}

export interface BrandContent {
  aboutTitle: string;
  aboutSubtitle: string;
  aboutBody: string;
  pharmacyInfo?: {
    name: string;
    location: string;
    formulation: string;
  };
  ingredients?: AyurvedicIngredient[];
  applicatorHighlights?: string[];
  aboutHighlights?: { title: string; description: string }[];
  promoCards?: PromoCard[];
}

// ── Customer Reviews ────────────────────────
export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'hidden';

export interface ReviewMedia {
  id: string;
  reviewId: string;
  mediaType: 'image' | 'video';
  filePath: string;
  thumbnailPath?: string;
  caption?: string;
}

export interface Review {
  id: string;
  productId?: string;
  customerId?: string;
  orderId?: string | null;
  customerEmail?: string;
  displayName: string;
  rating: number;
  title: string;
  body: string;
  status: ReviewStatus;
  isFeatured: boolean;
  isPinned: boolean;
  isVerifiedBuyer?: boolean;
  isVerifiedPurchase?: boolean;
  sortOrder: number;
  media: ReviewMedia[];
  moderatorId?: string;
  moderatedAt?: ISO8601;
  adminNotes?: string;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

export interface ReviewEligibility {
  authenticated: boolean;
  eligible: boolean;
  reason: 'login_required' | 'purchase_required' | 'already_reviewed' | 'product_not_found' | 'eligible';
  productId?: string;
  eligibleOrderId?: string | null;
}

export interface ReviewStats {
  averageRating: number;
  totalReviews: number;
  ratingDistribution: Record<number, number>;
}

export interface ReviewsResponse {
  data: Review[];
  stats: ReviewStats;
  meta: {
    currentPage: number;
    lastPage: number;
    perPage: number;
    total: number;
  };
}

export interface StorefrontCmsConfig {
  navigation?: {
    homeLabel?: string;
    allProductsLabel?: string;
    hairRitualsLabel?: string;
    wellnessLabel?: string;
    ourStoryLabel?: string;
    authenticityLabel?: string;
    contactUsLabel?: string;
    brandText?: string;
    searchPlaceholder?: string;
  };
  botanicalsSection?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
  };
  dosageSection?: {
    heading?: string;
    applicationTitle?: string;
    applicationBody?: string;
    recommendedTitle?: string;
    recommendedBody?: string;
    guidanceTitle?: string;
    guidanceBody?: string;
    benefitsTitle?: string;
    benefits?: string[];
  };
  certificatesSection?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
  };
  reviewsSection?: {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
  };
  principles?: Array<{
    title: string;
    subtitle: string;
  }>;
  philosophy?: {
    eyebrow?: string;
    title?: string;
    body?: string;
    ctaLabel?: string;
  };
  contactSection?: {
    eyebrow?: string;
    title?: string;
    body?: string;
    instagramHandle?: string;
    instagramUrl?: string;
    pharmacyTitle?: string;
    pharmacyEyebrow?: string;
    dispatchSchedule?: string;
  };
  contactChannels?: {
    youtube?: { url: string; enabled: boolean; sortOrder: number };
    instagram?: { url: string; enabled: boolean; sortOrder: number };
    email?: { url: string; enabled: boolean; sortOrder: number };
  };
  businessAddresses?: {
    officeLabel?: string;
    officeAddress?: string;
    officePin?: string;
    pharmacyLabel?: string;
    pharmacyName?: string;
    pharmacyAddress?: string;
  };
  footer?: {
    brandTitle?: string;
    tagline?: string;
    exploreHeading?: string;
    helpHeading?: string;
    copyrightText?: string;
    closingNote?: string;
  };
}

// ── Settings ────────────────────────────────
export interface SiteSettings {
  businessName: string;
  businessEmail: string;
  businessPhone: string;
  businessAddress: string;
  logoUrl: string;
  shippingChargePaise: Paise;
  freeShippingThresholdPaise: Paise;
  codAvailable: boolean;
  codChargePaise: Paise;
  shippingSurchargePaise?: Paise;
  shippingTaxPercent?: number;
  shippingEstimatesConfig?: Record<ShippingEstimateGroup, string> | null;
  promoText: string;
  announcementEnabled: boolean;
  contactEmail?: string;
  instagramUrl?: string;
  manufacturer?: string;
  cmsConfig?: StorefrontCmsConfig | null;
}

// ── Pagination / API ────────────────────────
export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    currentPage: number;
    lastPage: number;
    perPage: number;
    total: number;
  };
}

export interface ApiError {
  message: string;
  errors?: Record<string, string[]>;
  statusCode: number;
}

// ── Dashboard Analytics ─────────────────────
export interface DashboardStats {
  totalSales: Paise;
  totalRevenue: Paise;
  totalOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  packedOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  unconfirmedAttempts?: number;
  totalCustomers: number;
  totalProducts: number;
  activeProducts: number;
  outOfStockProducts: number;
  lowStockProducts: number;
}

export interface RevenueDataPoint {
  date: string;
  revenue: Paise;
  orders: number;
}

export interface TopProduct {
  productId: string;
  productName: string;
  image: string;
  soldCount: number;
  revenuePaise: Paise;
}

export interface AdminActivity {
  id: string;
  action: string;
  details: string;
  adminId: string;
  adminName: string;
  timestamp: ISO8601;
}

// ── Certificates & Achievements ─────────────
export interface Certificate {
  id: string;
  title: string;
  issuingOrganization: string;
  issuedDate: string;
  description: string;
  imagePath?: string | null;
  imageUrl?: string | null;
  pdfPath?: string | null;
  pdfUrl?: string | null;
  sortOrder: number;
  isPublished: boolean;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

// ── Potent Botanicals & Doctor Profile ──────
export interface BotanicalIngredient {
  id: string;
  name: string;
  scientificName: string;
  partUsed?: string;
  quantity?: string;
  tagline: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}

export interface DoctorProfile {
  id: string;
  sectionHeading: string;
  introText: string;
  fullName: string;
  designation: string;
  qualifications: string;
  specializations: string;
  experience: string;
  biography: string;
  formulationRole: string;
  credentials: string;
  photoPath?: string | null;
  photoUrl?: string | null;
  isVisible: boolean;
  createdAt: ISO8601;
  updatedAt: ISO8601;
}
