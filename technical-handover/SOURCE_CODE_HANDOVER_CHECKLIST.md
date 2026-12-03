# Source Code Handover Checklist — Amplr Health Website

This checklist details every component, file, configuration, credential requirement, and exclusion necessary for assembling and verifying the final source code ZIP package for Dr. Ranga Muni Sir and his technical team.

---

## 1. Handover Package Inventory

### 1.1 Source Code & Core Application Files
- [x] **Frontend Source Code (`src/`):**
  - [x] Application Root: `src/App.jsx`, `src/App.css`, `src/main.jsx`, `src/index.css`, `src/service-pages.css`
  - [x] Reusable Components: `src/components/` (`CartDrawer`, `DynamicFormModal`, `LeftSidebar`, `ServiceCartBlock`, `WhatsAppIcon`)
  - [x] Global Context: `src/context/CartContext.jsx` (Cart state, pricing, promo codes)
  - [x] Partner Form Schemas: `src/data/partnerForms.js` (10 service application schemas)
  - [x] Supabase Client: `src/lib/supabase.js`
  - [x] Utility Helpers: `src/utils/whatsappHelper.js`
  - [x] Page Modules: `src/pages/` (Home, BookAService, BecomePartner, CustomerLogin, CustomerProfile, PartnerPortal, AdminLogin, AdminDashboard, AdminPartners, Verified, Offers, ContactUs, WhyAmplr, Legal policies)
  - [x] Service Categories: `src/pages/services/` (24 specialized, therapy, AYUSH, corporate, and nursing pages)
- [x] **Backend & Serverless API Scripts (`public/api/`):**
  - [x] `public/api/create-cashfree-order.php` (Cashfree server-side payment order handler)
  - [x] `public/api/supabase-sms-webhook.php` (Supabase Auth SMS webhook forwarding to Innuvis SMS Gateway)
- [x] **Standalone Backend Server:**
  - [x] `server.js` (Node.js Express backend alternative)
- [x] **Static Assets & Public Directory (`public/`):**
  - [x] `public/.htaccess` (Apache URL rewrite rules, PHP activation, and security headers)
  - [x] High-resolution clinical imagery and illustrations
  - [x] SVG icons and official brand logo (`amplr-logo.jpeg`, `amplr-logo-hd.svg`)
  - [x] Search engine sitemap (`sitemap.xml`)
- [x] **Build & Project Configuration:**
  - [x] `package.json` (Exact dependency declarations and build scripts)
  - [x] `package-lock.json` (Deterministic dependency lockfile)
  - [x] `vite.config.js` (Vite 8 build settings and local Cashfree proxy middleware)
  - [x] `index.html` (Application HTML shell with Cashfree JS SDK v3 script tag)
  - [x] `.oxlintrc.json` (Linter rules)
  - [x] `.gitignore` (Git exclusion rules)
  - [x] `.github/workflows/deploy.yml` (CI/CD automated FTP deployment workflow)

---

## 2. Technical Documentation Package (`technical-handover/`)
- [x] `PROJECT_TECHNICAL_OVERVIEW.md` (Architecture, technologies, system breakdown)
- [x] `API_DOCUMENTATION.md` (Complete internal and external API reference, parameters, flows)
- [x] `INSTALLATION_AND_DEPLOYMENT.md` (Step-by-step setup, local dev, and production deployment)
- [x] `ENVIRONMENT_CONFIGURATION.md` (Environment variable guide and secret management)
- [x] `SOURCE_CODE_HANDOVER_CHECKLIST.md` (This checklist)
- [x] `AUDIT_FINDINGS.md` (Technical risks, security audit, code quality, and recommendations)
- [x] `CLIENT_HANDOVER_SUMMARY.md` (Non-technical executive overview for client)
- [x] `database-schema.sql` (Reconstructed PostgreSQL schema, tables, RPCs, and storage policies)
- [x] `.env.example` (Sanitized environment variable template)

---

## 3. Items Intentionally Excluded from the Handover ZIP

To ensure security, minimize file size, and eliminate legacy build artifacts, the following items **MUST NOT** be included in the final archive provided to the client:

| Excluded Item | Location | Reason for Exclusion |
|---|---|---|
| `node_modules/` | Root | Dependency directory; contains thousands of third-party files. Rebuilt using `npm install`. |
| `.env` (Live) | Root | **Contains live production credentials & secrets.** Never distribute actual `.env` files. |
| `dist/` | Root | Regenerable compiled output; generated using `npm run build`. |
| `dist.zip` | Root | Legacy build archive from previous manual upload. |
| `dist2.zip` | Root | Legacy build archive from previous manual upload. |
| `amplr-health-live.zip` | Root | Legacy build archive from previous manual upload. |
| `.git/` | Root | Internal Git version control history (optional to exclude unless transferring repo). |
| Scratch / Test Scripts | Root (`test.js`, `fetch-form.cjs`, `update-wa.cjs`, `update-wa.js`) | One-off development utilities; not part of the runtime web application. |

---

## 4. Accounts, Subscriptions & Separate Access Required

The receiving developer/organization must obtain administrative access or accounts for the following services to run and maintain the project independently:

1. **Supabase Cloud Project Access:**
   * Access to project `waqpqqmolcdedkcnslto.supabase.co` OR a newly provisioned Supabase project with `database-schema.sql` executed.
   * Supabase Anon Key and Project URL.
   * Access to Supabase Dashboard for authentication URL whitelisting and SMS hook configuration.
2. **Cashfree Merchant Account Access:**
   * Active merchant account on Cashfree Payments.
   * Production `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`.
   * Merchant bank account linking for settlement payouts.
3. **Innuvis Solutions SMS Gateway Access:**
   * Innuvis account username and password.
   * DLT registration records (Principal Entity ID `1701179031390575777`, Template ID `1777179067430695864`, Sender ID `AMPLR`).
4. **Domain & Hosting Server Access:**
   * Domain DNS registrar (for `amplrhealth.com` DNS records).
   * Plesk Control Panel / VPS server credentials with SSH/FTP access.
   * SSL Certificate management (Cloudflare / Let's Encrypt).
5. **Support Channels:**
   * WhatsApp Business Number: `+91 7997888448`
   * Official Support Email: `amplrhealth@gmail.com`

---

## 5. Verification Commands for the Receiving Developer

Upon extracting the source code ZIP, the new developer should run the following commands to verify environment integrity:

```bash
# 1. Verify Node.js version (Must be 20+)
node -v

# 2. Install dependencies cleanly
npm install

# 3. Copy environment template
cp technical-handover/.env.example .env
# (Populate .env with active credentials)

# 4. Run static linter check
npm run lint
# Expected: 0 errors

# 5. Run production build test
npm run build
# Expected: Built successfully into dist/

# 6. Verify PHP syntax on serverless handlers (if PHP installed)
php -l public/api/create-cashfree-order.php
php -l public/api/supabase-sms-webhook.php
# Expected: No syntax errors detected
```

