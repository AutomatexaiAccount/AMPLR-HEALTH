# API & Integration Documentation — Amplr Health Website

This document provides a comprehensive, verified technical reference for all internal endpoints, server handlers, external APIs, and cloud services consumed or exposed by the Amplr Health platform.

---

## 1. API Architecture Summary

The platform employs a hybrid communication model:
1. **Direct Cloud Database & Auth Calls:** The React client communicates directly with **Supabase Cloud APIs** (`https://waqpqqmolcdedkcnslto.supabase.co`) using `@supabase/supabase-js` for database operations, GoTrue authentication, realtime listeners, and storage.
2. **Server-Side PHP Endpoints:** Hosted in `public/api/` (copied to `dist/api/` for production on Apache/Plesk) to perform secure external operations requiring secret keys.
3. **Local Dev Proxy Middleware:** Implemented in `vite.config.js` to simulate production PHP payment order creation during local development.
4. **Standalone Node.js Server:** Contained in `server.js` as an alternative Express backend for Cashfree order creation and webhook processing.
5. **Direct External Gateways:** Cashfree Payments (`https://api.cashfree.com/pg/orders`), Innuvis Solutions SMS Gateway (`http://sms.innuvissolutions.com/api/mt/SendSMS`), and WhatsApp Web / Universal Links.

---

## 2. Complete Endpoint Inventory

### 2.1 Internal Endpoints (Production & Serverless)

---

#### Endpoint 1: Create Cashfree Order (Production PHP)
* **API Name:** Cashfree Order Generation Handler
* **API Type:** Internal Server-side Endpoint
* **HTTP Method:** `POST` (also responds to `OPTIONS` for preflight)
* **Source Location:** `public/api/create-cashfree-order.php` (deployed to `/api/create-cashfree-order.php`)
* **Purpose:** Acts as a secure server-side proxy to Cashfree's Payment Gateway. It gathers order amount and customer parameters, injects confidential merchant credentials (`CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`), and requests a unique `payment_session_id` from Cashfree.
* **Client-Side Consumer:** `src/components/CartDrawer.jsx` (invoked when `import.meta.env.PROD` is true)
* **Authentication Required:** None on the endpoint itself. Relies on CORS and origin header.

##### Request Parameters (JSON Body)
| Parameter | Type | Required | Description | Example |
|---|---|---|---|---|
| `order_amount` | Number | Yes | Total payable order amount in INR | `499.00` |
| `customer_id` | String | Optional | Customer identifier (defaults to `CUST_<timestamp>`) | `usr_a1b2c3d4` |
| `customer_name` | String | Optional | Customer full name | `John Doe` |
| `customer_email` | String | Optional | Customer email address | `john@example.com` |
| `customer_phone` | String | Optional | 10-to-14 digit mobile number | `9876543210` |
| `return_path` | String | Optional | Frontend relative return path for mobile browser redirection | `services/nursing-services` |

##### Request Example
```bash
curl -X POST https://amplrhealth.com/api/create-cashfree-order.php \
  -H "Content-Type: application/json" \
  -d '{
    "order_amount": 499,
    "customer_id": "CUST_9876543210",
    "customer_name": "Ramesh Kumar",
    "customer_email": "ramesh@example.com",
    "customer_phone": "9876543210",
    "return_path": "services/physiotherapy"
  }'
```

##### Upstream Call to Cashfree
* **Target:** `POST https://api.cashfree.com/pg/orders`
* **Headers:**
  * `Content-Type: application/json`
  * `x-api-version: 2023-08-01`
  * `x-client-id: <CASHFREE_APP_ID>`
  * `x-client-secret: <CASHFREE_SECRET_KEY>`
* **Generated Payload:**
  * `order_id`: Auto-generated string: `"ORDER_" . time() . "_" . rand(1000, 9999)`
  * `order_currency`: `"INR"`
  * `order_meta.return_url`: `https://amplrhealth.com/{return_path}?order_id={order_id}`

##### Response Format (Success - HTTP 200)
```json
{
  "cart_details": null,
  "cf_order_id": "319481029",
  "created_at": "2026-10-31T16:30:00+05:30",
  "customer_details": {
    "customer_id": "CUST_9876543210",
    "customer_name": "Ramesh Kumar",
    "customer_email": "ramesh@example.com",
    "customer_phone": "9876543210"
  },
  "entity": "order",
  "order_amount": 499.00,
  "order_currency": "INR",
  "order_expiry_time": "2026-11-30T16:30:00+05:30",
  "order_id": "ORDER_1730372400_5821",
  "order_meta": {
    "return_url": "https://amplrhealth.com/services/physiotherapy?order_id={order_id}",
    "notify_url": null,
    "payment_methods": null
  },
  "order_status": "ACTIVE",
  "payment_session_id": "session_g7Kx9LqZ..."
}
```

##### Error Handling
* Returns HTTP `400` with `{"error": "Invalid JSON payload"}` if body cannot be parsed.
* Returns HTTP `405` with `{"error": "Method not allowed"}` for non-POST calls.
* Proxies Cashfree HTTP error codes (e.g., `401`, `422`, `500`) directly to caller.

---

#### Endpoint 2: Supabase SMS Webhook (Production PHP)
* **API Name:** Supabase Custom SMS Provider Webhook Handler
* **API Type:** Internal Server-side Endpoint
* **HTTP Method:** `POST`
* **Source Location:** `public/api/supabase-sms-webhook.php` (deployed to `/api/supabase-sms-webhook.php`)
* **Purpose:** Acts as a custom SMS Provider Hook for Supabase GoTrue Auth. When a user requests phone OTP login or signup, Supabase invokes this webhook. The script immediately returns `{"message": "ok"}` to avoid HTTP timeouts, then asynchronously sends an HTTP request to Innuvis SMS Gateway.
* **Consumer:** Supabase Authentication Service (configured via Supabase Dashboard -> Auth -> Hooks / SMS Provider).
* **Authentication Required:** None verified in code. (Should use a shared webhook secret).

##### Request Parameters (JSON Body from Supabase)
Supabase sends varying payload formats depending on hook version. The script supports:
* `phone` or `user.phone` or `record.phone`: User's canonical mobile number (e.g., `+919876543210`).
* `code` or `sms.otp` or `token`: 6-digit numeric OTP code.

##### Request Example
```json
{
  "user": {
    "phone": "+919876543210"
  },
  "sms": {
    "otp": "482910"
  }
}
```

##### Upstream Call to Innuvis SMS Gateway
* **Target:** `GET http://sms.innuvissolutions.com/api/mt/SendSMS`
* **Query Parameters:**
  * `user`: `AMPLR`
  * `password`: `[REDACTED]`
  * `senderid`: `AMPLR`
  * `channel`: `Trans`
  * `DCS`: `0`
  * `flashsms`: `0`
  * `number`: Formatted phone (stripped of `+`, e.g., `919876543210`)
  * `text`: `AMPLR HEALTH: Your verification OTP is {OTP}. This OTP is valid for 10 minutes. Please do not share it with anyone.`
  * `route`: `2`
  * `Peid`: `1701179031390575777`
  * `DLTTemplateId`: `1777179067430695864`

##### Response Format (HTTP 200)
```json
{
  "message": "ok"
}
```

---

#### Endpoint 3: Vite Dev Cashfree Proxy
* **API Name:** Vite Development Cashfree Order Proxy
* **API Type:** Development Middleware Endpoint
* **HTTP Method:** `POST`
* **Source Location:** `vite.config.js` (lines 14–61)
* **Route:** `/api/create-cashfree-order`
* **Purpose:** Simulates the PHP backend during local `npm run dev` development by intercepting `/api/create-cashfree-order` and executing `fetch('https://api.cashfree.com/pg/orders')` with `.env` variables `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`.
* **Consumer:** `CartDrawer.jsx` (when `import.meta.env.PROD` is false).

---

#### Endpoint 4: Standalone Express Backend (Optional / Secondary)
* **Source Location:** `server.js` (Port 5000)
* **Endpoints:**
  1. `POST /api/create-order`: Uses the official `cashfree-pg` Node.js SDK (`Cashfree.PGCreateOrder("2023-08-01", request)`).
  2. `POST /api/webhook/cashfree`: Receives Cashfree payment status webhook notifications. Note: Signature verification is currently stubbed/commented out.
* **Status:** Secondary/Standalone. Not used by the primary Vite client build, which targets `/api/create-cashfree-order.php`.

---

### 2.2 External Services Consumed

---

#### External API 1: Cashfree PG Orders API
* **Provider:** Cashfree Payments India Pvt. Ltd.
* **Documentation Version:** `2023-08-01`
* **Base URL:** `https://api.cashfree.com/pg/orders`
* **Called By:** `public/api/create-cashfree-order.php`, `vite.config.js`, `server.js`
* **Headers:**
  * `x-client-id`: Merchant App ID
  * `x-client-secret`: Merchant Secret Key
  * `x-api-version`: `2023-08-01`
* **Required Account / Configuration:** Active Cashfree Merchant Account with Payment Gateway activated.

---

#### External API 2: Innuvis Solutions SMS Gateway
* **Provider:** Innuvis Solutions
* **Protocol:** HTTP GET Transactional SMS API
* **Base URL:** `http://sms.innuvissolutions.com/api/mt/SendSMS`
* **Called By:** `public/api/supabase-sms-webhook.php`
* **Compliance Identifiers:**
  * Principal Entity ID (DLT Peid): `1701179031390575777`
  * DLT Template ID: `1777179067430695864`
  * Sender ID: `AMPLR`
* **Required Account / Configuration:** Active Innuvis SMS account with approved DLT template registration under Indian Telecom regulations.

---

#### External API 3: Supabase Cloud (PostgreSQL, GoTrue, Realtime, Storage)
* **Provider:** Supabase Inc.
* **Project Endpoint:** `https://waqpqqmolcdedkcnslto.supabase.co`
* **Protocol:** HTTPS RESTful PostgREST API + WebSocket Realtime
* **Called By:** `src/lib/supabase.js` via `@supabase/supabase-js`
* **Auth Token:** JWT Bearer (Anon Public Key for client-side queries, User Access Token for authenticated sessions).

---

#### External Service 4: WhatsApp Universal Communication
* **Provider:** Meta / WhatsApp
* **Protocols:**
  * URL Scheme 1: `https://wa.me/917997888448?text=...`
  * URL Scheme 2: `https://api.whatsapp.com/send?phone=...&text=...`
* **Called By:**
  * `src/App.jsx`: Global header/footer helpdesk and booking modal redirection.
  * `src/pages/Home.jsx`: Direct booking button.
  * `src/utils/whatsappHelper.js`: Utility wrapper.
  * `src/pages/Admin/AdminPartners.jsx`: Sends account onboarding credentials to approved partners.
  * `src/pages/PartnerPortal.jsx`: Sends job arrival OTP to customer mobile number.

---

## 3. End-to-End Integration Flows

### Flow A: Customer Checkout & Payment Processing

```mermaid
sequenceDiagram
    autonumber
    actor Patient as Customer (Browser)
    participant Cart as CartDrawer.jsx
    participant PHP as /api/create-cashfree-order.php
    participant CF_API as Cashfree PG API
    participant CF_SDK as Cashfree JS SDK v3
    participant SB as Supabase DB (bookings)

    Patient->>Cart: Enters Address & Clicks "Confirm Booking"
    Cart->>PHP: POST /api/create-cashfree-order.php (order_amount, customer info)
    PHP->>CF_API: POST https://api.cashfree.com/pg/orders (with Secret Keys)
    CF_API-->>PHP: Returns order entity with payment_session_id
    PHP-->>Cart: Returns { payment_session_id, order_id }
    
    alt Mobile Device (Redirect Mode)
        Cart->>Cart: Save pending booking to sessionStorage
        Cart->>CF_SDK: cashfree.checkout({ paymentSessionId, redirectTarget: '_self' })
        CF_SDK-->>Patient: Redirects to Cashfree Hosted Payment Page
        Patient->>CF_API: Completes UPI / Card / NetBanking Payment
        CF_API-->>Patient: Redirects back to Amplr return_url with ?order_id=...
        Patient->>Cart: Page loads; useEffect detects returned order_id
        Cart->>SB: supabase.from('bookings').insert(pendingBooking)
        Cart-->>Patient: Displays "Booking Successful!" & Download PDF button
    else Desktop Device (Modal Mode)
        Cart->>CF_SDK: cashfree.checkout({ paymentSessionId, redirectTarget: '_modal' })
        CF_SDK-->>Patient: Opens Cashfree Modal Popup
        Patient->>CF_SDK: Completes Payment
        CF_SDK-->>Cart: Modal returns completion callback
        Cart->>SB: supabase.from('bookings').insert(cartItems)
        Cart-->>Patient: Displays "Booking Successful!" & Download PDF button
    end
```

---

### Flow B: Customer Phone OTP Authentication

```mermaid
sequenceDiagram
    autonumber
    actor Patient as Customer (Browser)
    participant Login as CustomerLogin.jsx
    participant SB_Auth as Supabase GoTrue Auth
    participant Webhook as /api/supabase-sms-webhook.php
    participant SMS_GW as Innuvis SMS Gateway

    Patient->>Login: Enters 10-digit mobile number
    Login->>SB_Auth: supabase.rpc('check_phone_status', { phone_number })
    SB_Auth-->>Login: Returns accountStatus ('new' | 'incomplete' | 'complete')
    Login->>SB_Auth: supabase.auth.signInWithOtp({ phone: '+91...' })
    SB_Auth->>Webhook: POST Webhook payload { phone: '+91...', token: 'XXXXXX' }
    Webhook-->>SB_Auth: Returns HTTP 200 {"message": "ok"}
    Webhook->>SMS_GW: GET /api/mt/SendSMS (with DLT Template & Paas@123)
    SMS_GW-->>Patient: Delivers SMS with 6-digit OTP
    Patient->>Login: Enters 6-digit OTP
    Login->>SB_Auth: supabase.auth.verifyOtp({ phone, token, type: 'sms' })
    SB_Auth-->>Login: Returns User Session
    Login->>Login: Prompts user to complete name, email, and password
    Login->>SB_Auth: supabase.auth.updateUser() & supabase.from('users').upsert()
    Login-->>Patient: Account ready; prompts email verification
```

---

### Flow C: Partner Application, Approval & Service Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Partner as Healthcare Professional
    participant Modal as DynamicFormModal.jsx
    participant Admin as AdminPartners.jsx
    participant Portal as PartnerPortal.jsx
    actor Cust as Customer
    participant SB as Supabase DB

    Partner->>Modal: Selects category & submits registration form
    Modal->>SB: supabase.from('partner_applications').insert(form_data, status: 'Pending')
    Admin->>SB: Fetches pending applications
    Admin->>Admin: Reviews application & generates unique Partner ID (e.g. DOC-4819)
    Admin->>SB: Creates Supabase Auth user & updates partner_applications status to 'Approved'
    Admin->>Partner: Opens WhatsApp link with Partner ID & initial login credentials
    Partner->>Portal: Logs in at /partner-login & views assigned bookings
    
    Note over Partner,Cust: Service Execution Lifecycle
    Partner->>SB: Updates booking status to 'travel_started'
    Partner->>SB: Updates booking status to 'reached'
    Portal->>Cust: Generates 6-digit OTP & dispatches to Customer via WhatsApp
    Cust-->>Partner: Shares OTP verbally at doorstep
    Partner->>Portal: Enters OTP in confirmation modal
    Portal->>SB: Verifies OTP & updates booking to 'otp_verified' & 'service_started'
    Partner->>SB: Completes care & marks booking 'completed'
```

