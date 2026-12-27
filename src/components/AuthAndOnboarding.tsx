import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Camera, CheckCircle2, FileText, LogOut, Shield, Trash2 } from 'lucide-react';
import type { UserProfile } from '../types/zanderhub';
import { readAvatarImageAsDataUrl } from '../utils/cbzParser';
import {
  extractHandleKey,
  RESERVED_OWNER_EMAIL,
  validateOnboardingProfile,
} from '../utils/zanderLogic';
import { checkHandleAvailability } from '../services/zanderFirestore';
import { UserAvatar, VerifiedBadge } from './MangaArtwork';
import { PWAInstallButton } from './PWAInstallButton';

const GENRE_OPTIONS = [
  'Shonen',
  'Seinen',
  'Shojo',
  'Isekai',
  'Fantasía',
  'Ciencia ficción',
  'Slice of Life',
  'Misterio',
];

interface GoogleSignInGateProps {
  loading: boolean;
  error: string | null;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  onToggleConsent: (accepted: boolean) => void;
  onSignIn: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
}

export const GoogleSignInScreen: React.FC<GoogleSignInGateProps> = ({
  loading,
  error,
  termsAccepted,
  privacyAccepted,
  onToggleConsent,
  onSignIn,
  onOpenPrivacyPolicy,
  onOpenTerms,
}) => {
  const [consentError, setConsentError] = useState<string | null>(null);
  const allAccepted = termsAccepted && privacyAccepted;

  useEffect(() => {
    if (allAccepted && consentError) {
      setConsentError(null);
    }
  }, [allAccepted, consentError]);

  const handleContinue = () => {
    if (!allAccepted) {
      setConsentError(
        'Acepta los Términos y Condiciones y la Política de Privacidad para continuar.'
      );
      return;
    }
    setConsentError(null);
    onSignIn();
  };
  return (
    <div className="min-h-screen bg-[#09090F] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#151422] border border-[#27243D] p-7 sm:p-8 shadow-2xl space-y-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/assets/aistudio/file_000000006964820e95f2543aa5f87bb4_0ea7d2d9.png"
            alt="Logo Nuvemi"
            className="w-20 h-20 rounded-2xl object-cover border border-[#A855F7]/40 shadow-lg"
          />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              <span className="text-white">Nuvem</span>
            <span className="text-[#C084FC]">i</span>
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Tu comunidad anime y biblioteca personal de manga.
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#100F1A] border border-white/5 p-4 text-left space-y-2 text-xs text-slate-300">
          <p className="font-semibold text-white">
            Inicia sesión para empezar
          </p>
          <p className="leading-relaxed text-slate-400">
            Al entrar con tu cuenta de Google podrás elegir tu nombre, crear tu{' '}
            <span className="text-[#C084FC] font-medium">@usuario</span> único,
            publicar en la comunidad y guardar tus lecturas en tu cuenta.
          </p>
        </div>

        <div className="rounded-2xl bg-[#100F1A] border border-white/10 p-3.5 text-left space-y-2">
          <div className="flex items-start gap-2.5">
            <input
              id="signin-legal-consent"
              type="checkbox"
              checked={allAccepted}
              onChange={(e) => {
                onToggleConsent(e.target.checked);
                if (e.target.checked) setConsentError(null);
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-500 accent-[#9333EA] shrink-0 cursor-pointer"
            />
            <label
              htmlFor="signin-legal-consent"
              className="text-xs text-slate-300 leading-relaxed cursor-pointer select-none"
            >
              He leído y acepto los{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTerms?.();
                }}
                className="text-[#C084FC] font-semibold hover:underline"
              >
                Términos y Condiciones
              </button>{' '}
              y la{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPrivacyPolicy?.();
                }}
                className="text-[#C084FC] font-semibold hover:underline"
              >
                Política de Privacidad
              </button>{' '}
              (v1.0).
            </label>
          </div>
          {(termsAccepted !== privacyAccepted) && (
            <p className="text-[11px] text-[#C084FC] pl-6">
              {termsAccepted
                ? 'Términos aceptados. Falta aceptar la Política de Privacidad.'
                : 'Política de Privacidad aceptada. Falta aceptar los Términos y Condiciones.'}
            </p>
          )}
        </div>

        {(consentError || error) && (
          <p className="text-xs text-rose-400" role="alert">
            {consentError || error}
          </p>
        )}

        <button
          type="button"
          onClick={handleContinue}
          disabled={loading}
          className="w-full min-h-[48px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-3 transition-colors shadow-lg shadow-[#7C3AED]/20"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1H12v3.73h5.35c-.45 2.4-2.54 3.92-5.35 3.92a5.85 5.85 0 0 1 0-11.7c1.49 0 2.83.55 3.86 1.46l2.74-2.74A9.77 9.77 0 0 0 12 3a9 9 0 1 0 0 18c5.18 0 9.6-3.76 9.6-9 0-.6-.06-1.2-.25-1.9Z"
            />
          </svg>
          <span>{loading ? 'Conectando...' : 'Continuar con Google'}</span>
        </button>

        <PWAInstallButton variant="full" showFallbackGuide />

        {(onOpenTerms || onOpenPrivacyPolicy) && (
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            {onOpenTerms && (
              <button
                type="button"
                onClick={onOpenTerms}
                className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-[#C084FC] inline-flex items-center gap-1.5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#C084FC]" />
                <span>Términos y Condiciones</span>
              </button>
            )}
            {onOpenPrivacyPolicy && (
              <button
                type="button"
                onClick={onOpenPrivacyPolicy}
                className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-[#C084FC] inline-flex items-center gap-1.5 transition-colors"
              >
                <Shield className="w-3.5 h-3.5 text-[#C084FC]" />
                <span>Política de Privacidad</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface ProfileOnboardingModalProps {
  user: User;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  onToggleConsent: (accepted: boolean) => void;
  onComplete: (profile: UserProfile) => Promise<void>;
  onSignOut: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
}

export const ProfileOnboardingScreen: React.FC<ProfileOnboardingModalProps> = ({
  user,
  termsAccepted,
  privacyAccepted,
  onToggleConsent,
  onComplete,
  onSignOut,
  onOpenPrivacyPolicy,
  onOpenTerms,
}) => {
  const [name, setName] = useState(user.displayName?.trim() || '');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [favoriteGenre, setFavoriteGenre] = useState('');
  const [favoriteAnime, setFavoriteAnime] = useState('');
  const [avatarImageUrl, setAvatarImageUrl] = useState<string | undefined>(
    user.photoURL ?? undefined
  );
  const [handleStatus, setHandleStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    reason: string | null;
  }>({ checking: false, available: null, reason: null });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleKey = extractHandleKey(handle);

  useEffect(() => {
    if (!handleKey) {
      setHandleStatus({ checking: false, available: null, reason: null });
      return;
    }

    let cancelled = false;
    setHandleStatus((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkHandleAvailability(
          handleKey,
          user.uid,
          user.email
        );
        if (!cancelled) {
          setHandleStatus({
            checking: false,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setHandleStatus({
            checking: false,
            available: null,
            reason: null,
          });
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [handleKey, user.uid, user.email]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Selecciona una imagen válida (.jpg, .png, .webp).');
      return;
    }
    try {
      const dataUrl = await readAvatarImageAsDataUrl(file, 256);
      setAvatarImageUrl(dataUrl);
      setFormError(null);
    } catch {
      setFormError('No pudimos cargar la foto seleccionada.');
    } finally {
      e.target.value = '';
    }
  };

  const submitOnboarding = async (skipOptionals: boolean) => {
    setFormError(null);
    const validation = validateOnboardingProfile(
      {
        name,
        handle,
        bio: skipOptionals ? '' : bio,
        favoriteAnime: skipOptionals ? '' : favoriteAnime,
        favoriteGenre: skipOptionals ? '' : favoriteGenre,
        avatarImageUrl,
        acceptedTerms: termsAccepted && privacyAccepted,
      },
      {
        uid: user.uid,
        email: user.email ?? '',
      }
    );

    if (validation.error || !validation.profile) {
      setFormError(validation.error || 'Revisa tus datos.');
      return;
    }

    setSubmitting(true);
    try {
      const check = await checkHandleAvailability(
        validation.profile.handle,
        user.uid,
        user.email
      );
      if (!check.available) {
        setFormError(check.reason || 'Este nombre de usuario no está disponible.');
        setSubmitting(false);
        return;
      }
      await onComplete(validation.profile);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar tu perfil. Intenta con otro usuario.'
      );
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitOnboarding(false);
  };

  return (
    <div className="min-h-screen bg-[#09090F] text-slate-100 flex items-center justify-center p-4 py-8">
      <div className="w-full max-w-lg rounded-3xl bg-[#151422] border border-[#27243D] shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/file_000000006964820e95f2543aa5f87bb4_0ea7d2d9.png"
              alt="Logo Nuvemi"
              className="w-9 h-9 rounded-lg object-cover border border-[#A855F7]/40"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base font-bold text-white">Completa tu perfil</h1>
                {user.email?.trim().toLowerCase() === RESERVED_OWNER_EMAIL && (
                  <VerifiedBadge tier="creator" size="sm" />
                )}
              </div>
              <p className="text-xs text-slate-400 truncate max-w-[230px] sm:max-w-xs">
                {user.email}
                {user.email?.trim().toLowerCase() === RESERVED_OWNER_EMAIL
                  ? ' · Creador verificado'
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[38px] px-3 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cambiar cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Avatar preview & upload */}
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#0E0D16] border border-[#2E2A48] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <UserAvatar
                avatarId="zander"
                name={name || 'Nuvemi'}
                avatarImageUrl={avatarImageUrl}
                size="lg"
              />
              <div>
                <p className="text-xs font-semibold text-white">
                  Foto de perfil <span className="text-slate-400 font-normal">(opcional)</span>
                </p>
                <p className="text-[11px] text-slate-400">
                  Puedes usar tu foto de Google, subir otra o quitarla.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2 shrink-0">
              <label
                htmlFor="onboarding-avatar-upload"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-white hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Subir</span>
              </label>
              <input
                id="onboarding-avatar-upload"
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="sr-only"
              />
              {avatarImageUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarImageUrl(undefined)}
                  aria-label="Quitar foto de perfil"
                  className="min-h-[36px] px-2.5 rounded-xl bg-[#151422] text-slate-300 hover:text-rose-400 text-xs inline-flex items-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="onboarding-name-input"
                className="block text-xs font-medium text-slate-200 mb-1"
              >
                Nombre visible <span className="text-[#C084FC]">*</span>
              </label>
              <input
                id="onboarding-name-input"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Tu nombre"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
              />
            </div>

            <div>
              <label
                htmlFor="onboarding-handle-input"
                className="block text-xs font-medium text-slate-200 mb-1"
              >
                Nombre de usuario <span className="text-[#C084FC]">*</span>
              </label>
              <input
                id="onboarding-handle-input"
                type="text"
                required
                value={handle}
                onChange={(e) => {
                  setHandle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="@tuusuario"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
              />
              {handleStatus.checking ? (
                <p className="mt-1 text-[11px] text-slate-400">
                  Verificando disponibilidad...
                </p>
              ) : handleStatus.reason ? (
                <p className="mt-1 text-[11px] text-rose-400" role="status">
                  {handleStatus.reason}
                </p>
              ) : handleStatus.available ? (
                <p
                  className="mt-1 text-[11px] text-emerald-400 inline-flex items-center gap-1"
                  role="status"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>@{handleKey} disponible</span>
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-400">
                  Único en la comunidad · Podrás cambiarlo cada 7 días.
                </p>
              )}
            </div>
          </div>

          <div className="pt-1 border-t border-white/10 space-y-3">
            <p className="text-xs font-semibold text-slate-300">
              Datos opcionales (puedes omitirlos)
            </p>

            <div>
              <label
                htmlFor="onboarding-bio-input"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Biografía <span className="text-slate-500">(opcional)</span>
              </label>
              <textarea
                id="onboarding-bio-input"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Puedes dejarlo vacío y añadirlo después..."
                className="w-full p-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="onboarding-genre-select"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Género preferido <span className="text-slate-500">(opcional)</span>
                </label>
                <select
                  id="onboarding-genre-select"
                  value={favoriteGenre}
                  onChange={(e) => setFavoriteGenre(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7]"
                >
                  <option value="">Omitir</option>
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="onboarding-anime-input"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Anime o manga favorito{' '}
                  <span className="text-slate-500">(opcional)</span>
                </label>
                <input
                  id="onboarding-anime-input"
                  type="text"
                  value={favoriteAnime}
                  onChange={(e) => setFavoriteAnime(e.target.value)}
                  placeholder="Opcional"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3 flex items-start gap-2.5">
            <input
              id="onboarding-legal-consent"
              type="checkbox"
              checked={termsAccepted && privacyAccepted}
              onChange={(e) => {
                onToggleConsent(e.target.checked);
                if (e.target.checked && formError) setFormError(null);
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-500 accent-[#9333EA] shrink-0 cursor-pointer"
            />
            <label
              htmlFor="onboarding-legal-consent"
              className="text-xs text-slate-300 leading-relaxed cursor-pointer select-none"
            >
              Acepto los{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTerms?.();
                }}
                className="text-[#C084FC] font-semibold hover:underline"
              >
                Términos y Condiciones
              </button>{' '}
              y la{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenPrivacyPolicy?.();
                }}
                className="text-[#C084FC] font-semibold hover:underline"
              >
                Política de Privacidad
              </button>{' '}
              de Nuvemi.
            </label>
          </div>

          {formError && (
            <p className="text-xs text-rose-400" role="alert">
              {formError}
            </p>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
            {(onOpenTerms || onOpenPrivacyPolicy) ? (
              <div className="flex flex-wrap items-center gap-1">
                {onOpenTerms && (
                  <button
                    type="button"
                    onClick={onOpenTerms}
                    className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-[#C084FC] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Términos</span>
                  </button>
                )}
                {onOpenPrivacyPolicy && (
                  <button
                    type="button"
                    onClick={onOpenPrivacyPolicy}
                    className="min-h-[40px] px-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-[#C084FC] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Shield className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Privacidad</span>
                  </button>
                )}
              </div>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitOnboarding(true)}
                className="min-h-[44px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-slate-200 transition-colors"
              >
                Omitir opcionales y entrar
              </button>
              <button
                type="submit"
                disabled={submitting || handleStatus.available === false}
                className="min-h-[44px] px-6 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-60 text-white font-bold text-sm transition-colors"
              >
                {submitting ? 'Guardando...' : 'Entrar a Nuvemi'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
