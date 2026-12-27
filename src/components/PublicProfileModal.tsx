import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ExternalLink,
  Flag,
  MessageSquare,
  Pin,
  Sparkles,
  UserCheck,
  UserPlus,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CommunityPost,
  UserPreferences,
  UserProfile,
  VerificationRecord,
} from '../types/zanderhub';
import {
  buildPublicProfileSummary,
  formatCompactCount,
} from '../utils/zanderLogic';
import { fetchPublicProfileByUidOrHandle } from '../services/zanderFirestore';
import { UserAvatar, VerifiedBadge } from './MangaArtwork';
import type { ReportTargetDraft } from './ReportModal';

interface PublicProfileModalProps {
  isOpen: boolean;
  target: { uid?: string; handle: string } | null;
  currentProfile: UserProfile;
  preferences: UserPreferences;
  posts: CommunityPost[];
  verificationMap: Record<string, VerificationRecord>;
  onClose: () => void;
  onToggleFollow: (handle: string) => void;
  onMuteAuthor: (handle: string) => void;
  onFilterByAuthor: (handle: string) => void;
  onJumpToPost: (postId: string) => void;
  onReportUser?: (target: ReportTargetDraft) => void;
}

export const PublicProfileModal: React.FC<PublicProfileModalProps> = ({
  isOpen,
  target,
  currentProfile,
  preferences,
  posts,
  verificationMap,
  onClose,
  onToggleFollow,
  onMuteAuthor,
  onFilterByAuthor,
  onJumpToPost,
  onReportUser,
}) => {
  const [remoteDoc, setRemoteDoc] = useState<Partial<UserProfile> | null>(null);
  const [remoteVerification, setRemoteVerification] =
    useState<VerificationRecord | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !target) {
      setRemoteDoc(null);
      setRemoteVerification(null);
      setLoadingRemote(false);
      return;
    }

    let cancelled = false;
    setLoadingRemote(true);
    void fetchPublicProfileByUidOrHandle({
      uid: target.uid,
      handle: target.handle,
    })
      .then((res) => {
        if (cancelled) return;
        setRemoteDoc(res.publicProfileDoc);
        setRemoteVerification(res.verificationRecord);
      })
      .catch(() => {
        if (!cancelled) {
          setRemoteDoc(null);
          setRemoteVerification(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, target]);

  const isSelf = useMemo(() => {
    if (!target) return false;
    if (target.uid && currentProfile.uid && target.uid === currentProfile.uid) {
      return true;
    }
    const normalizedTarget = target.handle.trim().toLowerCase().replace(/^@+/, '');
    const normalizedMe = currentProfile.handle
      .trim()
      .toLowerCase()
      .replace(/^@+/, '');
    return normalizedTarget !== '' && normalizedTarget === normalizedMe;
  }, [target, currentProfile.uid, currentProfile.handle]);

  const summary = useMemo(() => {
    if (!target) return null;
    const baseVerification =
      remoteVerification ??
      (target.uid ? verificationMap[target.uid] : undefined) ??
      null;
    const baseProfileDoc = remoteDoc ?? (isSelf ? currentProfile : null);
    return buildPublicProfileSummary({
      uid: target.uid,
      handle: target.handle,
      publicProfileDoc: baseProfileDoc,
      posts,
      verificationRecord: baseVerification,
    });
  }, [
    target,
    remoteDoc,
    remoteVerification,
    verificationMap,
    isSelf,
    currentProfile,
    posts,
  ]);

  if (!isOpen || !target || !summary) return null;

  const isFollowing = preferences.followedHandles.some(
    (h) => h.toLowerCase() === summary.handle.toLowerCase()
  );
  const isMuted = preferences.mutedHandles.some(
    (h) => h.toLowerCase() === summary.handle.toLowerCase()
  );

  const otherRecentPosts = summary.recentPosts
    .filter((p) => p.id !== summary.pinnedPost?.id)
    .slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Perfil público de ${summary.name}`}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white truncate">
              Perfil de la comunidad
            </h2>
            <p className="text-xs text-slate-400 truncate">{summary.handle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar perfil público"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Identity Hero */}
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <UserAvatar
              avatarId={summary.avatarId}
              name={summary.name}
              avatarImageUrl={summary.avatarImageUrl}
              size="lg"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-bold text-white truncate">
                  {summary.name}
                </h3>
                <VerifiedBadge
                  tier={summary.verifiedTier}
                  badgeLabel={summary.badgeLabel}
                  size="md"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                <span className="font-medium text-[#C084FC]">{summary.handle}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>{summary.joinedLabel}</span>
                </span>
              </div>

              {summary.badgeLabel && (
                <p className="text-xs font-medium text-sky-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{summary.badgeLabel}</span>
                </p>
              )}

              {summary.bio ? (
                <p className="text-sm text-slate-200 leading-relaxed pt-1 whitespace-pre-line">
                  {summary.bio}
                </p>
              ) : (
                <p className="text-xs text-slate-400 italic pt-1">
                  {loadingRemote
                    ? 'Cargando presentación del miembro...'
                    : 'Este usuario aún no ha escrito una biografía pública.'}
                </p>
              )}

              {(summary.favoriteAnime || summary.favoriteGenre) && (
                <p className="text-xs text-slate-300 pt-0.5 flex items-center gap-1.5 flex-wrap">
                  <BookOpen className="w-3.5 h-3.5 text-[#C084FC] shrink-0" />
                  {summary.favoriteAnime && (
                    <span>
                      Favorito:{' '}
                      <strong className="text-white font-semibold">
                        {summary.favoriteAnime}
                      </strong>
                    </span>
                  )}
                  {summary.favoriteAnime && summary.favoriteGenre && (
                    <span className="text-slate-500" aria-hidden="true">
                      ·
                    </span>
                  )}
                  {summary.favoriteGenre && (
                    <span>
                      Género:{' '}
                      <strong className="text-white font-semibold">
                        {summary.favoriteGenre}
                      </strong>
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Stats Strip */}
          <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] grid grid-cols-3 divide-x divide-white/8">
            <div className="py-3 px-2 text-center">
              <span className="block text-base font-bold font-mono tabular-nums text-white">
                {formatCompactCount(summary.postsCount)}
              </span>
              <span className="text-[11px] text-slate-400">Publicaciones</span>
            </div>
            <div className="py-3 px-2 text-center">
              <span className="block text-base font-bold font-mono tabular-nums text-[#C084FC]">
                {formatCompactCount(summary.reactionsReceivedCount)}
              </span>
              <span className="text-[11px] text-slate-400">Reacciones</span>
            </div>
            <div className="py-3 px-2 text-center">
              <span className="block text-base font-bold font-mono tabular-nums text-white">
                {formatCompactCount(summary.commentsReceivedCount)}
              </span>
              <span className="text-[11px] text-slate-400">Comentarios</span>
            </div>
          </div>

          {/* Actions Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {!isSelf && (
              <button
                type="button"
                onClick={() => onToggleFollow(summary.handle)}
                aria-pressed={isFollowing}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  isFollowing
                    ? 'bg-[#1F1D33] text-[#C084FC]'
                    : 'bg-[#7C3AED] hover:bg-[#8B5CF6] text-white'
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>Siguiendo</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Seguir</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onFilterByAuthor(summary.handle);
                onClose();
              }}
              className="min-h-[42px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#C084FC]" />
              <span>Ver en comunidad</span>
            </button>

            {!isSelf && !isMuted && (
              <button
                type="button"
                onClick={() => {
                  onMuteAuthor(summary.handle);
                  onClose();
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-amber-400/50 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <VolumeX className="w-3.5 h-3.5" />
                <span>Silenciar</span>
              </button>
            )}

            {!isSelf && onReportUser && (
              <button
                type="button"
                onClick={() => {
                  onReportUser({
                    targetType: 'user',
                    targetId: summary.uid || summary.handle,
                    targetUid: summary.uid || summary.handle,
                    targetAuthorName: summary.name,
                    targetHandle: summary.handle,
                    targetVerifiedTier: summary.verifiedTier,
                    targetPreview: `Cuenta ${summary.handle} (${summary.name})`,
                  });
                  onClose();
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-rose-400/50 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Denunciar</span>
              </button>
            )}
          </div>

          {/* Pinned Post Highlight */}
          {summary.pinnedPost && (
            <section aria-label="Publicación fijada" className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C084FC] inline-flex items-center gap-1.5">
                <Pin className="w-3.5 h-3.5" />
                <span>Publicación fijada</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  onJumpToPost(summary.pinnedPost!.id);
                  onClose();
                }}
                className="w-full text-left rounded-xl bg-[#0E0D16] border border-[#A855F7]/45 hover:border-[#A855F7] p-3.5 space-y-1.5 transition-colors"
              >
                <p className="text-sm text-slate-200 leading-relaxed line-clamp-3">
                  {summary.pinnedPost.content || '[Publicación con imagen]'}
                </p>
                <div className="flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                  <span>{summary.pinnedPost.timeAgo}</span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="w-3 h-3" />
                    {summary.pinnedPost.comments.length}
                  </span>
                </div>
              </button>
            </section>
          )}

          {/* Recent Authored Posts */}
          <section aria-label="Publicaciones recientes" className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Actividad reciente ({summary.recentPosts.length})
            </p>
            {summary.recentPosts.length === 0 ? (
              <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-4 text-xs text-slate-400 text-center">
                Aún no hay publicaciones públicas visibles de {summary.handle}.
              </div>
            ) : otherRecentPosts.length === 0 && summary.pinnedPost ? null : (
              <div className="space-y-2">
                {otherRecentPosts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onJumpToPost(p.id);
                      onClose();
                    }}
                    className="w-full text-left rounded-xl bg-[#0E0D16] border border-[#27243D] hover:border-[#A855F7]/50 p-3 space-y-1 transition-colors"
                  >
                    <p className="text-xs text-slate-200 leading-relaxed line-clamp-2">
                      {p.content || '[Publicación multimedia]'}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>{p.timeAgo}</span>
                      <span>{p.comments.length} comentarios · Abrir</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
