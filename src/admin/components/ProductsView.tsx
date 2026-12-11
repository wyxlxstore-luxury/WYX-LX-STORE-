import { useMemo, useState } from 'react';
import {
  Edit3,
  Layers,
  Minus,
  Plus,
  Power,
  Search,
  Trash2,
} from 'lucide-react';
import { formatMoney, type AdminProduct } from '../types';

interface ProductsViewProps {
  products: AdminProduct[];
  categories: string[];
  currency: string;
  canManageProducts: boolean;
  canManageInventory: boolean;
  onAddProduct: () => void;
  onEditProduct: (product: AdminProduct) => void;
  onAdjustStock: (product: AdminProduct, nextStock: number) => Promise<void>;
  onToggleStatus: (
    product: AdminProduct,
    nextStatus: 'active' | 'draft'
  ) => Promise<void>;
  onDeleteProduct: (product: AdminProduct) => Promise<void>;
}

const STATUS_LABELS: Record<AdminProduct['status'], string> = {
  active: 'Actif',
  draft: 'Désactivé',
  archived: 'Archivé',
};

export function ProductsView({
  products,
  categories,
  currency,
  canManageProducts,
  canManageInventory,
  onAddProduct,
  onEditProduct,
  onAdjustStock,
  onToggleStatus,
  onDeleteProduct,
}: ProductsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('Toutes');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'draft' | 'archived'
  >('all');
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<AdminProduct | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const categoryTabs = useMemo(
    () => ['Toutes', ...categories],
    [categories]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = categoryFilter === 'Toutes' || p.category === categoryFilter;
      const statusOk = statusFilter === 'all' || p.status === statusFilter;
      const qOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && statusOk && qOk;
    });
  }, [products, categoryFilter, statusFilter, search]);

  const handleStockStep = async (product: AdminProduct, delta: number) => {
    const next = Math.max(0, product.stock + delta);
    if (next === product.stock) return;
    setBusyId(product.id);
    try {
      await onAdjustStock(product, next);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggle = async (product: AdminProduct) => {
    const nextStatus = product.status === 'active' ? 'draft' : 'active';
    setBusyId(product.id);
    try {
      await onToggleStatus(product, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setBusyId(confirmDelete.id);
    try {
      await onDeleteProduct(confirmDelete);
      setConfirmDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="neon-panel flex flex-col gap-4 rounded-xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {categoryTabs.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                categoryFilter === cat
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white'
                  : 'bg-[#05070E] text-[#94A3B8] hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="SKU ou nom..."
              className="h-10 w-full rounded-lg border border-white/15 bg-[#05070E] pl-9 pr-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#38BDF8] focus:outline-none sm:w-48"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'all' | 'active' | 'draft' | 'archived'
              )
            }
            aria-label="Filtrer par statut"
            className="h-10 rounded-lg border border-white/15 bg-[#05070E] px-3 text-xs text-white focus:border-[#38BDF8] focus:outline-none"
          >
            <option value="all">Tous les statuts</option>
            <option value="active">Actifs</option>
            <option value="draft">Désactivés</option>
            <option value="archived">Archivés</option>
          </select>

          {canManageProducts && (
            <button
              type="button"
              onClick={onAddProduct}
              className="neon-button-primary inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Nouveau produit</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="neon-panel rounded-xl p-12 text-center">
          <Layers className="mx-auto h-8 w-8 text-[#64748B]" />
          <p className="mt-4 font-display text-lg font-semibold text-white">
            Aucun produit dans le catalogue
          </p>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Ajoutez votre premier produit ou ajustez vos filtres. Les produits actifs apparaissent automatiquement dans WYX LX STORE.
          </p>
          {canManageProducts && (
            <button
              type="button"
              onClick={onAddProduct}
              className="neon-button-primary mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg px-5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter un produit</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="neon-panel hidden overflow-hidden rounded-xl md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#05070E]/70 text-xs text-[#94A3B8]">
                    <th className="px-5 py-3.5 font-medium">Produit</th>
                    <th className="px-4 py-3.5 font-medium">Catégorie</th>
                    <th className="px-4 py-3.5 font-medium">Visibilité</th>
                    <th className="px-4 py-3.5 text-right font-medium">Prix</th>
                    <th className="px-4 py-3.5 text-center font-medium">Stock</th>
                    <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filtered.map((product) => (
                    <tr
                      key={product.id}
                      className="transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3.5">
                          <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#05070E]">
                            {product.image ? (
                              <img
                                src={product.image}
                                alt={product.imageAlt}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Layers className="h-4 w-4 text-[#475569]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">
                              {product.name}
                            </p>
                            <p className="mt-0.5 font-mono text-xs text-[#94A3B8] tabular-nums">
                              {product.sku}
                              {product.images.length > 1
                                ? ` · ${product.images.length} photos`
                                : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#CBD5E1]">
                        {product.category}
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {canManageProducts ? (
                          <button
                            type="button"
                            disabled={busyId === product.id}
                            onClick={() => handleToggle(product)}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                              product.status === 'active'
                                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300 hover:border-emerald-400'
                                : 'border-white/15 bg-[#05070E] text-[#94A3B8] hover:border-[#38BDF8] hover:text-white'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            <span>{STATUS_LABELS[product.status]}</span>
                          </button>
                        ) : (
                          <span
                            className={
                              product.status === 'active'
                                ? 'text-emerald-400'
                                : 'text-[#94A3B8]'
                            }
                          >
                            {STATUS_LABELS[product.status]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-white tabular-nums">
                        {formatMoney(product.price, currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          {canManageInventory && (
                            <button
                              type="button"
                              disabled={busyId === product.id || product.stock === 0}
                              onClick={() => handleStockStep(product, -1)}
                              aria-label="Diminuer le stock"
                              className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-[#05070E] text-[#94A3B8] hover:border-[#38BDF8] hover:text-white disabled:opacity-40"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                          )}
                          <span
                            className={`w-10 text-center font-mono text-xs font-medium tabular-nums ${
                              product.stock <= 5 ? 'text-amber-400' : 'text-white'
                            }`}
                          >
                            {product.stock}
                          </span>
                          {canManageInventory && (
                            <button
                              type="button"
                              disabled={busyId === product.id}
                              onClick={() => handleStockStep(product, 1)}
                              aria-label="Augmenter le stock"
                              className="inline-flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-[#05070E] text-[#94A3B8] hover:border-[#38BDF8] hover:text-white disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {canManageProducts && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditProduct(product)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#CBD5E1] hover:border-[#38BDF8] hover:text-white"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                <span>Éditer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(product)}
                                aria-label={`Supprimer ${product.name}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-rose-500/60 hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:hidden">
            {filtered.map((product) => (
              <div key={product.id} className="neon-panel space-y-4 rounded-xl p-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#05070E]">
                    {product.image ? (
                      <img
                        src={product.image}
                        alt={product.imageAlt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Layers className="h-5 w-5 text-[#475569]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#38BDF8]">
                      {product.category} · {STATUS_LABELS[product.status]}
                    </p>
                    <h3 className="mt-0.5 truncate font-medium text-white">
                      {product.name}
                    </h3>
                    <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                      {formatMoney(product.price, currency)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#94A3B8]">Stock :</span>
                    {canManageInventory && (
                      <button
                        type="button"
                        disabled={busyId === product.id || product.stock === 0}
                        onClick={() => handleStockStep(product, -1)}
                        aria-label="Diminuer le stock"
                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-[#05070E] text-white"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <span className="w-8 text-center font-mono text-xs font-medium text-white tabular-nums">
                      {product.stock}
                    </span>
                    {canManageInventory && (
                      <button
                        type="button"
                        disabled={busyId === product.id}
                        onClick={() => handleStockStep(product, 1)}
                        aria-label="Augmenter le stock"
                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-[#05070E] text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {canManageProducts && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggle(product)}
                        className="min-h-[38px] rounded-lg border border-white/15 px-3 text-xs font-medium text-[#CBD5E1]"
                      >
                        {product.status === 'active' ? 'Désactiver' : 'Activer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditProduct(product)}
                        className="min-h-[38px] rounded-lg border border-white/15 px-3 text-xs font-medium text-white"
                      >
                        Éditer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(product)}
                        aria-label="Supprimer"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="neon-panel w-full max-w-md rounded-xl p-6">
            <h3 className="font-display text-lg font-semibold text-white">
              Supprimer ce produit ?
            </h3>
            <p className="mt-2 text-sm text-[#94A3B8]">
              Confirmez la suppression définitive de{' '}
              <span className="font-medium text-white">{confirmDelete.name}</span> (
              {confirmDelete.sku}).
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs font-medium text-[#CBD5E1]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={handleConfirmDelete}
                className="min-h-[40px] rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
