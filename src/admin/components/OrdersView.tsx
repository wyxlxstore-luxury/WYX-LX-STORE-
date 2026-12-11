import { useMemo, useState, type FormEvent } from 'react';
import { Eye, Plus, Search, Trash2, X } from 'lucide-react';
import type { AdminOrder, AdminProduct, OrderStatus } from '../types';
import { ORDER_STATUS_LABELS, formatDateTime, formatMoney } from '../types';

interface OrdersViewProps {
  orders: AdminOrder[];
  products: AdminProduct[];
  currency: string;
  canManageOrders: boolean;
  selectedOrder: AdminOrder | null;
  onSelectOrder: (order: AdminOrder | null) => void;
  onUpdateOrder: (
    orderId: string,
    payload: { status?: OrderStatus; notes?: string }
  ) => Promise<void>;
  onCreateOrder: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    shippingAddress: string;
    postalCode: string;
    city: string;
    paymentMethod: 'card' | 'moncash' | 'cod';
    product: AdminProduct;
    quantity: number;
    notes: string;
  }) => Promise<void>;
  onDeleteOrder: (order: AdminOrder) => Promise<void>;
}

const ORDER_STATUSES: Array<'all' | OrderStatus> = [
  'all',
  'pending',
  'paid',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

const STATUS_STYLE: Record<OrderStatus, string> = {
  pending: 'text-amber-400',
  paid: 'text-cyan-300',
  processing: 'text-[#38BDF8]',
  shipped: 'text-[#A855F7]',
  delivered: 'text-emerald-400',
  cancelled: 'text-rose-400',
};

const PAYMENT_LABELS: Record<AdminOrder['paymentMethod'], string> = {
  moncash: 'MonCash',
  card: 'Carte / Virement',
  cod: 'À la livraison',
};

export function OrdersView({
  orders,
  products,
  currency,
  canManageOrders,
  selectedOrder,
  onSelectOrder,
  onUpdateOrder,
  onCreateOrder,
  onDeleteOrder,
}: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  const [editNotes, setEditNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [postalCode, setPostalCode] = useState('HT6110');
  const [city, setCity] = useState('Port-au-Prince');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'moncash' | 'cod'>(
    'moncash'
  );
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [quantity, setQuantity] = useState('1');
  const [newNotes, setNewNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const statusOk = statusFilter === 'all' || o.status === statusFilter;
      const qOk =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q);
      return statusOk && qOk;
    });
  }, [orders, statusFilter, search]);

  const openOrder = (order: AdminOrder) => {
    setEditNotes(order.notes);
    onSelectOrder(order);
  };

  const handleStatusChange = async (order: AdminOrder, nextStatus: OrderStatus) => {
    setBusy(true);
    try {
      await onUpdateOrder(order.id, { status: nextStatus });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedOrder) return;
    setBusy(true);
    try {
      await onUpdateOrder(selectedOrder.id, { notes: editNotes });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOrderSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const chosenProduct =
      products.find((p) => p.id === productId) ?? products[0];
    if (!chosenProduct) return;

    setBusy(true);
    try {
      await onCreateOrder({
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        postalCode,
        city,
        paymentMethod,
        product: chosenProduct,
        quantity: Number(quantity) || 1,
        notes: newNotes,
      });
      setIsNewModalOpen(false);
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setShippingAddress('');
      setNewNotes('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="neon-panel flex flex-col gap-4 rounded-xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {ORDER_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                statusFilter === st
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white'
                  : 'bg-[#05070E] text-[#94A3B8] hover:text-white'
              }`}
            >
              {st === 'all' ? 'Toutes' : ORDER_STATUS_LABELS[st]}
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
              placeholder="N° commande ou client..."
              className="h-10 w-full rounded-lg border border-white/15 bg-[#05070E] pl-9 pr-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#38BDF8] focus:outline-none sm:w-52"
            />
          </div>

          {canManageOrders && products.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!productId && products[0]) setProductId(products[0].id);
                setIsNewModalOpen(true);
              }}
              className="neon-button-primary inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Nouvelle commande</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="neon-panel rounded-xl p-12 text-center">
          <p className="font-display text-lg font-semibold text-white">
            Aucune commande enregistrée
          </p>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Les commandes clients apparaîtront ici dès leur enregistrement dans Supabase.
          </p>
        </div>
      ) : (
        <>
          <div className="neon-panel hidden overflow-hidden rounded-xl md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#05070E]/70 text-xs text-[#94A3B8]">
                    <th className="px-5 py-3.5 font-medium">Commande</th>
                    <th className="px-4 py-3.5 font-medium">Client</th>
                    <th className="px-4 py-3.5 font-medium">Paiement</th>
                    <th className="px-4 py-3.5 font-medium">Statut</th>
                    <th className="px-4 py-3.5 text-right font-medium">Total</th>
                    <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filtered.map((order) => (
                    <tr
                      key={order.id}
                      className="transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs font-semibold text-[#38BDF8] tabular-nums">
                          {order.orderNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-[#94A3B8]">
                          {formatDateTime(order.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-white">{order.customerName}</p>
                        <p className="text-xs text-[#94A3B8]">
                          {order.customerEmail}
                          {order.customerPhone ? ` · ${order.customerPhone}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#CBD5E1]">
                        {PAYMENT_LABELS[order.paymentMethod]}
                      </td>
                      <td className="px-4 py-3.5">
                        {canManageOrders ? (
                          <select
                            value={order.status}
                            disabled={busy}
                            onChange={(e) =>
                              handleStatusChange(order, e.target.value as OrderStatus)
                            }
                            aria-label={`Statut commande ${order.orderNumber}`}
                            className={`h-8 rounded border border-white/15 bg-[#05070E] px-2 text-xs font-medium focus:border-[#38BDF8] focus:outline-none ${
                              STATUS_STYLE[order.status]
                            }`}
                          >
                            {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map(
                              (st) => (
                                <option key={st} value={st} className="text-white">
                                  {ORDER_STATUS_LABELS[st]}
                                </option>
                              )
                            )}
                          </select>
                        ) : (
                          <span className={`text-xs font-medium ${STATUS_STYLE[order.status]}`}>
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm text-white tabular-nums">
                        {formatMoney(order.total, currency)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openOrder(order)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#CBD5E1] hover:border-[#38BDF8] hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Détails</span>
                          </button>
                          {canManageOrders && (
                            <button
                              type="button"
                              onClick={() => onDeleteOrder(order)}
                              aria-label={`Supprimer ${order.orderNumber}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-rose-500/60 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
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
            {filtered.map((order) => (
              <div key={order.id} className="neon-panel space-y-3 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#38BDF8] tabular-nums">
                    {order.orderNumber}
                  </span>
                  <span className={`text-xs font-medium ${STATUS_STYLE[order.status]}`}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-white">{order.customerName}</p>
                  <p className="text-xs text-[#94A3B8]">
                    {order.city} · {PAYMENT_LABELS[order.paymentMethod]}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="font-mono text-sm font-semibold text-white tabular-nums">
                    {formatMoney(order.total, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openOrder(order)}
                    className="min-h-[38px] rounded-lg border border-white/15 px-3.5 text-xs font-medium text-white"
                  >
                    Ouvrir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => onSelectOrder(null)}
        >
          <div
            className="neon-panel max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-xs text-[#38BDF8] tabular-nums">
                  {selectedOrder.orderNumber} · {PAYMENT_LABELS[selectedOrder.paymentMethod]}
                </p>
                <h3 className="mt-1 font-display text-xl font-semibold text-white">
                  {selectedOrder.customerName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectOrder(null)}
                aria-label="Fermer"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-5 text-sm">
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-white/10 bg-[#05070E] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-[#94A3B8]">Coordonnées client</p>
                  <p className="mt-1 text-white">{selectedOrder.customerEmail}</p>
                  {selectedOrder.customerPhone && (
                    <p className="mt-0.5 font-mono text-xs text-[#CBD5E1]">
                      {selectedOrder.customerPhone}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-[#94A3B8]">Adresse de livraison</p>
                  <p className="mt-1 text-white">
                    {selectedOrder.shippingAddress}, {selectedOrder.postalCode}{' '}
                    {selectedOrder.city}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-[#94A3B8]">
                  Articles commandés
                </p>
                <ul className="mt-2 divide-y divide-white/10 border-y border-white/10">
                  {selectedOrder.items.map((item, idx) => (
                    <li
                      key={`${item.productId}-${idx}`}
                      className="flex items-center justify-between py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-white">{item.name}</p>
                        <p className="text-[#94A3B8]">
                          {item.variant} · Qté {item.quantity}
                        </p>
                      </div>
                      <span className="font-mono text-white tabular-nums">
                        {formatMoney(item.unitPrice * item.quantity, currency)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center justify-between font-semibold">
                  <span>Total</span>
                  <span className="font-mono text-[#38BDF8] tabular-nums">
                    {formatMoney(selectedOrder.total, currency)}
                  </span>
                </div>
              </div>

              {canManageOrders && (
                <div className="space-y-3 border-t border-white/10 pt-4">
                  <label
                    htmlFor="order-status-select"
                    className="block text-xs font-medium text-[#CBD5E1]"
                  >
                    Statut de traitement
                  </label>
                  <select
                    id="order-status-select"
                    value={selectedOrder.status}
                    disabled={busy}
                    onChange={(e) =>
                      handleStatusChange(
                        selectedOrder,
                        e.target.value as OrderStatus
                      )
                    }
                    className="h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
                  >
                    {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>

                  <label
                    htmlFor="order-notes"
                    className="block text-xs font-medium text-[#CBD5E1]"
                  >
                    Notes internes
                  </label>
                  <textarea
                    id="order-notes"
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#05070E] p-3 text-xs text-white focus:border-[#8B5CF6] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveNotes}
                      className="neon-button-primary min-h-[40px] rounded-lg px-5 py-2 text-xs font-semibold text-white"
                    >
                      Enregistrer la note
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isNewModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsNewModalOpen(false)}
        >
          <div
            className="neon-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display text-xl font-semibold text-white">
                Enregistrer une commande
              </h3>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrderSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Nom client</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Email</label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#CBD5E1]">Téléphone</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+509 ..."
                  className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-[#CBD5E1]">Produit</label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatMoney(p.price, currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Quantité</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 font-mono text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Paiement</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(
                        e.target.value as 'card' | 'moncash' | 'cod'
                      )
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  >
                    <option value="moncash">MonCash</option>
                    <option value="card">Carte / Virement</option>
                    <option value="cod">À la livraison</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#CBD5E1]">Adresse</label>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Code postal</label>
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 font-mono text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Ville</label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#CBD5E1]">Note</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs text-[#CBD5E1]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="neon-button-primary min-h-[40px] rounded-lg px-5 text-xs font-semibold text-white"
                >
                  Créer la commande
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
