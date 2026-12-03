# Project Technical Overview — Amplr Health Website

**Project Name:** Amplr Health Website & Healthcare Management Platform  
**Client / Stakeholder:** Dr. Ranga Muni Sir  
**Document Classification:** Technical Handover Documentation  
**Version:** 1.0.0  
**Audit Date:** October 2026  
**Audited Codebase Repository:** `amplr-health`  

---

## 1. Executive Technical Summary

The **Amplr Health Website** is an integrated home healthcare and diagnostic services platform designed to bridge the gap between patients, verified home healthcare professionals, and administrative operations. The platform offers direct booking for at-home nursing, lab sample collection, doctor consultations, physiotherapy, ECG testing, caregiving, ambulance coordination, and specialized healthcare packages.

The system is architected as a modern **React 19 Single Page Application (SPA)** powered by **Vite**, backed by a cloud-native **Supabase** backend (PostgreSQL database, GoTrue authentication, Realtime sync, and Object Storage), integrated with **Cashfree Payments** for digital transactions, **Innuvis Solutions** for SMS/OTP verification, and **WhatsApp Business** for conversational communication and notifications. The production deployment is hosted on an **Apache / Plesk Linux VPS** utilizing PHP endpoints for server-side payment order initiation and Supabase SMS webhook routing.

```
+---------------------------------------------------------------------------------------+
|                                    AMPLR HEALTH PLATFORM                               |
+---------------------------------------------------------------------------------------+
|                                                                                       |
|   +--------------------------+    +-----------------------+   +--------------------+  |
|   |   Patient / Customer     |    |   Healthcare Partner  |   |    Admin Portal    |  |
|   |   - Service Directory    |    |   - Partner Portal    |   |   - Live Bookings  |  |
|   |   - Interactive Cart     |    |   - Job Lifecycle     |   |   - Price Controls |  |
|   |   - Cashfree Checkout    |    |   - OTP Verification  |   |   - Partner Appr.  |  |
|   |   - Family Profiles      |    |   - Earnings Overview |   |   - Promo Codes    |  |
|   +------------+-------------+    +-----------+-----------+   +---------+----------+  |
|                |                              |                         |             |
|                +------------------------------+-------------------------+             |
|                                               |                                       |
|                                     Vite React 19 Frontend                            |
|                                               |                                       |
|                  +----------------------------+---------------------------+           |
|                  |                                                        |           |
|                  v                                                        v           |
|        Supabase Cloud Services                               Plesk Apache / PHP API   |
|   - PostgreSQL (7 Core Tables)                              - create-cashfree-order   |
|   - Supabase GoTrue Auth (Email & Phone OTP)                - supabase-sms-webhook    |
|   - Storage Bucket ('avatars')                                            |           |
|   - Database RPC Functions                                                v           |
|                  |                                       External Providers:          |
|                  v                                       - Cashfree Payment Gateway   |
|        Realtime Events                                   - Innuvis SMS Gateway        |
+---------------------------------------------------------------------------------------+
```

---

## 2. Technology Stack & Architectural Breakdown

### 2.1 Frontend Architecture
* **Core Framework:** React 19.2.8 (`react`, `react-dom`)
* **Build Tooling & Bundler:** Vite 8.2.2 (`@vitejs/plugin-react` v6.1.0)
* **Client-Side Routing:** React Router DOM 7.18.3 (`react-router-dom`)
* **Iconography:** Lucide React 1.43.0 (`lucide-react`)
* **Interactive Modals & Alerts:** SweetAlert2 11.26.25 and `sweetalert2-react-content` 5.1.2
* **Document Generation:** `html2pdf.js` 0.14.0 (client-side PDF billing invoice generation)
* **Client Image Optimization:** `browser-image-compression` 2.0.2 (compresses customer avatars to ≤250KB before upload)
* **SEO & Metadata:** React Helmet 6.1.0 (`react-helmet`)
* **Animation & Transitions:** Framer Motion 13.2.0 (`framer-motion`)
* **Code Quality & Static Analysis:** Oxlint 1.79.0 (`oxlint`)

### 2.2 Backend & API Architecture
* **Production API Handlers:** PHP 8.x scripts located under `public/api/` (copied to `dist/api/` during build):
  * `create-cashfree-order.php`: Server-side cURL integration with Cashfree PG API (`v2023-08-01`).
  * `supabase-sms-webhook.php`: Webhook listener for Supabase Auth SMS hooks, forwarding verification OTPs to Innuvis SMS Gateway.
* **Web Server & Routing Engine:** Apache HTTP Server with `mod_rewrite` and `mod_headers` configured via `public/.htaccess`.
* **Local Development Proxy:** Custom Vite middleware in `vite.config.js` (`cashfree-api` plugin) proxying `/api/create-cashfree-order` directly to Cashfree.
* **Secondary / Standalone Node.js Backend:** `server.js` using Express 5.2.1, CORS 2.8.6, dotenv 18.0.6, and `cashfree-pg` 6.0.6 (demonstrates backend order creation and webhook receipt on port 5000).

### 2.3 Database, Auth & Storage (Supabase)
* **Database Engine:** Managed PostgreSQL 15+ hosted on Supabase (`https://waqpqqmolcdedkcnslto.supabase.co`).
* **Database Client:** `@supabase/supabase-js` 2.116.0.
* **Authentication Provider:** Supabase GoTrue supporting:
  * Email + Password authentication with email verification redirect (`/verified`).
  * Phone OTP verification via custom Supabase SMS hook.
  * Role-Based Access Control (`role = 'admin'`, `'user'`, `'partner'`).
* **Object Storage:** Supabase Storage Bucket `avatars` for user profile photos.
* **Database Stored Procedures / RPCs:** `check_phone_status`, `check_phone_exists`, and `save_user_profile`.

### 2.4 External Service Integrations
* **Cashfree Payments:** Payment Gateway (Orders API `2023-08-01`, Cashfree JS SDK v3).
* **Innuvis Solutions:** DLT-registered SMS transactional gateway (`Paas@123`, Route 2, Sender ID `AMPLR`).
* **WhatsApp Deep Links:** Instant WhatsApp communication (`wa.me/917997888448` and `api.whatsapp.com`).
* **GitHub Actions CI/CD:** Automated build and FTP deployment to Plesk server (`.github/workflows/deploy.yml`).

---

## 3. High-Level System Architecture

The application is structured into four primary operational domains:

### 3.1 Public Customer Experience
1. **Public Presentation & Discovery:** Landing page, 24 service showcase pages (Home Nursing, ECG, Blood Collection, Doctor Consult, Ambulance, Physiotherapy, Ayush, Specialized Care, etc.), Why Amplr, Offers, and Legal terms.
2. **Interactive Service Booking & Cart:** Service detail selection with real-time dynamic pricing loaded from the database (`ServiceCartBlock.jsx`), client cart management (`CartContext.jsx`), automated promo code discount deduction, family member assignment, and Cashfree payment checkout (`CartDrawer.jsx`).
3. **Customer Account Portal:** User authentication (`CustomerLogin.jsx`), email verification (`Verified.jsx`), password reset (`ResetPassword.jsx`), profile editing, family member management, booking history tracking, and downloadable PDF bills.

### 3.2 Healthcare Partner Portal
1. **Application Intake:** Dynamic application forms for 10 provider categories (`ambulance`, `caretaker`, `doctor`, `ecg`, `hospital`, `lab_technician`, `nursing`, `physiotherapy`, `customer_telugu`, `customer_english`) saved to `partner_applications`.
2. **Partner Onboarding:** Admin approval initiates unique Partner ID generation (`DOC-XXXX`, `NUR-XXXX`, `AMB-XXXX`) and sends an onboarding link via WhatsApp.
3. **Partner Execution Portal:** At `/partner-portal`, approved partners authenticate, review assigned patient bookings, initiate travel status, mark arrival (which generates and sends an OTP to the customer via WhatsApp), verify customer OTP, and mark tasks completed.

### 3.3 Administrative Control Center
1. **Admin Authentication:** Access restricted at `/admin` to accounts with `users.role = 'admin'`.
2. **Operations Dashboard (`/admin/dashboard`):** Real-time booking stream, customer directory, promo code management (flat/percentage, auto-apply flag), live service pricing edits, and sub-service catalogue controls.
3. **Partner Application Management (`/admin/dashboard` -> AdminPartners):** Tabular review of incoming partner applications, approval modal with initial password creation, unique Partner ID assignment, and WhatsApp onboarding dispatch.

---

## 4. Source Code Directory Structure

```
amplr-health/
├── .github/
│   └── workflows/
│       └── deploy.yml              # GitHub Actions CI/CD (FTP to Plesk httpdocs)
├── public/
│   ├── api/
│   │   ├── create-cashfree-order.php  # Production Cashfree order creation endpoint
│   │   └── supabase-sms-webhook.php   # Supabase SMS hook to Innuvis SMS gateway
│   ├── .htaccess                   # Apache URL rewrite rules & security headers
│   ├── amplr-logo.jpeg             # Brand logo asset
│   ├── sitemap.xml                 # Search engine sitemap
│   └── [service-images]            # High-resolution clinical service imagery
├── src/
│   ├── assets/                     # Static UI icons and branding assets
│   ├── components/
│   │   ├── CartDrawer.css / .jsx   # Slide-out booking cart, checkout & Cashfree SDK modal
│   │   ├── DynamicFormModal.css / .jsx # Modal form engine for partner registration
│   │   ├── LeftSidebar.css / .jsx  # Auxiliary navigation sidebar
│   │   ├── ServiceCartBlock.jsx    # Dynamic service price card & add-to-cart module
│   │   └── WhatsAppIcon.jsx        # SVG WhatsApp icon component
│   ├── context/
│   │   └── CartContext.jsx         # Global cart state, promo codes, subtotal/discount calculations
│   ├── data/
│   │   └── partnerForms.js         # Comprehensive JSON schemas for 10 partner application forms
│   ├── lib/
│   │   └── supabase.js             # Supabase client singleton initialization
│   ├── pages/
│   │   ├── Admin/
│   │   │   ├── AdminDashboard.css / .jsx # Comprehensive admin management portal
│   │   │   ├── AdminLogin.css / .jsx     # Admin authentication gate
│   │   │   └── AdminPartners.jsx         # Partner review, approval & Partner ID generator
│   │   ├── services/               # 24 Clinical service pages organized by domain
│   │   │   ├── ayush-traditional/
│   │   │   ├── corporate-industrial/
│   │   │   ├── specialised-care/
│   │   │   ├── therapy-rehabilitation/
│   │   │   └── wellness-lifestyle/
│   │   ├── AuthVerify.jsx          # Email token verification intermediary
│   │   ├── BecomePartner.jsx       # Partner recruitment landing page
│   │   ├── BookAService.jsx        # Direct service booking form landing
│   │   ├── CancellationRefund.jsx  # Legal policy page
│   │   ├── ContactUs.jsx           # Helpdesk and contact page
│   │   ├── CustomerLogin.jsx       # Email & Phone OTP customer login / registration
│   │   ├── CustomerProfile.jsx     # Customer profile, family members & booking history
│   │   ├── HealthcareDisclaimer.jsx# Mandatory medical legal disclaimer
│   │   ├── Home.jsx                # Primary homepage
│   │   ├── Offers.jsx              # Active promo codes and offers showcase
│   │   ├── PartnerPortal.jsx       # Partner dashboard and service lifecycle tracker
│   │   ├── PrivacyPolicy.jsx       # Privacy policy
│   │   ├── ResetPassword.jsx       # Password reset submission form
│   │   ├── TermsAndConditions.jsx  # Terms and conditions
│   │   ├── Verified.jsx            # Account verified confirmation page
│   │   └── WhyAmplr.jsx            # Value proposition and company background
│   ├── utils/
│   │   └── whatsappHelper.js       # Phone sanitizer and WhatsApp link generator
│   ├── App.css / App.jsx           # Application shell, routing table, sticky header & footer
│   ├── index.css                   # Global CSS design tokens, typography, and theme
│   ├── main.jsx                    # React 19 entry point
│   └── service-pages.css           # Common layout stylesheet for service detail pages
├── .env                            # Local environment variables (Contains active credentials)
├── .gitignore                      # Git exclusion rules
├── .oxlintrc.json                  # Oxlint configuration
├── index.html                      # HTML root containing Cashfree JS SDK v3 script tag
├── package.json                    # Project metadata, scripts, and dependency manifest
├── package-lock.json               # Deterministic dependency lockfile
├── server.js                       # Secondary Node.js Express backend server
└── vite.config.js                  # Vite build configuration and dev-server proxy middleware
```

---

## 5. Major Application Modules & Responsibilities

| Module | Core Files | Responsibility |
|---|---|---|
| **Authentication & Profile** | `CustomerLogin.jsx`, `CustomerProfile.jsx`, `ResetPassword.jsx`, `Verified.jsx` | Handles customer login via email/password or phone OTP; profile editing, avatar upload to Supabase storage, and CRUD management of family member records. |
| **Service Catalog & Booking** | `ServiceCartBlock.jsx`, `CartContext.jsx`, `CartDrawer.jsx` | Queries active services and sub-services from Supabase; maintains shopping cart in `localStorage`; calculates automated and promo discounts; facilitates address entry. |
| **Payment & Checkout** | `CartDrawer.jsx`, `create-cashfree-order.php`, `vite.config.js` | Invokes Cashfree Orders API to obtain a `payment_session_id`; mounts Cashfree Checkout v3 (redirect on mobile, modal on desktop); records booking in Supabase upon completion. |
| **Partner Portal & Lifecycle** | `PartnerPortal.jsx`, `BecomePartner.jsx`, `DynamicFormModal.jsx` | Ingests multi-step partner applications; provides assigned job list; updates step-by-step service lifecycle (`travel_started` -> `reached` -> `otp_verified` -> `completed`). |
| **Admin Control System** | `AdminDashboard.jsx`, `AdminLogin.jsx`, `AdminPartners.jsx` | Restricts access to administrators; monitors real-time bookings; manages service pricing; approves partner applications; generates Partner IDs. |
| **Communication Gateway** | `supabase-sms-webhook.php`, `whatsappHelper.js` | Dispatches transactional OTPs via Innuvis SMS API; triggers pre-filled WhatsApp communication for customer bookings, partner approvals, and arrival OTPs. |

---

## 6. Hosting & Infrastructure Context

* **Domain:** `https://amplrhealth.com` (also referenced as `https://www.amplrhealth.com`).
* **Hosting Environment:** Plesk Web Hosting running Apache HTTP Server on Linux (`/var/www/vhosts/amplrhealth.com/httpdocs/`).
* **PHP Runtime:** PHP 8.x with `curl`, `json`, and standard extensions enabled.
* **SSL / TLS:** Managed Cloudflare / Let's Encrypt SSL certificate terminating HTTPS.
* **CI/CD Automation:** GitHub Actions (`.github/workflows/deploy.yml`) pushes compiled `dist/` artifacts directly to Plesk `httpdocs/` via FTP on pushes to `main`.

