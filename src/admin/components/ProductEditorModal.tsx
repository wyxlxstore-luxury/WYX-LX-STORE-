import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Loader2, Star, Trash2, Upload, X } from 'lucide-react';
import type { AdminProduct, AdminUser } from '../types';
import { adminApi } from '../api';

interface ProductEditorModalProps {
  isOpen: boolean;
  product: AdminProduct | null;
  categories: string[];
  currency: string;
  currentAdmin: AdminUser;
  canUploadMedia: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function ProductEditorModal({
  isOpen,
  product,
  categories,
  currency,
  currentAdmin,
  canUploadMedia,
  onClose,
  onSaved,
}: ProductEditorModalProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState(categories[0] || 'TECHNOLOGIE');
  const [edition, setEdition] = useState('');
  const [price, setPrice] = useState('120');
  const [stock, setStock] = useState('10');
  const [status, setStatus] = useState<'active' | 'draft' | 'archived'>('active');
  const [images, setImages] = useState<string[]>([]);
  const [imageAlt, setImageAlt] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [variantsText, setVariantsText] = useState('Standard');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (product) {
      setName(product.name);
      setSku(product.sku);
      setCategory(product.category || categories[0] || 'TECHNOLOGIE');
      setEdition(product.edition);
      setPrice(String(product.price));
      setStock(String(product.stock));
      setStatus(product.status);
      setImages(
        product.images.length > 0
          ? product.images
          : product.image
            ? [product.image]
            : []
      );
      setImageAlt(product.imageAlt);
      setSummary(product.summary);
      setDescription(product.description);
      setVariantsText(product.variants.join(', '));
    } else {
      setName('');
      setSku(`WYX-${Math.floor(100 + Math.random() * 900)}`);
      setCategory(categories[0] || 'TECHNOLOGIE');
      setEdition('Édition Future Luxury');
      setPrice('150');
      setStock('10');
      setStatus('active');
      setImages([]);
      setImageAlt('');
      setSummary('');
      setDescription('');
      setVariantsText('Noir Spatial, Titane Brossé');
    }
    setError(null);
  }, [isOpen, product, categories]);

  if (!isOpen) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const res = await adminApi.uploadPhoto(file, 'products');
        uploadedUrls.push(res.url);
      }
      setImages((prev) => [...prev, ...uploadedUrls]);
      if (!imageAlt.trim() && name.trim()) {
        setImageAlt(name.trim());
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erreur lors du téléversement photo.'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const setPrimaryImage = (idx: number) => {
    setImages((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const chosen = prev[idx];
      return [chosen, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const parsedVariants = variantsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const payload = {
        name: name.trim(),
        sku: sku.trim(),
        category,
        edition: edition.trim() || 'Édition Future Luxury',
        price: Number(price),
        stock: Number(stock),
        status,
        images,
        imageAlt: imageAlt.trim() || name.trim(),
        summary: summary.trim(),
        description: description.trim(),
        variants: parsedVariants.length > 0 ? parsedVariants : ['Standard'],
      };

      if (product) {
        await adminApi.updateProduct(product.id, payload, currentAdmin);
      } else {
        await adminApi.createProduct(payload, currentAdmin);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer le produit.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={product ? 'Modifier le produit' : 'Nouveau produit'}
      onClick={onClose}
    >
      <div
        className="neon-panel max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 className="font-display text-xl font-semibold text-white">
            {product ? `Modifier · ${product.name}` : 'Ajouter un produit'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-[#38BDF8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="space-y-4 rounded-xl border border-white/10 bg-[#05070E]/90 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-white">
                  Galerie photos produit ({images.length})
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  Importez une ou plusieurs photos depuis la galerie de votre téléphone (stockées dans Supabase Storage).
                </p>
              </div>
              <label
                className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-[#3B82F6]/50 bg-[#3B82F6]/15 px-4 py-2 text-xs font-medium text-[#38BDF8] transition-colors hover:border-[#38BDF8] hover:text-white ${
                  !canUploadMedia || uploading ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>
                  {uploading ? 'Envoi vers Supabase...' : 'Choisir depuis la galerie'}
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleFileChange}
                  disabled={!canUploadMedia || uploading}
                  className="sr-only"
                />
              </label>
            </div>

            {images.length === 0 ? (
              <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-white/15 bg-[#080B14] text-xs text-[#64748B]">
                <div className="flex items-center gap-2">
                  <ImagePlus className="h-5 w-5" />
                  <span>Aucune photo ajoutée pour ce produit</span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className={`group relative overflow-hidden rounded-lg border ${
                      idx === 0 ? 'border-[#38BDF8]' : 'border-white/15'
                    } bg-[#080B14]`}
                  >
                    <img
                      src={url}
                      alt={imageAlt || name || `Photo ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-1 bg-black/75 px-2 py-1 text-[10px]">
                      {idx === 0 ? (
                        <span className="font-medium text-[#38BDF8]">Principale</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPrimaryImage(idx)}
                          className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-[#38BDF8]"
                        >
                          <Star className="h-3 w-3" />
                          <span>Définir 1ère</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label="Retirer cette photo"
                        className="text-[#94A3B8] hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prod-name"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Nom du produit
              </label>
              <input
                id="prod-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prod-sku"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Référence SKU
              </label>
              <input
                id="prod-sku"
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 font-mono text-sm text-white uppercase focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prod-category"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Catégorie
              </label>
              <select
                id="prod-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              >
                {Array.from(new Set([...categories, category])).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prod-status"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Visibilité boutique
              </label>
              <select
                id="prod-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'active' | 'draft' | 'archived')
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              >
                <option value="active">Actif (visible en boutique)</option>
                <option value="draft">Désactivé / Brouillon</option>
                <option value="archived">Archivé</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="prod-price"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Prix ({currency})
              </label>
              <input
                id="prod-price"
                type="number"
                min={0}
                step={1}
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 font-mono text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prod-stock"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Stock disponible
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                step={1}
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 font-mono text-sm text-white focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prod-edition"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Édition
              </label>
              <input
                id="prod-edition"
                type="text"
                value={edition}
                onChange={(e) => setEdition(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 text-sm text-white focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="prod-variants"
                className="block text-xs font-medium text-[#CBD5E1]"
              >
                Variantes (séparées par virgule)
              </label>
              <input
                id="prod-variants"
                type="text"
                value={variantsText}
                onChange={(e) => setVariantsText(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 text-sm text-white focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="prod-summary"
              className="block text-xs font-medium text-[#CBD5E1]"
            >
              Résumé court
            </label>
            <input
              id="prod-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3 text-sm text-white focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="prod-description"
              className="block text-xs font-medium text-[#CBD5E1]"
            >
              Description détaillée
            </label>
            <textarea
              id="prod-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#05070E]/90 p-3 text-sm text-white focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-white/15 px-5 py-2 text-xs font-medium text-[#CBD5E1] hover:border-white/30 hover:text-white"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="neon-button-primary inline-flex min-h-[42px] items-center gap-2 rounded-lg px-6 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {saving
                  ? 'Enregistrement...'
                  : product
                    ? 'Enregistrer'
                    : 'Créer le produit'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
