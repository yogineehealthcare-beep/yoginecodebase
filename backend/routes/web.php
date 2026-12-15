<?php

use App\Http\Controllers\Web\AdminGoogleAuthController;
use App\Http\Controllers\Web\GoogleAuthController;
use App\Services\SeoMetadataService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/', function (Request $request) {
    $spa = public_path('spa.html');
    if (is_file($spa)) {
        return app(SeoMetadataService::class)->renderSpaWithSeo($request, $spa);
    }

    return response()->json([
        'app' => 'Yoginee Healthcare API',
        'version' => 'v1',
        'status' => 'ok',
    ]);
});

// Google OAuth Authorization-Code Flow (stateful session verification enabled)
Route::middleware('throttle:20,1')->group(function (): void {
    Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->name('oauth.google.redirect');
    Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->name('oauth.google.callback');
});

// Exclusive Administrator Google OAuth Flow (strictly separated from customer auth)
Route::middleware('throttle:admin-google-oauth')->group(function (): void {
    Route::get('/auth/admin/google/redirect', [AdminGoogleAuthController::class, 'redirect'])->name('oauth.admin.google.redirect');
    Route::get('/auth/admin/google/callback', [AdminGoogleAuthController::class, 'callback'])->name('oauth.admin.google.callback');
});

// Production single-origin React SPA fallback (when dist assets are bundled in public/spa.html)
Route::get('/{any}', function (Request $request) {
    $spa = public_path('spa.html');
    if (is_file($spa)) {
        return app(SeoMetadataService::class)->renderSpaWithSeo($request, $spa);
    }

    abort(404);
})->where('any', '^(?!api|sanctum|auth|storage|up).*$');
