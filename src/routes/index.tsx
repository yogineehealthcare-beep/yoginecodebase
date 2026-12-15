import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Skeleton } from '../components/ui';
import { AdminLayout, AuthLayout, StorefrontLayout } from '../layouts';
import { AdminRoute } from './AdminRoute';
import { ProtectedRoute } from './ProtectedRoute';

// Storefront pages (lazy-loaded for optimal bundle splitting)
const HomePage = lazy(() => import('../pages/store/HomePage').then((m) => ({ default: m.HomePage })));
const ProductListingPage = lazy(() =>
  import('../pages/store/ProductListingPage').then((m) => ({ default: m.ProductListingPage })),
);
const ProductDetailPage = lazy(() =>
  import('../pages/store/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })),
);
const CartPage = lazy(() => import('../pages/store/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() =>
  import('../pages/store/CheckoutPage').then((m) => ({ default: m.CheckoutPage })),
);
const CheckoutSuccessPage = lazy(() =>
  import('../pages/store/CheckoutStatusPages').then((m) => ({ default: m.CheckoutSuccessPage })),
);
const CheckoutCancelledPage = lazy(() =>
  import('../pages/store/CheckoutStatusPages').then((m) => ({ default: m.CheckoutCancelledPage })),
);
const LoginPage = lazy(() => import('../pages/store/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('../pages/store/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const AccountPage = lazy(() =>
  import('../pages/store/AccountPage').then((m) => ({ default: m.AccountPage })),
);
const OrdersPage = lazy(() => import('../pages/store/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const OrderDetailPage = lazy(() =>
  import('../pages/store/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage })),
);
const WishlistPage = lazy(() =>
  import('../pages/store/WishlistPage').then((m) => ({ default: m.WishlistPage })),
);
const SearchResultsPage = lazy(() =>
  import('../pages/store/SearchResultsPage').then((m) => ({ default: m.SearchResultsPage })),
);
const InfoPage = lazy(() => import('../pages/store/InfoPage').then((m) => ({ default: m.InfoPage })));
const PolicyPage = lazy(() => import('../pages/store/PolicyPage').then((m) => ({ default: m.PolicyPage })));
const AboutPage = lazy(() => import('../pages/store/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() =>
  import('../pages/store/ContactPage').then((m) => ({ default: m.ContactPage })),
);
const NotFoundPage = lazy(() =>
  import('../pages/store/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

// Admin pages
const AdminLoginPage = lazy(() =>
  import('../pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })),
);
const AdminUnauthorizedPage = lazy(() =>
  import('../pages/admin/AdminUnauthorizedPage').then((m) => ({ default: m.AdminUnauthorizedPage })),
);
const DashboardPage = lazy(() =>
  import('../pages/admin/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AdminProductsPage = lazy(() =>
  import('../pages/admin/ProductsPage').then((m) => ({ default: m.ProductsPage })),
);
const ProductFormPage = lazy(() =>
  import('../pages/admin/ProductFormPage').then((m) => ({ default: m.ProductFormPage })),
);
const CategoriesPage = lazy(() =>
  import('../pages/admin/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
);
const AdminOrdersPage = lazy(() =>
  import('../pages/admin/OrdersPage').then((m) => ({ default: m.AdminOrdersPage })),
);
const AdminOrderDetailPage = lazy(() =>
  import('../pages/admin/OrderDetailPage').then((m) => ({ default: m.AdminOrderDetailPage })),
);
const AdminShippingSettingsPage = lazy(() =>
  import('../pages/admin/ShippingSettingsPage').then((m) => ({ default: m.ShippingSettingsPage })),
);
const CouponsPage = lazy(() =>
  import('../pages/admin/CouponsPage').then((m) => ({ default: m.CouponsPage })),
);
const BannersPage = lazy(() =>
  import('../pages/admin/BannersPage').then((m) => ({ default: m.BannersPage })),
);
const CertificatesPage = lazy(() =>
  import('../pages/admin/CertificatesPage').then((m) => ({ default: m.CertificatesPage })),
);
const BotanicalsPage = lazy(() =>
  import('../pages/admin/BotanicalsPage').then((m) => ({ default: m.BotanicalsPage })),
);
const DoctorProfilePage = lazy(() =>
  import('../pages/admin/DoctorProfilePage').then((m) => ({ default: m.DoctorProfilePage })),
);
const AdminReviewsPage = lazy(() =>
  import('../pages/admin/ReviewsPage').then((m) => ({ default: m.AdminReviewsPage })),
);
const ContentPage = lazy(() =>
  import('../pages/admin/ContentPage').then((m) => ({ default: m.ContentPage })),
);
const CustomersPage = lazy(() =>
  import('../pages/admin/CustomersPage').then((m) => ({ default: m.CustomersPage })),
);
const SettingsPage = lazy(() =>
  import('../pages/admin/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

const PageLoader = () => (
  <div className="max-w-7xl mx-auto px-4 py-10 space-y-4">
    <Skeleton className="h-10 w-1/3" />
    <Skeleton className="h-64 w-full" />
  </div>
);

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Storefront (Horizons paths + existing Antigravity paths preserved) */}
          <Route element={<StorefrontLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/shop" element={<ProductListingPage />} />
            <Route path="/products" element={<ProductListingPage />} />
            <Route path="/product/:slug" element={<ProductDetailPage />} />
            <Route path="/products/:slug" element={<ProductDetailPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/checkout/success" element={<CheckoutSuccessPage />} />
            <Route path="/checkout/cancelled" element={<CheckoutCancelledPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<RegisterPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/info" element={<InfoPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/policy/:slug" element={<PolicyPage />} />
            <Route path="/search" element={<SearchResultsPage />} />

            {/* Customer Protected Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/account" element={<AccountPage />} />
              <Route path="/account/orders" element={<OrdersPage />} />
              <Route path="/account/orders/:id" element={<OrderDetailPage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/account/wishlist" element={<WishlistPage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Admin Auth Routes */}
          <Route element={<AuthLayout />}>
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin/unauthorized" element={<AdminUnauthorizedPage />} />
          </Route>

          {/* Admin Protected Dashboard */}
          <Route element={<AdminRoute />}>
            <Route element={<AdminLayout />}>
              <Route path="/admin" element={<DashboardPage />} />
              <Route path="/admin/products" element={<AdminProductsPage />} />
              <Route path="/admin/products/new" element={<ProductFormPage />} />
              <Route path="/admin/products/:id/edit" element={<ProductFormPage />} />
              <Route path="/admin/categories" element={<CategoriesPage />} />
              <Route path="/admin/orders" element={<AdminOrdersPage />} />
              <Route path="/admin/orders/:id" element={<AdminOrderDetailPage />} />
              <Route path="/admin/shipping" element={<AdminShippingSettingsPage />} />
              <Route path="/admin/coupons" element={<CouponsPage />} />
              <Route path="/admin/banners" element={<BannersPage />} />
              <Route path="/admin/doctor" element={<DoctorProfilePage />} />
              <Route path="/admin/botanicals" element={<BotanicalsPage />} />
              <Route path="/admin/certificates" element={<CertificatesPage />} />
              <Route path="/admin/reviews" element={<AdminReviewsPage />} />
              <Route path="/admin/content" element={<ContentPage />} />
              <Route path="/admin/customers" element={<CustomersPage />} />
              <Route path="/admin/settings" element={<SettingsPage />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};
