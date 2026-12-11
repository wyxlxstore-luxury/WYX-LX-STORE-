import {
  ALL_PERMISSIONS,
  DEFAULT_STORE_CATEGORIES,
  DEFAULT_STORE_SETTINGS,
  ROLE_DEFAULT_PERMISSIONS,
  type AdminActivity,
  type AdminOrder,
  type AdminProduct,
  type AdminRole,
  type AdminUser,
  type BackendSchemaStatus,
  type OrderStatus,
  type PermissionKey,
  type StoreSettings,
} from '../admin/types.ts';

export interface ServerEnv {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_PASSWORD_HASH?: string;
  ADMIN_SESSION_SECRET?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export interface LocalAuthRecord {
  email: string;
  name: string;
  role: AdminRole;
  permissions: PermissionKey[];
  passwordHash: string;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface LocalAuthStore {
  getRecord(email: string): Promise<LocalAuthRecord | null>;
  listRecords(): Promise<LocalAuthRecord[]>;
  saveRecord(record: LocalAuthRecord): Promise<void>;
  deleteRecord(email: string): Promise<void>;
}

const DEFAULT_SUPABASE_URL = 'https://soufkkqduftaqgmbhlau.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_u2r4YcY3FWpX4ce0-x-8xw_wERA4ySI';
const DEFAULT_PRIMARY_ADMIN_EMAIL = 'wyxlxstore@gmail.com';

const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const PBKDF2_ITERATIONS = 100000;

// In-memory CSPRNG fallback signing secret if ADMIN_SESSION_SECRET is not set
let fallbackSessionSecret: Uint8Array | null = null;
// In-memory fallback auth map for stateless/edge runtimes if no localStore/serviceRole is present
const memoryAuthMap = new Map<string, LocalAuthRecord>();

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function normalizeSupabaseUrl(raw: string | undefined): string {
  return (raw || DEFAULT_SUPABASE_URL)
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

function getPrimaryAdminEmail(env: ServerEnv): string {
  return (env.ADMIN_EMAIL || DEFAULT_PRIMARY_ADMIN_EMAIL).trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@,;()<>[\]\\]+@[^\s@,;()<>[\]\\]+\.[^\s@,;()<>[\]\\]+$/.test(
    email
  );
}

function isSafeRecordId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,80}$/.test(id);
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): Uint8Array | null {
  try {
    const padded =
      b64url.replace(/-/g, '+').replace(/_/g, '/') +
      '==='.slice((b64url.length + 3) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyPlaintextSecret(
  provided: string,
  expected: string
): Promise<boolean> {
  const [digestA, digestB] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(provided)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(expected)),
  ]);
  return timingSafeEqualBytes(new Uint8Array(digestA), new Uint8Array(digestB));
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(
    new Uint8Array(derivedBits)
  )}`;
}

async function verifyPasswordHash(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (
    !Number.isFinite(iterations) ||
    iterations < 10000 ||
    iterations > 500000 ||
    !salt ||
    !expected
  ) {
    return false;
  }
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expected.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(derivedBits), expected);
}

async function getHmacKey(env: ServerEnv): Promise<CryptoKey> {
  let rawSecret: Uint8Array;
  const envSecret = (env.ADMIN_SESSION_SECRET || '').trim();
  if (envSecret) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      textEncoder.encode(envSecret)
    );
    rawSecret = new Uint8Array(digest);
  } else {
    if (!fallbackSessionSecret) {
      fallbackSessionSecret = crypto.getRandomValues(new Uint8Array(32));
    }
    rawSecret = fallbackSessionSecret;
  }
  return crypto.subtle.importKey(
    'raw',
    rawSecret as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

interface TokenClaims {
  email: string;
  role: AdminRole;
  iat: number;
  exp: number;
}

async function signSessionToken(
  email: string,
  role: AdminRole,
  env: ServerEnv
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const claims: TokenClaims = {
    email: email.toLowerCase(),
    role,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const payloadB64 = toBase64Url(textEncoder.encode(JSON.stringify(claims)));
  const key = await getHmacKey(env);
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    textEncoder.encode(payloadB64)
  );
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifySessionToken(
  token: string,
  env: ServerEnv
): Promise<TokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const sigBytes = fromBase64Url(sigB64);
  const payloadBytes = fromBase64Url(payloadB64);
  if (!sigBytes || !payloadBytes) return null;

  const key = await getHmacKey(env);
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as unknown as BufferSource,
    textEncoder.encode(payloadB64)
  );
  if (!valid) return null;

  try {
    const claims = JSON.parse(textDecoder.decode(payloadBytes)) as TokenClaims;
    const now = Math.floor(Date.now() / 1000);
    if (!claims.email || !claims.exp || claims.exp <= now) return null;
    return claims;
  } catch {
    return null;
  }
}

function normalizeRole(raw: unknown): AdminRole {
  if (
    raw === 'super_admin' ||
    raw === 'admin' ||
    raw === 'product_manager' ||
    raw === 'order_manager'
  ) {
    return raw;
  }
  if (raw === 'manager') return 'admin';
  if (raw === 'editor' || raw === 'viewer') return 'product_manager';
  return 'super_admin';
}

function normalizeAdminRow(row: Record<string, unknown>): AdminUser {
  const role = normalizeRole(row.role);
  const rawPerms = Array.isArray(row.permissions)
    ? row.permissions.filter((p): p is PermissionKey =>
        ALL_PERMISSIONS.includes(p as PermissionKey)
      )
    : ROLE_DEFAULT_PERMISSIONS[role];

  const email = String(row.email || '');
  return {
    id: String(row.id || email),
    email,
    name: String(row.name || email.split('@')[0] || 'Administrateur'),
    role,
    permissions:
      role === 'super_admin'
        ? [...ALL_PERMISSIONS]
        : rawPerms.filter((p) => p !== 'manage_admins'),
    active: row.active === undefined ? true : Boolean(row.active),
    createdAt: String(row.created_at || row.createdAt || new Date().toISOString()),
    lastLoginAt: row.last_login_at
      ? String(row.last_login_at)
      : row.lastLoginAt
        ? String(row.lastLoginAt)
        : null,
  };
}

function normalizeProductRow(row: Record<string, unknown>): AdminProduct {
  const variants = Array.isArray(row.variants)
    ? row.variants.map((v) => String(v))
    : ['Standard'];
  const rawName = String(row.name ?? row.title ?? row.nom ?? '');
  const rawSku = String(
    row.sku ?? row.reference ?? String(row.id ?? '').slice(0, 8).toUpperCase()
  );
  const primaryImage = String(
    row.image_url ?? row.image ?? row.photo_url ?? row.photo ?? ''
  );
  const rawImages = Array.isArray(row.images)
    ? row.images.map((u) => String(u).trim()).filter(Boolean)
    : [];
  const images =
    rawImages.length > 0 ? rawImages : primaryImage ? [primaryImage] : [];

  return {
    id: String(row.id),
    sku: rawSku,
    name: rawName,
    category: String(row.category ?? row.categorie ?? 'TECHNOLOGIE'),
    edition: String(row.edition || 'Édition Future Luxury'),
    price: Number(row.price ?? row.prix ?? 0),
    stock: Number(row.stock ?? row.quantity ?? row.quantite ?? 0),
    status:
      row.status === 'draft' || row.status === 'archived' ? row.status : 'active',
    image: images[0] || primaryImage,
    images,
    imageAlt: String(row.image_alt || rawName),
    summary: String(row.summary ?? row.short_description ?? ''),
    description: String(row.description ?? ''),
    variants,
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function normalizeOrderRow(row: Record<string, unknown>): AdminOrder {
  const items = Array.isArray(row.items)
    ? (row.items as Array<Record<string, unknown>>).map((i) => ({
        productId: String(i.productId || ''),
        name: String(i.name || ''),
        variant: String(i.variant || 'Standard'),
        quantity: Number(i.quantity || 1),
        unitPrice: Number(i.unitPrice ?? i.unitPriceEur ?? 0),
      }))
    : [];

  const status: OrderStatus =
    row.status === 'paid' ||
    row.status === 'processing' ||
    row.status === 'shipped' ||
    row.status === 'delivered' ||
    row.status === 'cancelled'
      ? row.status
      : 'pending';

  return {
    id: String(row.id),
    orderNumber: String(row.order_number || ''),
    customerName: String(row.customer_name || ''),
    customerEmail: String(row.customer_email || ''),
    customerPhone: String(row.customer_phone || ''),
    shippingAddress: String(row.shipping_address || ''),
    postalCode: String(row.postal_code || ''),
    city: String(row.city || ''),
    paymentMethod:
      row.payment_method === 'moncash' || row.payment_method === 'cod'
        ? row.payment_method
        : 'card',
    status,
    items,
    subtotal: Number(row.subtotal ?? 0),
    shipping: Number(row.shipping ?? 0),
    total: Number(row.total ?? 0),
    notes: String(row.notes || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || row.created_at || new Date().toISOString()),
  };
}

function normalizeSettingsRow(row: Record<string, unknown>): StoreSettings {
  const categories = Array.isArray(row.categories)
    ? row.categories.map((c) => String(c).trim()).filter(Boolean)
    : [...DEFAULT_STORE_CATEGORIES];
  return {
    storeName: String(row.store_name || DEFAULT_STORE_SETTINGS.storeName),
    tagline: String(row.tagline || DEFAULT_STORE_SETTINGS.tagline),
    logoUrl: String(row.logo_url || ''),
    contactEmail: String(row.contact_email || DEFAULT_STORE_SETTINGS.contactEmail),
    contactPhone: String(row.contact_phone || ''),
    address: String(row.address || DEFAULT_STORE_SETTINGS.address),
    currency: String(row.currency || 'HTG'),
    categories:
      categories.length > 0 ? categories : [...DEFAULT_STORE_CATEGORIES],
    moncashEnabled:
      row.moncash_enabled === undefined ? true : Boolean(row.moncash_enabled),
    moncashNumber: String(row.moncash_number || ''),
    cardEnabled:
      row.card_enabled === undefined ? true : Boolean(row.card_enabled),
    codEnabled: row.cod_enabled === undefined ? true : Boolean(row.cod_enabled),
    shippingFee: Number(row.shipping_fee ?? 0),
    notifyNewOrder:
      row.notify_new_order === undefined ? true : Boolean(row.notify_new_order),
    notifyLowStock:
      row.notify_low_stock === undefined ? true : Boolean(row.notify_low_stock),
    lowStockThreshold: Number(row.low_stock_threshold ?? 5),
    notificationEmail: String(
      row.notification_email || DEFAULT_STORE_SETTINGS.notificationEmail
    ),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function normalizeActivityRow(row: Record<string, unknown>): AdminActivity {
  return {
    id: String(row.id),
    adminEmail: String(row.admin_email || ''),
    adminName: String(row.admin_name || row.admin_email || 'Admin'),
    action: String(row.action || ''),
    targetType: String(row.target_type || 'system'),
    targetLabel: String(row.target_label || ''),
    details: String(row.details || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

interface SupabaseCfg {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

function getSupabaseCfg(env: ServerEnv): SupabaseCfg {
  return {
    url: normalizeSupabaseUrl(env.SUPABASE_URL || env.VITE_SUPABASE_URL),
    anonKey: (
      env.SUPABASE_ANON_KEY ||
      env.VITE_SUPABASE_ANON_KEY ||
      DEFAULT_SUPABASE_PUBLISHABLE_KEY
    ).trim(),
    serviceRoleKey: (env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
  };
}

interface RestResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
  errorCode: string | null;
}

async function sbRest<T>(
  cfg: SupabaseCfg,
  pathWithQuery: string,
  options: {
    method?: string;
    body?: unknown;
    useServiceRole?: boolean;
    prefer?: string;
  } = {}
): Promise<RestResult<T>> {
  const key = options.useServiceRole ? cfg.serviceRoleKey : cfg.anonKey;
  if (!key) {
    return {
      ok: false,
      status: 503,
      data: null,
      errorMessage: 'Clé serveur SUPABASE_SERVICE_ROLE_KEY non configurée.',
      errorCode: 'NO_SERVICE_ROLE',
    };
  }
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.prefer) {
    headers['Prefer'] = options.prefer;
  }

  const res = await fetch(`${cfg.url}/rest/v1/${pathWithQuery}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as {
      message?: string;
      code?: string;
      hint?: string;
    };
    return {
      ok: false,
      status: res.status,
      data: null,
      errorMessage: errObj.message || `Erreur Supabase (${res.status})`,
      errorCode: errObj.code || null,
    };
  }

  return {
    ok: true,
    status: res.status,
    data: parsed as T,
    errorMessage: null,
    errorCode: null,
  };
}

function isMissingTable(res: RestResult<unknown>): boolean {
  if (res.ok) return false;
  return (
    res.errorCode === '42P01' ||
    res.errorCode === 'PGRST205' ||
    Boolean(res.errorMessage?.includes('Could not find the table')) ||
    Boolean(res.errorMessage?.includes('does not exist'))
  );
}

async function resolveProductTable(
  cfg: SupabaseCfg,
  useServiceRole: boolean
): Promise<'products' | 'product' | null> {
  const plural = await sbRest<Array<Record<string, unknown>>>(
    cfg,
    'products?select=id&limit=1',
    { useServiceRole }
  );
  if (plural.ok || !isMissingTable(plural)) return 'products';

  const singular = await sbRest<Array<Record<string, unknown>>>(
    cfg,
    'product?select=id&limit=1',
    { useServiceRole }
  );
  if (singular.ok || !isMissingTable(singular)) return 'product';
  return null;
}

function getFallbackStore(localStore?: LocalAuthStore): LocalAuthStore {
  if (localStore) return localStore;
  return {
    async getRecord(email: string) {
      return memoryAuthMap.get(email.toLowerCase()) || null;
    },
    async listRecords() {
      return Array.from(memoryAuthMap.values());
    },
    async saveRecord(record: LocalAuthRecord) {
      memoryAuthMap.set(record.email.toLowerCase(), record);
    },
    async deleteRecord(email: string) {
      memoryAuthMap.delete(email.toLowerCase());
    },
  };
}

async function fetchSupabaseAdminRow(
  cfg: SupabaseCfg,
  email: string
): Promise<Record<string, unknown> | null> {
  if (!cfg.serviceRoleKey || !isValidEmail(email)) return null;
  const res = await sbRest<Array<Record<string, unknown>>>(
    cfg,
    `admins?select=*&email=ilike.${encodeURIComponent(email.trim())}&limit=1`,
    { useServiceRole: true }
  );
  if (!res.ok || !res.data || res.data.length === 0) return null;
  return res.data[0];
}

async function isPrimaryPasswordConfigured(
  env: ServerEnv,
  cfg: SupabaseCfg,
  store: LocalAuthStore
): Promise<boolean> {
  if ((env.ADMIN_PASSWORD || '').trim().length > 0) return true;
  if ((env.ADMIN_PASSWORD_HASH || '').trim().length > 0) return true;
  const primaryEmail = getPrimaryAdminEmail(env);
  const local = await store.getRecord(primaryEmail);
  if (local && local.passwordHash) return true;
  const sbRow = await fetchSupabaseAdminRow(cfg, primaryEmail);
  if (sbRow && typeof sbRow.password_hash === 'string' && sbRow.password_hash) {
    return true;
  }
  return false;
}

async function resolveVerifiedAdminByEmail(
  email: string,
  env: ServerEnv,
  cfg: SupabaseCfg,
  store: LocalAuthStore
): Promise<AdminUser | null> {
  const cleanEmail = email.trim().toLowerCase();
  const primaryEmail = getPrimaryAdminEmail(env);

  const sbRow = await fetchSupabaseAdminRow(cfg, cleanEmail);
  if (sbRow) {
    const admin = normalizeAdminRow(sbRow);
    if (cleanEmail === primaryEmail) {
      admin.role = 'super_admin';
      admin.permissions = [...ALL_PERMISSIONS];
    }
    return admin;
  }

  const local = await store.getRecord(cleanEmail);
  if (local) {
    return {
      id: local.email,
      email: local.email,
      name: local.name,
      role: cleanEmail === primaryEmail ? 'super_admin' : local.role,
      permissions:
        cleanEmail === primaryEmail ? [...ALL_PERMISSIONS] : local.permissions,
      active: local.active,
      createdAt: local.createdAt,
      lastLoginAt: local.lastLoginAt,
    };
  }

  if (cleanEmail === primaryEmail) {
    return {
      id: primaryEmail,
      email: primaryEmail,
      name: 'WYX LX Super Admin',
      role: 'super_admin',
      permissions: [...ALL_PERMISSIONS],
      active: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };
  }

  return null;
}

async function logAdminActivity(
  cfg: SupabaseCfg,
  actor: Pick<AdminUser, 'email' | 'name'>,
  action: string,
  targetType: string,
  targetLabel: string,
  details = ''
): Promise<void> {
  if (!cfg.serviceRoleKey) return;
  await sbRest(cfg, 'admin_activities', {
    method: 'POST',
    useServiceRole: true,
    body: {
      admin_email: actor.email,
      admin_name: actor.name,
      action,
      target_type: targetType,
      target_label: targetLabel,
      details,
    },
  }).catch(() => {});
}

function hasPerm(admin: AdminUser, perm: PermissionKey): boolean {
  return admin.role === 'super_admin' || admin.permissions.includes(perm);
}

async function authenticateRequest(
  request: Request,
  env: ServerEnv,
  cfg: SupabaseCfg,
  store: LocalAuthStore
): Promise<{ admin: AdminUser } | { errorResponse: Response }> {
  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return {
      errorResponse: jsonResponse(
        { error: 'Session administrateur requise.' },
        401
      ),
    };
  }
  const claims = await verifySessionToken(match[1].trim(), env);
  if (!claims) {
    return {
      errorResponse: jsonResponse(
        { error: 'Session expirée ou invalide. Veuillez vous reconnecter.' },
        401
      ),
    };
  }

  const admin = await resolveVerifiedAdminByEmail(claims.email, env, cfg, store);
  if (!admin || !admin.active) {
    return {
      errorResponse: jsonResponse(
        { error: 'Compte administrateur introuvable ou désactivé.' },
        403
      ),
    };
  }

  return { admin };
}

async function readJsonBody<T extends Record<string, unknown>>(
  request: Request
): Promise<T | null> {
  try {
    const parsed = (await request.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

function requireServiceRoleResponse(): Response {
  return jsonResponse(
    {
      error:
        'Clé serveur SUPABASE_SERVICE_ROLE_KEY requise côté serveur pour modifier Supabase sans Supabase Auth. Ajoutez-la dans les Secrets serveur (.env / Cloudflare Worker Secrets).',
    },
    503
  );
}

export async function handlePublicApi(
  request: Request,
  env: ServerEnv
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const cfg = getSupabaseCfg(env);

  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({
      ok: true,
      service: 'wyx-lx-store',
      hasServiceRole: Boolean(cfg.serviceRoleKey),
    });
  }

  if ((path === '/api/storefront' || path === '/api/products') && method === 'GET') {
    const useSrv = Boolean(cfg.serviceRoleKey);
    let currency = 'HTG';

    const settingsRes = await sbRest<Array<Record<string, unknown>>>(
      cfg,
      'store_settings?id=eq.default&select=currency',
      { useServiceRole: useSrv }
    );
    if (settingsRes.ok && Array.isArray(settingsRes.data) && settingsRes.data[0]?.currency) {
      currency = String(settingsRes.data[0].currency);
    }

    const table = await resolveProductTable(cfg, useSrv);
    if (!table) {
      return jsonResponse({ ok: true, currency, products: [] });
    }

    const prodRes = await sbRest<Array<Record<string, unknown>>>(
      cfg,
      `${table}?select=*&order=updated_at.desc`,
      { useServiceRole: useSrv }
    );

    if (!prodRes.ok || !Array.isArray(prodRes.data)) {
      return jsonResponse({ ok: true, currency, products: [] });
    }

    const products = prodRes.data
      .filter((row) => !row.status || String(row.status) === 'active')
      .map((row) => {
        const normalized = normalizeProductRow(row);
        return {
          id: normalized.id,
          name: normalized.name,
          category: normalized.category,
          edition: normalized.edition,
          price: normalized.price,
          image: normalized.images[0] || '',
          images: normalized.images,
          summary: normalized.summary,
        };
      });

    return jsonResponse({ ok: true, currency, products });
  }

  return jsonResponse({ error: 'Endpoint public introuvable.' }, 404);
}

export async function handleAdminApi(
  request: Request,
  env: ServerEnv,
  localStore?: LocalAuthStore
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const cfg = getSupabaseCfg(env);
  const store = getFallbackStore(localStore);
  const primaryEmail = getPrimaryAdminEmail(env);

  // -------------------------------------------------------------------------
  // 1. PUBLIC AUTH ENDPOINTS (status, first-run claim, login, logout)
  // -------------------------------------------------------------------------
  if (path === '/api/admin/auth/status' && method === 'GET') {
    const configured = await isPrimaryPasswordConfigured(env, cfg, store);
    return jsonResponse({
      configured,
      primaryEmail,
      hasServiceRole: Boolean(cfg.serviceRoleKey),
      hasEnvPassword: Boolean((env.ADMIN_PASSWORD || '').trim()),
      supabaseUrl: cfg.url,
    });
  }

  if (path === '/api/admin/auth/claim' && method === 'POST') {
    const alreadyConfigured = await isPrimaryPasswordConfigured(env, cfg, store);
    if (alreadyConfigured) {
      return jsonResponse(
        { error: 'Le mot de passe administrateur est déjà configuré.' },
        409
      );
    }

    const body = await readJsonBody<{ email?: unknown; password?: unknown }>(
      request
    );
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (email !== primaryEmail) {
      return jsonResponse(
        {
          error: `Seul le compte principal (${primaryEmail}) peut initialiser l’accès.`,
        },
        403
      );
    }
    if (password.length < 6) {
      return jsonResponse(
        { error: 'Le mot de passe doit contenir au moins 6 caractères.' },
        400
      );
    }

    const passwordHash = await hashPassword(password);
    const now = new Date().toISOString();

    await store.saveRecord({
      email: primaryEmail,
      name: 'WYX LX Super Admin',
      role: 'super_admin',
      permissions: [...ALL_PERMISSIONS],
      passwordHash,
      active: true,
      createdAt: now,
      lastLoginAt: now,
    });

    if (cfg.serviceRoleKey) {
      const existing = await fetchSupabaseAdminRow(cfg, primaryEmail);
      if (existing) {
        await sbRest(
          cfg,
          `admins?email=ilike.${encodeURIComponent(primaryEmail)}`,
          {
            method: 'PATCH',
            useServiceRole: true,
            body: {
              password_hash: passwordHash,
              role: 'super_admin',
              permissions: ALL_PERMISSIONS,
              active: true,
              last_login_at: now,
            },
          }
        );
      } else {
        await sbRest(cfg, 'admins', {
          method: 'POST',
          useServiceRole: true,
          body: {
            email: primaryEmail,
            name: 'WYX LX Super Admin',
            role: 'super_admin',
            permissions: ALL_PERMISSIONS,
            password_hash: passwordHash,
            active: true,
            last_login_at: now,
          },
        });
      }
    }

    const admin =
      (await resolveVerifiedAdminByEmail(primaryEmail, env, cfg, store)) || {
        id: primaryEmail,
        email: primaryEmail,
        name: 'WYX LX Super Admin',
        role: 'super_admin' as AdminRole,
        permissions: [...ALL_PERMISSIONS],
        active: true,
        createdAt: now,
        lastLoginAt: now,
      };
    const token = await signSessionToken(admin.email, admin.role, env);
    await logAdminActivity(
      cfg,
      admin,
      'Activation compte Super Admin (sans Supabase Auth)',
      'auth',
      admin.email
    );
    return jsonResponse({ token, admin });
  }

  if (path === '/api/admin/auth/login' && method === 'POST') {
    const body = await readJsonBody<{ email?: unknown; password?: unknown }>(
      request
    );
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password || !isValidEmail(email)) {
      return jsonResponse(
        { error: 'Adresse e-mail ou mot de passe incorrect.' },
        401
      );
    }

    let valid = false;
    const envPass = (env.ADMIN_PASSWORD || '').trim();
    const envHash = (env.ADMIN_PASSWORD_HASH || '').trim();

    if (email === primaryEmail) {
      if (envPass) {
        valid = await verifyPlaintextSecret(password, envPass);
      } else if (envHash) {
        valid = await verifyPasswordHash(password, envHash);
      } else {
        const local = await store.getRecord(primaryEmail);
        const sbRow = await fetchSupabaseAdminRow(cfg, primaryEmail);
        const storedHash =
          (typeof sbRow?.password_hash === 'string' && sbRow.password_hash) ||
          local?.passwordHash ||
          '';
        if (!storedHash) {
          return jsonResponse(
            {
              error:
                'Aucun mot de passe défini pour ce compte. Initialisez votre mot de passe ci-dessous ou via ADMIN_PASSWORD.',
            },
            401
          );
        }
        valid = await verifyPasswordHash(password, storedHash);
      }
    } else {
      const local = await store.getRecord(email);
      const sbRow = await fetchSupabaseAdminRow(cfg, email);
      const storedHash =
        (typeof sbRow?.password_hash === 'string' && sbRow.password_hash) ||
        local?.passwordHash ||
        '';
      valid = await verifyPasswordHash(password, storedHash);
    }

    if (!valid) {
      return jsonResponse(
        { error: 'Adresse e-mail ou mot de passe incorrect.' },
        401
      );
    }

    const admin = await resolveVerifiedAdminByEmail(email, env, cfg, store);
    if (!admin) {
      return jsonResponse(
        { error: 'Compte administrateur introuvable.' },
        403
      );
    }
    if (!admin.active) {
      return jsonResponse(
        { error: 'Ce compte administrateur est désactivé.' },
        403
      );
    }

    const now = new Date().toISOString();
    admin.lastLoginAt = now;

    const existingLocal = await store.getRecord(email);
    if (existingLocal) {
      await store.saveRecord({ ...existingLocal, lastLoginAt: now });
    }
    if (cfg.serviceRoleKey) {
      await sbRest(
        cfg,
        `admins?email=ilike.${encodeURIComponent(email)}`,
        {
          method: 'PATCH',
          useServiceRole: true,
          body: { last_login_at: now },
        }
      ).catch(() => {});
    }

    const token = await signSessionToken(admin.email, admin.role, env);
    await logAdminActivity(cfg, admin, 'Connexion email directe', 'auth', admin.email);
    return jsonResponse({ token, admin });
  }

  if (path === '/api/admin/auth/logout' && method === 'POST') {
    return jsonResponse({ ok: true });
  }

  // -------------------------------------------------------------------------
  // 2. AUTHENTICATED ROUTES (Bearer Token Required)
  // -------------------------------------------------------------------------
  const auth = await authenticateRequest(request, env, cfg, store);
  if ('errorResponse' in auth) return auth.errorResponse;
  const currentAdmin = auth.admin;

  if (path === '/api/admin/auth/me' && method === 'GET') {
    return jsonResponse({ admin: currentAdmin });
  }

  if (path === '/api/admin/auth/change-password' && method === 'POST') {
    const body = await readJsonBody<{
      currentPassword?: unknown;
      newPassword?: unknown;
    }>(request);
    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword =
      typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (
      currentAdmin.email.toLowerCase() === primaryEmail &&
      (env.ADMIN_PASSWORD || '').trim()
    ) {
      return jsonResponse(
        {
          error:
            'Le mot de passe est contrôlé par le secret serveur ADMIN_PASSWORD. Modifiez-le dans votre configuration serveur.',
        },
        400
      );
    }
    if (newPassword.length < 6) {
      return jsonResponse(
        { error: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' },
        400
      );
    }

    const local = await store.getRecord(currentAdmin.email);
    const sbRow = await fetchSupabaseAdminRow(cfg, currentAdmin.email);
    const existingHash =
      (typeof sbRow?.password_hash === 'string' && sbRow.password_hash) ||
      local?.passwordHash ||
      '';

    if (existingHash) {
      const ok = await verifyPasswordHash(currentPassword, existingHash);
      if (!ok) {
        return jsonResponse(
          { error: 'Mot de passe actuel incorrect.' },
          401
        );
      }
    }

    const nextHash = await hashPassword(newPassword);
    await store.saveRecord({
      email: currentAdmin.email,
      name: currentAdmin.name,
      role: currentAdmin.role,
      permissions: currentAdmin.permissions,
      passwordHash: nextHash,
      active: currentAdmin.active,
      createdAt: currentAdmin.createdAt,
      lastLoginAt: currentAdmin.lastLoginAt,
    });

    if (cfg.serviceRoleKey) {
      await sbRest(
        cfg,
        `admins?email=ilike.${encodeURIComponent(currentAdmin.email)}`,
        {
          method: 'PATCH',
          useServiceRole: true,
          body: { password_hash: nextHash },
        }
      );
    }

    await logAdminActivity(
      cfg,
      currentAdmin,
      'Modification mot de passe',
      'auth',
      currentAdmin.email
    );
    return jsonResponse({ ok: true });
  }

  // -------------------------------------------------------------------------
  // 3. WORKSPACE LOAD (Dashboard, Products, Orders, Admins, Settings, Activities)
  // -------------------------------------------------------------------------
  if (path === '/api/admin/workspace' && method === 'GET') {
    const useSrv = Boolean(cfg.serviceRoleKey);
    const missingTables: string[] = [];

    const resolvedTable = await resolveProductTable(cfg, useSrv);
    let products: AdminProduct[] = [];
    let productsReady = true;

    if (!resolvedTable) {
      productsReady = false;
      missingTables.push('products');
    } else {
      const orderParam =
        resolvedTable === 'products' ? '&order=updated_at.desc' : '';
      const prodRes = await sbRest<Array<Record<string, unknown>>>(
        cfg,
        `${resolvedTable}?select=*${orderParam}`,
        { useServiceRole: useSrv }
      );
      if (!prodRes.ok) {
        if (isMissingTable(prodRes)) {
          productsReady = false;
          missingTables.push('products');
        } else if (!useSrv) {
          productsReady = false;
        } else {
          return jsonResponse(
            { error: prodRes.errorMessage || 'Erreur lecture produits.' },
            502
          );
        }
      } else {
        products = (prodRes.data || []).map(normalizeProductRow);
      }
    }

    let settings: StoreSettings = { ...DEFAULT_STORE_SETTINGS };
    let settingsReady = true;
    const settingsRes = await sbRest<Array<Record<string, unknown>>>(
      cfg,
      'store_settings?select=*&id=eq.default&limit=1',
      { useServiceRole: useSrv }
    );
    if (!settingsRes.ok) {
      if (isMissingTable(settingsRes)) {
        settingsReady = false;
        missingTables.push('store_settings');
      } else if (!useSrv) {
        settingsReady = false;
      }
    } else if (settingsRes.data && settingsRes.data.length > 0) {
      settings = normalizeSettingsRow(settingsRes.data[0]);
    }

    let orders: AdminOrder[] = [];
    let ordersReady = useSrv;
    let activities: AdminActivity[] = [];
    let activitiesReady = useSrv;
    let admins: AdminUser[] = [];
    let adminsReady = useSrv;

    if (useSrv) {
      const [ordRes, actRes] = await Promise.all([
        sbRest<Array<Record<string, unknown>>>(
          cfg,
          'orders?select=*&order=created_at.desc',
          { useServiceRole: true }
        ),
        sbRest<Array<Record<string, unknown>>>(
          cfg,
          'admin_activities?select=*&order=created_at.desc&limit=40',
          { useServiceRole: true }
        ),
      ]);

      if (!ordRes.ok) {
        if (isMissingTable(ordRes)) {
          ordersReady = false;
          missingTables.push('orders');
        }
      } else {
        orders = (ordRes.data || []).map(normalizeOrderRow);
      }

      if (!actRes.ok) {
        if (isMissingTable(actRes)) {
          activitiesReady = false;
          missingTables.push('admin_activities');
        }
      } else {
        activities = (actRes.data || []).map(normalizeActivityRow);
      }

      if (currentAdmin.role === 'super_admin') {
        const admRes = await sbRest<Array<Record<string, unknown>>>(
          cfg,
          'admins?select=id,email,name,role,permissions,active,created_at,last_login_at&order=created_at.asc',
          { useServiceRole: true }
        );
        if (!admRes.ok) {
          if (isMissingTable(admRes)) {
            adminsReady = false;
            missingTables.push('admins');
          }
        } else {
          admins = (admRes.data || []).map(normalizeAdminRow);
        }
      }
    } else if (currentAdmin.role === 'super_admin') {
      const localRows = await store.listRecords();
      admins = localRows.map((r) => ({
        id: r.email,
        email: r.email,
        name: r.name,
        role: r.email === primaryEmail ? 'super_admin' : r.role,
        permissions: r.email === primaryEmail ? [...ALL_PERMISSIONS] : r.permissions,
        active: r.active,
        createdAt: r.createdAt,
        lastLoginAt: r.lastLoginAt,
      }));
      if (!admins.some((a) => a.email === primaryEmail)) {
        admins.unshift(currentAdmin);
      }
    }

    const schemaStatus: BackendSchemaStatus = {
      supabaseUrl: cfg.url,
      hasServiceRole: useSrv,
      hasEnvAdminPassword: Boolean((env.ADMIN_PASSWORD || '').trim()),
      productTable: resolvedTable,
      productsReady,
      ordersReady,
      adminsReady,
      settingsReady,
      activitiesReady,
      missingTables,
    };

    return jsonResponse({
      products,
      orders,
      admins,
      settings,
      activities,
      schemaStatus,
    });
  }

  // -------------------------------------------------------------------------
  // 4. PRODUCTS CRUD
  // -------------------------------------------------------------------------
  if (path === '/api/admin/products' && method === 'POST') {
    if (!hasPerm(currentAdmin, 'manage_products')) {
      return jsonResponse({ error: 'Permission manage_products requise.' }, 403);
    }
    if (!cfg.serviceRoleKey) return requireServiceRoleResponse();

    const body = await readJsonBody<Record<string, unknown>>(request);
    if (!body || typeof body.name !== 'string' || typeof body.sku !== 'string') {
      return jsonResponse({ error: 'Données produit invalides.' }, 400);
    }

    const productTable = (await resolveProductTable(cfg, true)) || 'products';
    const cleanImages = Array.isArray(body.images)
      ? body.images.map((u) => String(u).trim()).filter(Boolean)
      : [];
    const primaryImage = cleanImages[0] || '';
    const now = new Date().toISOString();

    const insertBody: Record<string, unknown> = {
      sku: String(body.sku).trim().toUpperCase(),
      name: String(body.name).trim(),
      category: String(body.category || 'TECHNOLOGIE'),
      edition: String(body.edition || 'Édition Future Luxury').trim(),
      price: Math.max(0, Number(body.price) || 0),
      stock: Math.max(0, Math.floor(Number(body.stock) || 0)),
      status:
        body.status === 'draft' || body.status === 'archived'
          ? body.status
          : 'active',
      image_url: primaryImage,
      images: cleanImages,
      image_alt: String(body.imageAlt || body.name).trim(),
      summary: String(body.summary || '').trim(),
      description: String(body.description || '').trim(),
      variants: Array.isArray(body.variants)
        ? body.variants.map((v) => String(v))
        : ['Standard'],
      updated_at: now,
    };

    let res = await sbRest<Array<Record<string, unknown>>>(cfg, productTable, {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      body: insertBody,
    });

    if (!res.ok && res.errorMessage?.includes('images')) {
      delete insertBody.images;
      res = await sbRest<Array<Record<string, unknown>>>(cfg, productTable, {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=representation',
        body: insertBody,
      });
    }

    if (!res.ok || !res.data || res.data.length === 0) {
      return jsonResponse(
        { error: res.errorMessage || 'Création produit impossible.' },
        400
      );
    }

    const created = normalizeProductRow(res.data[0]);
    await logAdminActivity(
      cfg,
      currentAdmin,
      'Création produit',
      'product',
      created.name,
      `SKU ${created.sku} · ${created.price}`
    );
    return jsonResponse({ product: created }, 201);
  }

  const productMatch = path.match(/^\/api\/admin\/products\/([^/]+)$/);
  if (productMatch) {
    const productId = decodeURIComponent(productMatch[1]);
    if (!isSafeRecordId(productId)) {
      return jsonResponse({ error: 'Identifiant produit invalide.' }, 400);
    }
    if (!cfg.serviceRoleKey) return requireServiceRoleResponse();
    const productTable = (await resolveProductTable(cfg, true)) || 'products';

    if (method === 'PATCH') {
      const body = await readJsonBody<Record<string, unknown>>(request);
      if (!body) return jsonResponse({ error: 'Requête JSON invalide.' }, 400);

      const keys = Object.keys(body);
      const stockOnly = keys.length > 0 && keys.every((k) => k === 'stock');
      const allowed = stockOnly
        ? hasPerm(currentAdmin, 'manage_inventory') ||
          hasPerm(currentAdmin, 'manage_products')
        : hasPerm(currentAdmin, 'manage_products');

      if (!allowed) {
        return jsonResponse({ error: 'Permission insuffisante.' }, 403);
      }

      const updateBody: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (body.sku !== undefined)
        updateBody.sku = String(body.sku).trim().toUpperCase();
      if (body.name !== undefined) updateBody.name = String(body.name).trim();
      if (body.category !== undefined)
        updateBody.category = String(body.category);
      if (body.edition !== undefined)
        updateBody.edition = String(body.edition).trim();
      if (body.price !== undefined)
        updateBody.price = Math.max(0, Number(body.price) || 0);
      if (body.stock !== undefined)
        updateBody.stock = Math.max(0, Math.floor(Number(body.stock) || 0));
      if (body.status !== undefined) {
        updateBody.status =
          body.status === 'draft' || body.status === 'archived'
            ? body.status
            : 'active';
      }
      if (Array.isArray(body.images)) {
        const cleanImages = body.images.map((u) => String(u).trim()).filter(Boolean);
        updateBody.images = cleanImages;
        updateBody.image_url = cleanImages[0] || '';
      } else if (body.image !== undefined) {
        updateBody.image_url = String(body.image).trim();
      }
      if (body.imageAlt !== undefined)
        updateBody.image_alt = String(body.imageAlt).trim();
      if (body.summary !== undefined)
        updateBody.summary = String(body.summary).trim();
      if (body.description !== undefined)
        updateBody.description = String(body.description).trim();
      if (Array.isArray(body.variants)) {
        updateBody.variants = body.variants.map((v) => String(v));
      }

      let res = await sbRest<Array<Record<string, unknown>>>(
        cfg,
        `${productTable}?id=eq.${encodeURIComponent(productId)}`,
        {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=representation',
          body: updateBody,
        }
      );

      if (!res.ok && res.errorMessage?.includes('images')) {
        delete updateBody.images;
        res = await sbRest<Array<Record<string, unknown>>>(
          cfg,
          `${productTable}?id=eq.${encodeURIComponent(productId)}`,
          {
            method: 'PATCH',
            useServiceRole: true,
            prefer: 'return=representation',
            body: updateBody,
          }
        );
      }

      if (!res.ok || !res.data || res.data.length === 0) {
        return jsonResponse(
          { error: res.errorMessage || 'Mise à jour produit impossible.' },
          400
        );
      }

      const updated = normalizeProductRow(res.data[0]);
      await logAdminActivity(
        cfg,
        currentAdmin,
        'Mise à jour produit',
        'product',
        updated.name,
        `Stock: ${updated.stock} · Statut: ${updated.status}`
      );
      return jsonResponse({ product: updated });
    }

    if (method === 'DELETE') {
      if (!hasPerm(currentAdmin, 'manage_products')) {
        return jsonResponse({ error: 'Permission manage_products requise.' }, 403);
      }
      const res = await sbRest<Array<Record<string, unknown>>>(
        cfg,
        `${productTable}?id=eq.${encodeURIComponent(productId)}`,
        {
          method: 'DELETE',
          useServiceRole: true,
          prefer: 'return=representation',
        }
      );
      if (!res.ok) {
        return jsonResponse(
          { error: res.errorMessage || 'Suppression produit impossible.' },
          400
        );
      }
      const deletedName =
        res.data && res.data[0] ? String(res.data[0].name || productId) : productId;
      await logAdminActivity(
        cfg,
        currentAdmin,
        'Suppression produit',
        'product',
        deletedName
      );
      return jsonResponse({ ok: true });
    }
  }

  // -------------------------------------------------------------------------
  // 5. FILE UPLOAD TO SUPABASE STORAGE
  // -------------------------------------------------------------------------
  if (path === '/api/admin/upload' && method === 'POST') {
    if (
      !hasPerm(currentAdmin, 'upload_media') &&
      !hasPerm(currentAdmin, 'manage_settings')
    ) {
      return jsonResponse({ error: 'Permission upload_media requise.' }, 403);
    }
    if (!cfg.serviceRoleKey) return requireServiceRoleResponse();

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return jsonResponse({ error: 'Formulaire multipart invalide.' }, 400);
    }

    const fileEntry = form.get('file');
    const folderRaw = String(form.get('folder') || 'products');
    const folder = folderRaw === 'branding' ? 'branding' : 'products';

    if (!fileEntry || typeof fileEntry === 'string') {
      return jsonResponse({ error: 'Fichier image requis.' }, 400);
    }

    const file = fileEntry as File;
    const rawName = (file.name || '').toLowerCase();
    const extFromName = rawName.includes('.') ? rawName.split('.').pop() || '' : '';
    const mimeByExt: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      avif: 'image/avif',
      heic: 'image/heic',
      heif: 'image/heif',
      svg: 'image/svg+xml',
    };
    const normalizedType =
      file.type === 'image/jpg'
        ? 'image/jpeg'
        : file.type && file.type !== 'application/octet-stream'
          ? file.type
          : mimeByExt[extFromName] || '';

    const allowed = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/avif',
      'image/heic',
      'image/heif',
      ...(folder === 'branding' ? ['image/svg+xml'] : []),
    ];
    if (!allowed.includes(normalizedType)) {
      return jsonResponse(
        { error: 'Format accepté : JPG, PNG, WebP, AVIF ou HEIC.' },
        400
      );
    }
    if (file.size > 8 * 1024 * 1024) {
      return jsonResponse(
        { error: 'La taille de l’image ne doit pas dépasser 8 Mo.' },
        400
      );
    }

    const arrayBuf = await file.arrayBuffer();
    if (normalizedType === 'image/svg+xml') {
      const svgText = textDecoder.decode(arrayBuf);
      if (/<script|on[a-z]+\s*=|javascript:/i.test(svgText)) {
        return jsonResponse(
          { error: 'Fichier SVG refusé pour des raisons de sécurité.' },
          400
        );
      }
    }

    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/avif': 'avif',
      'image/heic': 'heic',
      'image/heif': 'heif',
      'image/svg+xml': 'svg',
    };
    const ext = extMap[normalizedType] || 'jpg';
    const filePath = `${folder}/${crypto.randomUUID()}.${ext}`;

    const uploadRes = await fetch(
      `${cfg.url}/storage/v1/object/product-images/${filePath}`,
      {
        method: 'POST',
        headers: {
          apikey: cfg.serviceRoleKey,
          Authorization: `Bearer ${cfg.serviceRoleKey}`,
          'Content-Type': normalizedType,
          'x-upsert': 'false',
        },
        body: arrayBuf,
      }
    );

    if (!uploadRes.ok) {
      const errTxt = await uploadRes.text().catch(() => '');
      return jsonResponse(
        {
          error: `Téléversement Supabase Storage (bucket "product-images") échoué : ${
            errTxt || uploadRes.status
          }`,
        },
        400
      );
    }

    return jsonResponse({
      url: `${cfg.url}/storage/v1/object/public/product-images/${filePath}`,
    });
  }

  // -------------------------------------------------------------------------
  // 6. ORDERS CRUD
  // -------------------------------------------------------------------------
  if (path === '/api/admin/orders' && method === 'POST') {
    if (!hasPerm(currentAdmin, 'manage_orders')) {
      return jsonResponse({ error: 'Permission manage_orders requise.' }, 403);
    }
    if (!cfg.serviceRoleKey) return requireServiceRoleResponse();

    const body = await readJsonBody<{
      customerName?: unknown;
      customerEmail?: unknown;
      customerPhone?: unknown;
      shippingAddress?: unknown;
      postalCode?: unknown;
      city?: unknown;
      paymentMethod?: unknown;
      productId?: unknown;
      quantity?: unknown;
      notes?: unknown;
    }>(request);

    if (
      !body ||
      typeof body.customerName !== 'string' ||
      typeof body.customerEmail !== 'string' ||
      typeof body.productId !== 'string' ||
      !isSafeRecordId(body.productId)
    ) {
      return jsonResponse({ error: 'Données commande invalides.' }, 400);
    }

    const productTable = (await resolveProductTable(cfg, true)) || 'products';
    const prodRes = await sbRest<Array<Record<string, unknown>>>(
      cfg,
      `${productTable}?select=*&id=eq.${encodeURIComponent(body.productId)}&limit=1`,
      { useServiceRole: true }
    );
    if (!prodRes.ok || !prodRes.data || prodRes.data.length === 0) {
      return jsonResponse({ error: 'Produit introuvable.' }, 404);
    }
    const product = normalizeProductRow(prodRes.data[0]);
    const qty = Math.max(1, Math.min(50, Math.floor(Number(body.quantity) || 1)));
    const subtotal = product.price * qty;
    const now = new Date().toISOString();

    const orderRes = await sbRest<Array<Record<string, unknown>>>(cfg, 'orders', {
      method: 'POST',
      useServiceRole: true,
      prefer: 'return=representation',
      body: {
        order_number: `WYX-${Math.floor(1050 + Math.random() * 8900)}`,
        customer_name: body.customerName.trim(),
        customer_email: body.customerEmail.trim(),
        customer_phone: String(body.customerPhone || '').trim(),
        shipping_address: String(body.shippingAddress || '').trim(),
        postal_code: String(body.postalCode || '').trim(),
        city: String(body.city || '').trim(),
        payment_method:
          body.paymentMethod === 'moncash' || body.paymentMethod === 'cod'
            ? body.paymentMethod
            : 'card',
        status: 'pending',
        items: [
          {
            productId: product.id,
            name: product.name,
            variant: product.variants[0] || 'Standard',
            quantity: qty,
            unitPrice: product.price,
          },
        ],
        subtotal,
        shipping: 0,
        total: subtotal,
        notes: String(body.notes || '').trim(),
        created_at: now,
        updated_at: now,
      },
    });

    if (!orderRes.ok || !orderRes.data || orderRes.data.length === 0) {
      return jsonResponse(
        { error: orderRes.errorMessage || 'Création commande impossible.' },
        400
      );
    }

    await sbRest(
      cfg,
      `${productTable}?id=eq.${encodeURIComponent(product.id)}`,
      {
        method: 'PATCH',
        useServiceRole: true,
        body: { stock: Math.max(0, product.stock - qty), updated_at: now },
      }
    );

    const created = normalizeOrderRow(orderRes.data[0]);
    await logAdminActivity(
      cfg,
      currentAdmin,
      'Nouvelle commande',
      'order',
      created.orderNumber,
      `${created.customerName} · ${created.total}`
    );
    return jsonResponse({ order: created }, 201);
  }

  const orderMatch = path.match(/^\/api\/admin\/orders\/([^/]+)$/);
  if (orderMatch) {
    const orderId = decodeURIComponent(orderMatch[1]);
    if (!isSafeRecordId(orderId)) {
      return jsonResponse({ error: 'Identifiant commande invalide.' }, 400);
    }
    if (!hasPerm(currentAdmin, 'manage_orders')) {
      return jsonResponse({ error: 'Permission manage_orders requise.' }, 403);
    }
    if (!cfg.serviceRoleKey) return requireServiceRoleResponse();

    if (method === 'PATCH') {
      const body = await readJsonBody<{ status?: unknown; notes?: unknown }>(
        request
      );
      if (!body) return jsonResponse({ error: 'Requête JSON invalide.' }, 400);

      const allowedStatuses: OrderStatus[] = [
        'pending',
        'paid',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
      ];
      const patchBody: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (body.status !== undefined) {
        if (!allowedStatuses.includes(body.status as OrderStatus)) {
          return jsonResponse({ error: 'Statut commande invalide.' }, 400);
        }
        patchBody.status = body.status;
      }
      if (body.notes !== undefined) {
        patchBody.notes = String(body.notes);
      }

      const res = await sbRest<Array<Record<string, unknown>>>(
        cfg,
        `orders?id=eq.${encodeURIComponent(orderId)}`,
        {
          method: 'PATCH',
          useServiceRole: true,
          prefer: 'return=representation',
          body: patchBody,
        }
      );
      if (!res.ok || !res.data || res.data.length === 0) {
        return jsonResponse(
          { error: res.errorMessage || 'Mise à jour commande impossible.' },
          400
        );
      }
      const updated = normalizeOrderRow(res.data[0]);
      await logAdminActivity(
        cfg,
        currentAdmin,
        'Mise à jour commande',
        'order',
        updated.orderNumber,
        body.status ? `Statut : ${updated.status}` : 'Notes mises à jour'
      );
      return jsonResponse({ order: updated });
    }

    if (method === 'DELETE') {
      const res = await sbRest<Array<Record<string, unknown>>>(
        cfg,
        `orders?id=eq.${encodeURIComponent(orderId)}`,
        {
          method: 'DELETE',
          useServiceRole: true,
          prefer: 'return=representation',
        }
      );
      if (!res.ok) {
        return jsonResponse(
          { error: res.errorMessage || 'Suppression commande impossible.' },
          400
        );
      }
      const orderNum =
        res.data && res.data[0]
          ? String(res.data[0].order_number || orderId)
          : orderId;
      await logAdminActivity(
        cfg,
        currentAdmin,
        'Suppression commande',
        'order',
        orderNum
      );
      return jsonResponse({ ok: true });
    }
  }

  // -------------------------------------------------------------------------
  // 7. STORE SETTINGS
  // -------------------------------------------------------------------------
  if (path === '/api/admin/settings' && method === 'PUT') {
    if (!hasPerm(currentAdmin, 'manage_settings')) {
      return jsonResponse({ error: 'Permission manage_settings requise.' }, 403);
    }
    if (!cfg.serviceRoleKey) return requireServiceRoleResponse();

    const body = await readJsonBody<Record<string, unknown>>(request);
    if (!body) return jsonResponse({ error: 'Paramètres invalides.' }, 400);

    const now = new Date().toISOString();
    const res = await sbRest<Array<Record<string, unknown>>>(
      cfg,
      'store_settings?on_conflict=id',
      {
        method: 'POST',
        useServiceRole: true,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: {
          id: 'default',
          store_name: String(body.storeName || 'WYX LX STORE').trim(),
          tagline: String(body.tagline || 'FUTURE LUXURY').trim(),
          logo_url: String(body.logoUrl || '').trim(),
          contact_email: String(body.contactEmail || primaryEmail).trim(),
          contact_phone: String(body.contactPhone || '').trim(),
          address: String(body.address || '').trim(),
          currency: String(body.currency || 'HTG').trim() || 'HTG',
          categories: Array.isArray(body.categories)
            ? body.categories.map((c) => String(c).trim()).filter(Boolean)
            : [...DEFAULT_STORE_CATEGORIES],
          moncash_enabled: Boolean(body.moncashEnabled),
          moncash_number: String(body.moncashNumber || '').trim(),
          card_enabled: Boolean(body.cardEnabled),
          cod_enabled: Boolean(body.codEnabled),
          shipping_fee: Math.max(0, Number(body.shippingFee) || 0),
          notify_new_order: Boolean(body.notifyNewOrder),
          notify_low_stock: Boolean(body.notifyLowStock),
          low_stock_threshold: Math.max(
            1,
            Math.floor(Number(body.lowStockThreshold) || 5)
          ),
          notification_email: String(body.notificationEmail || primaryEmail).trim(),
          updated_at: now,
        },
      }
    );

    if (!res.ok || !res.data || res.data.length === 0) {
      return jsonResponse(
        { error: res.errorMessage || 'Enregistrement paramètres impossible.' },
        400
      );
    }

    const saved = normalizeSettingsRow(res.data[0]);
    await logAdminActivity(
      cfg,
      currentAdmin,
      'Mise à jour paramètres',
      'settings',
      saved.storeName
    );
    return jsonResponse({ settings: saved });
  }

  // -------------------------------------------------------------------------
  // 8. ADMINISTRATORS & RBAC (Super Admin Only)
  // -------------------------------------------------------------------------
  if (path === '/api/admin/admins' && method === 'POST') {
    if (currentAdmin.role !== 'super_admin') {
      return jsonResponse(
        { error: 'Seul le Super administrateur peut ajouter des comptes.' },
        403
      );
    }

    const body = await readJsonBody<{
      name?: unknown;
      email?: unknown;
      password?: unknown;
      role?: unknown;
      permissions?: unknown;
    }>(request);

    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const role = normalizeRole(body?.role);

    if (!name || !email || !isValidEmail(email)) {
      return jsonResponse({ error: 'Nom et adresse e-mail valides requis.' }, 400);
    }
    if (password.length < 6) {
      return jsonResponse(
        { error: 'Définissez un mot de passe d’au moins 6 caractères.' },
        400
      );
    }

    const permissions: PermissionKey[] =
      role === 'super_admin'
        ? [...ALL_PERMISSIONS]
        : Array.isArray(body?.permissions)
          ? body.permissions.filter(
              (p): p is PermissionKey =>
                ALL_PERMISSIONS.includes(p as PermissionKey) &&
                p !== 'manage_admins'
            )
          : ROLE_DEFAULT_PERMISSIONS[role];

    const passwordHash = await hashPassword(password);
    const now = new Date().toISOString();

    await store.saveRecord({
      email,
      name,
      role,
      permissions,
      passwordHash,
      active: true,
      createdAt: now,
      lastLoginAt: null,
    });

    if (cfg.serviceRoleKey) {
      const res = await sbRest<Array<Record<string, unknown>>>(cfg, 'admins', {
        method: 'POST',
        useServiceRole: true,
        prefer: 'return=representation',
        body: {
          email,
          name,
          role,
          permissions,
          password_hash: passwordHash,
          active: true,
        },
      });
      if (!res.ok) {
        return jsonResponse(
          { error: res.errorMessage || 'Création administrateur impossible.' },
          400
        );
      }
      const created = normalizeAdminRow(res.data![0]);
      await logAdminActivity(
        cfg,
        currentAdmin,
        'Ajout administrateur',
        'admin',
        created.email,
        `Rôle : ${created.role}`
      );
      return jsonResponse({ admin: created }, 201);
    }

    return jsonResponse(
      {
        admin: {
          id: email,
          email,
          name,
          role,
          permissions,
          active: true,
          createdAt: now,
          lastLoginAt: null,
        } satisfies AdminUser,
      },
      201
    );
  }

  const adminMatch = path.match(/^\/api\/admin\/admins\/([^/]+)$/);
  if (adminMatch) {
    if (currentAdmin.role !== 'super_admin') {
      return jsonResponse(
        { error: 'Seul le Super administrateur peut gérer les permissions.' },
        403
      );
    }
    const targetEmail = decodeURIComponent(adminMatch[1]).trim().toLowerCase();
    if (!isValidEmail(targetEmail)) {
      return jsonResponse({ error: 'Adresse e-mail administrateur invalide.' }, 400);
    }

    if (method === 'PATCH') {
      const body = await readJsonBody<{
        name?: unknown;
        role?: unknown;
        permissions?: unknown;
        active?: unknown;
        password?: unknown;
      }>(request);
      if (!body) return jsonResponse({ error: 'Requête JSON invalide.' }, 400);

      const nextRole =
        body.role !== undefined ? normalizeRole(body.role) : undefined;
      const nextPermissions =
        body.permissions !== undefined && Array.isArray(body.permissions)
          ? nextRole === 'super_admin'
            ? [...ALL_PERMISSIONS]
            : body.permissions.filter(
                (p): p is PermissionKey =>
                  ALL_PERMISSIONS.includes(p as PermissionKey) &&
                  p !== 'manage_admins'
              )
          : undefined;
      const newPasswordHash =
        typeof body.password === 'string' && body.password.length >= 6
          ? await hashPassword(body.password)
          : undefined;

      if (
        targetEmail === primaryEmail &&
        body.active === false
      ) {
        return jsonResponse(
          { error: 'Le compte Super Admin principal ne peut pas être désactivé.' },
          400
        );
      }

      const existingLocal = await store.getRecord(targetEmail);
      if (existingLocal) {
        await store.saveRecord({
          ...existingLocal,
          ...(typeof body.name === 'string' ? { name: body.name.trim() } : {}),
          ...(nextRole !== undefined ? { role: nextRole } : {}),
          ...(nextPermissions !== undefined ? { permissions: nextPermissions } : {}),
          ...(typeof body.active === 'boolean' ? { active: body.active } : {}),
          ...(newPasswordHash ? { passwordHash: newPasswordHash } : {}),
        });
      }

      if (cfg.serviceRoleKey) {
        const patchBody: Record<string, unknown> = {};
        if (typeof body.name === 'string') patchBody.name = body.name.trim();
        if (nextRole !== undefined) patchBody.role = nextRole;
        if (nextPermissions !== undefined) patchBody.permissions = nextPermissions;
        if (typeof body.active === 'boolean') patchBody.active = body.active;
        if (newPasswordHash) patchBody.password_hash = newPasswordHash;

        const res = await sbRest<Array<Record<string, unknown>>>(
          cfg,
          `admins?email=ilike.${encodeURIComponent(targetEmail)}`,
          {
            method: 'PATCH',
            useServiceRole: true,
            prefer: 'return=representation',
            body: patchBody,
          }
        );
        if (!res.ok || !res.data || res.data.length === 0) {
          return jsonResponse(
            { error: res.errorMessage || 'Mise à jour administrateur impossible.' },
            400
          );
        }
        const updated = normalizeAdminRow(res.data[0]);
        await logAdminActivity(
          cfg,
          currentAdmin,
          'Modification permissions admin',
          'admin',
          updated.email,
          `Rôle: ${updated.role} · Actif: ${updated.active ? 'oui' : 'non'}`
        );
        return jsonResponse({ admin: updated });
      }

      const updatedLocal = await resolveVerifiedAdminByEmail(
        targetEmail,
        env,
        cfg,
        store
      );
      return jsonResponse({ admin: updatedLocal });
    }

    if (method === 'DELETE') {
      if (targetEmail === currentAdmin.email.toLowerCase() || targetEmail === primaryEmail) {
        return jsonResponse(
          { error: 'Vous ne pouvez pas supprimer ce compte administrateur.' },
          400
        );
      }

      await store.deleteRecord(targetEmail);
      if (cfg.serviceRoleKey) {
        const res = await sbRest(
          cfg,
          `admins?email=ilike.${encodeURIComponent(targetEmail)}`,
          { method: 'DELETE', useServiceRole: true }
        );
        if (!res.ok) {
          return jsonResponse(
            { error: res.errorMessage || 'Suppression administrateur impossible.' },
            400
          );
        }
        await logAdminActivity(
          cfg,
          currentAdmin,
          'Suppression administrateur',
          'admin',
          targetEmail
        );
      }
      return jsonResponse({ ok: true });
    }
  }

  return jsonResponse({ error: 'Route API admin introuvable.' }, 404);
}
