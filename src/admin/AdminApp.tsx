import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  ExternalLink,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_STORE_SETTINGS,
  ROLE_LABELS,
  formatDateTime,
  type AdminActivity,
  type AdminNotification,
  type AdminOrder,
  type AdminProduct,
  type AdminUser,
  type BackendSchemaStatus,
  type OrderStatus,
  type PermissionKey,
  type StoreSettings,
} from './types';
import { adminApi, computeDashboardStats } from './api';
import { ParticleCanvas } from './components/ParticleCanvas';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { ProductsView } from './components/ProductsView';
import { ProductEditorModal } from './components/ProductEditorModal';
import { OrdersView } from './components/OrdersView';
import { AdminsView } from './components/AdminsView';
import { SettingsView } from './components/SettingsView';

type AdminTab = 'dashboard' | 'products' | 'orders' | 'admins' | 'settings';

const TAB_TITLES: Record<AdminTab, string> = {
  dashboard: 'Tableau de bord',
  products: 'Produits & Stock',
  orders: 'Commandes Clients',
  admins: 'Administrateurs & Permissions',
  settings: 'Paramètres',
};

export function AdminApp() {
  const [authError, setAuthError] = useState<string | null>(null);
  const [currentAdmin, setCurrentAdmin] = useState<AdminUser | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [activities, setActivities] = useState<AdminActivity[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [schemaStatus, setSchemaStatus] = useState<BackendSchemaStatus | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [dismissedNotifs, setDismissedNotifs] = useState<string[]>([]);

  const hasPermission = useCallback(
    (perm: PermissionKey) => {
      if (!currentAdmin) return false;
      return (
        currentAdmin.role === 'super_admin' ||
        currentAdmin.permissions.includes(perm)
      );
    },
    [currentAdmin]
  );

  const refreshAll = useCallback(async () => {
    setLoadingData(true);
    setBannerError(null);
    try {
      const data = await adminApi.loadWorkspaceData();
      setProducts(Array.isArray(data.products) ? data.products : []);
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      setAdmins(Array.isArray(data.admins) ? data.admins : []);
      setActivities(Array.isArray(data.activities) ? data.activities : []);
      setSettings(
        data.settings && typeof data.settings === 'object'
          ? {
              ...DEFAULT_STORE_SETTINGS,
              ...data.settings,
              categories:
                Array.isArray(data.settings.categories) &&
                data.settings.categories.length > 0
                  ? data.settings.categories
                  : DEFAULT_STORE_SETTINGS.categories,
            }
          : DEFAULT_STORE_SETTINGS
      );
      setSchemaStatus(data.schemaStatus ?? null);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erreur de lecture serveur.'
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  const stats = useMemo(
    () =>
      computeDashboardStats(
        products,
        orders,
        settings.categories,
        settings.lowStockThreshold
      ),
    [products, orders, settings.categories, settings.lowStockThreshold]
  );

  const notifications = useMemo<AdminNotification[]>(() => {
    const items: AdminNotification[] = [];
    if (settings.notifyNewOrder) {
      for (const order of orders) {
        if (order && (order.status === 'pending' || order.status === 'paid')) {
          items.push({
            id: `order-${order.id}`,
            kind: 'order',
            title: `Commande ${order.orderNumber || ''} (${
              order.status === 'paid' ? 'Payée' : 'En attente'
            })`,
            detail: `${order.customerName || 'Client'} · ${(
              Number(order.total) || 0
            ).toLocaleString('fr-FR')} ${settings.currency}`,
            createdAt: order.createdAt,
            targetTab: 'orders',
          });
        }
      }
    }
    if (settings.notifyLowStock) {
      for (const prod of stats.lowStockProducts) {
        items.push({
          id: `stock-${prod.id}`,
          kind: 'stock',
          title: `Stock faible : ${prod.name}`,
          detail: `${prod.stock} unité(s) restante(s) · ${prod.sku}`,
          createdAt: prod.updatedAt,
          targetTab: 'products',
        });
      }
    }
    return items.filter((n) => !dismissedNotifs.includes(n.id)).slice(0, 10);
  }, [orders, stats.lowStockProducts, settings, dismissedNotifs]);

  const handleAuthenticated = async (admin: AdminUser) => {
    if (!admin || !admin.email) {
      setAuthError('Réponse de connexion incomplète. Veuillez réessayer.');
      return;
    }
    setAuthError(null);
    setCurrentAdmin({
      ...admin,
      permissions: Array.isArray(admin.permissions) ? admin.permissions : [],
    });
    setActiveTab('dashboard');
    await refreshAll();
  };

  const handleLogout = async () => {
    await adminApi.logout();
    setCurrentAdmin(null);
    setProducts([]);
    setOrders([]);
    setAdmins([]);
    setActivities([]);
  };

  if (!currentAdmin) {
    return (
      <LoginScreen
        initialError={authError}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof BarChart3;
    visible: boolean;
  }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: BarChart3, visible: true },
    { id: 'products', label: 'Produits & Stock', icon: Package, visible: true },
    { id: 'orders', label: 'Commandes', icon: ShoppingCart, visible: true },
    {
      id: 'admins',
      label: 'Administrateurs',
      icon: Users,
      visible: currentAdmin.role === 'super_admin',
    },
    { id: 'settings', label: 'Paramètres', icon: Settings, visible: true },
  ];

  const handleSelectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  return (
    <div className="relative flex min-h-screen bg-[#030307] text-[#F4F5FA]">
      <ParticleCanvas />

      <aside className="relative z-20 hidden w-64 shrink-0 flex-col border-r border-white/10 bg-[#060811]/90 backdrop-blur-xl lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-6">
          {settings.logoUrl && (
            <img
              src={settings.logoUrl}
              alt={settings.storeName}
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded object-contain"
            />
          )}
          <span className="truncate font-display text-lg font-bold tracking-[0.14em] text-white">
            WYX LX ADMIN
          </span>
        </div>

        <nav className="flex-1 space-y-1.5 p-4" aria-label="Menu administration">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'border border-[#3B82F6]/45 bg-gradient-to-r from-[#2563EB]/25 to-[#7C3AED]/25 text-white shadow-[0_0_20px_-8px_rgba(56,189,248,0.6)]'
                      : 'text-[#94A3B8] hover:translate-x-0.5 hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive ? 'text-[#38BDF8]' : 'text-[#64748B]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="space-y-3 border-t border-white/10 p-4">
          <div className="rounded-lg border border-white/10 bg-[#0A0D18]/80 p-3">
            <p className="truncate text-xs font-medium text-white">
              {currentAdmin.name}
            </p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#38BDF8]">
              {ROLE_LABELS[currentAdmin.role]}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-rose-500/60 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/80 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="flex h-full w-72 flex-col border-r border-white/15 bg-[#060811] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <span className="font-display text-lg font-bold tracking-[0.14em] text-white">
                WYX LX ADMIN
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer le menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="mt-5 flex-1 space-y-2">
              {navItems
                .filter((item) => item.visible)
                .map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTab(item.id)}
                      className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium ${
                        isActive
                          ? 'border border-[#3B82F6]/45 bg-[#2563EB]/25 text-white'
                          : 'text-[#94A3B8]'
                      }`}
                    >
                      <Icon className="h-4 w-4 text-[#38BDF8]" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </nav>

            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 text-xs font-medium text-rose-300"
            >
              <LogOut className="h-4 w-4" />
              <span>Déconnexion</span>
            </button>
          </aside>
        </div>
      )}

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-[#030307]/85 px-4 backdrop-blur-xl sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-white lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs text-[#94A3B8]">
                {settings.storeName} /{' '}
                <span className="text-[#38BDF8]">{TAB_TITLES[activeTab]}</span>
              </p>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#CBD5E1] transition-colors hover:border-[#38BDF8] hover:text-white"
            >
              <Bell className="h-4 w-4" />
              {notifications.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#3B82F6] px-1 font-mono text-[10px] font-semibold text-white">
                  {notifications.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => refreshAll()}
              disabled={loadingData}
              aria-label="Actualiser les données"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#CBD5E1] whitespace-nowrap transition-colors hover:border-[#38BDF8] hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  loadingData ? 'animate-spin text-[#38BDF8]' : ''
                }`}
              />
              <span className="hidden sm:inline">Actualiser</span>
            </button>

            <a
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#CBD5E1] whitespace-nowrap transition-colors hover:border-[#38BDF8] hover:text-white"
            >
              <span>Boutique</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#CBD5E1] whitespace-nowrap transition-colors hover:border-rose-500/60 hover:text-rose-300 sm:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Déconnexion</span>
            </button>

            {notifOpen && (
              <div className="neon-panel absolute top-12 right-0 z-50 w-80 max-w-[90vw] rounded-xl p-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="text-xs font-semibold text-white">
                    Notifications ({notifications.length})
                  </span>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDismissedNotifs((prev) => [
                          ...prev,
                          ...notifications.map((n) => n.id),
                        ])
                      }
                      className="text-[11px] text-[#38BDF8] hover:underline"
                    >
                      Tout effacer
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="py-5 text-center text-xs text-[#94A3B8]">
                    Aucune alerte en attente.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-72 divide-y divide-white/10 overflow-y-auto">
                    {notifications.map((notif) => (
                      <li key={notif.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectTab(notif.targetTab)}
                          className="w-full py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                        >
                          <p className="text-xs font-medium text-white">
                            {notif.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                            {notif.detail}
                          </p>
                          <p className="mt-0.5 font-mono text-[10px] text-[#64748B]">
                            {formatDateTime(notif.createdAt)}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </header>

        <main
          key={activeTab}
          className="page-transition mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8"
        >
          {schemaStatus && !schemaStatus.hasServiceRole && (
            <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-950/25 p-4 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <p className="font-semibold">
                    Secret serveur <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> requis pour l’écriture Supabase
                  </p>
                  <p className="mt-0.5 text-amber-200/80">
                    Votre connexion e-mail fonctionne déjà sans Supabase Auth. Pour créer/modifier des produits, commandes et paramètres dans Supabase, ajoutez{' '}
                    <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> dans les Secrets serveur (jamais dans le navigateur).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="shrink-0 rounded-lg border border-amber-400/50 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-400/10"
              >
                Voir Paramètres
              </button>
            </div>
          )}

          {schemaStatus &&
            schemaStatus.hasServiceRole &&
            schemaStatus.missingTables.length > 0 && (
              <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-950/25 p-4 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <div>
                    <p className="font-semibold">
                      Tables Supabase à initialiser :{' '}
                      <span className="font-mono">
                        {schemaStatus.missingTables.join(', ')}
                      </span>
                    </p>
                    <p className="mt-0.5 text-amber-200/80">
                      Exécutez <code className="font-mono">supabase/schema.sql</code>{' '}
                      dans Supabase SQL Editor pour activer toutes les tables.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="shrink-0 rounded-lg border border-amber-400/50 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-400/10"
                >
                  Voir Paramètres
                </button>
              </div>
            )}

          {bannerError && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200"
            >
              {bannerError}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              stats={stats}
              activities={activities}
              currency={settings.currency}
              loading={loadingData}
              onNavigateProducts={() => setActiveTab('products')}
              onNavigateOrders={() => setActiveTab('orders')}
              onEditProduct={(prod) => {
                setEditingProduct(prod);
                setEditorOpen(true);
              }}
              onInspectOrder={(order) => {
                setSelectedOrder(order);
                setActiveTab('orders');
              }}
            />
          )}

          {activeTab === 'products' && (
            <ProductsView
              products={products}
              categories={settings.categories}
              currency={settings.currency}
              canManageProducts={hasPermission('manage_products')}
              canManageInventory={hasPermission('manage_inventory')}
              onAddProduct={() => {
                setEditingProduct(null);
                setEditorOpen(true);
              }}
              onEditProduct={(prod) => {
                setEditingProduct(prod);
                setEditorOpen(true);
              }}
              onAdjustStock={async (prod, nextStock) => {
                try {
                  await adminApi.updateProduct(
                    prod.id,
                    { stock: nextStock },
                    currentAdmin
                  );
                  await refreshAll();
                } catch (err) {
                  setBannerError(
                    err instanceof Error
                      ? err.message
                      : 'Impossible de mettre à jour le stock.'
                  );
                }
              }}
              onToggleStatus={async (prod, nextStatus) => {
                try {
                  await adminApi.updateProduct(
                    prod.id,
                    { status: nextStatus },
                    currentAdmin
                  );
                  await refreshAll();
                } catch (err) {
                  setBannerError(
                    err instanceof Error
                      ? err.message
                      : 'Impossible de changer le statut du produit.'
                  );
                }
              }}
              onDeleteProduct={async (prod) => {
                try {
                  await adminApi.deleteProduct(prod.id, prod.name, currentAdmin);
                  await refreshAll();
                } catch (err) {
                  setBannerError(
                    err instanceof Error
                      ? err.message
                      : 'Impossible de supprimer le produit.'
                  );
                }
              }}
            />
          )}

          {activeTab === 'orders' && (
            <OrdersView
              orders={orders}
              products={products}
              currency={settings.currency}
              canManageOrders={hasPermission('manage_orders')}
              selectedOrder={selectedOrder}
              onSelectOrder={setSelectedOrder}
              onUpdateOrder={async (
                orderId,
                payload: { status?: OrderStatus; notes?: string }
              ) => {
                try {
                  const updated = await adminApi.updateOrder(
                    orderId,
                    payload,
                    currentAdmin
                  );
                  setSelectedOrder(updated);
                  await refreshAll();
                } catch (err) {
                  setBannerError(
                    err instanceof Error
                      ? err.message
                      : 'Impossible de mettre à jour la commande.'
                  );
                }
              }}
              onCreateOrder={async (payload) => {
                try {
                  await adminApi.createOrder(payload, currentAdmin);
                  await refreshAll();
                } catch (err) {
                  setBannerError(
                    err instanceof Error
                      ? err.message
                      : 'Impossible de créer la commande.'
                  );
                }
              }}
              onDeleteOrder={async (order) => {
                try {
                  await adminApi.deleteOrder(
                    order.id,
                    order.orderNumber,
                    currentAdmin
                  );
                  if (selectedOrder?.id === order.id) setSelectedOrder(null);
                  await refreshAll();
                } catch (err) {
                  setBannerError(
                    err instanceof Error
                      ? err.message
                      : 'Impossible de supprimer la commande.'
                  );
                }
              }}
            />
          )}

          {activeTab === 'admins' && currentAdmin.role === 'super_admin' && (
            <AdminsView
              admins={admins}
              activities={activities}
              currentAdmin={currentAdmin}
              onCreateAdmin={async (payload) => {
                await adminApi.createAdmin(payload, currentAdmin);
                await refreshAll();
              }}
              onUpdateAdmin={async (admin, payload) => {
                await adminApi.updateAdmin(admin, payload, currentAdmin);
                await refreshAll();
              }}
              onDeleteAdmin={async (admin) => {
                try {
                  await adminApi.deleteAdmin(admin, currentAdmin);
                  await refreshAll();
                } catch (err) {
                  setBannerError(
                    err instanceof Error
                      ? err.message
                      : 'Impossible de supprimer cet administrateur.'
                  );
                }
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              schemaStatus={schemaStatus}
              canManageSettings={hasPermission('manage_settings')}
              onSaveSettings={async (nextSettings) => {
                const saved = await adminApi.saveStoreSettings(
                  nextSettings,
                  currentAdmin
                );
                setSettings(saved);
                await refreshAll();
              }}
            />
          )}
        </main>
      </div>

      <ProductEditorModal
        isOpen={editorOpen}
        product={editingProduct}
        categories={settings.categories}
        currency={settings.currency}
        currentAdmin={currentAdmin}
        canUploadMedia={hasPermission('upload_media')}
        onClose={() => setEditorOpen(false)}
        onSaved={() => refreshAll()}
      />
    </div>
  );
}

export default AdminApp;
