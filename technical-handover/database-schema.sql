-- ==============================================================================
-- AMPLR HEALTH PLATFORM — DATABASE SCHEMA DEFINITION (POSTGRESQL / SUPABASE)
-- Reconstructed from Codebase Audit & Application Data Access Patterns
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. USERS TABLE (Public Profile mirror of auth.users)
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE,
    full_name TEXT,
    phone TEXT,
    role TEXT DEFAULT 'user' CHECK (role IN ('user', 'admin', 'partner')),
    avatar_url TEXT,
    location TEXT,
    landmark TEXT,
    area TEXT,
    city TEXT,
    pincode TEXT,
    gender TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. FAMILY MEMBERS TABLE
CREATE TABLE IF NOT EXISTS public.family_members (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    relationship TEXT NOT NULL,
    age TEXT,
    gender TEXT,
    phone TEXT,
    email TEXT,
    location TEXT,
    area TEXT,
    city TEXT,
    pincode TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. SERVICES CATALOG TABLE
CREATE TABLE IF NOT EXISTS public.services (
    id BIGSERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT,
    price NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. SUB-SERVICES CATALOG TABLE
CREATE TABLE IF NOT EXISTS public.sub_services (
    id BIGSERIAL PRIMARY KEY,
    service_id BIGINT NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. PROMO CODES TABLE
CREATE TABLE IF NOT EXISTS public.promo_codes (
    id BIGSERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'flat')),
    discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    is_auto_apply BOOLEAN DEFAULT false NOT NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. PARTNER APPLICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.partner_applications (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    partner_id TEXT UNIQUE,
    form_type TEXT NOT NULL,
    full_name TEXT NOT NULL,
    mobile_number TEXT NOT NULL,
    email_address TEXT,
    form_data JSONB DEFAULT '{}'::jsonb NOT NULL,
    status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. BOOKINGS TABLE
CREATE TABLE IF NOT EXISTS public.bookings (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    family_member_id BIGINT REFERENCES public.family_members(id) ON DELETE SET NULL,
    service_id BIGINT REFERENCES public.services(id) ON DELETE SET NULL,
    sub_service_id BIGINT REFERENCES public.sub_services(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    booking_date TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
    assigned_partner_id TEXT REFERENCES public.partner_applications(partner_id) ON DELETE SET NULL,
    assigned_partner_uuid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    assigned_partner_name TEXT,
    service_lifecycle_status TEXT CHECK (service_lifecycle_status IN ('travel_started', 'reached', 'otp_verified', 'completed')),
    travel_started_at TIMESTAMP WITH TIME ZONE,
    reached_at TIMESTAMP WITH TIME ZONE,
    service_otp TEXT,
    otp_verified_at TIMESTAMP WITH TIME ZONE,
    service_started_at TIMESTAMP WITH TIME ZONE,
    service_completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 9. STORED PROCEDURES & RPC FUNCTIONS

-- Function A: Check if phone number exists
CREATE OR REPLACE FUNCTION public.check_phone_exists(phone_number text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.users WHERE phone = phone_number
    );
END;
$$;

-- Function B: Check phone account status
CREATE OR REPLACE FUNCTION public.check_phone_status(phone_number text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    found_user record;
BEGIN
    SELECT id, email, full_name INTO found_user FROM public.users WHERE phone = phone_number LIMIT 1;
    
    IF NOT FOUND THEN
        RETURN json_build_object('status', 'new', 'exists', false, 'is_complete', false);
    ELSIF found_user.email IS NOT NULL AND found_user.email <> '' THEN
        RETURN json_build_object('status', 'complete', 'exists', true, 'is_complete', true);
    ELSE
        RETURN json_build_object('status', 'incomplete', 'exists', true, 'is_complete', false);
    END IF;
END;
$$;

-- Function C: Save user profile
CREATE OR REPLACE FUNCTION public.save_user_profile(
    user_id uuid,
    p_full_name text,
    p_email text,
    p_phone text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO public.users (id, full_name, email, phone, role)
    VALUES (user_id, p_full_name, p_email, p_phone, 'user')
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        phone = EXCLUDED.phone;
END;
$$;

-- Function D: Check email role across users, partner_applications, and auth.users
CREATE OR REPLACE FUNCTION public.check_email_role(p_email text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    clean_email text := lower(trim(p_email));
    u_role text;
    partner_row record;
BEGIN
    -- 1. Check public.users (Customer or Admin)
    SELECT role INTO u_role
    FROM public.users
    WHERE lower(trim(email)) = clean_email
    LIMIT 1;

    IF u_role IS NOT NULL THEN
        RETURN json_build_object('exists', true, 'role', u_role);
    END IF;

    -- 2. Check partner_applications (Approved or Pending)
    SELECT id, partner_id, form_type, status INTO partner_row
    FROM public.partner_applications
    WHERE lower(trim(email_address)) = clean_email
      AND status IN ('Approved', 'Pending')
    ORDER BY CASE WHEN status = 'Approved' THEN 0 ELSE 1 END, created_at DESC
    LIMIT 1;

    IF FOUND THEN
        RETURN json_build_object(
            'exists', true,
            'role', CASE WHEN partner_row.status = 'Approved' THEN 'partner' ELSE 'pending_partner' END,
            'partner_id', partner_row.partner_id,
            'partner_app_id', partner_row.id,
            'existing_services', partner_row.form_type
        );
    END IF;

    -- 3. Fallback check on auth.users
    IF EXISTS (SELECT 1 FROM auth.users WHERE lower(trim(email)) = clean_email) THEN
        RETURN json_build_object('exists', true, 'role', 'user');
    END IF;

    RETURN json_build_object('exists', false, 'role', null);
END;
$$;

-- 10. STORAGE BUCKET CONFIGURATION (Execute in Supabase SQL editor)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- Storage Policy: Allow public read access to avatars
CREATE POLICY "Public Read Avatars" ON storage.objects
FOR SELECT USING (bucket_id = 'avatars');

-- Storage Policy: Allow authenticated users to upload avatars
CREATE POLICY "Auth Upload Avatars" ON storage.objects
FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.role() = 'authenticated');

-- Storage Policy: Allow authenticated users to update avatars
CREATE POLICY "Auth Update Avatars" ON storage.objects
FOR UPDATE USING (bucket_id = 'avatars' AND auth.role() = 'authenticated');

