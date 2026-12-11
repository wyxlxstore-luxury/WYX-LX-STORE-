import { useState, type FormEvent } from 'react';
import { Activity, Edit3, Plus, Shield, Trash2, X } from 'lucide-react';
import {
  ALL_PERMISSIONS,
  PERMISSION_LABELS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_LABELS,
  formatDateTime,
  type AdminActivity,
  type AdminRole,
  type AdminUser,
  type PermissionKey,
} from '../types';

interface AdminsViewProps {
  admins: AdminUser[];
  activities: AdminActivity[];
  currentAdmin: AdminUser;
  onCreateAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    role: AdminRole;
    permissions: PermissionKey[];
  }) => Promise<void>;
  onUpdateAdmin: (
    admin: AdminUser,
    payload: {
      name?: string;
      role?: AdminRole;
      permissions?: PermissionKey[];
      active?: boolean;
      password?: string;
    }
  ) => Promise<void>;
  onDeleteAdmin: (admin: AdminUser) => Promise<void>;
}

export function AdminsView({
  admins,
  activities,
  currentAdmin,
  onCreateAdmin,
  onUpdateAdmin,
  onDeleteAdmin,
}: AdminsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminUser | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AdminRole>('admin');
  const [permissions, setPermissions] = useState<PermissionKey[]>(
    ROLE_DEFAULT_PERMISSIONS.admin
  );
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSuperAdmin = currentAdmin.role === 'super_admin';

  const openNew = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPassword('');
    setRole('admin');
    setPermissions(ROLE_DEFAULT_PERMISSIONS.admin);
    setActive(true);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (admin: AdminUser) => {
    setEditing(admin);
    setName(admin.name);
    setEmail(admin.email);
    setPassword('');
    setRole(admin.role);
    setPermissions(admin.permissions);
    setActive(admin.active);
    setError(null);
    setModalOpen(true);
  };

  const handleRoleChange = (nextRole: AdminRole) => {
    setRole(nextRole);
    setPermissions(ROLE_DEFAULT_PERMISSIONS[nextRole]);
  };

  const togglePermission = (perm: PermissionKey) => {
    if (role === 'super_admin' || perm === 'manage_admins') return;
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (editing) {
        await onUpdateAdmin(editing, {
          name: name.trim(),
          role,
          permissions,
          active,
          ...(password.trim().length >= 6 ? { password: password.trim() } : {}),
        });
      } else {
        if (password.length < 6) {
          throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
        }
        await onCreateAdmin({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          permissions,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erreur lors de la mise à jour.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="neon-panel flex flex-col gap-4 rounded-xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">
            Administrateurs & Contrôle d’accès
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Seul le Super administrateur peut ajouter des comptes, définir leurs mots de passe et modifier les permissions.
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={openNew}
            className="neon-button-primary inline-flex min-h-[42px] items-center gap-2 self-start rounded-lg px-4 py-2 text-xs font-semibold text-white whitespace-nowrap sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Ajouter un administrateur</span>
          </button>
        )}
      </div>

      {admins.length === 0 ? (
        <div className="neon-panel rounded-xl p-10 text-center text-sm text-[#94A3B8]">
          Aucun administrateur retourné par le serveur.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {admins.map((admin) => (
            <div
              key={admin.email}
              className="neon-panel card-3d-tilt flex flex-col justify-between rounded-xl p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                      <h3 className="truncate font-medium text-white">{admin.name}</h3>
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-[#94A3B8]">
                      {admin.email}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-medium ${
                      admin.active ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {admin.active ? 'Actif' : 'Désactivé'}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#CBD5E1]">
                  <span className="font-medium text-[#A855F7]">
                    {ROLE_LABELS[admin.role]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Dernière connexion : {formatDateTime(admin.lastLoginAt)}
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#94A3B8]">
                  Permissions :{' '}
                  {admin.permissions.length > 0
                    ? admin.permissions.map((p) => PERMISSION_LABELS[p]).join(' · ')
                    : 'Lecture seule'}
                </p>
              </div>

              {isSuperAdmin && (
                <div className="mt-5 flex items-center justify-end gap-2 border-t border-white/10 pt-4">
                  <button
                    type="button"
                    onClick={() => openEdit(admin)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#CBD5E1] hover:border-[#38BDF8] hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Rôle & droits</span>
                  </button>
                  {admin.email.toLowerCase() !== currentAdmin.email.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => onDeleteAdmin(admin)}
                      aria-label={`Supprimer ${admin.email}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8] hover:border-rose-500/60 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="neon-panel rounded-xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-white">
              Activités des administrateurs
            </h3>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Historique vérifié des connexions et modifications
            </p>
          </div>
          <Activity className="h-4 w-4 text-[#A855F7]" />
        </div>

        {activities.length === 0 ? (
          <p className="mt-5 text-sm text-[#94A3B8]">
            Aucune activité enregistrée pour le moment.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#94A3B8]">
                  <th className="py-2.5 font-medium">Administrateur</th>
                  <th className="py-2.5 font-medium">Action</th>
                  <th className="py-2.5 font-medium">Détails</th>
                  <th className="py-2.5 text-right font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {activities.slice(0, 20).map((act) => (
                  <tr key={act.id} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-white">{act.adminName}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {act.adminEmail}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#38BDF8]">
                      {act.action}
                      {act.targetLabel ? ` · ${act.targetLabel}` : ''}
                    </td>
                    <td className="py-2.5 pr-3 text-[#CBD5E1]">
                      {act.details || '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[#94A3B8] tabular-nums">
                      {formatDateTime(act.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && isSuperAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="neon-panel max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="font-display text-xl font-semibold text-white">
                {editing
                  ? `Permissions · ${editing.name}`
                  : 'Ajouter un administrateur'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#94A3B8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs text-[#CBD5E1]">Nom complet</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
              </div>

              {!editing && (
                <div>
                  <label className="block text-xs text-[#CBD5E1]">
                    Adresse e-mail de connexion
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@wyxlxstore.com"
                    className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-[#CBD5E1]">
                  {editing
                    ? 'Nouveau mot de passe (laisser vide pour conserver)'
                    : 'Mot de passe de connexion (6 caractères min.)'}
                </label>
                <input
                  type="password"
                  required={!editing}
                  minLength={password ? 6 : undefined}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editing ? 'Optionnel' : '••••••••'}
                  className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-[#CBD5E1]">Rôle officiel</label>
                <select
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value as AdminRole)}
                  className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#05070E] px-3 text-sm text-white"
                >
                  {(Object.keys(ROLE_LABELS) as AdminRole[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs text-[#CBD5E1]">
                  Permissions granulaires
                </span>
                <div className="mt-2 space-y-2 rounded-lg border border-white/10 bg-[#05070E] p-3">
                  {ALL_PERMISSIONS.map((perm) => {
                    const checked =
                      role === 'super_admin' || permissions.includes(perm);
                    const locked =
                      role === 'super_admin' || perm === 'manage_admins';
                    return (
                      <label
                        key={perm}
                        className="flex cursor-pointer items-center justify-between gap-3 py-1 text-xs text-[#E2E8F0]"
                      >
                        <span>{PERMISSION_LABELS[perm]}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked}
                          onChange={() => togglePermission(perm)}
                          className="h-4 w-4 accent-[#3B82F6]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              {editing &&
                editing.email.toLowerCase() !== currentAdmin.email.toLowerCase() && (
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#05070E] px-3.5 py-2.5 text-xs text-[#E2E8F0]">
                    <span>Compte actif</span>
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                      className="h-4 w-4 accent-[#3B82F6]"
                    />
                  </label>
                )}

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs text-[#CBD5E1]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="neon-button-primary min-h-[40px] rounded-lg px-5 text-xs font-semibold text-white"
                >
                  {busy ? 'Enregistrement...' : 'Valider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
