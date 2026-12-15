import { isMockMode } from '../config';
import {
  ApiAdminAuthService, ApiAdminReviewService, ApiAuthService, ApiBannerService, ApiBotanicalService, ApiCartService,
  ApiCategoryService, ApiCertificateService, ApiContentService, ApiCouponService, ApiCustomerService,
  ApiDashboardService, ApiDoctorProfileService, ApiMediaService, ApiOrderService, ApiPaymentService,
  ApiProductService, ApiReviewService, ApiSettingsService, ApiShippingService, ApiWhatsAppAdminService, ApiWishlistService,
} from './api/apiServices';
import type {
  IAdminAuthService, IAdminBannerService, IAdminBotanicalService, IAdminCategoryService, IAdminCertificateService, IAdminContentService,
  IAdminCouponService, IAdminCustomerService, IAdminDoctorProfileService, IAdminOrderService, IAdminProductService,
  IAdminReviewService, IAdminSettingsService, IAdminShippingService, IAuthService, IBannerService, IBotanicalService, ICartService, ICategoryService,
  ICertificateService, IContentService, ICouponService, IDashboardService, IDoctorProfileService, IMediaService, IOrderService,
  IPaymentService, IProductService, IReviewService, ISettingsService, IShippingService, IWhatsAppAdminService, IWishlistService,
} from './contracts';
import { mockRegistry } from './mock/mockRegistry';

const apiProduct = new ApiProductService(false);
const apiAdminProduct = new ApiProductService(true);
const apiCategory = new ApiCategoryService();
const apiCart = new ApiCartService();
const apiOrder = new ApiOrderService();
const apiPayment = new ApiPaymentService();
const apiBanner = new ApiBannerService();
const apiContent = new ApiContentService();
const apiCoupon = new ApiCouponService();
const apiAuth = new ApiAuthService();
const apiAdminAuth = new ApiAdminAuthService();
const apiSettings = new ApiSettingsService();
const apiDashboard = new ApiDashboardService();
const apiMedia = new ApiMediaService();
const apiWishlist = new ApiWishlistService();
const apiCustomer = new ApiCustomerService();
const apiReview = new ApiReviewService();
const apiAdminReview = new ApiAdminReviewService();
const apiCertificate = new ApiCertificateService();
const apiBotanical = new ApiBotanicalService();
const apiDoctorProfile = new ApiDoctorProfileService();
const apiShipping = new ApiShippingService();
const apiWhatsAppAdmin = new ApiWhatsAppAdminService();

const getMockBundle = (): NonNullable<typeof mockRegistry> | null =>
  isMockMode() && mockRegistry ? mockRegistry : null;

export const getProductService = (): IProductService => getMockBundle()?.product ?? apiProduct;
export const getAdminProductService = (): IAdminProductService =>
  getMockBundle()?.adminProduct ?? apiAdminProduct;

export const getCategoryService = (): ICategoryService => getMockBundle()?.category ?? apiCategory;
export const getAdminCategoryService = (): IAdminCategoryService =>
  getMockBundle()?.category ?? apiCategory;

export const getCartService = (): ICartService => getMockBundle()?.cart ?? apiCart;
export const getOrderService = (): IOrderService => getMockBundle()?.order ?? apiOrder;
export const getAdminOrderService = (): IAdminOrderService => getMockBundle()?.order ?? apiOrder;
export const getPaymentService = (): IPaymentService => getMockBundle()?.payment ?? apiPayment;

export const getBannerService = (): IBannerService => getMockBundle()?.banner ?? apiBanner;
export const getAdminBannerService = (): IAdminBannerService =>
  getMockBundle()?.banner ?? apiBanner;

export const getContentService = (): IContentService => getMockBundle()?.content ?? apiContent;
export const getAdminContentService = (): IAdminContentService =>
  getMockBundle()?.content ?? apiContent;

export const getCouponService = (): ICouponService => getMockBundle()?.coupon ?? apiCoupon;
export const getAdminCouponService = (): IAdminCouponService =>
  getMockBundle()?.coupon ?? apiCoupon;

export const getAuthService = (): IAuthService => getMockBundle()?.auth ?? apiAuth;
export const getAdminAuthService = (): IAdminAuthService =>
  getMockBundle()?.adminAuth ?? apiAdminAuth;

export const getSettingsService = (): ISettingsService => getMockBundle()?.settings ?? apiSettings;
export const getAdminSettingsService = (): IAdminSettingsService =>
  getMockBundle()?.settings ?? apiSettings;

export const getDashboardService = (): IDashboardService =>
  getMockBundle()?.dashboard ?? apiDashboard;

export const getMediaService = (): IMediaService => getMockBundle()?.media ?? apiMedia;
export const getWishlistService = (): IWishlistService => getMockBundle()?.wishlist ?? apiWishlist;
export const getAdminCustomerService = (): IAdminCustomerService =>
  getMockBundle()?.customer ?? apiCustomer;

export const getReviewService = (): IReviewService => getMockBundle()?.review ?? apiReview;
export const getAdminReviewService = (): IAdminReviewService =>
  getMockBundle()?.adminReview ?? apiAdminReview;

export const getCertificateService = (): ICertificateService =>
  getMockBundle()?.certificate ?? apiCertificate;
export const getAdminCertificateService = (): IAdminCertificateService =>
  getMockBundle()?.certificate ?? apiCertificate;

export const getBotanicalService = (): IBotanicalService =>
  getMockBundle()?.botanical ?? apiBotanical;
export const getAdminBotanicalService = (): IAdminBotanicalService =>
  getMockBundle()?.botanical ?? apiBotanical;

export const getDoctorProfileService = (): IDoctorProfileService =>
  getMockBundle()?.doctorProfile ?? apiDoctorProfile;
export const getAdminDoctorProfileService = (): IAdminDoctorProfileService =>
  getMockBundle()?.doctorProfile ?? apiDoctorProfile;

export const getShippingService = (): IShippingService => apiShipping;
export const getAdminShippingService = (): IAdminShippingService => apiShipping;
export const getWhatsAppAdminService = (): IWhatsAppAdminService => apiWhatsAppAdmin;
