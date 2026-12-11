import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock } from 'lucide-react';
import type { AdminUser } from '../types';
import { adminApi, type AuthStatusResponse } from '../api';
import { ParticleCanvas } from './ParticleCanvas';

interface LoginScreenProps {
  initialError?: string | null;
  onAuthenticated: (admin: AdminUser) => void;
}

export function LoginScreen({
  initialError,
  onAuthenticated,
}: LoginScreenProps) {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [email, setEmail] = useState('wyxlxstore@gmail.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  useEffect(() => {
    let mounted = true;
    adminApi
      .getAuthStatus()
      .then((res) => {
        if (!mounted) return;
        setStatus(res);
        if (res.primaryEmail) {
          setEmail(res.primaryEmail);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Impossible de contacter le serveur d’authentification.'
        );
      })
      .finally(() => {
        if (mounted) setCheckingStatus(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const isFirstRunSetup = status !== null && !status.configured;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isFirstRunSetup) {
      if (password.length < 6) {
        setError('Le mot de passe doit contenir au moins 6 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    }

    setLoading(true);
    try {
      const admin = isFirstRunSetup
        ? await adminApi.claimInitialAdmin(email, password)
        : await adminApi.signInWithEmailPassword(email, password);
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(admin);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Adresse e-mail ou mot de passe incorrect.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#030307] px-4 py-12">
      <ParticleCanvas />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-44 left-1/5 h-[420px] w-[420px] rounded-full bg-[#2563EB]/25 blur-[140px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-44 right-1/5 h-[420px] w-[420px] rounded-full bg-[#7C3AED]/25 blur-[140px]"
      />

      <div className="page-transition relative z-10 w-full max-w-md">
        <a
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-[#38BDF8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Retour à la boutique WYX LX STORE</span>
        </a>

        <div className="neon-panel card-3d-tilt rounded-xl p-8">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-display text-xl font-bold tracking-[0.16em] text-white">
                WYX LX ADMIN
              </span>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Centre de contrôle WYX LX STORE
              </p>
            </div>
            <span className="holo-orb inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#38BDF8]/40 text-[#38BDF8]">
              {isFirstRunSetup ? (
                <KeyRound className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </span>
          </div>

          <h1 className="mt-6 font-display text-2xl font-semibold text-white">
            {checkingStatus
              ? 'Initialisation...'
              : isFirstRunSetup
                ? 'Activer votre mot de passe'
                : 'Connexion Administrateur'}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">
            {checkingStatus
              ? 'Vérification de la configuration d’accès serveur...'
              : isFirstRunSetup
                ? 'Définissez le mot de passe de votre compte administrateur principal directement sur le serveur (sans e-mail de confirmation Supabase).'
                : 'Connexion directe par adresse e-mail et mot de passe, vérifiée côté serveur.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200"
            >
              {error}
            </div>
          )}

          {checkingStatus ? (
            <div className="flex items-center justify-center py-10 text-xs text-[#94A3B8]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#38BDF8]" />
              <span>Chargement...</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  Adresse e-mail
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  readOnly={isFirstRunSetup}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="wyxlxstore@gmail.com"
                  className="mt-1.5 h-11 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#38BDF8] focus:outline-none read-only:opacity-85"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-[#CBD5E1]"
                >
                  {isFirstRunSetup ? 'Choisir votre mot de passe' : 'Mot de passe'}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isFirstRunSetup ? 6 : undefined}
                    autoComplete={
                      isFirstRunSetup ? 'new-password' : 'current-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      isFirstRunSetup ? '6 caractères minimum' : '••••••••••••'
                    }
                    className="h-11 w-full rounded-lg border border-white/15 bg-[#05070E]/90 pl-3.5 pr-11 text-sm text-white placeholder:text-[#64748B] focus:border-[#8B5CF6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={
                      showPassword
                        ? 'Masquer le mot de passe'
                        : 'Afficher le mot de passe'
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#94A3B8] hover:text-white"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {isFirstRunSetup && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-xs font-medium text-[#CBD5E1]"
                  >
                    Confirmer le mot de passe
                  </label>
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Retapez votre mot de passe"
                    className="mt-1.5 h-11 w-full rounded-lg border border-white/15 bg-[#05070E]/90 px-3.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#8B5CF6] focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="neon-button-primary mt-2 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold tracking-wider text-white disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {loading
                    ? 'Vérification...'
                    : isFirstRunSetup
                      ? 'ACTIVER ET SE CONNECTER'
                      : 'SE CONNECTER'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
