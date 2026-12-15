<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SecurityHeadersMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'SAMEORIGIN');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

        if ($request->secure() && app()->isProduction()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        // Prevent public intermediary caching of private customer, checkout, auth, or admin responses
        if (
            $request->is('api/v1/auth*') ||
            $request->is('api/v1/admin*') ||
            $request->is('api/v1/orders*') ||
            $request->is('api/v1/cart*') ||
            $request->is('api/v1/checkout*') ||
            $request->is('api/v1/payments*') ||
            $request->is('api/v1/wishlist*')
        ) {
            $response->headers->set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
            $response->headers->set('Pragma', 'no-cache');
        }

        // Apply Content-Security-Policy compatible with Razorpay Checkout & Google Sign-In on HTML documents
        $contentType = (string) $response->headers->get('Content-Type', '');
        if (str_contains(strtolower($contentType), 'text/html') && ! $response->headers->has('Content-Security-Policy')) {
            $csp = implode('; ', [
                "default-src 'self'",
                "base-uri 'self'",
                "object-src 'none'",
                "frame-ancestors 'self'",
                "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://accounts.google.com",
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://fonts.bunny.net",
                "font-src 'self' data: https://fonts.gstatic.com https://fonts.bunny.net",
                "img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com https://checkout.razorpay.com",
                "media-src 'self' blob: data:",
                "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com https://accounts.google.com",
                "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://accounts.google.com",
                "form-action 'self' https://accounts.google.com https://api.razorpay.com",
            ]);
            $response->headers->set('Content-Security-Policy', $csp);
        }

        return $response;
    }
}
