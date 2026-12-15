<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI'),
        'admin_redirect' => env('ADMIN_GOOGLE_REDIRECT_URI') ?: rtrim((string) env('APP_URL', 'http://localhost:5173'), '/').'/auth/admin/google/callback',
        'admin_email' => env('ADMIN_GOOGLE_EMAIL'),
    ],

    'razorpay' => [
        'mode' => env('RAZORPAY_MODE', 'test'),
        'key_id' => (string) env('RAZORPAY_KEY_ID', ''),
        'key_secret' => (string) env('RAZORPAY_KEY_SECRET', ''),
        'webhook_secret' => (string) env('RAZORPAY_WEBHOOK_SECRET', ''),
    ],

    'whatsapp' => [
        'enabled' => filter_var(env('WHATSAPP_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
        'access_token' => (string) env('WHATSAPP_ACCESS_TOKEN', ''),
        'phone_number_id' => (string) env('WHATSAPP_PHONE_NUMBER_ID', ''),
        'business_account_id' => (string) env('WHATSAPP_BUSINESS_ACCOUNT_ID', ''),
        'api_version' => (string) env('WHATSAPP_API_VERSION', 'v21.0'),
        'verify_token' => (string) env('WHATSAPP_VERIFY_TOKEN', ''),
        'app_secret' => (string) env('WHATSAPP_APP_SECRET', ''),
        'admin_phone' => (string) env('WHATSAPP_ADMIN_PHONE', ''),
        'template_language' => (string) env('WHATSAPP_TEMPLATE_LANGUAGE', 'en'),
        'admin_order_template' => (string) env('WHATSAPP_ADMIN_ORDER_TEMPLATE', ''),
        'customer_status_template' => (string) env('WHATSAPP_CUSTOMER_STATUS_TEMPLATE', ''),
        'customer_order_template' => (string) env('WHATSAPP_CUSTOMER_ORDER_TEMPLATE', ''),
        'welcome_template' => (string) env('WHATSAPP_WELCOME_TEMPLATE', ''),
    ],

];
