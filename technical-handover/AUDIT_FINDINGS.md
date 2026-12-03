# Technical Audit Findings & Security Review — Amplr Health Website

**Audit Date:** October 2026  
**Subject:** Complete Source Code Technical & Security Audit  
**Target:** Amplr Health Web Application & Backend Handover Package  

---

## 1. Executive Summary of Audit Findings

A rigorous technical audit was conducted across all files, components, server-side scripts, database connections, and configurations of the Amplr Health codebase. 

Overall, the application architecture demonstrates a high standard of modern frontend design utilizing React 19, responsive styling, and comprehensive healthcare service catalogs. However, the audit uncovered **critical security vulnerabilities**, **hardcoded credentials**, **payment flow risks**, and **infrastructure dependencies** that must be addressed by the receiving technical team prior to redeploying the application in a production environment.

| Risk Category | Severity | Summary |
|---|---|---|
| **Hardcoded Secrets** | **CRITICAL** | Production Cashfree credentials and Innuvis SMS credentials hardcoded in PHP files. |
| **Data Leakage in Public Web Path** | **CRITICAL** | Plaintext user phone numbers and live SMS OTPs written to a debug log in the web root. |
| **Payment Bypass in UI** | **HIGH** | "Skip Payment (Test Mode)" button active in production checkout drawer. |
| **Client-Authoritative Bookings** | **HIGH** | Booking records are inserted directly by the client browser rather than verified via webhook. |
| **Missing DB Schema in Repository** | **MEDIUM** | No SQL schema or migration files were previously committed to version control. |
| **Hardcoded Server Paths** | **MEDIUM** | Absolute Linux server paths hardcoded in SMS webhook handler. |
| **Credential Inconsistency** | **MEDIUM** | Two conflicting Cashfree Merchant IDs exist across `.env` and `create-cashfree-order.php`. |
| **Code Cleanup & Bundle Optimization** | **LOW** | Large single-chunk JS bundle (~1.98MB); 4,783 lint warnings for unused imports/variables. |

---

## 2. Detailed Security & Technical Findings

### 2.1 CRITICAL: Hardcoded Production Cashfree Credentials
* **File Location:** `public/api/create-cashfree-order.php` (Lines 44–50)
* **Code Trace:**
  ```php
  // Fallback to Production Credentials if .env is blocked by server open_basedir settings
  if (empty($clientId)) {
      $clientId = '1067272895f577bc2e259b3bbd082727601';
  }
  if (empty($clientSecret)) {
      $clientSecret = 'cfsk_ma_prod_3763eb8c3971eef86f2b056157053e19_aaebfb55';
  }
  ```
* **Risk Analysis:**
  If an attacker accesses the source code or server filesystem, they gain full administrative control over the Cashfree merchant account, enabling fraudulent refund triggers, balance extraction, and order spoofing.
* **Remediation Required:**
  1. The client must **immediately rotate/revoke** the Cashfree Secret Key `cfsk_ma_prod_3763eb...` in the Cashfree Merchant Dashboard.
  2. Remove the hardcoded fallback values entirely from `create-cashfree-order.php`.
  3. Ensure `.env` is parsed correctly or configure credentials directly in the server's environment settings.

---

### 2.2 CRITICAL: Hardcoded Innuvis SMS Gateway Credentials
* **File Location:** `public/api/supabase-sms-webhook.php` (Line 34)
* **Code Trace:**
  ```php
  $url = "http://sms.innuvissolutions.com/api/mt/SendSMS?user=AMPLR&password=Paas@123&senderid=AMPLR&channel=Trans&DCS=0&flashsms=0&number=" . $formatted_phone . "&text=" . urlencode($text) . "&route=2&Peid=1701179031390575777&DLTTemplateId=1777179067430695864";
  ```
* **Risk Analysis:**
  The Innuvis SMS gateway password (`Paas@123`) is stored in plain text inside the script, allowing unauthorized parties to deplete SMS balances or send spoofed SMS messages under the `AMPLR` sender ID.
* **Remediation Required:**
  1. Change the Innuvis SMS account password on the provider portal.
  2. Migrate the SMS credentials into environment variables (`SMS_USER`, `SMS_PASS`, etc.) and load them via `getenv()` in PHP.

---

### 2.3 CRITICAL: Plaintext OTP Logging to Publicly Accessible Web Path
* **File Location:** `public/api/supabase-sms-webhook.php` (Lines 5, 25, 51)
* **Code Trace:**
  ```php
  file_put_contents('/var/www/vhosts/amplrhealth.com/httpdocs/api/sms-debug.txt', 
      date('[Y-m-d H:i:s] ') . "PAYLOAD: " . $raw . "\n", FILE_APPEND);
  ...
  $log = date('[Y-m-d H:i:s] ') . "PHONE: {$formatted_phone} | OTP: {$otp}\n" ...
  file_put_contents('/var/www/vhosts/amplrhealth.com/httpdocs/api/sms-debug.txt', $log, FILE_APPEND);
  ```
* **Risk Analysis:**
  The script writes raw phone numbers and active 6-digit authentication OTPs into `sms-debug.txt` located directly in the public `httpdocs/api/` folder. Unless explicitly blocked by web server rules, anyone navigating to `https://amplrhealth.com/api/sms-debug.txt` in a web browser could view real-time OTPs and hijack patient accounts.
* **Remediation Required:**
  1. Delete `sms-debug.txt` from the production server immediately.
  2. Remove or comment out all `file_put_contents` debugging statements in `supabase-sms-webhook.php`.
  3. If logging is required, write to a directory outside `httpdocs/` or configure Apache `.htaccess` to deny web access to `*.txt` and `*.log` files in `/api/`.

---

### 2.4 HIGH: Payment Bypass "Skip Payment" in Production UI
* **File Location:** `src/components/CartDrawer.jsx` (Lines 249–284, 670–677)
* **Code Trace:**
  ```jsx
  <button
    type="button"
    onClick={handleSkipPayment}
    className="btn-skip-payment"
    disabled={isSubmitting}
  >
    Skip Payment (Test Mode)
  </button>
  ```
* **Risk Analysis:**
  The checkout drawer includes a button labeled "Skip Payment (Test Mode)". Clicking this button invokes `handleSkipPayment`, which writes an unverified booking record directly into the Supabase `bookings` table with `status: 'pending'`, bypassing the payment gateway entirely.
* **Remediation Required:**
  Remove or comment out the `handleSkipPayment` button before deploying to production so that all bookings must complete valid payment processing.

---

### 2.5 HIGH: Client-Authoritative Booking Creation
* **File Location:** `src/components/CartDrawer.jsx` (Lines 202–237)
* **Risk Analysis:**
  Currently, after Cashfree confirms payment inside the browser SDK, the React frontend issues `supabase.from('bookings').insert(...)`. If a user experiences network loss, closes their browser early, or maliciously intercepts the client script, the database booking may not be recorded or may be created with manipulated parameters.
* **Remediation Required:**
  Implement server-side webhook verification using Cashfree's server-to-server webhook notification (`server.js` lines 50–57). Cashfree should call the backend webhook upon payment capture, verify the cryptographic signature (`x-webhook-signature`), and insert/update the booking record using the Supabase Service Role key.

---

### 2.6 MEDIUM: Hardcoded Host Filesystem Paths
* **File Location:** `public/api/supabase-sms-webhook.php`
* **Code Trace:** Path `/var/www/vhosts/amplrhealth.com/httpdocs/api/sms-debug.txt` assumes a specific Plesk directory layout.
* **Remediation Required:**
  Replace hardcoded absolute paths with dynamic directory resolutions such as `__DIR__ . '/sms-debug.log'` (stored outside public root).

---

### 2.7 MEDIUM: Credential Inconsistency Between `.env` and PHP
* **Analysis:**
  * Root `.env` contains: `CASHFREE_APP_ID=1437690733526cab2ea264e88680967341`
  * `create-cashfree-order.php` contains fallback: `1067272895f577bc2e259b3bbd082727601`
  These represent two different Cashfree accounts (or old vs. new keys).
* **Remediation Required:**
  The receiving developer must clarify which Cashfree Merchant Account is active, set that App ID in `.env`, and remove the hardcoded fallback.

---

## 3. Automated Verification Checks & Test Results

During this audit, automated quality and build verification checks were conducted on the codebase:

### 3.1 Static Code Analysis (Oxlint)
* **Command:** `npm run lint` (`oxlint`)
* **Result:** **PASSED (0 Errors, 4,783 Warnings)**
* **Analysis:** 
  The codebase completed static analysis without breaking syntax or type errors. The warnings consist of unused imported Lucide icons (e.g. `PhoneCall`, `FileText`), unused variable declarations, and state setters inside `useEffect` across service pages. These do not prevent compilation but indicate opportunities for code cleanup.

### 3.2 Production Build Verification (Vite)
* **Command:** `npm run build` (`vite build`)
* **Result:** **PASSED**
  * Transformed: 1,974 modules in 2.68s.
  * Generated: `dist/index.html` (0.53 kB), `dist/assets/index-*.css` (138.81 kB), `dist/assets/index-*.js` (1,979.81 kB).
* **Bundle Note:** Vite flags that the JavaScript chunk exceeds 500 kB (~1.98MB). This is because all 24 service pages and admin modules are bundled into a single chunk.
* **Recommendation:** Implement code-splitting using `React.lazy()` and dynamic `import()` for service and admin routes in `App.jsx`.

### 3.3 PHP Syntax Linting
* **Command:** `php -l public/api/create-cashfree-order.php` & `php -l public/api/supabase-sms-webhook.php`
* **Result:** **PASSED (0 Syntax Errors)**
  * PHP 8.3 CLI confirmed valid syntax on both serverless API handlers.

---

## 4. Priority Recommendations for the Receiving Developer

1. **Rotate Credentials:** Immediately rotate the Cashfree API keys and Innuvis SMS password.
2. **Remove Leaked Logging:** Delete `public/api/sms-debug.txt` and remove the file writing code.
3. **Execute SQL Schema:** Run `technical-handover/database-schema.sql` on the receiving team's Supabase instance.
4. **Remove Test Mode:** Disable `handleSkipPayment` in `CartDrawer.jsx`.
5. **Enable Webhook Verification:** Activate Cashfree server-to-server signature verification.
6. **Code-Split Service Routes:** Introduce `React.lazy` in `App.jsx` to reduce initial bundle size from 1.98MB to under 300KB.

