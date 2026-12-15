# 🌿 Yoginee Healthcare — Ayurvedic Haircare E-Commerce Platform

Official full-stack storefront, order management system, and administrator dashboard for **Yoginee Healthcare** (`https://yogineehealthcare.com/`), featuring **Dr. Amol Magadum's Yoginee Bhringa Hair Oil (100 ml)** manufactured by **Shri Shailam Ayurvedic Pharmacy**. ✨

---

## 🧴 Featured Product

- **Product:** **Yoginee Bhringa Hair Oil (100 ml)** — Ayurvedic Proprietary Medicine
- **Packaging:** 100 ml bottle with a 5-prong scalp applicator cap
- **Manufacturer:** M/s. Shri Shailam Ayurvedic Pharmacy, Plot No. 111, The Nippani Co-operative Industrial Estate Ltd., Nippani – 591237, Karnataka, India 🏭
- **Office:** Kolhapur, Maharashtra, India 📍
- **Official Website:** [https://yogineehealthcare.com/](https://yogineehealthcare.com/) 🌐
- **Instagram:** [@yoginee_bhringa_hair_oil](https://www.instagram.com/yoginee_bhringa_hair_oil/) 📸

---

## 🚀 Key Platform Features

- 🛒 **Single-Origin Storefront & Catalog:** Responsive mobile & desktop product cards (`<picture>`), product media gallery (images + video), Ayurvedic botanical ingredients showcase, certifications, dosage guide, doctor profile, cart, Buy Now flow, and wishlist.
- 💳 **Razorpay Checkout & Webhooks:** Server-side order creation in INR/paise, cryptographic signature verification, payment reconciliation (`payment.captured`, `payment.failed`, `order.paid`), plus Cash on Delivery (COD).
- 📦 **DTDC B2C Smart Express Shipping:** Server-side weight-slab shipping calculation (First 500 GM + additional 500 GM slabs across City/Local, Regional, Zonal, Metro, ROI, and Special Destination zones) with configurable PIN-code rules and delivery estimates.
- 💬 **WhatsApp Business Cloud API Automation:** Admin new-order interactive alerts (`ACCEPT ORDER` / `DECLINE ORDER` & status menus), customer opted-in lifecycle updates, delivery status webhook tracking (`sent`, `delivered`, `read`, `failed`), and `X-Hub-Signature-256` verification.
- 🔐 **Dual-Guard Authentication:** Separate customer (`web`) and admin (`admin`) Laravel Sanctum session guards, optional Google OAuth, customer address book, and admin-reviewed order cancellation requests.
- 🔍 **Brand & Product SEO:** Server-injected and dynamic `schema.org` JSON-LD (`Organization` / `OnlineStore`, `Brand`, `WebSite`, `Product`, `BreadcrumbList`), Open Graph tags, canonical URLs, and XML sitemap.
- ⚙️ **Admin CMS Dashboard:** Manage products, desktop/mobile card images, responsive hero & promo banners, categories, orders, cancellation requests, DTDC tariffs/PIN rules, coupons, botanicals, doctor profile, certificates, reviews, and site settings.

---

## 🛠️ Tech Stack

- **Frontend:** React 19 • TypeScript • Vite 8 • Tailwind CSS v4 • React Router 7 • Zustand • TanStack Query • React Hook Form + Zod • Framer Motion • Lucide React • Recharts ⚛️
- **Backend:** Laravel (PHP 8.4) • Laravel Sanctum • Laravel Socialite • MySQL / MariaDB 🐘
- **Testing & Quality:** PHPUnit • Vitest • Playwright • Oxlint 🧪

---

## 💻 Local Development

### 1. Frontend (React + Vite)

```bash
npm install
npm run dev
```

Runs at `http://localhost:5173`.

### 2. Backend (Laravel API)

Configure `backend/.env` from `backend/.env.example` with your local database and API credentials (never commit `.env` files):

```bash
cd backend
composer install
php artisan key:generate
php artisan migrate
php artisan db:seed --class=ProductionSeeder
php artisan serve
```

### 3. Checks & Production Build

```bash
# Frontend lint, unit tests, and production bundle
npm run lint
npx vitest run
npm run build

# Backend PHPUnit test suite
cd backend
php artisan test
```

---

## 👨‍💻 Author

**Developed by Ratnadeep Gosavi** 🚀🌿
