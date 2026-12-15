<?php

use App\Http\Controllers\Api\V1\AdminController;
use App\Http\Controllers\Api\V1\AdminReviewController;
use App\Http\Controllers\Api\V1\Auth\AdminAuthController;
use App\Http\Controllers\Api\V1\Auth\CustomerAuthController;
use App\Http\Controllers\Api\V1\CartController;
use App\Http\Controllers\Api\V1\OrderController;
use App\Http\Controllers\Api\V1\RazorpayWebhookController;
use App\Http\Controllers\Api\V1\ReviewController;
use App\Http\Controllers\Api\V1\ShippingController;
use App\Http\Controllers\Api\V1\StorefrontController;
use App\Http\Controllers\Api\V1\WhatsAppWebhookController;
use App\Http\Controllers\Api\V1\WishlistController;
use App\Http\Controllers\Web\AdminGoogleAuthController;
use App\Http\Controllers\Web\GoogleAuthController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    // Public Storefront Endpoints
    Route::get('/products', [StorefrontController::class, 'products']);
    Route::get('/products/{slug}', [StorefrontController::class, 'productBySlug']);
    Route::get('/products/{id}/related', [StorefrontController::class, 'relatedProducts']);
    Route::get('/categories', [StorefrontController::class, 'categories']);
    Route::get('/categories/{slug}', [StorefrontController::class, 'categoryBySlug']);
    Route::get('/banners', [StorefrontController::class, 'banners']);
    Route::get('/certificates', [StorefrontController::class, 'certificates']);
    Route::get('/botanicals', [StorefrontController::class, 'botanicals']);
    Route::get('/doctor-profile', [StorefrontController::class, 'doctorProfile']);
    Route::get('/content/homepage', [StorefrontController::class, 'homepageContent']);
    Route::get('/content/policies', [StorefrontController::class, 'policies']);
    Route::get('/content/policies/{slug}', [StorefrontController::class, 'policy']);
    Route::get('/content/brand', [StorefrontController::class, 'brandContent']);
    Route::get('/settings/public', [StorefrontController::class, 'publicSettings']);
    Route::get('/reviews', [ReviewController::class, 'index']);
    Route::get('/reviews/eligibility', [ReviewController::class, 'eligibility']);
    Route::post('/shipping/quote', [ShippingController::class, 'quote']);
    Route::post('/checkout/preview', [OrderController::class, 'previewCheckout']);
    Route::post('/webhooks/razorpay', [RazorpayWebhookController::class, 'handle']);
    Route::get('/webhooks/whatsapp', [WhatsAppWebhookController::class, 'verify']);
    Route::post('/webhooks/whatsapp', [WhatsAppWebhookController::class, 'handle']);

    // Session & Cart (works cleanly for guest session and authenticated customers)
    Route::get('/cart', [CartController::class, 'show']);
    Route::post('/cart/items', [CartController::class, 'addItem']);
    Route::patch('/cart/items/{itemId}', [CartController::class, 'updateQuantity']);
    Route::delete('/cart/items/{itemId}', [CartController::class, 'removeItem']);
    Route::post('/cart/coupon', [CartController::class, 'applyCoupon']);
    Route::delete('/cart/coupon', [CartController::class, 'removeCoupon']);
    Route::delete('/cart', [CartController::class, 'clear']);
    Route::post('/cart/revalidate', [CartController::class, 'revalidate']);
    Route::get('/coupons/active', [StorefrontController::class, 'activeCoupons']);
    Route::post('/coupons/validate', [CartController::class, 'validateCoupon']);
    Route::post('/checkout/validate', [CartController::class, 'validateCheckout']);

    // Customer Auth & Google Account Linking
    Route::get('/auth/session', [CustomerAuthController::class, 'session']);
    Route::post('/auth/register', [CustomerAuthController::class, 'register'])->middleware('throttle:auth-register');
    Route::post('/auth/login', [CustomerAuthController::class, 'login'])->middleware('throttle:auth-login');
    Route::post('/auth/logout', [CustomerAuthController::class, 'logout']);
    Route::get('/auth/google/status', [GoogleAuthController::class, 'status']);
    Route::get('/auth/google/pending-link', [GoogleAuthController::class, 'pendingLink']);
    Route::post('/auth/google/confirm-link', [GoogleAuthController::class, 'confirmLink'])->middleware('throttle:auth-login');
    Route::post('/auth/google/cancel-link', [GoogleAuthController::class, 'cancelLink']);

    // Authenticated Customer Endpoints (strict Customer ownership & guard check)
    Route::middleware('auth.customer')->group(function (): void {
        Route::get('/auth/me', [CustomerAuthController::class, 'me']);
        Route::patch('/auth/me', [CustomerAuthController::class, 'updateProfile']);
        Route::post('/auth/addresses', [CustomerAuthController::class, 'storeAddress']);
        Route::patch('/auth/addresses/{id}', [CustomerAuthController::class, 'updateAddress'])->whereNumber('id');
        Route::post('/auth/addresses/{id}/default', [CustomerAuthController::class, 'setDefaultAddress'])->whereNumber('id');
        Route::delete('/auth/addresses/{id}', [CustomerAuthController::class, 'destroyAddress'])->whereNumber('id');
        Route::patch('/auth/password', [CustomerAuthController::class, 'changePassword']);
        Route::post('/reviews', [ReviewController::class, 'store'])->middleware('throttle:auth-register');

        Route::get('/wishlist', [WishlistController::class, 'index']);
        Route::post('/wishlist', [WishlistController::class, 'store']);
        Route::delete('/wishlist/{productId}', [WishlistController::class, 'destroy']);

        Route::get('/orders', [OrderController::class, 'myOrders']);
        Route::post('/orders', [OrderController::class, 'create']);
        Route::get('/orders/{id}', [OrderController::class, 'show']);
        Route::post('/orders/{id}/cancel', [OrderController::class, 'requestCancellation']);
        Route::post('/orders/{id}/return', [OrderController::class, 'requestReturn']);

        Route::post('/payments/razorpay/create-order', [OrderController::class, 'createRazorpayOrder']);
        Route::post('/payments/razorpay/verify', [OrderController::class, 'verifyRazorpayPayment']);
        Route::get('/payments/razorpay/{orderId}/status', [OrderController::class, 'reconcileRazorpayStatus'])->whereNumber('orderId');
        Route::post('/payments/razorpay/failed', [OrderController::class, 'recordRazorpayFailure']);
        Route::get('/reviews/me', [ReviewController::class, 'myReviews']);
    });

    // Administrator Auth Endpoints (separate admins table & guard)
    Route::get('/admin/auth/session', [AdminAuthController::class, 'session']);
    Route::post('/admin/auth/login', [AdminAuthController::class, 'login'])->middleware('throttle:admin-login');
    Route::post('/admin/auth/logout', [AdminAuthController::class, 'logout']);
    Route::get('/admin/auth/google/status', [AdminGoogleAuthController::class, 'status']);

    // Protected Administrator Management APIs (rejects unauthenticated & non-admin customers)
    Route::prefix('admin')->middleware('auth.admin')->group(function (): void {
        Route::get('/auth/me', [AdminAuthController::class, 'me']);

        Route::get('/dashboard', [AdminController::class, 'dashboard']);
        Route::get('/dashboard/revenue', [AdminController::class, 'revenueChart']);
        Route::get('/dashboard/top-products', [AdminController::class, 'topProducts']);
        Route::get('/dashboard/activity', [AdminController::class, 'activity']);

        Route::get('/products', [AdminController::class, 'products']);
        Route::post('/products', [AdminController::class, 'productStore']);
        Route::get('/products/{id}', [AdminController::class, 'productShow']);
        Route::patch('/products/{id}', [AdminController::class, 'productUpdate']);
        Route::delete('/products/{id}', [AdminController::class, 'productDestroy']);
        Route::patch('/products/{id}/toggle-visibility', [AdminController::class, 'productToggleVisibility']);

        Route::get('/categories', [AdminController::class, 'categories']);
        Route::post('/categories', [AdminController::class, 'categoryStore']);
        Route::patch('/categories/{id}', [AdminController::class, 'categoryUpdate']);
        Route::delete('/categories/{id}', [AdminController::class, 'categoryDestroy']);
        Route::post('/categories/reorder', [AdminController::class, 'categoryReorder']);

        Route::get('/orders', [AdminController::class, 'orders']);
        Route::get('/payment-attempts', [AdminController::class, 'paymentAttempts']);
        Route::get('/orders/{id}', [AdminController::class, 'orderShow']);
        Route::patch('/orders/{id}/status', [AdminController::class, 'orderUpdateStatus']);
        Route::patch('/orders/{id}/payment-status', [AdminController::class, 'orderUpdatePaymentStatus']);
        Route::patch('/orders/{id}/refund-status', [AdminController::class, 'orderUpdateRefundStatus']);
        Route::post('/orders/{id}/cancellation-request/approve', [AdminController::class, 'approveCancellationRequest']);
        Route::post('/orders/{id}/cancellation-request/reject', [AdminController::class, 'rejectCancellationRequest']);

        Route::get('/coupons', [AdminController::class, 'coupons']);
        Route::post('/coupons', [AdminController::class, 'couponStore']);
        Route::patch('/coupons/{id}', [AdminController::class, 'couponUpdate']);
        Route::delete('/coupons/{id}', [AdminController::class, 'couponDestroy']);

        Route::get('/banners', [AdminController::class, 'banners']);
        Route::post('/banners', [AdminController::class, 'bannerStore']);
        Route::post('/banners/reorder', [AdminController::class, 'bannerReorder']);
        Route::match(['patch', 'post'], '/banners/{id}', [AdminController::class, 'bannerUpdate'])->whereNumber('id');
        Route::delete('/banners/{id}', [AdminController::class, 'bannerDestroy'])->whereNumber('id');

        Route::get('/certificates', [AdminController::class, 'certificates']);
        Route::post('/certificates', [AdminController::class, 'certificateStore']);
        Route::post('/certificates/reorder', [AdminController::class, 'certificateReorder']);
        Route::match(['patch', 'post'], '/certificates/{id}', [AdminController::class, 'certificateUpdate'])->whereNumber('id');
        Route::delete('/certificates/{id}', [AdminController::class, 'certificateDestroy'])->whereNumber('id');

        Route::get('/botanicals', [AdminController::class, 'botanicals']);
        Route::post('/botanicals', [AdminController::class, 'botanicalStore']);
        Route::post('/botanicals/reorder', [AdminController::class, 'botanicalReorder']);
        Route::match(['put', 'patch'], '/botanicals/{id}', [AdminController::class, 'botanicalUpdate'])->whereNumber('id');
        Route::delete('/botanicals/{id}', [AdminController::class, 'botanicalDestroy'])->whereNumber('id');

        Route::get('/doctor-profile', [AdminController::class, 'doctorProfile']);
        Route::match(['put', 'patch', 'post'], '/doctor-profile', [AdminController::class, 'doctorProfileUpdate']);

        Route::get('/content/announcements', [AdminController::class, 'announcements']);
        Route::post('/content/announcements', [AdminController::class, 'announcementStore']);
        Route::patch('/content/announcements/{id}', [AdminController::class, 'announcementUpdate']);
        Route::delete('/content/announcements/{id}', [AdminController::class, 'announcementDestroy']);
        Route::post('/content/sections/reorder', [AdminController::class, 'sectionReorder']);
        Route::get('/content/faqs', [AdminController::class, 'faqs']);
        Route::post('/content/faqs', [AdminController::class, 'faqStore']);
        Route::patch('/content/faqs/{id}', [AdminController::class, 'faqUpdate']);
        Route::delete('/content/faqs/{id}', [AdminController::class, 'faqDestroy']);
        Route::get('/content/policies', [AdminController::class, 'policies']);
        Route::patch('/content/policies/{slug}', [AdminController::class, 'policyUpdate']);
        Route::patch('/content/brand', [AdminController::class, 'brandUpdate']);
        Route::patch('/content/{id}', [AdminController::class, 'sectionUpdate']);

        Route::get('/customers', [AdminController::class, 'customers']);
        Route::get('/customers/{id}', [AdminController::class, 'customerShow']);

        Route::get('/reviews', [AdminReviewController::class, 'index']);
        Route::get('/reviews/{id}', [AdminReviewController::class, 'show']);
        Route::patch('/reviews/{id}/status', [AdminReviewController::class, 'updateStatus']);
        Route::patch('/reviews/{id}', [AdminReviewController::class, 'update']);
        Route::delete('/reviews/{id}', [AdminReviewController::class, 'destroy']);

        Route::patch('/settings', [AdminController::class, 'settingsUpdate']);
        Route::get('/shipping/config', [ShippingController::class, 'adminConfig']);
        Route::patch('/shipping/tariffs/{code}', [ShippingController::class, 'updateTariff']);
        Route::patch('/shipping/settings', [ShippingController::class, 'updateSettings']);
        Route::get('/shipping/pin-rules', [ShippingController::class, 'pinRules']);
        Route::post('/shipping/pin-rules', [ShippingController::class, 'storePinRule']);
        Route::patch('/shipping/pin-rules/{id}', [ShippingController::class, 'updatePinRule'])->whereNumber('id');
        Route::delete('/shipping/pin-rules/{id}', [ShippingController::class, 'destroyPinRule'])->whereNumber('id');
        Route::get('/whatsapp/config', [AdminController::class, 'whatsappConfig']);
        Route::patch('/whatsapp/config', [AdminController::class, 'whatsappConfigUpdate']);
        Route::get('/whatsapp/logs', [AdminController::class, 'whatsappLogs']);
        Route::post('/media', [AdminController::class, 'mediaUpload']);
        Route::delete('/media', [AdminController::class, 'mediaDelete']);
    });
});
