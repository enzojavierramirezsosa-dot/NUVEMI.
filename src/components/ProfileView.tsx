import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  FileEdit,
  FileText,
  Heart,
  LogOut,
  MessageSquare,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CommunityPost,
  MangaSeries,
  UserPreferences,
  UserProfile,
  VerificationRecord,
  VerificationTier,
} from '../types/zanderhub';
import { resizeImageForUpload } from '../utils/cbzParser';
import { PWAInstallButton } from './PWAInstallButton';
import {
  canEmailClaimHandle,
  collectTakenHandles,
  evaluateVerificationEligibility,
  formatCompactCount,
  formatHandleInput,
  getEffectiveVerificationTier,
  getHandleCooldownStatus,
  getPostDeletionPreview,
  isCreatorAccount,
  normalizeAndValidateProfileUpdate,
} from '../utils/zanderLogic';
import {
  checkHandleAvailability,
  grantVerificationByCreatorRemote,
  listCreatorGrantedVerifications,
  lookupUserByHandleForCreator,
  uploadAvatarToStorage,
} from '../services/zanderFirestore';
import { UserAvatar, VerifiedBadge } from './MangaArtwork';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  filterSavedPostsInCollection,
  getCollectionsForPost,
  getEffectiveSavedCollections,
  getTotalReactionsCount,
  normalizeReactionCounts,
} from '../utils/sisLogic';

interface ProfileViewProps {
  profile: UserProfile;
  preferences: UserPreferences;
  posts: CommunityPost[];
  library: MangaSeries[];
  onUpdateProfile: (next: UserProfile) => Promise<string | null> | string | null | void;
  onDeletePost?: (postId: string) => Promise<string | null> | string | null | void;
  onEditPost?: (post: CommunityPost) => void;
  onPinPostToProfile?: (postId: string) => void;
  draftsCount?: number;
  onOpenDrafts?: () => void;
  onClaimVerification?: () => Promise<string | null>;
  onCreatorVerificationUpdated?: (record: VerificationRecord) => void;
  onRestoreMutedAndHidden: () => void;
  onSelectPostTab: () => void;
  onManageCollections?: (post: CommunityPost) => void;
  onOpenPostInFeed?: (postId: string) => void;
  onSignOut?: () => void;
  onOpenPrivacyPolicy?: () => void;
  onOpenTerms?: () => void;
  termsAccepted?: boolean;
  onAcceptTerms?: () => void;
  onOpenMyReports?: () => void;
  myReportsBadge?: number;
}

type ProfileSubTab = 'mine' | 'saved' | 'liked';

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

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  preferences,
  posts,
  library,
  onUpdateProfile,
  onDeletePost,
  onEditPost,
  onPinPostToProfile,
  draftsCount = 0,
  onOpenDrafts,
  onClaimVerification,
  onCreatorVerificationUpdated,
  onRestoreMutedAndHidden,
  onSelectPostTab,
  onManageCollections,
  onOpenPostInFeed,
  onSignOut,
  onOpenPrivacyPolicy,
  onOpenTerms,
  termsAccepted = true,
  onAcceptTerms,
  onOpenMyReports,
  myReportsBadge = 0,
}) => {
  const [subTab, setSubTab] = useState<ProfileSubTab>('mine');
  const [activeCollectionId, setActiveCollectionId] = useState<string>('all');
  const [savedSearchQuery, setSavedSearchQuery] = useState('');
  const [editing, setEditing] = useState(false);

  const [nameDraft, setNameDraft] = useState(profile.name);
  const [handleDraft, setHandleDraft] = useState(profile.handle);
  const [bioDraft, setBioDraft] = useState(profile.bio);
  const [avatarImageDraft, setAvatarImageDraft] = useState<string | undefined>(
    profile.avatarImageUrl
  );
  const [favoriteAnimeDraft, setFavoriteAnimeDraft] = useState(
    profile.favoriteAnime ?? ''
  );
  const [favoriteGenreDraft, setFavoriteGenreDraft] = useState(
    profile.favoriteGenre ?? ''
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [claimingVerification, setClaimingVerification] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const isCreator = isCreatorAccount(profile.email);
  const [lookupHandleInput, setLookupHandleInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundRecord, setFoundRecord] = useState<VerificationRecord | null>(null);
  const [selectedGrantTier, setSelectedGrantTier] = useState<
    'emerald' | 'ruby' | 'diamond' | 'none'
  >('emerald');
  const [grantBadgeLabel, setGrantBadgeLabel] = useState('');
  const [grantSaving, setGrantSaving] = useState(false);
  const [grantFeedback, setGrantFeedback] = useState<string | null>(null);
  const [grantedList, setGrantedList] = useState<VerificationRecord[]>([]);
  const [remoteHandleStatus, setRemoteHandleStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    reason: string | null;
  }>({ checking: false, available: null, reason: null });
  const [pendingDeletePost, setPendingDeletePost] = useState<CommunityPost | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const takenHandles = useMemo(
    () => collectTakenHandles(posts, preferences, profile.handle),
    [posts, preferences, profile.handle]
  );

  const handleCooldown = useMemo(
    () => getHandleCooldownStatus(profile),
    [profile]
  );

  const formattedHandleDraft = formatHandleInput(handleDraft);
  const isHandleChanged =
    formattedHandleDraft !== '' &&
    formattedHandleDraft !== profile.handle.toLowerCase();
  const exclusivityCheck = useMemo(
    () =>
      isHandleChanged
        ? canEmailClaimHandle(formattedHandleDraft, profile.email)
        : { allowed: true, reason: null },
    [isHandleChanged, formattedHandleDraft, profile.email]
  );
  const isHandleTaken =
    isHandleChanged &&
    (takenHandles.includes(formattedHandleDraft) ||
      remoteHandleStatus.available === false);
  const isHandleSyntaxValid =
    formattedHandleDraft.length >= 3 &&
    /^@[a-z0-9_.-]+$/.test(formattedHandleDraft);

  useEffect(() => {
    if (!editing || !isHandleChanged || !handleCooldown.canChange || !isHandleSyntaxValid) {
      setRemoteHandleStatus({ checking: false, available: null, reason: null });
      return;
    }
    if (!exclusivityCheck.allowed) {
      setRemoteHandleStatus({
        checking: false,
        available: false,
        reason: exclusivityCheck.reason,
      });
      return;
    }

    let cancelled = false;
    setRemoteHandleStatus({ checking: true, available: null, reason: null });
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkHandleAvailability(
          formattedHandleDraft,
          profile.uid,
          profile.email
        );
        if (!cancelled) {
          setRemoteHandleStatus({
            checking: false,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setRemoteHandleStatus({ checking: false, available: null, reason: null });
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    editing,
    isHandleChanged,
    handleCooldown.canChange,
    isHandleSyntaxValid,
    exclusivityCheck.allowed,
    exclusivityCheck.reason,
    formattedHandleDraft,
    profile.uid,
    profile.email,
  ]);

  const openEditor = () => {
    setNameDraft(profile.name);
    setHandleDraft(profile.handle);
    setBioDraft(profile.bio);
    setAvatarImageDraft(profile.avatarImageUrl);
    setFavoriteAnimeDraft(profile.favoriteAnime ?? '');
    setFavoriteGenreDraft(profile.favoriteGenre ?? '');
    setFormError(null);
    setEditing(true);
  };

  const myPosts = posts
    .filter((p) =>
      p.authorId && profile.uid
        ? p.authorId === profile.uid
        : p.handle.toLowerCase() === profile.handle.toLowerCase()
    )
    .sort((a, b) => {
      if (profile.pinnedPostId === a.id) return -1;
      if (profile.pinnedPostId === b.id) return 1;
      return b.createdAtMs - a.createdAtMs;
    });
  const effectiveVerificationTier = getEffectiveVerificationTier(profile);
  const verificationStatus = useMemo(
    () => evaluateVerificationEligibility(profile, myPosts, library),
    [profile, myPosts, library]
  );

  useEffect(() => {
    if (!isCreator) return;
    let cancelled = false;
    void listCreatorGrantedVerifications().then((items) => {
      if (!cancelled) {
        setGrantedList(items);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isCreator]);

  const handleClaimVerificationClick = async () => {
    if (!onClaimVerification) return;
    setClaimingVerification(true);
    setVerificationError(null);
    try {
      const err = await onClaimVerification();
      if (err) setVerificationError(err);
    } finally {
      setClaimingVerification(false);
    }
  };

  const handleCreatorLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCreator) return;
    const trimmed = lookupHandleInput.trim();
    if (!trimmed) {
      setLookupError('Escribe un @usuario para buscar.');
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    setGrantFeedback(null);
    try {
      const rec = await lookupUserByHandleForCreator(trimmed);
      if (!rec) {
        setFoundRecord(null);
        setLookupError('No encontramos ninguna cuenta registrada con ese @usuario.');
        return;
      }
      setFoundRecord(rec);
      const nextPreset: 'emerald' | 'ruby' | 'diamond' | 'none' =
        rec.verifiedTier === 'emerald' ||
        rec.verifiedTier === 'ruby' ||
        rec.verifiedTier === 'diamond' ||
        rec.verifiedTier === 'none'
          ? rec.verifiedTier
          : 'emerald';
      setSelectedGrantTier(nextPreset === 'none' ? 'emerald' : nextPreset);
      setGrantBadgeLabel(rec.badgeLabel ?? '');
    } catch {
      setLookupError('No pudimos consultar ese usuario en este momento.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCreatorGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCreator || !foundRecord || !profile.uid) return;
    setGrantSaving(true);
    setLookupError(null);
    setGrantFeedback(null);
    try {
      const saved = await grantVerificationByCreatorRemote({
        targetUid: foundRecord.uid,
        targetHandle: foundRecord.handle,
        nextTier: selectedGrantTier,
        badgeLabel: grantBadgeLabel,
        grantorUid: profile.uid,
      });
      setFoundRecord(saved);
      onCreatorVerificationUpdated?.(saved);
      setGrantedList((prev) => {
        const filtered = prev.filter((item) => item.uid !== saved.uid);
        return saved.verifiedTier === 'none' ? filtered : [saved, ...filtered];
      });
      setGrantFeedback(
        saved.verifiedTier === 'none'
          ? `Se retiró la insignia a ${saved.handle}.`
          : `Insignia actualizada correctamente para ${saved.handle}.`
      );
    } catch {
      setLookupError('No pudimos guardar la verificación para este usuario.');
    } finally {
      setGrantSaving(false);
    }
  };
  const savedCollections = useMemo(
    () => getEffectiveSavedCollections(preferences),
    [preferences]
  );
  const savedPosts = posts.filter((p) => p.bookmarkedByMe);
  const filteredSavedPosts = useMemo(
    () =>
      filterSavedPostsInCollection(
        posts,
        preferences,
        activeCollectionId,
        savedSearchQuery
      ),
    [posts, preferences, activeCollectionId, savedSearchQuery]
  );
  const likedPosts = posts.filter(
    (p) => p.myReaction != null || p.likedByMe || p.reactedByMe
  );

  const visiblePosts =
    subTab === 'mine'
      ? myPosts
      : subTab === 'saved'
      ? filteredSavedPosts
      : likedPosts;

  const totalPagesRead = library.reduce((sum, item) => sum + item.currentPage, 0);
  const mutedOrHiddenCount =
    preferences.mutedHandles.length + preferences.hiddenPostIds.length;

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Selecciona un archivo de imagen válido (.jpg, .png, .webp).');
      return;
    }

    setUploadingPhoto(true);
    setFormError(null);
    try {
      const { blob, dataUrl } = await resizeImageForUpload(file, 256);
      const uploadedUrl = profile.uid
        ? await uploadAvatarToStorage(profile.uid, blob)
        : dataUrl;
      setAvatarImageDraft(uploadedUrl);
      if (!editing) {
        const err = await onUpdateProfile({ ...profile, avatarImageUrl: uploadedUrl });
        if (err) setFormError(err);
      }
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'No pudimos cargar la foto de perfil seleccionada.'
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = normalizeAndValidateProfileUpdate(
      profile,
      {
        name: nameDraft,
        handle: handleDraft,
        bio: bioDraft,
        avatarImageUrl: avatarImageDraft,
        favoriteAnime: favoriteAnimeDraft,
        favoriteGenre: favoriteGenreDraft,
      },
      { takenHandles, userEmail: profile.email }
    );

    if (result.error) {
      setFormError(result.error);
      return;
    }

    if (isHandleChanged && remoteHandleStatus.available === false) {
      setFormError(
        remoteHandleStatus.reason || 'Este nombre de usuario no está disponible.'
      );
      return;
    }

    setSaving(true);
    try {
      const remoteErr = await onUpdateProfile(result.profile);
      if (remoteErr) {
        setFormError(remoteErr);
        return;
      }
      setFormError(null);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Profile Header Card */}
      <section className="rounded-2xl bg-[#151422] border border-[#27243D] p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <UserAvatar
                avatarId={profile.avatarId}
                name={editing ? nameDraft || profile.name : profile.name}
                avatarImageUrl={editing ? avatarImageDraft : profile.avatarImageUrl}
                size="lg"
              />
              <label
                htmlFor="quick-avatar-upload"
                title="Cambiar foto de perfil"
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#7C3AED] hover:bg-[#8B5CF6] text-white border-2 border-[#151422] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span className="sr-only">Cambiar foto de perfil</span>
              </label>
              <input
                id="quick-avatar-upload"
                type="file"
                accept="image/*"
                onChange={handleAvatarFileChange}
                className="sr-only"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-xl font-bold text-white truncate">
                  {profile.name}
                </h2>
                <VerifiedBadge
                  tier={effectiveVerificationTier}
                  badgeLabel={profile.verificationNote}
                  size="md"
                />
              </div>
              <p className="text-sm text-[#C084FC] font-medium truncate">
                {profile.handle}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">{profile.joinedLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {draftsCount > 0 && onOpenDrafts && (
              <button
                type="button"
                onClick={onOpenDrafts}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-[#C084FC] inline-flex items-center gap-1.5 transition-colors tabular-nums"
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>Borradores ({draftsCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (editing ? setEditing(false) : openEditor())}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#C084FC]" />
              {editing ? 'Cancelar' : 'Editar perfil'}
            </button>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Cerrar sesión"
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#100F1A] hover:bg-rose-500/15 border border-[#2E2A48] hover:border-rose-500/40 text-xs font-semibold text-slate-300 hover:text-rose-300 inline-flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </button>
            )}
          </div>
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="space-y-4 pt-3 border-t border-white/10">
            {/* Avatar Photo Upload */}
            <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <p className="text-xs font-semibold text-white">Foto de perfil</p>
                <p className="text-[11px] text-slate-400">
                  Sube una imagen desde tu dispositivo.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="profile-avatar-upload"
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? 'Subiendo...' : 'Subir foto'}</span>
                </label>
                <input
                  id="profile-avatar-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  className="sr-only"
                />
                {avatarImageDraft && (
                  <button
                    type="button"
                    onClick={() => setAvatarImageDraft(undefined)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1F1D33] hover:bg-rose-500/20 text-slate-200 hover:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Quitar foto
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="profile-name-input"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Nombre visible
                </label>
                <input
                  id="profile-name-input"
                  type="text"
                  value={nameDraft}
                  onChange={(e) => {
                    setNameDraft(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-handle-input"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Nombre de usuario
                </label>
                <input
                  id="profile-handle-input"
                  type="text"
                  value={handleDraft}
                  disabled={!handleCooldown.canChange}
                  onChange={(e) => {
                    setHandleDraft(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="@usuario"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:border-[#A855F7]"
                />
                {!handleCooldown.canChange ? (
                  <p className="mt-1 text-[11px] text-amber-300 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>
                      Podrás cambiar tu usuario nuevamente en{' '}
                      {handleCooldown.remainingDays}{' '}
                      {handleCooldown.remainingDays === 1 ? 'día' : 'días'} (límite de
                      7 días).
                    </span>
                  </p>
                ) : !exclusivityCheck.allowed ? (
                  <p className="mt-1 text-[11px] text-rose-400" role="status">
                    {exclusivityCheck.reason}
                  </p>
                ) : remoteHandleStatus.checking ? (
                  <p className="mt-1 text-[11px] text-slate-400" role="status">
                    Verificando disponibilidad...
                  </p>
                ) : isHandleTaken ? (
                  <p className="mt-1 text-[11px] text-rose-400" role="status">
                    {remoteHandleStatus.reason ||
                      'Este nombre de usuario ya está en uso.'}
                  </p>
                ) : isHandleChanged && isHandleSyntaxValid ? (
                  <p className="mt-1 text-[11px] text-emerald-400" role="status">
                    Nombre de usuario disponible (luego deberás esperar 7 días para
                    volver a cambiarlo).
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Único en la comunidad · Solo se puede cambiar cada 7 días.
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="profile-bio-input"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Biografía
                </label>
                <textarea
                  id="profile-bio-input"
                  rows={2}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  placeholder="Cuéntale a la comunidad qué estás leyendo o viendo..."
                  className="w-full p-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7] resize-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-favorite-genre-select"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Género preferido
                </label>
                <select
                  id="profile-favorite-genre-select"
                  value={favoriteGenreDraft}
                  onChange={(e) => setFavoriteGenreDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white focus:outline-none focus:border-[#A855F7]"
                >
                  <option value="">Sin especificar</option>
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="profile-favorite-anime-input"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Anime o manga favorito
                </label>
                <input
                  id="profile-favorite-anime-input"
                  type="text"
                  value={favoriteAnimeDraft}
                  onChange={(e) => setFavoriteAnimeDraft(e.target.value)}
                  placeholder="Ej. One Piece, Berserk"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                />
              </div>
            </div>

            {formError && (
              <p className="text-xs text-rose-400" role="alert">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/5"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-60 text-white text-xs font-bold"
              >
                {saving ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        ) : (
          (profile.bio || profile.favoriteAnime || profile.favoriteGenre) && (
            <div className="space-y-2.5">
              {profile.bio && (
                <p className="text-sm text-slate-200 leading-relaxed">{profile.bio}</p>
              )}

              {(profile.favoriteAnime || profile.favoriteGenre) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 pt-0.5">
                  {profile.favoriteAnime && (
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#C084FC]" />
                      <span>Favorito: {profile.favoriteAnime}</span>
                    </span>
                  )}
                  {profile.favoriteGenre && (
                    <span className="inline-flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#C084FC]" />
                      <span>Género: {profile.favoriteGenre}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          )
        )}

        {/* Personalization & Followed Summary */}
        <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-white/10 text-xs text-slate-300">
          <span>
            Gustos activos:{' '}
            <span className="text-[#C084FC] font-medium">
              {preferences.interests.join(', ') || 'Ninguno'}
            </span>
          </span>
          {mutedOrHiddenCount > 0 && (
            <button
              type="button"
              onClick={onRestoreMutedAndHidden}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-[#C084FC]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar ocultos ({mutedOrHiddenCount})
            </button>
          )}
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/10 text-center">
          <div className="rounded-xl bg-[#100F1A] py-2.5 px-2">
            <span className="block text-lg font-bold font-mono tabular-nums text-white">
              {myPosts.length}
            </span>
            <span className="text-xs text-slate-400">Publicaciones</span>
          </div>
          <div className="rounded-xl bg-[#100F1A] py-2.5 px-2">
            <span className="block text-lg font-bold font-mono tabular-nums text-[#C084FC]">
              {totalPagesRead}
            </span>
            <span className="text-xs text-slate-400">Páginas leídas</span>
          </div>
          <div className="rounded-xl bg-[#100F1A] py-2.5 px-2">
            <span className="block text-lg font-bold font-mono tabular-nums text-white">
              {preferences.followedHandles.length}
            </span>
            <span className="text-xs text-slate-400">Siguiendo</span>
          </div>
        </div>
      </section>

      {/* Verification Status & Requirements Card (for community / granted accounts) */}
      {effectiveVerificationTier !== 'creator' && (
        <section
          aria-label="Estado de verificación"
          className="rounded-2xl bg-[#151422] border border-[#27243D] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              {effectiveVerificationTier !== 'none' ? (
                <VerifiedBadge
                  tier={effectiveVerificationTier}
                  badgeLabel={profile.verificationNote}
                  size="md"
                />
              ) : (
                <ShieldCheck className="w-5 h-5 text-[#38BDF8]" />
              )}
              <div>
                <h3 className="text-sm font-bold text-white">
                  {effectiveVerificationTier === 'emerald'
                    ? 'Empresa o Negocio Verificado (Esmeralda)'
                    : effectiveVerificationTier === 'ruby'
                    ? 'Creador de Manga o Novelas (Rubí)'
                    : effectiveVerificationTier === 'diamond' ||
                      effectiveVerificationTier === 'verified'
                    ? 'Cuenta Verificada (Diamante)'
                    : 'Verificación de cuenta (Diamante)'}
                </h3>
                <p className="text-xs text-slate-400">
                  {effectiveVerificationTier === 'emerald'
                    ? 'Insignia esmeralda otorgada personalmente por el creador para empresas o negocios.'
                    : effectiveVerificationTier === 'ruby'
                    ? 'Insignia rubí exclusiva otorgada personalmente a creadores de manga o novelas.'
                    : effectiveVerificationTier === 'diamond' ||
                      effectiveVerificationTier === 'verified'
                    ? 'Tu insignia diamante aparece junto a tu nombre en publicaciones y respuestas.'
                    : 'Requiere trayectoria constante en la comunidad para obtener la insignia diamante.'}
                </p>
              </div>
            </div>

            {effectiveVerificationTier === 'none' && onClaimVerification && (
              <button
                type="button"
                disabled={!verificationStatus.eligible || claimingVerification}
                onClick={handleClaimVerificationClick}
                className="min-h-[40px] px-4 rounded-xl bg-[#38BDF8] hover:bg-[#60CCF9] disabled:bg-[#1F1D33] disabled:text-slate-400 text-[#0B172A] text-xs font-bold transition-colors shrink-0"
              >
                {claimingVerification
                  ? 'Verificando...'
                  : verificationStatus.eligible
                  ? 'Activar insignia Diamante'
                  : 'Requisitos pendientes'}
              </button>
            )}
          </div>

          {effectiveVerificationTier === 'none' && (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {verificationStatus.requirements.map((req) => (
                <li
                  key={req.id}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    req.met
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : 'bg-[#100F1A] border-white/5 text-slate-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    {req.met ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate">{req.label}</span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums shrink-0 text-slate-400">
                    {req.progressLabel}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {verificationError && (
            <p className="text-xs text-rose-400" role="alert">
              {verificationError}
            </p>
          )}
        </section>
      )}

      {/* Creator-only Personal Verification Assignment Panel */}
      {isCreator && (
        <section
          aria-label="Panel personal de verificaciones del creador"
          className="rounded-2xl bg-[#151422] border border-[#A855F7]/40 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <VerifiedBadge tier="creator" size="md" />
              <div>
                <h3 className="text-sm font-bold text-white">
                  Panel personal de verificaciones
                </h3>
                <p className="text-xs text-slate-400">
                  Otorga personalmente insignias Esmeralda (empresas/negocios), Rubí (creadores de manga o novelas) o Diamante buscando por @usuario.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleCreatorLookup} className="flex gap-2">
            <label htmlFor="creator-lookup-handle" className="sr-only">
              Buscar usuario por @usuario
            </label>
            <input
              id="creator-lookup-handle"
              type="text"
              value={lookupHandleInput}
              onChange={(e) => {
                setLookupHandleInput(e.target.value);
                if (lookupError) setLookupError(null);
              }}
              placeholder="Ej. @editorial_kuro o @mangaka"
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="min-h-[42px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              {lookupLoading ? 'Buscando...' : 'Buscar'}
            </button>
          </form>

          {foundRecord && (
            <form
              onSubmit={handleCreatorGrantSubmit}
              className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">
                    {foundRecord.handle}
                  </span>
                  <VerifiedBadge
                    tier={foundRecord.verifiedTier}
                    badgeLabel={foundRecord.badgeLabel}
                    size="sm"
                  />
                </div>
                <span className="text-[11px] text-slate-400">
                  Estado actual:{' '}
                  {foundRecord.verifiedTier === 'none'
                    ? 'Sin insignia'
                    : foundRecord.verifiedTier === 'emerald'
                    ? 'Esmeralda'
                    : foundRecord.verifiedTier === 'ruby'
                    ? 'Rubí'
                    : foundRecord.verifiedTier === 'diamond'
                    ? 'Diamante'
                    : 'Oro'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'emerald', label: 'Esmeralda', sub: 'Empresa / Negocio' },
                    { id: 'ruby', label: 'Rubí', sub: 'Manga / Novelas' },
                    { id: 'diamond', label: 'Diamante', sub: 'Comunidad' },
                    { id: 'none', label: 'Quitar', sub: 'Sin insignia' },
                  ] as const
                ).map((option) => {
                  const selected = selectedGrantTier === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSelectedGrantTier(option.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-[#A855F7] bg-[#A855F7]/15 text-white'
                          : 'border-white/10 bg-[#151422] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        {option.id !== 'none' && (
                          <VerifiedBadge tier={option.id as VerificationTier} size="sm" />
                        )}
                        <span>{option.label}</span>
                      </div>
                      <span className="block text-[10px] text-slate-400 mt-0.5">
                        {option.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="grant-badge-label"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Nota o categoría (opcional)
                </label>
                <input
                  id="grant-badge-label"
                  type="text"
                  maxLength={80}
                  value={grantBadgeLabel}
                  onChange={(e) => setGrantBadgeLabel(e.target.value)}
                  placeholder="Ej. Editorial oficial, Mangaka de fantasía..."
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#151422] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={grantSaving}
                  className="min-h-[40px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-60 text-white text-xs font-bold"
                >
                  {grantSaving ? 'Guardando...' : 'Aplicar verificación'}
                </button>
              </div>
            </form>
          )}

          {lookupError && (
            <p className="text-xs text-rose-400" role="alert">
              {lookupError}
            </p>
          )}
          {grantFeedback && (
            <p className="text-xs text-emerald-400" role="status">
              {grantFeedback}
            </p>
          )}

          {grantedList.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Cuentas verificadas registradas ({grantedList.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {grantedList.map((item) => (
                  <button
                    key={item.uid}
                    type="button"
                    onClick={() => {
                      setLookupHandleInput(item.handle);
                      setFoundRecord(item);
                      setGrantBadgeLabel(item.badgeLabel ?? '');
                      if (
                        item.verifiedTier === 'emerald' ||
                        item.verifiedTier === 'ruby' ||
                        item.verifiedTier === 'diamond'
                      ) {
                        setSelectedGrantTier(item.verifiedTier);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E0D16] border border-white/10 hover:border-[#A855F7]/50 px-3 py-1.5 text-xs text-slate-200 transition-colors"
                  >
                    <span>{item.handle}</span>
                    <VerifiedBadge
                      tier={item.verifiedTier}
                      badgeLabel={item.badgeLabel}
                      size="sm"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Profile Sub-tabs */}
      <div
        className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#151422] border border-[#27243D]"
        role="tablist"
        aria-label="Secciones de perfil"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'mine'}
          onClick={() => setSubTab('mine')}
          className={`min-h-[42px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            subTab === 'mine'
              ? 'bg-[#7C3AED] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          Mis Posts ({myPosts.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'saved'}
          onClick={() => setSubTab('saved')}
          className={`min-h-[42px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            subTab === 'saved'
              ? 'bg-[#7C3AED] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          Guardados ({savedPosts.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'liked'}
          onClick={() => setSubTab('liked')}
          className={`min-h-[42px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
            subTab === 'liked'
              ? 'bg-[#7C3AED] text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Heart className="w-3.5 h-3.5" />
          Me Gusta ({likedPosts.length})
        </button>
      </div>

      {/* Saved Collections Filter Bar + Search */}
      {subTab === 'saved' && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="saved-posts-search" className="sr-only">
              Buscar en publicaciones guardadas
            </label>
            <input
              id="saved-posts-search"
              type="search"
              value={savedSearchQuery}
              onChange={(e) => setSavedSearchQuery(e.target.value)}
              placeholder="Buscar en guardados por autor, tema o #hashtag..."
              className="w-full min-h-[42px] pl-10 pr-10 rounded-xl bg-[#151422] border border-[#27243D] text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7]"
            />
            {savedSearchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSavedSearchQuery('')}
                aria-label="Limpiar búsqueda de guardados"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveCollectionId('all')}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                activeCollectionId === 'all'
                  ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                  : 'bg-[#151422] border-[#27243D] text-slate-300 hover:text-white'
              }`}
            >
              Todas ({savedPosts.length})
            </button>
            {savedCollections.map((col) => {
              const count = savedPosts.filter((p) =>
                getCollectionsForPost(preferences, p.id).includes(col.id)
              ).length;
              const active = activeCollectionId === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setActiveCollectionId(col.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                      : 'bg-[#151422] border-[#27243D] text-slate-300 hover:text-white'
                  }`}
                >
                  {col.name} ({count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filtered Posts List */}
      {visiblePosts.length === 0 ? (
        <div className="rounded-2xl bg-[#151422] border border-[#27243D] p-8 text-center space-y-3">
          <p className="text-sm text-slate-300">
            {subTab === 'saved' && savedSearchQuery.trim()
              ? `No hay publicaciones guardadas que coincidan con “${savedSearchQuery.trim()}”.`
              : subTab === 'saved' && activeCollectionId !== 'all'
              ? 'No hay publicaciones guardadas en esta colección todavía.'
              : 'No hay publicaciones en esta pestaña todavía.'}
          </p>
          {subTab === 'saved' && (savedSearchQuery.trim() || activeCollectionId !== 'all') ? (
            <button
              type="button"
              onClick={() => {
                setSavedSearchQuery('');
                setActiveCollectionId('all');
              }}
              className="min-h-[42px] px-5 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-white text-xs font-bold"
            >
              Limpiar filtro de guardados
            </button>
          ) : (
            <button
              type="button"
              onClick={onSelectPostTab}
              className="min-h-[42px] px-5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold"
            >
              Ir a Comunidad
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePosts.map((post) => {
            const isOwnPost =
              post.authorId && profile.uid
                ? post.authorId === profile.uid
                : post.handle.toLowerCase() === profile.handle.toLowerCase();
            const postColIds = getCollectionsForPost(preferences, post.id);
            const postColNames = savedCollections
              .filter((c) => postColIds.includes(c.id))
              .map((c) => c.name);
            const totalReactions = getTotalReactionsCount(
              normalizeReactionCounts(
                post.reactionCounts,
                post.likes,
                post.reactionsCount
              )
            );
            const isPinnedOnProfile =
              isOwnPost && subTab === 'mine' && profile.pinnedPostId === post.id;
            return (
              <article
                key={post.id}
                className={`rounded-2xl bg-[#151422] border p-4 space-y-2.5 ${
                  isPinnedOnProfile ? 'border-[#A855F7]/60' : 'border-[#27243D]'
                }`}
              >
                {isPinnedOnProfile && (
                  <p className="text-[11px] font-bold text-[#C084FC] inline-flex items-center gap-1">
                    <Pin className="w-3 h-3" />
                    <span>Publicación fijada</span>
                  </p>
                )}
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white truncate">
                      <span className="truncate">{post.author}</span>
                      <VerifiedBadge tier={post.authorVerifiedTier} size="sm" />
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">{post.timeAgo}</span>
                    {post.editedAtMs && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Editado</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {subTab === 'saved' && onManageCollections && (
                      <button
                        type="button"
                        onClick={() => onManageCollections(post)}
                        className="min-h-[34px] px-2.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-[#A855F7]/60 text-[11px] font-semibold text-[#C084FC]"
                      >
                        Colecciones
                      </button>
                    )}
                    {isOwnPost && onPinPostToProfile && subTab === 'mine' && (
                      <button
                        type="button"
                        onClick={() => onPinPostToProfile(post.id)}
                        title={
                          isPinnedOnProfile
                            ? 'Desfijar del perfil'
                            : 'Fijar en mi perfil'
                        }
                        aria-label={
                          isPinnedOnProfile
                            ? 'Desfijar publicación del perfil'
                            : 'Fijar publicación en mi perfil'
                        }
                        className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                          isPinnedOnProfile
                            ? 'text-[#C084FC] bg-[#A855F7]/10'
                            : 'text-slate-400 hover:text-[#C084FC] hover:bg-white/5'
                        }`}
                      >
                        {isPinnedOnProfile ? (
                          <PinOff className="w-4 h-4" />
                        ) : (
                          <Pin className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    {isOwnPost && onEditPost && (
                      <button
                        type="button"
                        onClick={() => onEditPost(post)}
                        title="Editar publicación"
                        aria-label="Editar publicación"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-[#C084FC] hover:bg-white/5 transition-colors shrink-0"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {isOwnPost && onDeletePost && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setPendingDeletePost(post);
                        }}
                        aria-label="Eliminar publicación"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                {postColNames.length > 0 && subTab === 'saved' && (
                  <p className="text-[11px] text-[#C084FC]">
                    En: {postColNames.join(' · ')}
                  </p>
                )}
                {post.content && (
                  <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                    {post.content}
                  </p>
                )}
                {post.imageUrls[0] && (
                  <div className="rounded-xl overflow-hidden border border-white/10 bg-[#0E0D16] max-h-56">
                    <img
                      src={post.imageUrls[0]}
                      alt={`Foto adjunta de ${post.author}`}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-56 object-cover"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                  <div className="flex items-center gap-4 text-xs text-slate-400 tabular-nums">
                    <span>{formatCompactCount(totalReactions)} reacciones</span>
                    <span>{post.comments.length} comentarios</span>
                    <span>{formatCompactCount(post.sharesCount ?? 0)} compartidos</span>
                  </div>
                  {onOpenPostInFeed && (
                    <button
                      type="button"
                      onClick={() => onOpenPostInFeed(post.id)}
                      className="text-xs font-semibold text-[#C084FC] hover:underline"
                    >
                      Ver en feed
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={pendingDeletePost !== null}
        title="¿Eliminar publicación?"
        description="Esta publicación y su foto adjunta desaparecerán permanentemente de la comunidad."
        previewText={
          pendingDeletePost ? getPostDeletionPreview(pendingDeletePost) : undefined
        }
        confirmLabel="Eliminar publicación"
        deleting={deletingPost}
        error={deleteError}
        onCancel={() => {
          if (!deletingPost) {
            setPendingDeletePost(null);
            setDeleteError(null);
          }
        }}
        onConfirm={async () => {
          if (!pendingDeletePost || !onDeletePost) return;
          setDeletingPost(true);
          setDeleteError(null);
          try {
            const err = await onDeletePost(pendingDeletePost.id);
            if (typeof err === 'string' && err) {
              setDeleteError(err);
              return;
            }
            setPendingDeletePost(null);
          } finally {
            setDeletingPost(false);
          }
        }}
      />

      {(onOpenTerms || onOpenPrivacyPolicy || onOpenMyReports) && (
        <footer className="rounded-2xl bg-[#151422] border border-[#27243D] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs font-semibold text-white">
                Documentos legales de Nuvemi
              </p>
              {termsAccepted && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Aceptado (v1.0)
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Versión 1.0 · Vigentes desde el 5 de diciembre de 2026
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <PWAInstallButton variant="button" showFallbackGuide />
            {!termsAccepted && onAcceptTerms && (
              <button
                type="button"
                onClick={onAcceptTerms}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Aceptar</span>
              </button>
            )}
            {onOpenMyReports && (
              <button
                type="button"
                onClick={onOpenMyReports}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors"
              >
                <span>
                  Mis denuncias{myReportsBadge > 0 ? ` (${myReportsBadge})` : ''}
                </span>
              </button>
            )}
            {onOpenTerms && (
              <button
                type="button"
                onClick={onOpenTerms}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-[#C084FC] inline-flex items-center gap-1.5 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Términos y Condiciones</span>
              </button>
            )}
            {onOpenPrivacyPolicy && (
              <button
                type="button"
                onClick={onOpenPrivacyPolicy}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-[#C084FC] inline-flex items-center gap-1.5 transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Política de Privacidad</span>
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  );
};
