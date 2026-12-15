<?php

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Hostinger isolated layout:
//   Private Laravel root: /home/u822138018/apps/yoginee-healthcare
//   Public web root:      /home/u822138018/domains/yogineehealthcare.com/public_html
$isolatedRoot = dirname(__DIR__, 3).'/apps/yoginee-healthcare';
$hasIsolatedApp = is_dir($isolatedRoot.'/bootstrap');
$laravelRoot = $hasIsolatedApp ? $isolatedRoot : dirname(__DIR__);

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = $laravelRoot.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

// Register the Composer autoloader...
require $laravelRoot.'/vendor/autoload.php';

// Bootstrap Laravel and handle the request...
/** @var Application $app */
$app = require_once $laravelRoot.'/bootstrap/app.php';

if ($hasIsolatedApp) {
    $app->usePublicPath(__DIR__);
}

$app->handleRequest(Request::capture());
