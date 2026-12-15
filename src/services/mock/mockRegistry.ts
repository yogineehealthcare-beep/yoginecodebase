import type {
  IAdminBannerService,
  IAdminBotanicalService,
  IAdminCategoryService,
  IAdminCertificateService,
  IAdminContentService,
  IAdminCouponService,
  IAdminCustomerService,
  IAdminDoctorProfileService,
  IAdminOrderService,
  IAdminProductService,
  IAdminReviewService,
  IAdminSettingsService,
  IAuthService,
  IAdminAuthService,
  IBannerService,
  IBotanicalService,
  ICartService,
  ICategoryService,
  ICertificateService,
  IContentService,
  ICouponService,
  IDashboardService,
  IDoctorProfileService,
  IMediaService,
  IOrderService,
  IPaymentService,
  IProductService,
  IReviewService,
  ISettingsService,
  IWishlistService,
} from '../contracts';
import { MockAdminAuthService, MockAuthService } from './mockAuthService';
import { MockBannerService } from './mockBannerService';
import { MockBotanicalService } from './mockBotanicalService';
import { MockCartService } from './mockCartService';
import { MockCategoryService } from './mockCategoryService';
import { MockCertificateService } from './mockCertificateService';
import { MockContentService } from './mockContentService';
import { MockCouponService } from './mockCouponService';
import { MockCustomerService } from './mockCustomerService';
import { MockDashboardService } from './mockDashboardService';
import { MockDoctorProfileService } from './mockDoctorProfileService';
import { MockMediaService } from './mockMediaService';
import { MockOrderService } from './mockOrderService';
import { MockPaymentService } from './mockPaymentService';
import { MockProductService } from './mockProductService';
import { MockAdminReviewService, MockReviewService } from './mockReviewService';
import { MockSettingsService } from './mockSettingsService';
import { MockWishlistService } from './mockWishlistService';

export interface MockServiceBundle {
  product: IProductService;
  adminProduct: IAdminProductService;
  category: ICategoryService & IAdminCategoryService;
  cart: ICartService;
  order: IOrderService & IAdminOrderService;
  payment: IPaymentService;
  banner: IBannerService & IAdminBannerService;
  content: IContentService & IAdminContentService;
  coupon: ICouponService & IAdminCouponService;
  auth: IAuthService;
  adminAuth: IAdminAuthService;
  settings: ISettingsService & IAdminSettingsService;
  dashboard: IDashboardService;
  media: IMediaService;
  wishlist: IWishlistService;
  customer: IAdminCustomerService;
  review: IReviewService;
  adminReview: IAdminReviewService;
  certificate: ICertificateService & IAdminCertificateService;
  botanical: IBotanicalService & IAdminBotanicalService;
  doctorProfile: IDoctorProfileService & IAdminDoctorProfileService;
}

export const mockRegistry: MockServiceBundle | null = {
  product: new MockProductService(false),
  adminProduct: new MockProductService(true),
  category: new MockCategoryService(),
  cart: new MockCartService(),
  order: new MockOrderService(),
  payment: new MockPaymentService(),
  banner: new MockBannerService(),
  content: new MockContentService(),
  coupon: new MockCouponService(),
  auth: new MockAuthService(),
  adminAuth: new MockAdminAuthService(),
  settings: new MockSettingsService(),
  dashboard: new MockDashboardService(),
  media: new MockMediaService(),
  wishlist: new MockWishlistService(),
  customer: new MockCustomerService(),
  review: new MockReviewService(),
  adminReview: new MockAdminReviewService(),
  certificate: new MockCertificateService(),
  botanical: new MockBotanicalService(),
  doctorProfile: new MockDoctorProfileService(),
};
