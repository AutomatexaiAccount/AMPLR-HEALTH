# Environment Configuration Reference — Amplr Health Website

This document outlines all environment variables, runtime configurations, secret management rules, and provider setup steps required across frontend, backend, and deployment environments.

---

## 1. Security & Principle of Least Privilege

> [!CAUTION]
> **CRITICAL SECURITY REQUIREMENT:**  
> Never commit actual secret keys, API tokens, database passwords, or payment credentials into public or private version control repositories. The `.env` file must always be excluded from source code archives and tracked in `.gitignore`.

In the Amplr Health architecture, variables fall into two distinct security zones:
1. **Public Client-Side Variables (`VITE_*`):** Bundled into client JavaScript code by Vite and visible to anyone inspecting network traffic or browser source code. These should only contain public endpoints and anon tokens protected by Row Level Security (RLS).
2. **Private Server-Side Secrets:** Consumed exclusively by backend processes (Node.js, PHP, Vite dev proxy, and CI/CD). These must never be prefixed with `VITE_` or imported into frontend files.

---

## 2. Environment Variables Matrix

| Variable Name | Environment / Scope | Purpose | Status | Consumed By | Where to Obtain |
|---|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Frontend (Public) | HTTPS REST & Realtime base URL of the Supabase project | Required | `src/lib/supabase.js` | Supabase Dashboard -> Project Settings -> API -> Project URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend (Public) | Supabase Anonymous Client Public Key (JWT) | Required | `src/lib/supabase.js` | Supabase Dashboard -> Project Settings -> API -> Project API Keys (`anon` / `public`) |
| `CASHFREE_APP_ID` | Backend (Confidential) | Merchant App ID for Cashfree Payments | Required | `create-cashfree-order.php`, `vite.config.js`, `server.js` | Cashfree Dashboard -> Developers -> Payment Gateway -> API Keys |
| `CASHFREE_SECRET_KEY` | Backend (Confidential) | Merchant Secret Key for authenticating Cashfree PG API | Required | `create-cashfree-order.php`, `vite.config.js`, `server.js` | Cashfree Dashboard -> Developers -> Payment Gateway -> API Keys |
| `CASHFREE_ENVIRONMENT` | Backend (Confidential) | Target environment mode (`SANDBOX` or `PRODUCTION`) | Required | `server.js`, `vite.config.js` | Cashfree Merchant Account |
| `PORT` | Backend (Optional) | Port for standalone Node.js server (Default: 5000) | Optional | `server.js` | Operating System / Hosting Environment |

---

## 3. GitHub Actions CI/CD Secrets (Deployment)

If using automated deployments via GitHub Actions (`.github/workflows/deploy.yml`), the following repository secrets must be configured in GitHub:

| Secret Name | Purpose | Example Value | Configured In |
|---|---|---|---|
| `FTP_SERVER` | FTP Hostname or IP of the Plesk server | `ftp.amplrhealth.com` or `123.45.67.89` | GitHub Repository -> Settings -> Secrets -> Actions |
| `FTP_USERNAME` | Plesk FTP account username | `amplr_deployer` | GitHub Repository -> Settings -> Secrets -> Actions |
| `FTP_PASSWORD` | Plesk FTP account password | `[REDACTED_STRONG_PASSWORD]` | GitHub Repository -> Settings -> Secrets -> Actions |

---

## 4. Third-Party Service Configuration Instructions

### 4.1 Supabase Configuration
1. **Create Project:** Sign up at [Supabase](https://supabase.com) and create an organization/project.
2. **Retrieve API Keys:**
   * Go to **Project Settings** -> **API**.
   * Copy the **Project URL** into `VITE_SUPABASE_URL`.
   * Copy the **anon public key** into `VITE_SUPABASE_ANON_KEY`.
3. **Database Schema:**
   * Go to the **SQL Editor** in the Supabase Dashboard.
   * Paste and execute `technical-handover/database-schema.sql`.
4. **Authentication Setup:**
   * In **Authentication** -> **Providers** -> **Email**: Ensure Email provider is enabled.
   * In **Authentication** -> **URL Configuration**:
     * Site URL: `https://amplrhealth.com`
     * Redirect URLs:
       * `https://amplrhealth.com/verified`
       * `https://amplrhealth.com/auth/verify`
       * `https://amplrhealth.com/reset-password`
       * `http://localhost:3000/verified`
   * In **Authentication** -> **Hooks** -> **Send SMS Hook**:
     * URL: `https://amplrhealth.com/api/supabase-sms-webhook.php`
     * Method: `POST`
5. **Storage Bucket Setup:**
   * Verify the `avatars` bucket exists under **Storage** and has public read access enabled.

### 4.2 Cashfree Payment Gateway Setup
1. **Merchant Account:** Register on [Cashfree Payments](https://www.cashfree.com).
2. **Generate API Credentials:**
   * Navigate to **Developers** -> **API Keys**.
   * Generate an **App ID** and **Secret Key**.
   * Note whether you are in Sandbox or Production.
3. **Configure Environment:**
   * Place the credentials in `.env` or in Plesk PHP Environment Variables.
4. **Whitelisting & Webhooks (Optional):**
   * If using Cashfree IP whitelisting, add your server's outgoing IP address.

### 4.3 Innuvis Solutions SMS Gateway Setup
1. **DLT Entity Registration:** Ensure your company is registered on DLT portals (e.g. Jio / Airtel / Vil DLT).
2. **Template Registration:** Register the OTP SMS message template:
   * **Template Text:** `AMPLR HEALTH: Your verification OTP is {#var#}. This OTP is valid for 10 minutes. Please do not share it with anyone.`
   * **Sender ID:** `AMPLR`
3. **Configure Webhook:**
   * In `public/api/supabase-sms-webhook.php`, update the credentials if a new Innuvis account or password is used.
   * *Security Recommendation:* Extract these credentials from the PHP script into environment variables or server configuration.

