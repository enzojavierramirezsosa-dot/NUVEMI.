import React, { useMemo, useState } from 'react';
import {
  Check,
  CornerDownRight,
  Flag,
  ImagePlus,
  Lock,
  Pencil,
  Pin,
  PinOff,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CommentSortMode,
  CommunityPost,
  PostComment,
  ReactionType,
  UserPreferences,
  UserProfile,
  VerificationRecord,
} from '../types/zanderhub';
import { resizeImageForUpload } from '../utils/cbzParser';
import { getEffectiveVerificationTier } from '../utils/zanderLogic';
import {
  getTotalReactionsCount,
  MAX_COMMENT_IMAGES,
  normalizeReactionCounts,
  sortTopLevelComments,
} from '../utils/sisLogic';
import {
  buildChainedRepliesMap,
  canUserCommentOnPost,
} from '../utils/publishingLogic';
import { UserAvatar, VerifiedBadge } from './MangaArtwork';
import { ReactionPicker } from './ReactionPicker';
import { CommentReactionsModal } from './CommentReactionsModal';
import type { ReportTargetDraft } from './ReportModal';

export interface CommentImageDraft {
  id: string;
  blob?: Blob;
  dataUrl: string;
}

interface CommentSectionProps {
  post: CommunityPost;
  profile: UserProfile;
  preferences: UserPreferences;
  verificationMap: Record<string, VerificationRecord>;
  isRestricted: boolean;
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
  onReactComment: (
    postId: string,
    commentId: string,
    reaction: ReactionType
  ) => void;
  onTogglePinComment?: (postId: string, commentId: string) => void;
  onRequestDeleteComment: (
    postId: string,
    commentId: string,
    previewText: string
  ) => void;
  onReportTarget?: (target: ReportTargetDraft) => void;
  onOpenLightbox: (images: string[], index: number) => void;
  onMentionClick?: (handle: string) => void;
  onOpenPublicProfile?: (target: { uid?: string; handle: string }) => void;
}

const SORT_OPTIONS: { id: CommentSortMode; label: string }[] = [
  { id: 'relevant', label: 'Relevantes' },
  { id: 'recent', label: 'Recientes' },
  { id: 'popular', label: 'Populares' },
];

export const CommentSection: React.FC<CommentSectionProps> = ({
  post,
  profile,
  preferences,
  verificationMap,
  isRestricted,
  onAddComment,
  onEditComment,
  onReactComment,
  onTogglePinComment,
  onRequestDeleteComment,
  onReportTarget,
  onOpenLightbox,
  onMentionClick,
  onOpenPublicProfile,
}) => {
  const [sortMode, setSortMode] = useState<CommentSortMode>('relevant');
  const [draftText, setDraftText] = useState('');
  const [draftImages, setDraftImages] = useState<CommentImageDraft[]>([]);
  const [replyTarget, setReplyTarget] = useState<{
    commentId: string;
    handle: string;
    author: string;
  } | null>(null);
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [inspectReactionsComment, setInspectReactionsComment] = useState<{
    id: string;
    author: string;
  } | null>(null);

  const [preparingMedia, setPreparingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editImages, setEditImages] = useState<CommentImageDraft[]>([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const isCurrentUserPostAuthor =
    post.authorId && profile.uid
      ? post.authorId === profile.uid
      : post.handle.toLowerCase() === profile.handle.toLowerCase();

  const commentPermission = useMemo(
    () => canUserCommentOnPost(post, profile, preferences),
    [post, profile, preferences]
  );

  const threads = useMemo(() => {
    const { topLevel, repliesByRoot } = buildChainedRepliesMap(post.comments);
    const sorted = sortTopLevelComments(
      topLevel,
      sortMode,
      post.authorId,
      post.handle,
      repliesByRoot
    );
    if (post.pinnedCommentId) {
      sorted.sort((a, b) => {
        if (a.id === post.pinnedCommentId) return -1;
        if (b.id === post.pinnedCommentId) return 1;
        return 0;
      });
    }
    return sorted.map((comment) => ({
      comment,
      replies: repliesByRoot.get(comment.id) ?? [],
    }));
  }, [post.comments, sortMode, post.authorId, post.handle, post.pinnedCommentId]);

  const renderTextWithMentions = (text: string) => {
    const parts = text.split(/(@[A-Za-z0-9_.-]{2,32})/g);
    return parts.map((part, idx) => {
      if (part.startsWith('@') && part.length > 2) {
        return (
          <button
            key={`${part}-${idx}`}
            type="button"
            onClick={() => onMentionClick?.(part)}
            className="text-[#C084FC] hover:text-[#E9D5FF] font-semibold hover:underline transition-colors"
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const prepareFilesForList = async (
    files: File[],
    existing: CommentImageDraft[],
    onApply: (next: CommentImageDraft[]) => void,
    onErr: (msg: string | null) => void
  ) => {
    const remainingSlots = MAX_COMMENT_IMAGES - existing.length;
    if (remainingSlots <= 0) {
      onErr(`Puedes adjuntar como máximo ${MAX_COMMENT_IMAGES} imágenes.`);
      return;
    }
    const validFiles = files
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remainingSlots);
    if (validFiles.length === 0) {
      onErr('Selecciona archivos de imagen válidos (.png, .jpg, .webp).');
      return;
    }

    setPreparingMedia(true);
    onErr(null);
    try {
      const prepared = await Promise.all(
        validFiles.map(async (file, i) => {
          const res = await resizeImageForUpload(file, 880);
          return {
            id: `img-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            blob: res.blob,
            dataUrl: res.dataUrl,
          } satisfies CommentImageDraft;
        })
      );
      onApply([...existing, ...prepared]);
    } catch {
      onErr('No pudimos preparar alguna de las imágenes seleccionadas.');
    } finally {
      setPreparingMedia(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || preparingMedia || !commentPermission.allowed) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const err = await onAddComment(post.id, {
        text: draftText,
        images: draftImages,
        parentCommentId: replyTarget?.commentId,
        replyToHandle: replyTarget?.handle,
      });
      if (err) {
        setFormError(err);
        return;
      }
      setDraftText('');
      setDraftImages([]);
      setReplyTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (comment: PostComment) => {
    setEditingCommentId(comment.id);
    setEditText(comment.text);
    setEditImages(
      (comment.imageUrls ?? []).map((url, idx) => ({
        id: `existing-${comment.id}-${idx}`,
        dataUrl: url,
      }))
    );
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    if (savingEdit || preparingMedia) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      const err = await onEditComment(post.id, commentId, {
        text: editText,
        images: editImages,
      });
      if (err) {
        setEditError(err);
        return;
      }
      setEditingCommentId(null);
      setEditText('');
      setEditImages([]);
    } finally {
      setSavingEdit(false);
    }
  };

  const renderSingleComment = (
    comment: PostComment,
    options: { depth: 0 | 1 | 2 }
  ) => {
    const isOwnComment =
      comment.authorId && profile.uid
        ? comment.authorId === profile.uid
        : comment.handle.toLowerCase() === profile.handle.toLowerCase();
    const isPostAuthor =
      post.authorId && comment.authorId
        ? post.authorId === comment.authorId
        : post.handle.toLowerCase() === comment.handle.toLowerCase();
    const isPinned = post.pinnedCommentId === comment.id;
    const isEditing = editingCommentId === comment.id;
    const commentImages = comment.imageUrls ?? [];
    const totalReactions = getTotalReactionsCount(
      normalizeReactionCounts(comment.reactionCounts, comment.likes, 0)
    );

    const indentClass =
      options.depth === 2
        ? 'pl-7 sm:pl-10 pt-2'
        : options.depth === 1
        ? 'pl-3.5 sm:pl-5 pt-2'
        : '';

    return (
      <div key={comment.id} className={`flex gap-2.5 ${indentClass}`}>
        <div className="shrink-0 pt-0.5">
          <button
            type="button"
            onClick={() => {
              const targetUid = isOwnComment ? profile.uid : comment.authorId;
              if (onOpenPublicProfile) {
                onOpenPublicProfile({ uid: targetUid, handle: comment.handle });
              } else {
                onMentionClick?.(comment.handle);
              }
            }}
            aria-label={`Ver perfil de ${isOwnComment ? profile.name : comment.author}`}
            className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
          >
            <UserAvatar
              avatarId={isOwnComment ? profile.avatarId : comment.avatarId}
              name={isOwnComment ? profile.name : comment.author}
              avatarImageUrl={
                isOwnComment ? profile.avatarImageUrl : comment.avatarImageUrl
              }
              size="sm"
            />
          </button>
        </div>

        <div className="flex-1 min-w-0">
          <div
            className={`rounded-xl p-3 border ${
              isPinned
                ? 'bg-[#1D1B3F] border-[#A855F7]/55'
                : isPostAuthor
                ? 'bg-[#171535] border-[#A855F7]/30'
                : 'bg-[#100F1A] border-white/5'
            }`}
          >
            {isPinned && (
              <p className="text-[11px] font-bold text-[#C084FC] mb-1.5 inline-flex items-center gap-1">
                <Pin className="w-3 h-3" />
                <span>Comentario destacado por el autor</span>
              </p>
            )}

            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs min-w-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const targetUid = isOwnComment ? profile.uid : comment.authorId;
                    if (onOpenPublicProfile) {
                      onOpenPublicProfile({ uid: targetUid, handle: comment.handle });
                    } else {
                      onMentionClick?.(comment.handle);
                    }
                  }}
                  className="font-semibold text-white hover:text-[#C084FC] truncate transition-colors text-left"
                >
                  {isOwnComment ? profile.name : comment.author}
                </button>
                <VerifiedBadge
                  tier={
                    isOwnComment
                      ? getEffectiveVerificationTier(profile)
                      : comment.authorId && verificationMap[comment.authorId]
                      ? verificationMap[comment.authorId].verifiedTier
                      : comment.authorVerifiedTier
                  }
                  badgeLabel={
                    isOwnComment
                      ? profile.verificationNote
                      : comment.authorId && verificationMap[comment.authorId]
                      ? verificationMap[comment.authorId].badgeLabel
                      : undefined
                  }
                  size="sm"
                />
                {isPostAuthor && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#C084FC]">
                    · Autor
                  </span>
                )}
                <span className="text-slate-400 whitespace-nowrap">
                  · {comment.createdAtLabel}
                </span>
                {comment.editedAtMs && (
                  <span className="text-[11px] text-slate-500">(editado)</span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {options.depth === 0 && isCurrentUserPostAuthor && onTogglePinComment && (
                  <button
                    type="button"
                    onClick={() => onTogglePinComment(post.id, comment.id)}
                    title={isPinned ? 'Desfijar comentario' : 'Destacar comentario'}
                    aria-label={isPinned ? 'Desfijar comentario' : 'Destacar comentario'}
                    className={`min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg transition-colors ${
                      isPinned
                        ? 'text-[#C084FC] bg-[#A855F7]/10'
                        : 'text-slate-400 hover:text-[#C084FC] hover:bg-white/5'
                    }`}
                  >
                    {isPinned ? (
                      <PinOff className="w-3.5 h-3.5" />
                    ) : (
                      <Pin className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                {isOwnComment ? (
                  <>
                    <button
                      type="button"
                      title="Editar comentario"
                      aria-label="Editar comentario"
                      onClick={() =>
                        isEditing ? setEditingCommentId(null) : startEditing(comment)
                      }
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#C084FC] hover:bg-white/5 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Eliminar comentario"
                      aria-label="Eliminar comentario"
                      onClick={() => {
                        const preview = comment.text.trim()
                          ? comment.text.length > 110
                            ? `${comment.text.slice(0, 107).trimEnd()}...`
                            : comment.text
                          : `Comentario con ${commentImages.length} imagen(es)`;
                        onRequestDeleteComment(post.id, comment.id, preview);
                      }}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  onReportTarget && (
                    <button
                      type="button"
                      title="Denunciar comentario"
                      aria-label={`Denunciar comentario de ${comment.author}`}
                      onClick={() => {
                        const resolvedTier =
                          comment.authorId && verificationMap[comment.authorId]
                            ? verificationMap[comment.authorId].verifiedTier
                            : comment.authorVerifiedTier;
                        onReportTarget({
                          targetType: 'comment',
                          targetId: comment.id,
                          postId: post.id,
                          commentId: comment.id,
                          targetUid: comment.authorId || comment.handle,
                          targetAuthorName: comment.author,
                          targetHandle: comment.handle,
                          targetVerifiedTier: resolvedTier,
                          targetPreview: comment.text.slice(0, 200) || '[Imagen]',
                        });
                      }}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            </div>

            {isEditing ? (
              <form
                onSubmit={(e) => handleSaveEdit(e, comment.id)}
                className="mt-2 space-y-2"
              >
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editText}
                  onChange={(e) => {
                    setEditText(e.target.value);
                    if (editError) setEditError(null);
                  }}
                  className="w-full rounded-lg bg-[#0E0D16] border border-[#2E2A48] p-2.5 text-sm text-white focus:outline-none focus:border-[#A855F7] resize-none"
                />
                {editImages.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {editImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative w-16 h-16 rounded-lg overflow-hidden border border-white/15"
                      >
                        <img
                          src={img.dataUrl}
                          alt="Adjunto en edición"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditImages((prev) =>
                              prev.filter((item) => item.id !== img.id)
                            )
                          }
                          aria-label="Quitar imagen del comentario"
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {editError && (
                  <p className="text-xs text-rose-400" role="alert">
                    {editError}
                  </p>
                )}
                <div className="flex items-center justify-between gap-2">
                  <label className="min-h-[34px] px-2.5 rounded-lg bg-[#0E0D16] border border-[#2E2A48] text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1.5 cursor-pointer hover:border-[#A855F7]">
                    <ImagePlus className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Imagen ({editImages.length}/{MAX_COMMENT_IMAGES})</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={editImages.length >= MAX_COMMENT_IMAGES || savingEdit}
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        if (files.length > 0) {
                          void prepareFilesForList(
                            files,
                            editImages,
                            setEditImages,
                            setEditError
                          );
                        }
                      }}
                      className="sr-only"
                    />
                  </label>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => setEditingCommentId(null)}
                      className="min-h-[34px] px-3 rounded-lg text-xs text-slate-300 hover:bg-white/10"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit || preparingMedia}
                      className="min-h-[34px] px-3 rounded-lg bg-[#7C3AED] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savingEdit ? 'Guardando...' : 'Guardar'}</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <>
                {comment.replyToHandle && options.depth >= 1 && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    En respuesta a{' '}
                    <span className="text-[#C084FC] font-medium">
                      {comment.replyToHandle}
                    </span>
                  </p>
                )}

                {comment.text.trim().length > 0 && (
                  <p className="mt-1.5 text-sm text-slate-200 leading-snug whitespace-pre-line">
                    {renderTextWithMentions(comment.text)}
                  </p>
                )}

                {commentImages.length > 0 && (
                  <div
                    className={`mt-2 grid gap-2 ${
                      commentImages.length === 1
                        ? 'grid-cols-1 max-w-sm'
                        : commentImages.length === 2
                        ? 'grid-cols-2 max-w-md'
                        : 'grid-cols-3 max-w-lg'
                    }`}
                  >
                    {commentImages.map((src, imgIdx) => (
                      <button
                        key={`${comment.id}-img-${imgIdx}`}
                        type="button"
                        onClick={() => onOpenLightbox(commentImages, imgIdx)}
                        aria-label={`Ampliar imagen ${imgIdx + 1} de ${comment.author}`}
                        className="rounded-xl overflow-hidden border border-white/10 bg-[#0E0D16] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A855F7]"
                      >
                        <img
                          src={src}
                          alt={`Imagen adjunta de ${comment.author}`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className={`w-full object-cover ${
                            commentImages.length === 1 ? 'max-h-60' : 'h-28 sm:h-32'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {!isEditing && (
              <div className="mt-2 pt-1.5 border-t border-white/5 flex items-center gap-2 flex-wrap">
                <ReactionPicker
                  variant="comment"
                  reactionCounts={comment.reactionCounts}
                  fallbackLikes={comment.likes}
                  myReaction={comment.myReaction ?? (comment.likedByMe ? 'like' : null)}
                  targetLabel={`comentario de ${comment.author}`}
                  onSelectReaction={(reaction) =>
                    onReactComment(post.id, comment.id, reaction)
                  }
                />

                {totalReactions > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setInspectReactionsComment({
                        id: comment.id,
                        author: isOwnComment ? profile.name : comment.author,
                      })
                    }
                    className="min-h-[30px] px-2 rounded-lg text-[11px] font-medium text-slate-400 hover:text-[#C084FC] hover:bg-white/5 transition-colors"
                  >
                    Ver reacciones
                  </button>
                )}

                {!isRestricted && commentPermission.allowed && (
                  <button
                    type="button"
                    onClick={() =>
                      setReplyTarget({
                        commentId: comment.id,
                        handle: comment.handle,
                        author: isOwnComment ? profile.name : comment.author,
                      })
                    }
                    className="min-h-[32px] px-2 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-[#C084FC] hover:bg-white/5 inline-flex items-center gap-1 transition-colors"
                  >
                    <CornerDownRight className="w-3.5 h-3.5" />
                    <span>Responder</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mt-3 pt-3 border-t border-white/10 space-y-3">
      {/* Sort Controls */}
      {post.comments.length > 1 && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] font-medium text-slate-400 tabular-nums">
            {post.comments.length}{' '}
            {post.comments.length === 1 ? 'comentario' : 'comentarios'}
          </span>
          <div
            className="inline-flex items-center gap-1 bg-[#0E0D16] border border-[#27243D] rounded-lg p-0.5"
            role="tablist"
            aria-label="Ordenar comentarios"
          >
            {SORT_OPTIONS.map((opt) => {
              const active = sortMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSortMode(opt.id)}
                  className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#7C3AED] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Threaded Comments */}
      {threads.length === 0 ? (
        <p className="text-xs text-slate-400">
          {commentPermission.allowed
            ? 'Sé el primero en comentar este tema o compartir una imagen.'
            : 'No hay comentarios en esta publicación.'}
        </p>
      ) : (
        <div className="space-y-3">
          {threads.map(({ comment, replies }) => {
            const isExpanded = !!expandedThreads[comment.id];
            const visibleReplies =
              replies.length > 2 && !isExpanded ? replies.slice(-2) : replies;
            const hiddenCount = replies.length - visibleReplies.length;

            return (
              <div key={comment.id} className="space-y-1">
                {renderSingleComment(comment, { depth: 0 })}
                {replies.length > 0 && (
                  <div className="space-y-1">
                    {hiddenCount > 0 && (
                      <div className="pl-3.5 sm:pl-5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedThreads((prev) => ({
                              ...prev,
                              [comment.id]: true,
                            }))
                          }
                          className="text-xs font-semibold text-[#C084FC] hover:underline"
                        >
                          Ver {hiddenCount}{' '}
                          {hiddenCount === 1
                            ? 'respuesta anterior'
                            : 'respuestas anteriores'}
                        </button>
                      </div>
                    )}
                    {visibleReplies.map((item) =>
                      renderSingleComment(item.comment, { depth: item.depth })
                    )}
                    {replies.length > 2 && isExpanded && (
                      <div className="pl-3.5 sm:pl-5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedThreads((prev) => ({
                              ...prev,
                              [comment.id]: false,
                            }))
                          }
                          className="text-xs text-slate-400 hover:text-white underline"
                        >
                          Ocultar respuestas
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Multimedia Comment & Reply Composer */}
      {isRestricted ? (
        <p className="text-xs text-rose-300">
          Los comentarios están limitados mientras dure tu restricción temporal.
        </p>
      ) : !commentPermission.allowed ? (
        <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-300">
          <Lock className="w-4 h-4 text-[#C084FC] shrink-0" />
          <span>{commentPermission.reason}</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2">
          {replyTarget && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#100F1A] border border-[#A855F7]/30 text-xs">
              <span className="text-slate-300 truncate">
                Respondiendo a{' '}
                <strong className="text-[#C084FC]">{replyTarget.handle}</strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="Cancelar respuesta"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {draftImages.length > 0 && (
            <div className="flex flex-wrap gap-2 p-2 rounded-xl bg-[#0E0D16] border border-[#2E2A48]">
              {draftImages.map((img) => (
                <div
                  key={img.id}
                  className="relative w-20 h-20 rounded-lg overflow-hidden border border-white/15"
                >
                  <img
                    src={img.dataUrl}
                    alt="Vista previa antes de publicar"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraftImages((prev) =>
                        prev.filter((item) => item.id !== img.id)
                      )
                    }
                    aria-label="Quitar imagen adjunta"
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/80 text-white flex items-center justify-center hover:bg-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <label htmlFor={`comment-${post.id}`} className="sr-only">
                Escribe un comentario
              </label>
              <input
                id={`comment-${post.id}`}
                type="text"
                maxLength={500}
                disabled={submitting}
                value={draftText}
                onPaste={(e) => {
                  const items = Array.from(e.clipboardData?.items ?? []);
                  const files = items
                    .filter((item) => item.type.startsWith('image/'))
                    .map((item) => item.getAsFile())
                    .filter((f): f is File => f !== null);
                  if (files.length > 0) {
                    e.preventDefault();
                    void prepareFilesForList(
                      files,
                      draftImages,
                      setDraftImages,
                      setFormError
                    );
                  }
                }}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={
                  replyTarget
                    ? `Responder a ${replyTarget.handle} (puedes adjuntar imágenes)...`
                    : 'Escribe un comentario o menciona con @usuario...'
                }
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7] disabled:opacity-60"
              />
              {draftText.length >= 350 && (
                <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-400 text-right">
                  {draftText.length}/500
                </p>
              )}
              {formError && (
                <p className="mt-1 text-xs text-rose-400" role="alert">
                  {formError}
                </p>
              )}
            </div>

            <label
              htmlFor={`comment-media-${post.id}`}
              title={`Adjuntar hasta ${MAX_COMMENT_IMAGES} imágenes`}
              className={`min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-[#A855F7] text-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0 ${
                draftImages.length >= MAX_COMMENT_IMAGES || submitting
                  ? 'opacity-45 pointer-events-none'
                  : ''
              }`}
            >
              <ImagePlus className="w-4 h-4 text-[#C084FC]" />
              {draftImages.length > 0 && (
                <span className="text-[11px] font-mono tabular-nums">
                  {draftImages.length}/{MAX_COMMENT_IMAGES}
                </span>
              )}
              <input
                id={`comment-media-${post.id}`}
                type="file"
                accept="image/*"
                multiple
                disabled={
                  draftImages.length >= MAX_COMMENT_IMAGES ||
                  submitting ||
                  preparingMedia
                }
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (files.length > 0) {
                    void prepareFilesForList(
                      files,
                      draftImages,
                      setDraftImages,
                      setFormError
                    );
                  }
                }}
                className="sr-only"
              />
            </label>

            <button
              type="submit"
              disabled={
                submitting ||
                preparingMedia ||
                (draftText.trim().length === 0 && draftImages.length === 0)
              }
              aria-label={`Enviar comentario a ${post.author}`}
              className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white font-semibold text-sm inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">
                {submitting ? 'Enviando...' : 'Enviar'}
              </span>
            </button>
          </div>
        </form>
      )}

      <CommentReactionsModal
        isOpen={inspectReactionsComment !== null}
        postId={post.id}
        commentId={inspectReactionsComment?.id ?? null}
        commentAuthor={inspectReactionsComment?.author}
        onClose={() => setInspectReactionsComment(null)}
      />
    </div>
  );
};
