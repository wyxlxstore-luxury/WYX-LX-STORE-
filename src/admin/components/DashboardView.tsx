import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Coins,
  Package,
  ShoppingCart,
  Users,
} from 'lucide-react';
import type {
  AdminActivity,
  AdminOrder,
  AdminProduct,
  DashboardStats,
} from '../types';
import { ORDER_STATUS_LABELS, formatDateTime, formatMoney } from '../types';

interface DashboardViewProps {
  stats: DashboardStats | null;
  activities: AdminActivity[];
  currency: string;
  loading: boolean;
  onNavigateProducts: () => void;
  onNavigateOrders: () => void;
  onEditProduct: (product: AdminProduct) => void;
  onInspectOrder: (order: AdminOrder) => void;
}

const STATUS_TEXT_COLOR: Record<string, string> = {
  pending: 'text-amber-400',
  paid: 'text-cyan-300',
  processing: 'text-[#38BDF8]',
  shipped: 'text-[#A855F7]',
  delivered: 'text-emerald-400',
  cancelled: 'text-rose-400',
};

export function DashboardView({
  stats,
  activities,
  currency,
  loading,
  onNavigateProducts,
  onNavigateOrders,
  onEditProduct,
  onInspectOrder,
}: DashboardViewProps) {
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-xl border border-white/10 bg-[#0B0C14]"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-white/10 bg-[#0B0C14]" />
      </div>
    );
  }

  if (!stats) return null;

  const categoryEntries = Object.entries(stats.revenueByCategory);
  const maxCategoryRevenue = Math.max(
    1,
    ...categoryEntries.map(([, val]) => val)
  );

  const maxDailyRevenue = Math.max(
    1,
    ...stats.salesSeries.map((p) => p.revenue)
  );

  const chartWidth = 600;
  const chartHeight = 180;
  const padX = 26;
  const padY = 20;
  const plotW = chartWidth - padX * 2;
  const plotH = chartHeight - padY * 2;

  const points = stats.salesSeries.map((pt, idx) => {
    const x =
      stats.salesSeries.length > 1
        ? padX + (idx / (stats.salesSeries.length - 1)) * plotW
        : padX + plotW / 2;
    const y = padY + plotH - (pt.revenue / maxDailyRevenue) * plotH;
    return { x, y, ...pt };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padY + plotH} L ${points[0].x} ${padY + plotH} Z`
      : '';

  const pipelineItems = [
    { key: 'pending', label: 'En attente', count: stats.ordersByStatus.pending, bar: 'bg-amber-400' },
    { key: 'paid', label: 'Payée', count: stats.ordersByStatus.paid, bar: 'bg-cyan-400' },
    { key: 'processing', label: 'En préparation', count: stats.ordersByStatus.processing, bar: 'bg-[#3B82F6]' },
    { key: 'shipped', label: 'Expédiée', count: stats.ordersByStatus.shipped, bar: 'bg-[#8B5CF6]' },
    { key: 'delivered', label: 'Terminée', count: stats.ordersByStatus.delivered, bar: 'bg-emerald-400' },
    { key: 'cancelled', label: 'Annulée', count: stats.ordersByStatus.cancelled, bar: 'bg-rose-400' },
  ];

  const activePoint =
    hoveredDayIndex !== null ? points[hoveredDayIndex] ?? null : null;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="neon-panel card-3d-tilt rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
            <span>Chiffre d’affaires</span>
            <Coins className="h-4 w-4 text-[#38BDF8]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-white tabular-nums">
            {formatMoney(stats.totalRevenue, currency)}
          </p>
          <p className="mt-2 text-xs text-[#94A3B8]">
            Panier moyen :{' '}
            <span className="font-mono text-[#E2E8F0] tabular-nums">
              {formatMoney(stats.averageOrder, currency)}
            </span>
          </p>
        </div>

        <div className="neon-panel card-3d-tilt rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
            <span>Commandes</span>
            <ShoppingCart className="h-4 w-4 text-[#A855F7]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-white tabular-nums">
            {stats.totalOrders}
          </p>
          <p className="mt-2 text-xs text-[#94A3B8]">
            À traiter :{' '}
            <span className="font-mono text-[#38BDF8] tabular-nums">
              {stats.pendingOrders} en cours
            </span>
          </p>
        </div>

        <div className="neon-panel card-3d-tilt rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
            <span>Clients</span>
            <Users className="h-4 w-4 text-[#38BDF8]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-white tabular-nums">
            {stats.totalCustomers}
          </p>
          <p className="mt-2 text-xs text-[#94A3B8]">
            Clients uniques enregistrés
          </p>
        </div>

        <div className="neon-panel card-3d-tilt rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
            <span>Produits & Stock</span>
            <Package className="h-4 w-4 text-[#A855F7]" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-white tabular-nums">
            {stats.activeProducts} / {stats.totalProducts}
          </p>
          <p className="mt-2 text-xs text-[#94A3B8]">
            Stock total :{' '}
            <span className="font-mono text-[#E2E8F0] tabular-nums">
              {stats.totalUnits} unités
            </span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="neon-panel rounded-xl p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Courbe des ventes (7 jours)
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                {activePoint
                  ? `${activePoint.label} : ${formatMoney(activePoint.revenue, currency)} (${activePoint.orders} cmd)`
                  : 'Revenus quotidiens calculés depuis vos commandes Supabase'}
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateOrders}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-white"
            >
              <span>Commandes</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="h-48 w-full overflow-visible"
              role="img"
              aria-label="Graphique des ventes des 7 derniers jours"
            >
              <defs>
                <linearGradient id="wyxSalesArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.38" />
                  <stop offset="55%" stopColor="#7C3AED" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#040407" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="wyxSalesStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#A855F7" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((ratio) => {
                const y = padY + plotH * ratio;
                return (
                  <line
                    key={ratio}
                    x1={padX}
                    x2={chartWidth - padX}
                    y1={y}
                    y2={y}
                    stroke="rgba(255,255,255,0.08)"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#wyxSalesArea)" />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="url(#wyxSalesStroke)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {points.map((pt, idx) => (
                <g
                  key={pt.dateKey}
                  onMouseEnter={() => setHoveredDayIndex(idx)}
                  onMouseLeave={() => setHoveredDayIndex(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredDayIndex === idx ? 6 : 4}
                    fill="#040407"
                    stroke={hoveredDayIndex === idx ? '#38BDF8' : '#A855F7'}
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={chartHeight - 2}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {pt.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div className="neon-panel rounded-xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Statuts des commandes
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                En attente, payées, expédiées et terminées
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateOrders}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#A855F7] hover:text-white"
            >
              <span>Gérer</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5 space-y-3">
            {pipelineItems.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between border-b border-white/10 pb-2.5 text-sm last:border-b-0 last:pb-0"
              >
                <div className="flex items-center gap-2.5">
                  <span className={`h-2 w-2 rounded-full ${item.bar}`} />
                  <span className="text-[#CBD5E1]">{item.label}</span>
                </div>
                <span className="font-mono text-sm font-medium text-white tabular-nums">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="neon-panel rounded-xl p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Ventes par catégorie
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Répartition du chiffre d’affaires hors annulations
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateProducts}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-white"
            >
              <span>Catalogue</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5 space-y-3.5">
            {categoryEntries.map(([category, amount]) => {
              const pct = Math.round((amount / maxCategoryRevenue) * 100);
              return (
                <div key={category} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#E2E8F0]">{category}</span>
                    <span className="font-mono text-[#CBD5E1] tabular-nums">
                      {formatMoney(amount, currency)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#8B5CF6] transition-all duration-300"
                      style={{ width: `${Math.max(pct, amount > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="neon-panel rounded-xl p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Activités récentes
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Journal des actions administrateurs enregistrées
              </p>
            </div>
            <Activity className="h-4 w-4 text-[#38BDF8]" />
          </div>

          {activities.length === 0 ? (
            <p className="mt-6 text-sm text-[#94A3B8]">
              Aucune activité enregistrée pour le moment. Les actions sur le catalogue,
              les commandes et les paramètres apparaîtront ici.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-white/10">
              {activities.slice(0, 6).map((act) => (
                <li key={act.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {act.action}
                      {act.targetLabel ? ` · ${act.targetLabel}` : ''}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#94A3B8]">
                      {act.adminName}
                      {act.details ? ` · ${act.details}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-[#64748B] tabular-nums">
                    {formatDateTime(act.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="neon-panel rounded-xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              Alertes de stock
            </h2>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Produits sous le seuil d’inventaire configuré ({stats.lowStockCount})
          </p>

          {stats.lowStockProducts.length === 0 ? (
            <p className="mt-6 text-sm text-[#94A3B8]">
              Aucune alerte de rupture de stock.
            </p>
          ) : (
            <ul className="mt-5 divide-y divide-white/10">
              {stats.lowStockProducts.slice(0, 5).map((prod) => (
                <li
                  key={prod.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {prod.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-[#94A3B8] tabular-nums">
                      {prod.sku} · Stock :{' '}
                      <span className="text-amber-400">{prod.stock}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEditProduct(prod)}
                    className="shrink-0 rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/10 px-3 py-1.5 text-xs font-medium text-[#38BDF8] transition-colors hover:border-[#38BDF8] hover:text-white"
                  >
                    Ajuster
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="neon-panel rounded-xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Dernières commandes
              </h2>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Sélectionnez une commande pour ouvrir le suivi détaillé
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateOrders}
              className="text-xs font-medium text-[#38BDF8] hover:text-white"
            >
              Tout voir
            </button>
          </div>

          {stats.recentOrders.length === 0 ? (
            <p className="mt-6 text-sm text-[#94A3B8]">
              Aucune commande enregistrée dans la table{' '}
              <code className="font-mono text-xs">orders</code>.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-[#94A3B8]">
                    <th className="py-2.5 font-medium">Réf.</th>
                    <th className="py-2.5 font-medium">Client</th>
                    <th className="py-2.5 font-medium">Statut</th>
                    <th className="py-2.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {stats.recentOrders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => onInspectOrder(order)}
                      className="cursor-pointer transition-colors hover:bg-white/[0.04]"
                    >
                      <td className="py-3 font-mono text-xs text-[#38BDF8] tabular-nums">
                        {order.orderNumber}
                      </td>
                      <td className="py-3">
                        <p className="font-medium text-white">{order.customerName}</p>
                        <p className="text-xs text-[#94A3B8]">
                          {formatDateTime(order.createdAt)}
                        </p>
                      </td>
                      <td
                        className={`py-3 text-xs font-medium ${
                          STATUS_TEXT_COLOR[order.status] || 'text-white'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[order.status]}
                      </td>
                      <td className="py-3 text-right font-mono text-xs font-medium text-white tabular-nums">
                        {formatMoney(order.total, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
