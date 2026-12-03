# Installation & Deployment Guide — Amplr Health Website

This guide provides a detailed, step-by-step procedure for a software engineer to install, configure, build, test, and deploy the **Amplr Health Website** codebase from scratch.

---

## 1. Prerequisites & System Requirements

### 1.1 Local Development Environment
* **Operating System:** Windows 10/11, macOS 12+, or Ubuntu/Debian Linux.
* **Node.js Runtime:** Node.js **v20.x LTS** or **v22.x LTS** (Node 20+ required for Vite 8 and React 19).
* **Package Manager:** `npm` (v10+), bundled with Node.js.
* **PHP Runtime (Optional for local dev, Required for production):** PHP **8.1** through **8.3** with `curl`, `json`, and `openssl` extensions.
* **Git:** Version 2.30+.

### 1.2 Required External Cloud Accounts
1. **Supabase Account:** Project instance running PostgreSQL with Auth and Storage enabled.
2. **Cashfree Merchant Account:** Production/Sandbox account with API credentials (`CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`).
3. **Innuvis Solutions SMS Gateway Account:** DLT Entity ID and approved SMS Template for OTP delivery.
4. **Hosting Environment:** Apache HTTP Server with `mod_rewrite`, `mod_headers`, and PHP 8.x support (e.g. Plesk Linux, cPanel, or Ubuntu Apache VPS).

---

## 2. Local Installation & Setup

### Step 1: Extract Source Code
Extract the handover ZIP archive into your chosen project directory:
```bash
# Verify directory contents
ls -la
# You should see package.json, vite.config.js, src/, public/, etc.
```

### Step 2: Install Node Dependencies
Run the clean dependency installation:
```bash
npm install
```
*Note: The project uses exact versions tracked in `package-lock.json`. Do not run `npm update` during initial setup.*

### Step 3: Configure Environment Variables
Create a `.env` file in the project root:
```bash
cp technical-handover/.env.example .env
```
Populate `.env` with your active service credentials:
```ini
# Supabase Configuration (Client-side)
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...

# Cashfree Payment Gateway Credentials (Server-side proxy)
CASHFREE_APP_ID=your_cashfree_app_id
CASHFREE_SECRET_KEY=your_cashfree_secret_key
CASHFREE_ENVIRONMENT=PRODUCTION
```

### Step 4: Provision Database Schema (Supabase)
1. Log in to your [Supabase Dashboard](https://app.supabase.com).
2. Navigate to the **SQL Editor** tab.
3. Open the file `technical-handover/database-schema.sql` located in this package.
4. Paste the entire SQL content and click **Run**.
5. Verify that all 7 tables (`users`, `bookings`, `family_members`, `partner_applications`, `promo_codes`, `services`, `sub_services`) and the storage bucket `avatars` have been created.
6. Create an administrator account:
   * Sign up with an email via the frontend at `/login` or through Supabase Auth dashboard.
   * In Supabase Table Editor -> `users`, change the `role` column of that user record from `'user'` to `'admin'`.

### Step 5: Start Local Development Server
Execute the Vite development server:
```bash
npm run dev
```
* The application will launch at `http://localhost:3000`.
* In development mode, payment order requests (`/api/create-cashfree-order`) are intercepted by the Vite dev server plugin in `vite.config.js` and securely forwarded to Cashfree.

---

## 3. Building for Production

To produce the static production build:
```bash
npm run build
```
This performs:
1. React 19 JSX compilation and optimization via `@vitejs/plugin-react`.
2. Static asset bundling and minification into the `dist/` folder.
3. Automatic copying of `public/` files into `dist/`:
   * `dist/.htaccess` (Apache routing rules and security headers).
   * `dist/api/create-cashfree-order.php` (Cashfree order creation handler).
   * `dist/api/supabase-sms-webhook.php` (Innuvis SMS gateway webhook).
   * Brand assets, icons, service photography, and `sitemap.xml`.

---

## 4. Production Deployment Guide (Plesk / Apache Hosting)

### 4.1 Deployment Architecture
Amplr Health runs as a static React Single Page Application served by Apache, with PHP handlers located under the `/api/` sub-path. All files are hosted together in the public document root (typically `/var/www/vhosts/amplrhealth.com/httpdocs/`).

```
Plesk httpdocs/
├── index.html                  # Single Page Application entrypoint
├── assets/                     # Minified JS, CSS, and fonts
├── .htaccess                   # Apache mod_rewrite rules
├── api/
│   ├── create-cashfree-order.php # Payment endpoint
│   └── supabase-sms-webhook.php  # SMS hook endpoint
├── .env                        # Server-side environment variables
└── [static images & sitemap]
```

### 4.2 Step-by-Step Deployment Procedure

#### Method A: Direct Upload / FTP Upload
1. Run `npm run build` locally or on your CI runner.
2. Upload the entire contents of the `dist/` directory into the web server's `httpdocs/` directory.
3. Upload your production `.env` file to `httpdocs/.env` (or one level above `httpdocs/` for enhanced security).
4. Ensure the `.htaccess` file was transferred properly. (Hidden dotfiles are sometimes skipped by FTP clients).

#### Method B: Automated Deployment via GitHub Actions
The repository includes a ready-to-use GitHub Actions workflow in `.github/workflows/deploy.yml`.
To activate it on your repository:
1. Go to your GitHub Repository -> **Settings** -> **Secrets and variables** -> **Actions**.
2. Add the following repository secrets:
   * `FTP_SERVER`: Your Plesk server FTP hostname or IP.
   * `FTP_USERNAME`: Your Plesk FTP account username.
   * `FTP_PASSWORD`: Your Plesk FTP account password.
3. Pushing code to the `main` branch will automatically build and deploy `dist/` into Plesk `httpdocs/`.

### 4.3 Apache Configuration (`.htaccess`)
The project includes a pre-configured `.htaccess` file inside `public/.htaccess`:
```apache
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /

  # Allow /api/ PHP scripts to execute directly without routing to index.html
  RewriteRule ^api/ - [L]

  # Single Page Application Fallback: route all other paths to index.html
  RewriteRule ^index\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>

# Security Headers
<IfModule mod_headers.c>
  Header set X-Content-Type-Options "nosniff"
  Header set X-Frame-Options "SAMEORIGIN"
  Header set Referrer-Policy "strict-origin-when-cross-origin"
</IfModule>

# Enable PHP Handler
<FilesMatch "\.php$">
  SetHandler application/x-httpd-php
</FilesMatch>
```

### 4.4 Plesk & PHP Hosting Settings
* **PHP Version:** PHP 8.1, 8.2, or 8.3.
* **PHP Run Mode:** FPM application served by Apache.
* **Required PHP Extensions:** `curl`, `json`, `openssl`, `mbstring`.
* **Important Hosting Setting (`open_basedir`):**
  If Plesk restricts `open_basedir`, ensure the PHP script has permission to read the `.env` file, or set the environment variables directly in the Plesk PHP configuration panel under **PHP Settings** -> **Additional configuration directives**:
  ```ini
  CASHFREE_APP_ID="your_cashfree_app_id"
  CASHFREE_SECRET_KEY="your_cashfree_secret_key"
  ```

---

## 5. Webhook & Callback URL Configuration

1. **Cashfree Return URL:**
   The PHP script dynamically formats the return URL as:
   `https://amplrhealth.com/{return_path}?order_id={order_id}`
   Ensure your domain has a valid SSL certificate (HTTPS active).

2. **Supabase SMS Hook:**
   In Supabase Dashboard -> **Authentication** -> **Hooks** -> **Send SMS Hook**:
   * Enable Hook: **Yes**
   * Hook Type: **HTTP Request**
   * URL: `https://amplrhealth.com/api/supabase-sms-webhook.php`
   * HTTP Method: `POST`

3. **Supabase Email Redirect URLs:**
   In Supabase Dashboard -> **Authentication** -> **URL Configuration**:
   * **Site URL:** `https://amplrhealth.com`
   * **Redirect URLs:**
     * `https://amplrhealth.com/verified`
     * `https://amplrhealth.com/auth/verify`
     * `https://amplrhealth.com/reset-password`
     * `http://localhost:3000/verified` (for local development)

