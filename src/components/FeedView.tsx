import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bookmark,
  BookOpen,
  EyeOff,
  FileEdit,
  Flag,
  ImagePlus,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Repeat2,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CommunityPost,
  FeedMode,
  MangaSeries,
  RankedPostItem,
  ReactionType,
  UserPreferences,
  UserProfile,
  VerificationRecord,
} from '../types/zanderhub';
import { AVAILABLE_INTEREST_TOPICS } from '../data/seedData';
import {
  formatCompactCount,
  getEffectiveVerificationTier,
  getPostDeletionPreview,
} from '../utils/zanderLogic';
import {
  computePostEngagementMetrics,
  getCollectionsForPost,
  getEffectiveSavedCollections,
} from '../utils/sisLogic';
import { getPostTypeMeta, resolveRelatedPosts } from '../utils/publishingLogic';
import { UserAvatar, VerifiedBadge } from './MangaArtwork';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import type { ReportTargetDraft } from './ReportModal';
import { ReactionPicker } from './ReactionPicker';
import { CommentSection, type CommentImageDraft } from './CommentSection';
import { SaveCollectionModal } from './SaveCollectionModal';
import { SharePostModal } from './SharePostModal';
import { PostAnalyticsModal } from './PostAnalyticsModal';
import { ImageLightboxModal } from './ImageLightboxModal';
import { ImageCarousel } from './ImageCarousel';
import { SpoilerContent } from './SpoilerContent';
import { PollCard } from './PollCard';
import { PostEditHistoryModal } from './PostEditHistoryModal';

interface FeedViewProps {
  feedItems: RankedPostItem[];
  allPosts?: CommunityPost[];
  feedMode: FeedMode;
  preferences: UserPreferences;
  library: MangaSeries[];
  profile: UserProfile;
  verificationMap?: Record<string, VerificationRecord>;
  activeHashtag: string | null;
  searchQuery: string;
  highlightedPostId?: string | null;
  draftsCount?: number;
  onChangeFeedMode: (mode: FeedMode) => void;
  onToggleInterest: (tag: string) => void;
  onToggleFollow: (handle: string) => void;
  onMuteAuthor: (handle: string) => void;
  onHidePost: (postId: string) => void;
  onDeletePost: (postId: string) => Promise<string | null> | string | null | void;
  onEditPost?: (post: CommunityPost) => void;
  onPinPostToProfile?: (postId: string) => void;
  onVotePoll?: (postId: string, optionId: string) => void;
  onTogglePinComment?: (postId: string, commentId: string) => void;
  onJumpToPost?: (postId: string) => void;
  onDeleteComment?: (
    postId: string,
    commentId: string
  ) => Promise<string | null> | string | null | void;
  onClearFilters: () => void;
  onSelectHashtag: (tag: string) => void;
  onMentionClick?: (handle: string) => void;
  onOpenPublicProfile?: (target: { uid?: string; handle: string }) => void;
  onSelectPostReaction: (postId: string, reaction: ReactionType) => void;
  onSelectCommentReaction: (
    postId: string,
    commentId: string,
    reaction: ReactionType
  ) => void;
  onTogglePostInCollection: (postId: string, collectionId: string) => void;
  onCreateCollection: (name: string) => string | undefined;
  onRemoveBookmark: (postId: string) => void;
  onAddComment: (
    postId: string,
    payload: {
      text: string;
      images: CommentImageDraft[];
      parentCommentId?: string;
      replyToHandle?: string;
    }
  ) => Promise<string | null>;
  onEditComment: (
    postId: string,
    commentId: string,
    payload: {
      text: string;
      images: CommentImageDraft[];
    }
  ) => Promise<string | null>;
  onRepostInHub: (
    sourcePost: CommunityPost,
    commentary: string
  ) => Promise<string | null>;
  onSendPostToUser: (
    post: CommunityPost,
    targetHandle: string
  ) => Promise<string | null>;
  onRecordShareLink: (post: CommunityPost) => void;
  onExpandComments?: (postId: string) => void;
  onOpenManga: (mangaId: string) => void;
  onOpenComposer: () => void;
  onOpenDrafts?: () => void;
  onReportTarget?: (target: ReportTargetDraft) => void;
  isRestricted?: boolean;
  onOpenModeration?: () => void;
  feedError?: string | null;
  onRetryFeed?: () => void;
  actionError?: string | null;
  onDismissActionError?: () => void;
  hasMorePosts?: boolean;
  loadingMorePosts?: boolean;
  onLoadMorePosts?: () => void;
}

type PendingDeleteTarget =
  | {
      type: 'post';
      postId: string;
      previewText: string;
    }
  | {
      type: 'comment';
      postId: string;
      commentId: string;
      previewText: string;
    };

const COMUNIDAD_SORT_MODES: { id: FeedMode; label: string }[] = [
  { id: 'for-you', label: 'Para ti' },
  { id: 'featured', label: 'Destacadas' },
  { id: 'recent', label: 'Recientes' },
];

export const FeedView: React.FC<FeedViewProps> = ({
  feedItems,
  allPosts,
  feedMode,
  preferences,
  library,
  profile,
  verificationMap = {},
  activeHashtag,
  searchQuery,
  highlightedPostId = null,
  draftsCount = 0,
  onChangeFeedMode,
  onToggleInterest,
  onToggleFollow,
  onMuteAuthor,
  onHidePost,
  onDeletePost,
  onEditPost,
  onPinPostToProfile,
  onVotePoll,
  onTogglePinComment,
  onJumpToPost,
  onDeleteComment,
  onClearFilters,
  onSelectHashtag,
  onMentionClick,
  onOpenPublicProfile,
  onSelectPostReaction,
  onSelectCommentReaction,
  onTogglePostInCollection,
  onCreateCollection,
  onRemoveBookmark,
  onAddComment,
  onEditComment,
  onRepostInHub,
  onSendPostToUser,
  onRecordShareLink,
  onExpandComments,
  onOpenManga,
  onOpenComposer,
  onOpenDrafts,
  onReportTarget,
  isRestricted = false,
  onOpenModeration,
  feedError = null,
  onRetryFeed,
  actionError = null,
  onDismissActionError,
  hasMorePosts = false,
  loadingMorePosts = false,
  onLoadMorePosts,
}) => {
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [tasteDrawerOpen, setTasteDrawerOpen] = useState(false);
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    altTexts?: string[];
    index: number;
  } | null>(null);
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget | null>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [saveModalPostId, setSaveModalPostId] = useState<string | null>(null);
  const [shareModalPostId, setShareModalPostId] = useState<string | null>(null);
  const [analyticsPostId, setAnalyticsPostId] = useState<string | null>(null);
  const [historyPostId, setHistoryPostId] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightedPostId) return;
    setExpandedComments((prev) => ({ ...prev, [highlightedPostId]: true }));
    onExpandComments?.(highlightedPostId);
    const el = document.querySelector(
      `[data-testid="feed-post-${highlightedPostId}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedPostId, onExpandComments]);

  useEffect(() => {
    if (!openMenuPostId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest(`[data-post-menu="${openMenuPostId}"]`)) return;
      setOpenMenuPostId(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuPostId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuPostId]);

  const toggleComments = (postId: string) => {
    const willOpen = !expandedComments[postId];
    setExpandedComments((prev) => ({ ...prev, [postId]: willOpen }));
    if (willOpen) {
      onExpandComments?.(postId);
    }
  };

  const handleAddCustomInterest = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customTopicInput.trim();
    if (!cleaned) return;
    onToggleInterest(cleaned);
    setCustomTopicInput('');
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeletingTarget(true);
    setDeleteError(null);
    try {
      if (pendingDelete.type === 'post') {
        const err = await onDeletePost(pendingDelete.postId);
        if (typeof err === 'string' && err) {
          setDeleteError(err);
          return;
        }
      } else if (onDeleteComment) {
        const err = await onDeleteComment(
          pendingDelete.postId,
          pendingDelete.commentId
        );
        if (typeof err === 'string' && err) {
          setDeleteError(err);
          return;
        }
      }
      setPendingDelete(null);
    } finally {
      setDeletingTarget(false);
    }
  };

  const renderPostContent = (text: string) => {
    const parts = text.split(/(#[A-Za-zÀ-ÿ0-9_]+|@[A-Za-z0-9_.-]{2,32})/g);
    return parts.map((part, idx) => {
      if (part.startsWith('#') && part.length > 1) {
        return (
          <button
            key={`${part}-${idx}`}
            type="button"
            onClick={() => onSelectHashtag(part)}
            className="text-[#C084FC] hover:text-[#E9D5FF] font-medium hover:underline transition-colors cursor-pointer"
          >
            {part}
          </button>
        );
      }
      if (part.startsWith('@') && part.length > 2) {
        return (
          <button
            key={`${part}-${idx}`}
            type="button"
            onClick={() => onMentionClick?.(part)}
            className="text-[#C084FC] hover:text-[#E9D5FF] font-medium hover:underline transition-colors cursor-pointer"
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const allTopicButtons = Array.from(
    new Set([...AVAILABLE_INTEREST_TOPICS, ...preferences.interests])
  );
  const firstName = profile.name.trim().split(/\s+/)[0] || profile.name;
  const savedCollections = getEffectiveSavedCollections(preferences);

  const findPostById = (id: string | null) =>
    id ? feedItems.find((item) => item.post.id === id)?.post ?? null : null;

  const saveModalPost = findPostById(saveModalPostId);
  const shareModalPost = findPostById(shareModalPostId);
  const analyticsPost = findPostById(analyticsPostId);
  const historyPost = findPostById(historyPostId);
  const poolForRelated = allPosts ?? feedItems.map((item) => item.post);

  return (
    <div className="space-y-4">
      {/* Adaptive Feed Mode Bar + Personalize Toggle */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {feedMode === 'following' ? (
          <p className="text-xs font-medium text-slate-300">
            Cuentas y temas que sigues
          </p>
        ) : (
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#151422] border border-[#27243D]"
            role="tablist"
            aria-label="Orden de Comunidad"
          >
            {COMUNIDAD_SORT_MODES.map((m) => {
              const active = feedMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeFeedMode(m.id)}
                  className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => setTasteDrawerOpen((prev) => !prev)}
          aria-expanded={tasteDrawerOpen}
          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors whitespace-nowrap ${
            tasteDrawerOpen
              ? 'bg-[#A855F7]/15 border-[#A855F7]/50 text-[#C084FC]'
              : 'bg-[#151422] border-[#27243D] text-slate-200 hover:border-white/25'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Mis gustos ({preferences.interests.length})</span>
        </button>
      </div>

      {/* Quick Compose Prompt */}
      {isRestricted ? (
        <div className="rounded-2xl bg-[#151422] border border-rose-500/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-rose-300">
              Publicación y comentarios restringidos temporalmente
            </p>
            <p className="text-xs text-slate-300">
              Tienes una restricción activa aplicada por moderación. Puedes revisar el motivo o apelar la decisión.
            </p>
          </div>
          {onOpenModeration && (
            <button
              type="button"
              onClick={onOpenModeration}
              className="min-h-[38px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-xs font-bold text-[#C084FC] hover:text-white transition-colors shrink-0"
            >
              Ver sanción / Apelar
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={onOpenComposer}
            className="flex-1 min-w-0 rounded-2xl bg-[#151422] border border-[#27243D] hover:border-[#A855F7]/45 p-3.5 sm:p-4 flex items-center gap-3 text-left transition-colors group"
          >
            <UserAvatar
              avatarId={profile.avatarId}
              name={profile.name}
              avatarImageUrl={profile.avatarImageUrl}
              size="md"
            />
            <span className="flex-1 min-w-0 rounded-xl bg-[#0E0D16] border border-white/5 group-hover:border-[#A855F7]/25 px-3.5 py-2.5 text-sm text-slate-400 group-hover:text-slate-200 truncate transition-colors">
              ¿Qué quieres compartir hoy, {firstName}?
            </span>
            <span
              className="min-h-[40px] px-3 rounded-xl bg-[#1F1D33] group-hover:bg-[#7C3AED] text-slate-200 group-hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0"
              aria-hidden="true"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Publicar</span>
            </span>
          </button>

          {draftsCount > 0 && onOpenDrafts && (
            <button
              type="button"
              onClick={onOpenDrafts}
              aria-label={`Ver borradores y programadas (${draftsCount})`}
              className="rounded-2xl bg-[#151422] border border-[#27243D] hover:border-[#A855F7]/50 px-3.5 flex flex-col items-center justify-center text-xs font-semibold text-[#C084FC] transition-colors shrink-0"
            >
              <FileEdit className="w-4 h-4 mb-0.5" />
              <span className="font-mono tabular-nums text-[11px]">{draftsCount}</span>
            </button>
          )}
        </div>
      )}

      {/* Interactive Personalization Drawer */}
      {tasteDrawerOpen && (
        <section
          aria-label="Personalizar tus gustos del feed"
          className="rounded-2xl bg-[#151422] border border-[#2E2A48] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">
                Adapta tu feed a tus gustos
              </h2>
              <p className="text-xs text-slate-400">
                Selecciona temas que te interesen; “Para ti” y “Siguiendo” se ordenan automáticamente según tus elecciones y lecturas.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTasteDrawerOpen(false)}
              aria-label="Cerrar preferencias de gustos"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {allTopicButtons.map((topic) => {
              const selected = preferences.interests.some(
                (i) => i.toLowerCase() === topic.toLowerCase()
              );
              return (
                <button
                  key={topic}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleInterest(topic)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    selected
                      ? 'bg-[#7C3AED] text-white border-[#A855F7]'
                      : 'bg-[#0E0D16] text-slate-300 border-[#2E2A48] hover:text-white hover:border-white/30'
                  }`}
                >
                  {topic}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddCustomInterest} className="flex gap-2 pt-1">
            <label htmlFor="custom-interest-input" className="sr-only">
              Añadir tema o género personalizado
            </label>
            <input
              id="custom-interest-input"
              type="text"
              value={customTopicInput}
              onChange={(e) => setCustomTopicInput(e.target.value)}
              placeholder="Añadir otro tema (ej. #Berserk, #Isekai)..."
              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7]"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-slate-100 hover:text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              Añadir tema
            </button>
          </form>
        </section>
      )}

      {/* Active search / hashtag filter notice */}
      {(activeHashtag || searchQuery.trim()) && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#151422] border border-[#27243D]">
          <div className="text-sm text-slate-300 truncate">
            <span>Filtrando por </span>
            {activeHashtag && (
              <span className="font-semibold text-[#C084FC]">{activeHashtag}</span>
            )}
            {activeHashtag && searchQuery.trim() && <span> · </span>}
            {searchQuery.trim() && (
              <span className="font-semibold text-white">“{searchQuery.trim()}”</span>
            )}
            <span className="text-slate-400"> ({feedItems.length})</span>
          </div>
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-200 hover:text-white bg-[#1F1D33] hover:bg-[#2B2846] transition-colors whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Limpiar filtro
          </button>
        </div>
      )}

      {/* Connection / Action Error Recovery Banners */}
      {feedError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 flex items-center justify-between gap-3 flex-wrap"
        >
          <div className="flex items-center gap-2.5 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{feedError}</span>
          </div>
          {onRetryFeed && (
            <button
              type="button"
              onClick={onRetryFeed}
              className="min-h-[36px] px-3.5 rounded-xl bg-[#1F1D33] hover:bg-[#7C3AED] text-xs font-bold text-white hover:text-white inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reintentar</span>
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-500/10 border border-amber-400/35 px-4 py-2.5 flex items-center justify-between gap-3"
        >
          <span className="text-xs text-amber-200">{actionError}</span>
          {onDismissActionError && (
            <button
              type="button"
              onClick={onDismissActionError}
              aria-label="Cerrar aviso"
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-amber-200 hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Posts List */}
      {feedItems.length === 0 ? (
        <div className="rounded-2xl bg-[#151422] border border-[#27243D] p-8 text-center space-y-4">
          <p className="text-base font-semibold text-white">
            {activeHashtag || searchQuery.trim()
              ? 'No hay publicaciones con ese criterio'
              : feedMode === 'following'
              ? 'Aún no hay publicaciones en Siguiendo'
              : 'Aún no hay publicaciones'}
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {activeHashtag || searchQuery.trim()
              ? 'Prueba limpiar el filtro o publica algo nuevo sobre ese tema.'
              : feedMode === 'following'
              ? 'Aquí verás tus propias publicaciones y las de cuentas o temas que sigas.'
              : 'Solo aparecen publicaciones reales cuando alguien publica. Escribe la primera y quedará guardada.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {feedMode === 'following' && (
              <button
                type="button"
                onClick={() => onChangeFeedMode('for-you')}
                className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-slate-200 bg-[#1F1D33] hover:bg-[#2B2846] transition-colors"
              >
                Ir a Comunidad
              </button>
            )}
            {(activeHashtag || searchQuery.trim()) && (
              <button
                type="button"
                onClick={onClearFilters}
                className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-slate-200 bg-[#1F1D33] hover:bg-[#2B2846] transition-colors"
              >
                Limpiar filtros
              </button>
            )}
            <button
              type="button"
              onClick={onOpenComposer}
              className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-white bg-[#7C3AED] hover:bg-[#8B5CF6] transition-colors"
            >
              Crear publicación
            </button>
          </div>
        </div>
      ) : (
        feedItems.map(({ post, reason }) => {
          const isCommentsOpen = !!expandedComments[post.id];
          const isOwnPost =
            post.authorId && profile.uid
              ? post.authorId === profile.uid
              : post.handle.toLowerCase() === profile.handle.toLowerCase();
          const isFollowingAuthor = preferences.followedHandles.some(
            (h) => h.toLowerCase() === post.handle.toLowerCase()
          );
          const linkedManga = post.linkedMangaId
            ? library.find((m) => m.id === post.linkedMangaId)
            : undefined;
          const metrics = computePostEngagementMetrics(post);
          const postColIds = getCollectionsForPost(preferences, post.id);
          const isDeepLinked = highlightedPostId === post.id;
          const isPinnedOnProfile = isOwnPost && profile.pinnedPostId === post.id;
          const postTypeMeta = getPostTypeMeta(post.postType);
          const relatedPosts = resolveRelatedPosts(post, poolForRelated);

          return (
            <article
              key={post.id}
              data-testid={`feed-post-${post.id}`}
              className={`rounded-2xl bg-[#151422] border p-4 sm:p-5 transition-colors ${
                isDeepLinked
                  ? 'border-[#A855F7] ring-1 ring-[#A855F7]/40'
                  : 'border-[#27243D] hover:border-[#363254]'
              }`}
            >
              {/* Clean unboxed personalization / featured / pinned metadata */}
              {isPinnedOnProfile ? (
                <p className="text-xs text-[#C084FC] font-semibold mb-2.5 flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5" />
                  <span>Publicación fijada en tu perfil</span>
                </p>
              ) : (feedMode === 'for-you' || feedMode === 'featured') && reason ? (
                <p className="text-xs text-[#C084FC]/90 font-medium mb-2.5 flex items-center gap-1.5">
                  {feedMode === 'featured' && <Sparkles className="w-3.5 h-3.5" />}
                  <span>{reason}</span>
                </p>
              ) : (
                metrics.isHighlighted && (
                  <p className="text-xs text-[#C084FC]/90 font-medium mb-2.5 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Publicación destacada</span>
                  </p>
                )
              )}

              {/* Author header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      const targetUid = isOwnPost ? profile.uid : post.authorId;
                      if (onOpenPublicProfile) {
                        onOpenPublicProfile({ uid: targetUid, handle: post.handle });
                      } else {
                        onMentionClick?.(post.handle);
                      }
                    }}
                    aria-label={`Ver perfil de ${isOwnPost ? profile.name : post.author}`}
                    className="shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                  >
                    <UserAvatar
                      avatarId={isOwnPost ? profile.avatarId : post.avatarId}
                      name={isOwnPost ? profile.name : post.author}
                      avatarImageUrl={
                        isOwnPost ? profile.avatarImageUrl : post.avatarImageUrl
                      }
                      size="md"
                    />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          const targetUid = isOwnPost ? profile.uid : post.authorId;
                          if (onOpenPublicProfile) {
                            onOpenPublicProfile({ uid: targetUid, handle: post.handle });
                          } else {
                            onMentionClick?.(post.handle);
                          }
                        }}
                        className="font-semibold text-[15px] text-white hover:text-[#C084FC] truncate transition-colors text-left"
                      >
                        {isOwnPost ? profile.name : post.author}
                      </button>
                      <VerifiedBadge
                        tier={
                          isOwnPost
                            ? getEffectiveVerificationTier(profile)
                            : post.authorId && verificationMap[post.authorId]
                            ? verificationMap[post.authorId].verifiedTier
                            : post.authorVerifiedTier
                        }
                        badgeLabel={
                          isOwnPost
                            ? profile.verificationNote
                            : post.authorId && verificationMap[post.authorId]
                            ? verificationMap[post.authorId].badgeLabel
                            : undefined
                        }
                        size="sm"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const targetUid = isOwnPost ? profile.uid : post.authorId;
                          if (onOpenPublicProfile) {
                            onOpenPublicProfile({ uid: targetUid, handle: post.handle });
                          } else {
                            onMentionClick?.(post.handle);
                          }
                        }}
                        className="truncate hover:text-[#C084FC] transition-colors"
                      >
                        {post.handle}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">{post.timeAgo}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#C084FC]/90">
                        {postTypeMeta.label}
                      </span>
                      {post.editedAtMs && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => setHistoryPostId(post.id)}
                            className="text-slate-400 hover:text-[#C084FC] underline decoration-dotted"
                          >
                            Editado
                          </button>
                        </>
                      )}
                      {post.commentPolicy === 'followers' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-400">Solo seguidores comentan</span>
                        </>
                      )}
                      {post.commentPolicy === 'disabled' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-400">Comentarios cerrados</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="relative flex items-center gap-1 shrink-0">
                  {!isOwnPost && (
                    <button
                      type="button"
                      onClick={() => onToggleFollow(post.handle)}
                      aria-pressed={isFollowingAuthor}
                      aria-label={
                        isFollowingAuthor
                          ? `Dejar de seguir a ${post.author}`
                          : `Seguir a ${post.author}`
                      }
                      className={`min-h-[38px] px-2.5 sm:px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        isFollowingAuthor
                          ? 'bg-[#1F1D33] text-[#C084FC]'
                          : 'bg-[#A855F7]/15 text-[#C084FC] hover:bg-[#7C3AED] hover:text-white'
                      }`}
                    >
                      {isFollowingAuthor ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Siguiendo</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Seguir</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSaveModalPostId(post.id)}
                    title={
                      post.bookmarkedByMe
                        ? 'Organizar en colecciones'
                        : 'Guardar en colección'
                    }
                    aria-label={
                      post.bookmarkedByMe
                        ? `Organizar guardado de publicación de ${post.author}`
                        : `Guardar publicación de ${post.author}`
                    }
                    className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors active:scale-90 ${
                      post.bookmarkedByMe
                        ? 'text-[#C084FC] bg-[#A855F7]/10'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <Bookmark
                      className="w-4 h-4"
                      fill={post.bookmarkedByMe ? 'currentColor' : 'none'}
                    />
                  </button>

                  {isOwnPost ? (
                    <div className="relative" data-post-menu={post.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuPostId((cur) =>
                            cur === post.id ? null : post.id
                          )
                        }
                        aria-expanded={openMenuPostId === post.id}
                        aria-label="Gestionar tu publicación"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {openMenuPostId === post.id && (
                        <div className="absolute right-0 top-11 w-56 rounded-xl bg-[#1A182B] border border-[#363254] shadow-xl p-1.5 z-20 space-y-1">
                          {onEditPost && (
                            <button
                              type="button"
                              onClick={() => {
                                onEditPost(post);
                                setOpenMenuPostId(null);
                              }}
                              className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:bg-white/10 inline-flex items-center gap-2"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#C084FC]" />
                              Editar publicación
                            </button>
                          )}
                          {onPinPostToProfile && (
                            <button
                              type="button"
                              onClick={() => {
                                onPinPostToProfile(post.id);
                                setOpenMenuPostId(null);
                              }}
                              className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:bg-white/10 inline-flex items-center gap-2"
                            >
                              {isPinnedOnProfile ? (
                                <>
                                  <PinOff className="w-3.5 h-3.5 text-amber-300" />
                                  Desfijar del perfil
                                </>
                              ) : (
                                <>
                                  <Pin className="w-3.5 h-3.5 text-[#C084FC]" />
                                  Fijar en mi perfil
                                </>
                              )}
                            </button>
                          )}
                          <div className="my-1 border-t border-white/10" />
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setPendingDelete({
                                type: 'post',
                                postId: post.id,
                                previewText: getPostDeletionPreview(post),
                              });
                              setOpenMenuPostId(null);
                            }}
                            className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-rose-300 hover:bg-rose-500/15 inline-flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Eliminar publicación
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="relative" data-post-menu={post.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuPostId((cur) =>
                            cur === post.id ? null : post.id
                          )
                        }
                        aria-expanded={openMenuPostId === post.id}
                        aria-label={`Opciones para publicación de ${post.author}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>

                      {openMenuPostId === post.id && (
                        <div className="absolute right-0 top-11 w-52 rounded-xl bg-[#1A182B] border border-[#363254] shadow-xl p-1.5 z-20 space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              onHidePost(post.id);
                              setOpenMenuPostId(null);
                            }}
                            className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-slate-200 hover:bg-white/10 inline-flex items-center gap-2"
                          >
                            <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                            No me interesa
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onMuteAuthor(post.handle);
                              setOpenMenuPostId(null);
                            }}
                            className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-amber-300 hover:bg-white/10 inline-flex items-center gap-2"
                          >
                            <VolumeX className="w-3.5 h-3.5" />
                            Silenciar a {post.author}
                          </button>
                          {onReportTarget && (
                            <>
                              <div className="my-1 border-t border-white/10" />
                              <button
                                type="button"
                                onClick={() => {
                                  const resolvedTier =
                                    post.authorId && verificationMap[post.authorId]
                                      ? verificationMap[post.authorId].verifiedTier
                                      : post.authorVerifiedTier;
                                  onReportTarget({
                                    targetType: 'post',
                                    targetId: post.id,
                                    postId: post.id,
                                    targetUid: post.authorId || post.handle,
                                    targetAuthorName: post.author,
                                    targetHandle: post.handle,
                                    targetVerifiedTier: resolvedTier,
                                    targetPreview: getPostDeletionPreview(post),
                                  });
                                  setOpenMenuPostId(null);
                                }}
                                className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-rose-300 hover:bg-rose-500/15 inline-flex items-center gap-2"
                              >
                                <Flag className="w-3.5 h-3.5" />
                                Denunciar publicación
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const resolvedTier =
                                    post.authorId && verificationMap[post.authorId]
                                      ? verificationMap[post.authorId].verifiedTier
                                      : post.authorVerifiedTier;
                                  onReportTarget({
                                    targetType: 'user',
                                    targetId: post.authorId || post.handle,
                                    targetUid: post.authorId || post.handle,
                                    targetAuthorName: post.author,
                                    targetHandle: post.handle,
                                    targetVerifiedTier: resolvedTier,
                                    targetPreview: `Cuenta ${post.handle} (${post.author})`,
                                  });
                                  setOpenMenuPostId(null);
                                }}
                                className="w-full min-h-[38px] px-3 rounded-lg text-left text-xs font-medium text-rose-300 hover:bg-rose-500/15 inline-flex items-center gap-2"
                              >
                                <Flag className="w-3.5 h-3.5" />
                                Denunciar cuenta
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Saved collection quick indicator */}
              {post.bookmarkedByMe && postColIds.length > 0 && (
                <p className="mt-2 text-[11px] text-[#C084FC]">
                  Guardado en:{' '}
                  {savedCollections
                    .filter((c) => postColIds.includes(c.id))
                    .map((c) => c.name)
                    .join(' · ')}
                </p>
              )}

              {/* Post Body */}
              <div className="mt-3 space-y-3">
                <SpoilerContent
                  text={post.content}
                  spoiler={post.spoiler}
                  renderPlainText={renderPostContent}
                />

                {post.imageUrls.length > 0 && (
                  <ImageCarousel
                    images={post.imageUrls}
                    altTexts={post.imageAlts}
                    authorName={isOwnPost ? profile.name : post.author}
                    spoiler={post.spoiler}
                    onOpenLightbox={(index) =>
                      setLightboxState({
                        images: post.imageUrls,
                        altTexts: post.imageAlts,
                        index,
                      })
                    }
                  />
                )}

                {post.poll && (
                  <PollCard
                    poll={post.poll}
                    myVoteOptionId={post.myPollVoteOptionId}
                    onVote={(optionId) => onVotePoll?.(post.id, optionId)}
                  />
                )}

                {/* Quoted / Reposted Card */}
                {post.quotedPost && (
                  <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <Repeat2 className="w-3.5 h-3.5 text-[#C084FC]" />
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPublicProfile
                            ? onOpenPublicProfile({ handle: post.quotedPost!.handle })
                            : onMentionClick?.(post.quotedPost!.handle)
                        }
                        className="font-semibold text-white hover:text-[#C084FC] transition-colors"
                      >
                        {post.quotedPost.author}
                      </button>
                      <VerifiedBadge
                        tier={post.quotedPost.authorVerifiedTier}
                        size="sm"
                      />
                      <span className="text-slate-400">
                        {post.quotedPost.handle}
                      </span>
                    </div>
                    {post.quotedPost.content && (
                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                        {post.quotedPost.content}
                      </p>
                    )}
                    {post.quotedPost.imageUrl && (
                      <img
                        src={post.quotedPost.imageUrl}
                        alt={`Imagen citada de ${post.quotedPost.author}`}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-44 object-cover rounded-lg border border-white/10"
                      />
                    )}
                  </div>
                )}

                {/* Related Posts Section */}
                {relatedPosts.length > 0 && (
                  <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-400 inline-flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[#C084FC]" />
                      <span>Otras publicaciones sobre este tema</span>
                    </p>
                    <div className="space-y-1.5">
                      {relatedPosts.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => onJumpToPost?.(rel.id)}
                          className="w-full px-3 py-2 rounded-lg bg-[#12101E] hover:bg-[#1A182B] border border-white/5 hover:border-[#A855F7]/40 text-left text-xs transition-colors flex items-center justify-between gap-2"
                        >
                          <span className="min-w-0 truncate text-slate-200">
                            <span className="font-semibold text-[#C084FC]">
                              {rel.author}
                            </span>{' '}
                            · {rel.content}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0">
                            Ir
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Linked manga shortcut */}
              {linkedManga && (
                <div className="mt-3.5 pt-3 border-t border-white/5 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-400 truncate">
                    <span>Lectura vinculada: </span>
                    <span className="text-slate-200 font-medium">
                      {linkedManga.title}
                    </span>
                    <span>
                      {' '}
                      · Pág. {linkedManga.currentPage}/{linkedManga.totalPages}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenManga(linkedManga.id)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold text-[#C084FC] hover:bg-[#A855F7]/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Leer tomo
                  </button>
                </div>
              )}

              {/* SIS Action Bar */}
              <div className="mt-3.5 pt-3 border-t border-white/8 space-y-2">
                <ReactionPicker
                  variant="post"
                  reactionCounts={post.reactionCounts}
                  fallbackLikes={post.likes}
                  fallbackExtraReactions={post.reactionsCount}
                  myReaction={
                    post.myReaction ??
                    (post.likedByMe
                      ? 'like'
                      : post.reactedByMe
                      ? 'epic'
                      : null)
                  }
                  targetLabel={`publicación de ${post.author}`}
                  onSelectReaction={(reaction) =>
                    onSelectPostReaction(post.id, reaction)
                  }
                />

                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <div className="flex items-center gap-1 sm:gap-2">
                    <button
                      type="button"
                      title="Comentarios"
                      onClick={() => toggleComments(post.id)}
                      aria-expanded={isCommentsOpen}
                      aria-label={`Comentarios (${post.comments.length}) en publicación de ${post.author}`}
                      className={`inline-flex items-center gap-2 min-h-[42px] px-3 rounded-xl text-xs font-semibold tabular-nums transition-all duration-150 active:scale-95 ${
                        isCommentsOpen
                          ? 'text-[#C084FC] bg-[#A855F7]/10'
                          : 'text-slate-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>
                        {post.comments.length > 0
                          ? `${formatCompactCount(post.comments.length)} comentarios`
                          : 'Comentar'}
                      </span>
                    </button>

                    <button
                      type="button"
                      title="Compartir publicación"
                      onClick={() => setShareModalPostId(post.id)}
                      aria-label={`Compartir publicación de ${post.author}`}
                      className="inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-semibold tabular-nums text-slate-300 hover:text-white hover:bg-white/5 transition-colors whitespace-nowrap"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>
                        {(post.sharesCount ?? 0) > 0
                          ? `Compartir (${formatCompactCount(post.sharesCount!)})`
                          : 'Compartir'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    title="Estadísticas de interacción"
                    onClick={() => setAnalyticsPostId(post.id)}
                    aria-label={`Ver actividad de publicación de ${post.author}`}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-3 rounded-xl text-xs font-semibold tabular-nums text-slate-400 hover:text-[#C084FC] hover:bg-white/5 transition-colors whitespace-nowrap"
                  >
                    <BarChart3 className="w-4 h-4" />
                    <span>Actividad</span>
                  </button>
                </div>
              </div>

              {/* SIS Threaded & Multimedia Comments */}
              {isCommentsOpen && (
                <CommentSection
                  post={post}
                  profile={profile}
                  preferences={preferences}
                  verificationMap={verificationMap}
                  isRestricted={isRestricted}
                  onAddComment={onAddComment}
                  onEditComment={onEditComment}
                  onReactComment={onSelectCommentReaction}
                  onTogglePinComment={onTogglePinComment}
                  onRequestDeleteComment={(pId, cId, preview) => {
                    setDeleteError(null);
                    setPendingDelete({
                      type: 'comment',
                      postId: pId,
                      commentId: cId,
                      previewText: preview,
                    });
                  }}
                  onReportTarget={onReportTarget}
                  onOpenLightbox={(images, index) =>
                    setLightboxState({ images, index })
                  }
                  onMentionClick={onMentionClick}
                  onOpenPublicProfile={onOpenPublicProfile}
                />
              )}
            </article>
          );
        })
      )}

      {/* Cursor Pagination Loader */}
      {hasMorePosts && onLoadMorePosts && (
        <div className="pt-2 flex justify-center">
          <button
            type="button"
            disabled={loadingMorePosts}
            onClick={onLoadMorePosts}
            className="min-h-[44px] px-6 rounded-xl bg-[#151422] hover:bg-[#1F1D33] border border-[#2E2A48] hover:border-[#A855F7]/60 text-xs font-bold text-[#C084FC] disabled:opacity-60 transition-colors"
          >
            {loadingMorePosts ? 'Cargando publicaciones...' : 'Cargar más publicaciones'}
          </button>
        </div>
      )}

      {/* Delete Confirmation Modal (Posts & Comments) */}
      <ConfirmDeleteModal
        isOpen={pendingDelete !== null}
        title={
          pendingDelete?.type === 'comment'
            ? '¿Eliminar comentario?'
            : '¿Eliminar publicación?'
        }
        description={
          pendingDelete?.type === 'comment'
            ? 'Tu comentario y sus archivos adjuntos se eliminarán permanentemente de esta publicación.'
            : 'Tu publicación y sus fotos adjuntas desaparecerán permanentemente de la comunidad.'
        }
        previewText={pendingDelete?.previewText}
        confirmLabel={
          pendingDelete?.type === 'comment'
            ? 'Eliminar comentario'
            : 'Eliminar publicación'
        }
        deleting={deletingTarget}
        error={deleteError}
        onCancel={() => {
          if (!deletingTarget) {
            setPendingDelete(null);
            setDeleteError(null);
          }
        }}
        onConfirm={handleConfirmDelete}
      />

      {/* Save Collections Modal */}
      <SaveCollectionModal
        isOpen={saveModalPost !== null}
        post={saveModalPost}
        collections={savedCollections}
        assignedCollectionIds={
          saveModalPost
            ? getCollectionsForPost(preferences, saveModalPost.id)
            : []
        }
        onToggleCollection={onTogglePostInCollection}
        onCreateCollection={onCreateCollection}
        onRemoveBookmark={onRemoveBookmark}
        onClose={() => setSaveModalPostId(null)}
      />

      {/* Share Post Modal */}
      <SharePostModal
        isOpen={shareModalPost !== null}
        post={shareModalPost}
        onRepostInHub={onRepostInHub}
        onSendToUser={onSendPostToUser}
        onRecordShareLink={onRecordShareLink}
        onClose={() => setShareModalPostId(null)}
      />

      {/* Post Analytics Modal */}
      <PostAnalyticsModal
        isOpen={analyticsPost !== null}
        post={analyticsPost}
        onClose={() => setAnalyticsPostId(null)}
      />

      {/* Edit History Modal */}
      <PostEditHistoryModal
        isOpen={historyPost !== null}
        post={historyPost}
        onClose={() => setHistoryPostId(null)}
      />

      {/* Full-Screen Multi-Image Lightbox */}
      <ImageLightboxModal
        isOpen={lightboxState !== null}
        images={lightboxState?.images ?? []}
        altTexts={lightboxState?.altTexts}
        initialIndex={lightboxState?.index ?? 0}
        onClose={() => setLightboxState(null)}
      />
    </div>
  );
};
