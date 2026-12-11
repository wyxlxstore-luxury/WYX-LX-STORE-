import {
  DEFAULT_STORE_CATEGORIES,
  type AdminActivity,
  type AdminOrder,
  type AdminProduct,
  type AdminRole,
  type AdminUser,
  type BackendSchemaStatus,
  type DashboardStats,
  type OrderStatus,
  type PermissionKey,
  type SalesPoint,
  type StoreSettings,
} from './types';

// Bearer session token stored strictly in JS memory (never localStorage/sessionStorage)
let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export interface AuthStatusResponse {
  configured: boolean;
  primaryEmail: string;
  hasServiceRole: boolean;
  hasEnvPassword: boolean;
  supabaseUrl: string;
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      const raw = JSON.parse(text) as unknown;
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        parsed = raw as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const msg =
      parsed && typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : `Erreur serveur (${res.status})`;
    throw new Error(msg);
  }

  if (!parsed) {
    throw new Error(
      'Réponse invalide du serveur API administrateur. Veuillez recharger la page.'
    );
  }

  return parsed as T;
}

export function computeDashboardStats(
  products: AdminProduct[],
  orders: AdminOrder[],
  categories: string[] = DEFAULT_STORE_CATEGORIES,
  lowStockThreshold = 5
): DashboardStats {
  const safeProducts = Array.isArray(products) ? products : [];
  const safeOrders = Array.isArray(orders) ? orders : [];
  const safeCategories =
    Array.isArray(categories) && categories.length > 0
      ? categories
      : DEFAULT_STORE_CATEGORIES;

  const validOrders = safeOrders.filter((o) => o && o.status !== 'cancelled');
  const totalRevenue = validOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const averageOrder =
    validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
  const totalUnits = safeProducts.reduce((s, p) => s + (Number(p?.stock) || 0), 0);
  const lowStockProducts = safeProducts.filter(
    (p) => p && (Number(p.stock) || 0) <= lowStockThreshold
  );

  const uniqueCustomerEmails = new Set(
    safeOrders
      .map((o) => String(o?.customerEmail || o?.customerName || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const revenueByCategory: Record<string, number> = {};
  for (const cat of safeCategories) {
    revenueByCategory[cat] = 0;
  }

  const productCatMap = new Map(safeProducts.map((p) => [p.id, p.category]));
  for (const order of validOrders) {
    const items = Array.isArray(order.items) ? order.items : [];
    for (const item of items) {
      const cat =
        productCatMap.get(item.productId) || safeCategories[0] || 'TECHNOLOGIE';
      revenueByCategory[cat] =
        (revenueByCategory[cat] || 0) +
        (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0);
    }
  }

  const ordersByStatus: Record<OrderStatus, number> = {
    pending: safeOrders.filter((o) => o.status === 'pending').length,
    paid: safeOrders.filter((o) => o.status === 'paid').length,
    processing: safeOrders.filter((o) => o.status === 'processing').length,
    shipped: safeOrders.filter((o) => o.status === 'shipped').length,
    delivered: safeOrders.filter((o) => o.status === 'delivered').length,
    cancelled: safeOrders.filter((o) => o.status === 'cancelled').length,
  };

  const today = new Date();
  const salesSeries: SalesPoint[] = [];
  const dayBuckets = new Map<string, { revenue: number; orders: number }>();

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, { revenue: 0, orders: 0 });
    salesSeries.push({
      dateKey: key,
      label: d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit' }),
      revenue: 0,
      orders: 0,
    });
  }

  for (const order of validOrders) {
    const key = String(order.createdAt || '').slice(0, 10);
    const bucket = dayBuckets.get(key);
    if (bucket) {
      bucket.revenue += Number(order.total) || 0;
      bucket.orders += 1;
    }
  }

  for (const point of salesSeries) {
    const bucket = dayBuckets.get(point.dateKey);
    if (bucket) {
      point.revenue = bucket.revenue;
      point.orders = bucket.orders;
    }
  }

  return {
    totalRevenue,
    averageOrder,
    totalOrders: safeOrders.length,
    pendingOrders:
      ordersByStatus.pending + ordersByStatus.paid + ordersByStatus.processing,
    totalCustomers: uniqueCustomerEmails.size,
    totalProducts: safeProducts.length,
    activeProducts: safeProducts.filter((p) => p.status === 'active').length,
    totalUnits,
    lowStockCount: lowStockProducts.length,
    lowStockProducts,
    revenueByCategory,
    ordersByStatus,
    salesSeries,
    recentOrders: safeOrders.slice(0, 5),
  };
}

export const adminApi = {
  async getAuthStatus(): Promise<AuthStatusResponse> {
    return apiFetch<AuthStatusResponse>('/api/admin/auth/status');
  },

  async claimInitialAdmin(email: string, password: string): Promise<AdminUser> {
    const res = await apiFetch<{ token: string; admin: AdminUser }>(
      '/api/admin/auth/claim',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    );
    setAuthToken(res.token);
    return res.admin;
  },

  async signInWithEmailPassword(
    email: string,
    password: string
  ): Promise<AdminUser> {
    const res = await apiFetch<{ token: string; admin: AdminUser }>(
      '/api/admin/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    );
    setAuthToken(res.token);
    return res.admin;
  },

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    await apiFetch<{ ok: boolean }>('/api/admin/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async logout(): Promise<void> {
    try {
      await apiFetch('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // Clear local memory session regardless
    } finally {
      setAuthToken(null);
    }
  },

  async loadWorkspaceData(): Promise<{
    products: AdminProduct[];
    orders: AdminOrder[];
    admins: AdminUser[];
    settings: StoreSettings;
    activities: AdminActivity[];
    schemaStatus: BackendSchemaStatus;
  }> {
    return apiFetch('/api/admin/workspace');
  },

  async createProduct(
    payload: {
      sku: string;
      name: string;
      category: string;
      edition: string;
      price: number;
      stock: number;
      status: 'active' | 'draft' | 'archived';
      images: string[];
      imageAlt: string;
      summary: string;
      description: string;
      variants: string[];
    },
    _actor?: AdminUser
  ): Promise<AdminProduct> {
    const res = await apiFetch<{ product: AdminProduct }>(
      '/api/admin/products',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.product;
  },

  async updateProduct(
    id: string,
    payload: Partial<AdminProduct>,
    _actor?: AdminUser
  ): Promise<AdminProduct> {
    const res = await apiFetch<{ product: AdminProduct }>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.product;
  },

  async deleteProduct(
    id: string,
    _productName?: string,
    _actor?: AdminUser
  ): Promise<void> {
    await apiFetch(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async uploadPhoto(
    file: File,
    folder: 'products' | 'branding' = 'products'
  ): Promise<{ url: string }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', folder);
    return apiFetch<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: formData,
    });
  },

  async createOrder(
    payload: {
      customerName: string;
      customerEmail: string;
      customerPhone?: string;
      shippingAddress: string;
      postalCode: string;
      city: string;
      paymentMethod: 'card' | 'moncash' | 'cod';
      product: AdminProduct;
      quantity: number;
      notes: string;
    },
    _actor?: AdminUser
  ): Promise<AdminOrder> {
    const res = await apiFetch<{ order: AdminOrder }>('/api/admin/orders', {
      method: 'POST',
      body: JSON.stringify({
        customerName: payload.customerName,
        customerEmail: payload.customerEmail,
        customerPhone: payload.customerPhone,
        shippingAddress: payload.shippingAddress,
        postalCode: payload.postalCode,
        city: payload.city,
        paymentMethod: payload.paymentMethod,
        productId: payload.product.id,
        quantity: payload.quantity,
        notes: payload.notes,
      }),
    });
    return res.order;
  },

  async updateOrder(
    id: string,
    payload: { status?: OrderStatus; notes?: string },
    _actor?: AdminUser
  ): Promise<AdminOrder> {
    const res = await apiFetch<{ order: AdminOrder }>(
      `/api/admin/orders/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.order;
  },

  async deleteOrder(
    id: string,
    _orderNumber?: string,
    _actor?: AdminUser
  ): Promise<void> {
    await apiFetch(`/api/admin/orders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async saveStoreSettings(
    settings: StoreSettings,
    _actor?: AdminUser
  ): Promise<StoreSettings> {
    const res = await apiFetch<{ settings: StoreSettings }>(
      '/api/admin/settings',
      {
        method: 'PUT',
        body: JSON.stringify(settings),
      }
    );
    return res.settings;
  },

  async createAdmin(
    payload: {
      name: string;
      email: string;
      password: string;
      role: AdminRole;
      permissions: PermissionKey[];
    },
    _actor?: AdminUser
  ): Promise<AdminUser> {
    const res = await apiFetch<{ admin: AdminUser }>('/api/admin/admins', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.admin;
  },

  async updateAdmin(
    admin: AdminUser,
    payload: {
      name?: string;
      role?: AdminRole;
      permissions?: PermissionKey[];
      active?: boolean;
      password?: string;
    },
    _actor?: AdminUser
  ): Promise<AdminUser> {
    const res = await apiFetch<{ admin: AdminUser }>(
      `/api/admin/admins/${encodeURIComponent(admin.email)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.admin;
  },

  async deleteAdmin(admin: AdminUser, _actor?: AdminUser): Promise<void> {
    await apiFetch(`/api/admin/admins/${encodeURIComponent(admin.email)}`, {
      method: 'DELETE',
    });
  },
};
