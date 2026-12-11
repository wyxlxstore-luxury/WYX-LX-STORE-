-- WYX LX STORE & WYX LX ADMIN — Schéma SQL complet & Sécurité RLS Supabase
-- Exécutez ce script dans Supabase → SQL Editor.
-- Idempotent : peut être ré-exécuté sans perte de données.

-- ============================================================================
-- 1. TABLE DES ADMINISTRATEURS & RÔLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT 'Administrateur',
  role text NOT NULL DEFAULT 'super_admin',
  permissions text[] NOT NULL DEFAULT ARRAY['manage_products','manage_inventory','upload_media','manage_orders','manage_admins','manage_settings'],
  password_hash text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid();
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT 'Administrateur';
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'super_admin';
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS permissions text[] NOT NULL DEFAULT ARRAY['manage_products','manage_inventory','upload_media','manage_orders','manage_admins','manage_settings'];
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS password_hash text NOT NULL DEFAULT '';
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.admins ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

-- Mise à jour souple des anciens rôles vers les 4 rôles officiels
UPDATE public.admins SET role = 'admin' WHERE role = 'manager';
UPDATE public.admins SET role = 'product_manager' WHERE role IN ('editor', 'viewer');

ALTER TABLE public.admins DROP CONSTRAINT IF EXISTS admins_role_check;
ALTER TABLE public.admins
  ADD CONSTRAINT admins_role_check
  CHECK (role IN ('super_admin', 'admin', 'product_manager', 'order_manager'));

-- ============================================================================
-- 2. TABLE DES PRODUITS (avec galerie multi-photos)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text UNIQUE NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'TECHNOLOGIE',
  edition text NOT NULL DEFAULT 'Édition Future Luxury',
  price numeric NOT NULL CHECK (price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
  image_url text NOT NULL DEFAULT '',
  images text[] NOT NULL DEFAULT ARRAY[]::text[],
  image_alt text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  variants text[] NOT NULL DEFAULT ARRAY['Standard'],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS images text[] NOT NULL DEFAULT ARRAY[]::text[];
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS edition text NOT NULL DEFAULT 'Édition Future Luxury';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image_alt text NOT NULL DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS summary text NOT NULL DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS variants text[] NOT NULL DEFAULT ARRAY['Standard'];

-- Supprimer l'ancien CHECK restrictif sur category pour permettre les catégories personnalisées depuis Paramètres
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_category_check;

-- ============================================================================
-- 3. TABLE DES COMMANDES CLIENTS (incluant statut "paid" / Payée)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text UNIQUE NOT NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL DEFAULT '',
  shipping_address text NOT NULL,
  postal_code text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  payment_method text NOT NULL DEFAULT 'card' CHECK (payment_method IN ('card', 'moncash', 'cod')),
  status text NOT NULL DEFAULT 'pending',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric NOT NULL DEFAULT 0,
  shipping numeric NOT NULL DEFAULT 0,
  total numeric NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_phone text NOT NULL DEFAULT '';
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'));

-- ============================================================================
-- 4. TABLE DES PARAMÈTRES BOUTIQUE (WYX LX STORE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.store_settings (
  id text PRIMARY KEY DEFAULT 'default',
  store_name text NOT NULL DEFAULT 'WYX LX STORE',
  tagline text NOT NULL DEFAULT 'FUTURE LUXURY',
  logo_url text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT 'wyxlxstore@gmail.com',
  contact_phone text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT 'Port-au-Prince, Haïti',
  currency text NOT NULL DEFAULT 'HTG',
  categories text[] NOT NULL DEFAULT ARRAY['TECHNOLOGIE', 'MODE & STYLE', 'CHAUSSURES', 'BEAUTÉ', 'MAISON', 'ACCESSOIRES'],
  moncash_enabled boolean NOT NULL DEFAULT true,
  moncash_number text NOT NULL DEFAULT '',
  card_enabled boolean NOT NULL DEFAULT true,
  cod_enabled boolean NOT NULL DEFAULT true,
  shipping_fee numeric NOT NULL DEFAULT 0,
  notify_new_order boolean NOT NULL DEFAULT true,
  notify_low_stock boolean NOT NULL DEFAULT true,
  low_stock_threshold integer NOT NULL DEFAULT 5,
  notification_email text NOT NULL DEFAULT 'wyxlxstore@gmail.com',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.store_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 5. TABLE DU JOURNAL D'ACTIVITÉS DES ADMINISTRATEURS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admin_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email text NOT NULL,
  admin_name text NOT NULL DEFAULT '',
  action text NOT NULL,
  target_type text NOT NULL DEFAULT 'system',
  target_label text NOT NULL DEFAULT '',
  details text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_activities_created_at
  ON public.admin_activities (created_at DESC);

-- ============================================================================
-- 6. FONCTIONS RLS SÉCURISÉES (SECURITY DEFINER, sans récursion)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_wyx_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      AND coalesce(active, true) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_wyx_super_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      AND coalesce(active, true) = true
      AND coalesce(role, '') = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_wyx_permission(required_perm text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admins
    WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      AND coalesce(active, true) = true
      AND (
        coalesce(role, '') = 'super_admin'
        OR required_perm = ANY(coalesce(permissions, ARRAY[]::text[]))
      )
  );
$$;

-- ============================================================================
-- 7. ACTIVATION & POLITIQUES ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activities ENABLE ROW LEVEL SECURITY;

-- Politiques admins : seul un super_admin peut créer/modifier/supprimer les comptes & permissions
DROP POLICY IF EXISTS "admins_select_self_or_admin" ON public.admins;
CREATE POLICY "admins_select_self_or_admin"
  ON public.admins FOR SELECT
  TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) OR public.is_wyx_admin());

DROP POLICY IF EXISTS "admins_manage_super" ON public.admins;
CREATE POLICY "admins_manage_super"
  ON public.admins FOR ALL
  TO authenticated
  USING (public.is_wyx_super_admin())
  WITH CHECK (public.is_wyx_super_admin());

-- Politiques products : lecture publique des produits actifs pour WYX LX STORE
DROP POLICY IF EXISTS "products_public_read" ON public.products;
CREATE POLICY "products_public_read"
  ON public.products FOR SELECT
  TO anon, authenticated
  USING (status = 'active' OR public.is_wyx_admin());

DROP POLICY IF EXISTS "products_admin_write" ON public.products;
CREATE POLICY "products_admin_write"
  ON public.products FOR ALL
  TO authenticated
  USING (public.has_wyx_permission('manage_products') OR public.has_wyx_permission('manage_inventory'))
  WITH CHECK (public.has_wyx_permission('manage_products') OR public.has_wyx_permission('manage_inventory'));

-- Politiques orders : accès strictement réservé aux administrateurs actifs
DROP POLICY IF EXISTS "orders_admin_read" ON public.orders;
CREATE POLICY "orders_admin_read"
  ON public.orders FOR SELECT
  TO authenticated
  USING (public.is_wyx_admin());

DROP POLICY IF EXISTS "orders_admin_write" ON public.orders;
CREATE POLICY "orders_admin_write"
  ON public.orders FOR ALL
  TO authenticated
  USING (public.has_wyx_permission('manage_orders'))
  WITH CHECK (public.has_wyx_permission('manage_orders'));

-- Politiques store_settings : lecture publique (pour le storefront), écriture admin autorisée
DROP POLICY IF EXISTS "store_settings_public_read" ON public.store_settings;
CREATE POLICY "store_settings_public_read"
  ON public.store_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "store_settings_admin_write" ON public.store_settings;
CREATE POLICY "store_settings_admin_write"
  ON public.store_settings FOR ALL
  TO authenticated
  USING (public.has_wyx_permission('manage_settings'))
  WITH CHECK (public.has_wyx_permission('manage_settings'));

-- Politiques admin_activities : lecture & journalisation par les administrateurs actifs uniquement
DROP POLICY IF EXISTS "activities_admin_read" ON public.admin_activities;
CREATE POLICY "activities_admin_read"
  ON public.admin_activities FOR SELECT
  TO authenticated
  USING (public.is_wyx_admin());

DROP POLICY IF EXISTS "activities_admin_insert" ON public.admin_activities;
CREATE POLICY "activities_admin_insert"
  ON public.admin_activities FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_wyx_admin()
    AND lower(admin_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- ============================================================================
-- 8. BUCKET STORAGE POUR LES PHOTOS PRODUITS & LOGO
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "product_images_public_read" ON storage.objects;
CREATE POLICY "product_images_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_admin_upload" ON storage.objects;
CREATE POLICY "product_images_admin_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND (public.has_wyx_permission('upload_media') OR public.has_wyx_permission('manage_settings'))
  );

DROP POLICY IF EXISTS "product_images_admin_delete" ON storage.objects;
CREATE POLICY "product_images_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (public.has_wyx_permission('upload_media') OR public.has_wyx_permission('manage_settings'))
  );

-- ============================================================================
-- 9. PREMIER COMPTE SUPER ADMINISTRATEUR AUTORISÉ (WYX LX STORE)
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.admins WHERE lower(email) = 'wyxlxstore@gmail.com') THEN
    UPDATE public.admins
    SET name = COALESCE(NULLIF(name, ''), 'WYX LX Super Admin'),
        role = 'super_admin',
        permissions = ARRAY['manage_products','manage_inventory','upload_media','manage_orders','manage_admins','manage_settings'],
        active = true
    WHERE lower(email) = 'wyxlxstore@gmail.com';
  ELSE
    INSERT INTO public.admins (email, name, role, permissions, active)
    VALUES (
      'wyxlxstore@gmail.com',
      'WYX LX Super Admin',
      'super_admin',
      ARRAY['manage_products','manage_inventory','upload_media','manage_orders','manage_admins','manage_settings'],
      true
    );
  END IF;
END $$;
