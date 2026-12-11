import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Cloud,
  CreditCard,
  Database,
  KeyRound,
  Loader2,
  Plus,
  Store,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BackendSchemaStatus, StoreSettings } from '../types';
import { adminApi } from '../api';

interface SettingsViewProps {
  settings: StoreSettings;
  schemaStatus: BackendSchemaStatus | null;
  canManageSettings: boolean;
  onSaveSettings: (next: StoreSettings) => Promise<void>;
}

type SettingsTab =
  | 'store'
  | 'payments'
  | 'categories'
  | 'notifications'
  | 'infrastructure';

export function SettingsView({
  settings,
  schemaStatus,
  canManageSettings,
  onSaveSettings,
}: SettingsViewProps) {
  const [subTab, setSubTab] = useState<SettingsTab>('store');
  const [form, setForm] = useState<StoreSettings>(settings);
  const [newCategory, setNewCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManageSettings) return;
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await onSaveSettings(form);
      setStatusMessage('Paramètres enregistrés dans Supabase.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer les paramètres.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setErrorMessage(null);
    try {
      const res = await adminApi.uploadPhoto(file, 'branding');
      setForm((prev) => ({ ...prev, logoUrl: res.url }));
      setStatusMessage(
        'Logo téléversé vers Supabase Storage. Cliquez sur Enregistrer pour publier.'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Erreur lors du téléversement du logo.'
      );
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleAddCategory = () => {
    const clean = newCategory.trim().toUpperCase();
    if (!clean) return;
    if (form.categories.includes(clean)) return;
    setForm((prev) => ({
      ...prev,
      categories: [...prev.categories, clean],
    }));
    setNewCategory('');
  };

  const handleRemoveCategory = (cat: string) => {
    setForm((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c !== cat),
    }));
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    if (newPw.length < 6) {
      setErrorMessage('Le nouveau mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    setChangingPw(true);
    try {
      await adminApi.changePassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setStatusMessage('Mot de passe administrateur mis à jour.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Impossible de modifier le mot de passe.'
      );
    } finally {
      setChangingPw(false);
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof Store }> = [
    { id: 'store', label: 'Boutique & Logo', icon: Store },
    { id: 'payments', label: 'Paiements', icon: CreditCard },
    { id: 'categories', label: 'Catégories', icon: Tags },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'infrastructure', label: 'Serveur & Cloudflare', icon: Cloud },
  ];

  return (
    <div className="space-y-6">
      <div className="neon-panel flex flex-wrap items-center gap-2 rounded-xl p-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                setStatusMessage(null);
                setErrorMessage(null);
              }}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white'
                  : 'text-[#94A3B8] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-200"
        >
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200"
        >
          {errorMessage}
        </div>
      )}

      {subTab !== 'infrastructure' ? (
        <form onSubmit={handleSave} className="neon-panel space-y-6 rounded-xl p-6">
          {subTab === 'store' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Identité & Coordonnées WYX LX STORE
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Logo, nom officiel, devise et coordonnées de contact
                </p>
              </div>

              <div className="flex flex-col gap-4 rounded-xl border border-white/10 bg-[#05070E] p-4 sm:flex-row sm:items-center">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-[#080B14]">
                  {form.logoUrl ? (
                    <img
                      src={form.logoUrl}
                      alt={form.storeName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-1.5"
                    />
                  ) : (
                    <Store className="h-7 w-7 text-[#38BDF8]" />
                  )}
                </div>
                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border border-[#3B82F6]/50 bg-[#3B82F6]/15 px-3.5 py-1.5 text-xs font-medium text-[#38BDF8] hover:border-[#38BDF8] hover:text-white ${
                        !canManageSettings || uploadingLogo
                          ? 'pointer-events-none opacity-50'
                          : ''
                      }`}
                    >
                      {uploadingLogo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>Importer depuis la galerie</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        disabled={!canManageSettings || uploadingLogo}
                        className="sr-only"
                      />
                    </label>
                    {form.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))}
                        className="text-xs text-[#94A3B8] hover:text-rose-400"
                      >
                        Retirer le logo
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#94A3B8]">
                    {form.logoUrl
                      ? 'Logo enregistré dans Supabase Storage ✓'
                      : 'Importez le logo de la boutique depuis votre appareil.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#CBD5E1]">
                    Nom de la boutique
                  </label>
                  <input
                    type="text"
                    value={form.storeName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, storeName: e.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Slogan</label>
                  <input
                    type="text"
                    value={form.tagline}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, tagline: e.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">
                    Email de contact
                  </label>
                  <input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, contactEmail: e.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Téléphone</label>
                  <input
                    type="tel"
                    value={form.contactPhone}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, contactPhone: e.target.value }))
                    }
                    placeholder="+509 ..."
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Adresse</label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, address: e.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">Devise</label>
                  <select
                    value={form.currency}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, currency: e.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  >
                    <option value="HTG">HTG (Gourde)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {subTab === 'payments' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Méthodes de paiement & Livraison
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Activez les moyens de paiement acceptés sur WYX LX STORE
                </p>
              </div>

              <div className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#05070E] p-4 text-sm">
                  <div>
                    <p className="font-medium text-white">MonCash</p>
                    <p className="text-xs text-[#94A3B8]">
                      Paiement mobile local Haïti
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.moncashEnabled}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, moncashEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                </label>

                {form.moncashEnabled && (
                  <div>
                    <label className="block text-xs text-[#CBD5E1]">
                      Numéro marchand MonCash
                    </label>
                    <input
                      type="text"
                      value={form.moncashNumber}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, moncashNumber: e.target.value }))
                      }
                      placeholder="+509 ..."
                      className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 font-mono text-sm text-white"
                    />
                  </div>
                )}

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#05070E] p-4 text-sm">
                  <div>
                    <p className="font-medium text-white">Carte bancaire / Virement</p>
                    <p className="text-xs text-[#94A3B8]">
                      Paiements internationaux
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.cardEnabled}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, cardEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#05070E] p-4 text-sm">
                  <div>
                    <p className="font-medium text-white">Paiement à la livraison</p>
                    <p className="text-xs text-[#94A3B8]">
                      Règlement en espèces lors de la remise
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.codEnabled}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, codEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                </label>

                <div>
                  <label className="block text-xs text-[#CBD5E1]">
                    Frais de livraison standard ({form.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.shippingFee}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, shippingFee: Number(e.target.value) }))
                    }
                    className="mt-1.5 h-10 w-full max-w-xs rounded-lg border border-white/15 bg-[#05070E] px-3 font-mono text-sm text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {subTab === 'categories' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Catégories du catalogue
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Synchronisées avec le sélecteur de produits et les statistiques
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Nouvelle catégorie (ex. HORLOGERIE)..."
                  className="h-10 flex-1 rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#3B82F6]/50 bg-[#3B82F6]/15 px-4 text-xs font-semibold text-[#38BDF8] hover:text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>Ajouter</span>
                </button>
              </div>

              <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#05070E]">
                {form.categories.map((cat) => (
                  <li
                    key={cat}
                    className="flex items-center justify-between px-4 py-3 text-sm"
                  >
                    <span className="font-medium text-white">{cat}</span>
                    {form.categories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(cat)}
                        aria-label={`Supprimer ${cat}`}
                        className="text-[#94A3B8] hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {subTab === 'notifications' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Alertes & Notifications
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Configurez les seuils d’alerte de stock et les notifications de commande
                </p>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#05070E] p-4 text-sm">
                <div>
                  <p className="font-medium text-white">Nouvelles commandes</p>
                  <p className="text-xs text-[#94A3B8]">
                    Afficher dans la cloche d’alertes dès qu’une commande est en attente
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifyNewOrder}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, notifyNewOrder: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#3B82F6]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#05070E] p-4 text-sm">
                <div>
                  <p className="font-medium text-white">Alertes stock faible</p>
                  <p className="text-xs text-[#94A3B8]">
                    Signaler automatiquement les produits sous le seuil critique
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={form.notifyLowStock}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, notifyLowStock: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#3B82F6]"
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#CBD5E1]">
                    Seuil d’alerte stock (unités)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.lowStockThreshold}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        lowStockThreshold: Number(e.target.value),
                      }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 font-mono text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#CBD5E1]">
                    Email de notification
                  </label>
                  <input
                    type="email"
                    value={form.notificationEmail}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, notificationEmail: e.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {canManageSettings && (
            <div className="flex justify-end border-t border-white/10 pt-5">
              <button
                type="submit"
                disabled={saving}
                className="neon-button-primary inline-flex min-h-[42px] items-center gap-2 rounded-lg px-6 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{saving ? 'Enregistrement...' : 'Enregistrer les paramètres'}</span>
              </button>
            </div>
          )}
        </form>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="neon-panel rounded-xl p-5">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                <Database className="h-4 w-4 text-[#38BDF8]" />
                <span>État serveur & Base Supabase</span>
              </div>
              <p className="mt-2 truncate font-mono text-xs text-[#CBD5E1]">
                {schemaStatus?.supabaseUrl}
              </p>
              <ul className="mt-4 space-y-1.5 text-xs text-[#94A3B8]">
                <li>
                  Clé serveur Supabase (SUPABASE_SERVICE_ROLE_KEY) :{' '}
                  {schemaStatus?.hasServiceRole ? 'Configurée ✓' : 'Non configurée ✗'}
                </li>
                <li>
                  Secret mot de passe (ADMIN_PASSWORD) :{' '}
                  {schemaStatus?.hasEnvAdminPassword
                    ? 'Configuré par secret serveur ✓'
                    : 'Défini via activation directe ✓'}
                </li>
                <li>admins : {schemaStatus?.adminsReady ? 'Prête ✓' : 'À initialiser'}</li>
                <li>
                  {schemaStatus?.productTable ?? 'products'} :{' '}
                  {schemaStatus?.productsReady ? 'Prête ✓' : 'À initialiser'}
                </li>
                <li>orders : {schemaStatus?.ordersReady ? 'Prête ✓' : 'À initialiser'}</li>
                <li>
                  store_settings :{' '}
                  {schemaStatus?.settingsReady ? 'Prête ✓' : 'À initialiser'}
                </li>
              </ul>
            </div>

            <div className="neon-panel rounded-xl p-5">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                <Cloud className="h-4 w-4 text-[#A855F7]" />
                <span>Secrets Cloudflare Workers</span>
              </div>
              <p className="mt-2 font-mono text-xs text-[#38BDF8]">
                www.wyxlxstore.workers.dev/admin.html
              </p>
              <p className="mt-3 text-xs leading-relaxed text-[#94A3B8]">
                Avant déploiement Cloudflare, définissez les secrets côté Worker (jamais dans le navigateur) :
              </p>
              <pre className="mt-2 overflow-x-auto rounded-lg border border-white/10 bg-[#05070E] p-3 font-mono text-[11px] text-[#CBD5E1]">
{`npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put ADMIN_SESSION_SECRET
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npm run build && npx wrangler deploy`}
              </pre>
            </div>
          </div>

          <form
            onSubmit={handleChangePassword}
            className="neon-panel space-y-4 rounded-xl p-6"
          >
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[#38BDF8]" />
              <h2 className="font-display text-lg font-semibold text-white">
                Modifier votre mot de passe administrateur
              </h2>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Le mot de passe est haché côté serveur et vérifié sans passer par Supabase Auth.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-[#CBD5E1]">
                  Mot de passe actuel
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#CBD5E1]">
                  Nouveau mot de passe (6 caractères min.)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={changingPw || schemaStatus?.hasEnvAdminPassword}
                className="neon-button-primary inline-flex min-h-[38px] items-center gap-2 rounded-lg px-5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {changingPw && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {schemaStatus?.hasEnvAdminPassword
                    ? 'Contrôlé par secret ADMIN_PASSWORD'
                    : 'Mettre à jour le mot de passe'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
