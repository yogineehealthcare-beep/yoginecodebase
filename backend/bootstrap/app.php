<?php

use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\EnsureCustomer;
use App\Http\Middleware\SecurityHeadersMiddleware;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Trust reverse proxy headers from Vite dev proxy, Dev Tunnels, and Hostinger
        $middleware->trustProxies(at: '*');

        // Enable Sanctum stateful SPA cookie & CSRF authentication on /api/*
        $middleware->statefulApi();

        $middleware->append(SecurityHeadersMiddleware::class);

        $middleware->alias([
            'auth.customer' => EnsureCustomer::class,
            'auth.admin' => EnsureAdmin::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (PostTooLargeException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                $maxPost = ini_get('post_max_size') ?: '8M';

                return response()->json([
                    'message' => "Upload failed: request payload exceeds PHP post_max_size limit ({$maxPost}). Please keep images under 10 MB and videos under 30 MB.",
                ], 413);
            }
        });
    })->create();
