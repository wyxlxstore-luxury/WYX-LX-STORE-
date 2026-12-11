export type AdminRole =
  | 'super_admin'
  | 'admin'
  | 'product_manager'
  | 'order_manager';

export type PermissionKey =
  | 'manage_products'
  | 'manage_inventory'
  | 'upload_media'
  | 'manage_orders'
  | 'manage_admins'
  | 'manage_settings';

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export const DEFAULT_STORE_CATEGORIES: string[] = [
  'TECHNOLOGIE',
  'MODE & STYLE',
  'CHAUSSURES',
  'BEAUTÉ',
  'MAISON',
  'ACCESSOIRES',
];

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  permissions: PermissionKey[];
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  edition: string;
  price: number;
  stock: number;
  status: 'active' | 'draft' | 'archived';
  image: string;
  images: string[];
  imageAlt: string;
  summary: string;
  description: string;
  variants: string[];
  updatedAt: string;
}

export interface AdminOrderItem {
  productId: string;
  name: string;
  variant: string;
  quantity: number;
  unitPrice: number;
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  postalCode: string;
  city: string;
  paymentMethod: 'card' | 'moncash' | 'cod';
  status: OrderStatus;
  items: AdminOrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  logoUrl: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  currency: string;
  categories: string[];
  moncashEnabled: boolean;
  moncashNumber: string;
  cardEnabled: boolean;
  codEnabled: boolean;
  shippingFee: number;
  notifyNewOrder: boolean;
  notifyLowStock: boolean;
  lowStockThreshold: number;
  notificationEmail: string;
  updatedAt: string;
}

export interface AdminActivity {
  id: string;
  adminEmail: string;
  adminName: string;
  action: string;
  targetType: string;
  targetLabel: string;
  details: string;
  createdAt: string;
}

export interface AdminNotification {
  id: string;
  kind: 'order' | 'stock' | 'activity';
  title: string;
  detail: string;
  createdAt: string;
  targetTab: 'orders' | 'products' | 'admins';
}

export interface SalesPoint {
  dateKey: string;
  label: string;
  revenue: number;
  orders: number;
}

export interface DashboardStats {
  totalRevenue: number;
  averageOrder: number;
  totalOrders: number;
  pendingOrders: number;
  totalCustomers: number;
  totalProducts: number;
  activeProducts: number;
  totalUnits: number;
  lowStockCount: number;
  lowStockProducts: AdminProduct[];
  revenueByCategory: Record<string, number>;
  ordersByStatus: Record<OrderStatus, number>;
  salesSeries: SalesPoint[];
  recentOrders: AdminOrder[];
}

export interface BackendSchemaStatus {
  supabaseUrl: string;
  hasServiceRole: boolean;
  hasEnvAdminPassword: boolean;
  productTable: 'products' | 'product' | null;
  productsReady: boolean;
  ordersReady: boolean;
  adminsReady: boolean;
  settingsReady: boolean;
  activitiesReady: boolean;
  missingTables: string[];
}

export const ALL_PERMISSIONS: PermissionKey[] = [
  'manage_products',
  'manage_inventory',
  'upload_media',
  'manage_orders',
  'manage_settings',
  'manage_admins',
];

export const ROLE_DEFAULT_PERMISSIONS: Record<AdminRole, PermissionKey[]> = {
  super_admin: [...ALL_PERMISSIONS],
  admin: [
    'manage_products',
    'manage_inventory',
    'upload_media',
    'manage_orders',
    'manage_settings',
  ],
  product_manager: ['manage_products', 'manage_inventory', 'upload_media'],
  order_manager: ['manage_orders'],
};

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  manage_products: 'Produits (Créer / Éditer / Supprimer)',
  manage_inventory: 'Inventaire & Stocks',
  upload_media: 'Téléversement Photos',
  manage_orders: 'Gestion Commandes',
  manage_settings: 'Paramètres Boutique & Paiements',
  manage_admins: 'Comptes & Permissions (Super Admin)',
};

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super administrateur',
  admin: 'Administrateur',
  product_manager: 'Gestionnaire de produits',
  order_manager: 'Gestionnaire de commandes',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'En attente',
  paid: 'Confirmée / Payée',
  processing: 'En préparation',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  cancelled: 'Annulée',
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'WYX LX STORE',
  tagline: 'FUTURE LUXURY',
  logoUrl: '',
  contactEmail: 'wyxlxstore@gmail.com',
  contactPhone: '',
  address: 'Port-au-Prince, Haïti',
  currency: 'HTG',
  categories: [...DEFAULT_STORE_CATEGORIES],
  moncashEnabled: true,
  moncashNumber: '',
  cardEnabled: true,
  codEnabled: true,
  shippingFee: 0,
  notifyNewOrder: true,
  notifyLowStock: true,
  lowStockThreshold: 5,
  notificationEmail: 'wyxlxstore@gmail.com',
  updatedAt: new Date().toISOString(),
};

export function formatMoney(value: number, currency = 'HTG'): string {
  return `${Math.round(value).toLocaleString('fr-FR')} ${currency}`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return 'Jamais';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Date inconnue';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
