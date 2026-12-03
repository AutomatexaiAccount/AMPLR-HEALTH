# Project Handover Summary — Amplr Health Website

**To:** Dr. Ranga Muni Sir & The Amplr Health Management Team  
**From:** Development & Technical Audit Team  
**Date:** October 2026  
**Subject:** Formal Handover of Amplr Health Source Code & Technical Documentation  

---

Dear Dr. Ranga Muni Sir,

As requested, we have completed a full technical audit and assembled the complete source code package and technical handover documentation for the **Amplr Health Website & Management Platform**.

This document provides a concise, executive-level summary explaining what the source code package contains, how the system is constructed, which third-party subscriptions and accounts are required to keep it running, and key action items your new technical team must undertake prior to deployment.

---

## 1. What the Source Code Package Contains

The provided source code package is a complete, self-contained project archive containing:

1. **Frontend Web Application (`src/`):**
   * The complete responsive healthcare website, including the homepage, 24 specialized service pages (Nursing, ECG, Blood Tests, Doctor Consultation, Physiotherapy, Ambulance, Ayush, etc.), and company background.
   * Dynamic booking cart with coupon discounts and instant downloadable PDF billing invoices.
   * Customer account portal with profile editing, family member management, and booking history.
   * Healthcare Partner Portal where approved partners can log in, view assigned patient bookings, and update the step-by-step service progress.
   * Administrative Control Portal (`/admin`) for monitoring live bookings, adjusting service pricing in real-time, managing discount codes, and approving partner registrations.
2. **Server-Side API Scripts (`public/api/`):**
   * Server handlers for initiating secure online payment orders through Cashfree Payments.
   * Webhook handlers for receiving phone verification requests and dispatching SMS OTPs to patients.
3. **Database Schema & Initialization Script (`technical-handover/database-schema.sql`):**
   * The exact database schema defining all 7 application tables, relationships, helper functions, and user avatar storage permissions.
4. **Complete Technical Documentation Suite (`technical-handover/`):**
   * Detailed architecture guides, API inventories, step-by-step setup guides, security audit findings, and environment configuration templates.

*(Note: In accordance with software engineering best practices, regenerable build output (`dist/`) and third-party dependencies (`node_modules/`) are excluded from the source archive to keep the package clean and secure. Your new developer can reinstall them with a single command: `npm install`.)*

---

## 2. Technology Stack & System Architecture

* **Frontend Technology:** Built with **React 19** and **Vite**, offering fast page loads, responsive layouts for mobile and desktop screens, and smooth transitions.
* **Backend & Serverless Handlers:** Handled through **PHP 8.x** API scripts hosted alongside the website on an **Apache / Plesk** web server.
* **Database & Cloud Infrastructure:** Powered by **Supabase Cloud**, providing a managed **PostgreSQL database**, real-time live synchronization, secure customer authentication, and photo storage.
* **Website Hosting:** Configured for standard Linux hosting environments running Plesk or cPanel with Apache web server.

---

## 3. Third-Party Accounts & Services Required

To run the Amplr Health website live, the following accounts and services are required:

1. **Supabase Cloud Account:** Hosts the customer database, login system, and patient profiles. (Your team can continue using the existing Supabase project or create a new one using the provided SQL script).
2. **Cashfree Payments Account:** Powers online customer payment processing (UPI, credit/debit cards, net banking).
3. **Innuvis Solutions SMS Account:** Required for sending 6-digit phone verification OTPs via SMS in compliance with Indian telecom DLT regulations.
4. **Domain & Web Hosting (Plesk / cPanel):** Your existing domain (`amplrhealth.com`) and Linux web hosting server with SSL (HTTPS) activated.
5. **WhatsApp Business Helpline:** Connected to your official customer support number (`+91 7997888448`) for customer booking inquiries and partner job notifications.

---

## 4. Important Action Items for Your New Developer

Before launching the website with a new development team, please ensure they complete these essential technical steps:

1. **Reset & Secure Provider Passwords:**
   * In Cashfree Payments, generate new API keys and update them in the server settings.
   * In Innuvis SMS, update the gateway account password.
2. **Remove Public Debug Log:**
   * Delete the temporary `sms-debug.txt` file located in the server's `api/` directory to prevent phone numbers and OTPs from being logged.
3. **Turn Off Test Mode:**
   * In the checkout drawer code (`CartDrawer.jsx`), disable the "Skip Payment (Test Mode)" button so that all orders must be paid before being scheduled.
4. **Import Database Schema:**
   * Run the provided `database-schema.sql` script inside the Supabase SQL editor to ensure all database tables and permissions are active.
5. **Deploy the Production Build:**
   * Execute `npm install` followed by `npm run build`, and upload the generated files to your web hosting root (`httpdocs/`).

---

## 5. Summary & Handover Acceptance

The Amplr Health source code and technical documentation package is fully prepared and structured to enable any qualified full-stack web developer to take over, host, maintain, and expand the platform without interruptions.

We thank you for the opportunity to work on this platform and wish Dr. Ranga Muni Sir and the entire Amplr Health organization great success in delivering essential healthcare services to families.

Sincerely,  
**The Technical Audit & Development Team**

