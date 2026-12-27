import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart2,
  BookOpen,
  CalendarClock,
  Eye,
  EyeOff,
  FileEdit,
  ImagePlus,
  Link2,
  Lock,
  Pencil,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CommentPolicy,
  CommunityPost,
  MangaSeries,
  PostDraftDoc,
  PostSpoilerConfig,
  PostType,
  UserProfile,
} from '../types/zanderhub';
import { resizeImageForUpload } from '../utils/cbzParser';
import { extractHashtags, getEffectiveVerificationTier } from '../utils/zanderLogic';
import {
  COMMENT_POLICY_OPTIONS,
  createPollPayload,
  getPostTypeMeta,
  MAX_POLL_OPTIONS,
  MAX_POST_IMAGES,
  MAX_RELATED_POSTS,
  POST_TYPE_CATALOG,
} from '../utils/publishingLogic';
import { UserAvatar, VerifiedBadge } from './MangaArtwork';
import { ImageCarousel } from './ImageCarousel';
import { SpoilerContent } from './SpoilerContent';
import { PollCard } from './PollCard';

export interface ComposerPhotoDraft {
  id: string;
  blob?: Blob;
  dataUrl: string;
  alt: string;
}

interface CreatePostModalProps {
  isOpen: boolean;
  profile: UserProfile;
  library: MangaSeries[];
  availablePosts: CommunityPost[];
  editingPost?: CommunityPost | null;
  drafts: PostDraftDoc[];
  initialTab?: 'compose' | 'drafts';
  onClose: () => void;
  onSubmitPost: (input: {
    content: string;
    postType: PostType;
    photos: ComposerPhotoDraft[];
    imageAlts: string[];
    spoiler?: PostSpoilerConfig;
    poll?: {
      question?: string;
      options: string[];
      durationHours: number | null;
    };
    commentPolicy: CommentPolicy;
    relatedPostIds: string[];
    linkedMangaId?: string;
    draftIdToRemove?: string;
  }) => Promise<string | null>;
  onSubmitEdit: (
    postId: string,
    patch: {
      content: string;
      postType: PostType;
      spoiler?: PostSpoilerConfig;
      imageAlts: string[];
      commentPolicy: CommentPolicy;
      relatedPostIds: string[];
      linkedMangaId?: string;
    }
  ) => Promise<string | null>;
  onSaveDraft: (
    draft: Omit<PostDraftDoc, 'id' | 'updatedAtMs'> & {
      id?: string;
      photos?: ComposerPhotoDraft[];
    }
  ) => Promise<string | null>;
  onDeleteDraft: (draftId: string) => Promise<void>;
  onPublishDraftNow: (draft: PostDraftDoc) => Promise<string | null>;
}

function toDatetimeLocalValue(ms?: number): string {
  const target = ms && ms > Date.now() ? new Date(ms) : new Date(Date.now() + 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(
    target.getDate()
  )}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  profile,
  library,
  availablePosts,
  editingPost = null,
  drafts,
  initialTab = 'compose',
  onClose,
  onSubmitPost,
  onSubmitEdit,
  onSaveDraft,
  onDeleteDraft,
  onPublishDraftNow,
}) => {
  const [modalTab, setModalTab] = useState<'compose' | 'drafts'>(initialTab);
  const [activeDraftId, setActiveDraftId] = useState<string | undefined>(undefined);

  const [postType, setPostType] = useState<PostType>('discussion');
  const [content, setContent] = useState('');
  const [photos, setPhotos] = useState<ComposerPhotoDraft[]>([]);
  const [linkedMangaId, setLinkedMangaId] = useState<string>('');
  const [commentPolicy, setCommentPolicy] = useState<CommentPolicy>('everyone');
  const [relatedPostIds, setRelatedPostIds] = useState<string[]>([]);

  const [spoilerEnabled, setSpoilerEnabled] = useState(false);
  const [spoilerLabel, setSpoilerLabel] = useState('');
  const [spoilerHideText, setSpoilerHideText] = useState(true);
  const [spoilerHideImages, setSpoilerHideImages] = useState(true);

  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDurationHours, setPollDurationHours] = useState<number | null>(24);

  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleValue, setScheduleValue] = useState(() => toDatetimeLocalValue());

  const [error, setError] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [composeSubMode, setComposeSubMode] = useState<'edit' | 'preview'>('edit');

  const isEditingMode = Boolean(editingPost);

  const resetAll = () => {
    setActiveDraftId(undefined);
    setComposeSubMode('edit');
    setPostType('discussion');
    setContent('');
    setPhotos([]);
    setLinkedMangaId('');
    setCommentPolicy('everyone');
    setRelatedPostIds([]);
    setSpoilerEnabled(false);
    setSpoilerLabel('');
    setSpoilerHideText(true);
    setSpoilerHideImages(true);
    setPollEnabled(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollDurationHours(24);
    setScheduleEnabled(false);
    setScheduleValue(toDatetimeLocalValue());
    setShowAdvanced(false);
    setError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    setModalTab(editingPost ? 'compose' : initialTab);
    if (editingPost) {
      setActiveDraftId(undefined);
      setPostType(editingPost.postType ?? 'discussion');
      setContent(editingPost.content);
      setPhotos(
        editingPost.imageUrls.map((url, idx) => ({
          id: `edit-img-${idx}`,
          dataUrl: url,
          alt: editingPost.imageAlts?.[idx] ?? '',
        }))
      );
      setLinkedMangaId(editingPost.linkedMangaId ?? '');
      setCommentPolicy(editingPost.commentPolicy ?? 'everyone');
      setRelatedPostIds(editingPost.relatedPostIds ?? []);
      setSpoilerEnabled(Boolean(editingPost.spoiler?.enabled));
      setSpoilerLabel(editingPost.spoiler?.warningLabel ?? '');
      setSpoilerHideText(editingPost.spoiler?.hideText !== false);
      setSpoilerHideImages(editingPost.spoiler?.hideImages !== false);
      setPollEnabled(false);
      setScheduleEnabled(false);
      setShowAdvanced(
        Boolean(
          editingPost.commentPolicy !== 'everyone' ||
            (editingPost.relatedPostIds && editingPost.relatedPostIds.length > 0) ||
            editingPost.linkedMangaId
        )
      );
      setComposeSubMode('edit');
      setError(null);
    } else {
      resetAll();
    }
  }, [isOpen, editingPost, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  const detectedHashtags = useMemo(() => extractHashtags(content), [content]);

  const linkablePosts = useMemo(
    () =>
      availablePosts
        .filter((p) => p.id !== editingPost?.id && p.content.trim().length > 0)
        .slice(0, 25),
    [availablePosts, editingPost?.id]
  );

  if (!isOpen) return null;

  const loadDraftIntoComposer = (draft: PostDraftDoc) => {
    setActiveDraftId(draft.id);
    setPostType(draft.postType);
    setContent(draft.content);
    setPhotos(
      draft.imageUrls.map((url, idx) => ({
        id: `draft-img-${idx}`,
        dataUrl: url,
        alt: draft.imageAlts[idx] ?? '',
      }))
    );
    setLinkedMangaId(draft.linkedMangaId ?? '');
    setCommentPolicy(draft.commentPolicy);
    setRelatedPostIds(draft.relatedPostIds ?? []);
    setSpoilerEnabled(Boolean(draft.spoiler?.enabled));
    setSpoilerLabel(draft.spoiler?.warningLabel ?? '');
    setSpoilerHideText(draft.spoiler?.hideText !== false);
    setSpoilerHideImages(draft.spoiler?.hideImages !== false);
    if (draft.poll) {
      setPollEnabled(true);
      setPollQuestion(draft.poll.question ?? '');
      setPollOptions(
        draft.poll.options.length >= 2 ? draft.poll.options : ['', '']
      );
      setPollDurationHours(draft.poll.durationHours);
    } else {
      setPollEnabled(false);
      setPollQuestion('');
      setPollOptions(['', '']);
    }
    if (draft.status === 'scheduled' && draft.scheduledForMs) {
      setScheduleEnabled(true);
      setScheduleValue(toDatetimeLocalValue(draft.scheduledForMs));
    } else {
      setScheduleEnabled(false);
    }
    setModalTab('compose');
    setError(null);
  };

  const processFiles = async (files: File[]) => {
    const remaining = MAX_POST_IMAGES - photos.length;
    if (remaining <= 0) {
      setError(`Puedes adjuntar como máximo ${MAX_POST_IMAGES} imágenes.`);
      return;
    }
    const valid = files.filter((f) => f.type.startsWith('image/')).slice(0, remaining);
    if (valid.length === 0) {
      setError('Selecciona archivos de imagen válidos (.png, .jpg, .webp).');
      return;
    }

    setProcessingPhoto(true);
    setError(null);
    try {
      const prepared = await Promise.all(
        valid.map(async (file, i) => {
          const res = await resizeImageForUpload(file, 960);
          return {
            id: `post-img-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            blob: res.blob,
            dataUrl: res.dataUrl,
            alt: '',
          } satisfies ComposerPhotoDraft;
        })
      );
      setPhotos((prev) => [...prev, ...prepared].slice(0, MAX_POST_IMAGES));
    } catch {
      setError('No pudimos preparar alguna de las imágenes seleccionadas.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length > 0) {
      await processFiles(files);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (isEditingMode || photos.length >= MAX_POST_IMAGES || processingPhoto || submitting) {
      return;
    }
    const items = Array.from(e.clipboardData?.items ?? []);
    const files = items
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);
    if (files.length > 0) {
      e.preventDefault();
      await processFiles(files);
    }
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= photos.length) return;
    setPhotos((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const buildSpoilerConfig = (): PostSpoilerConfig | undefined =>
    spoilerEnabled
      ? {
          enabled: true,
          warningLabel: spoilerLabel.trim().slice(0, 80) || undefined,
          hideText: spoilerHideText,
          hideImages: spoilerHideImages,
        }
      : undefined;

  const handleSaveAsDraftOrSchedule = async (status: 'draft' | 'scheduled') => {
    if (submitting || processingPhoto || isEditingMode) return;
    setSubmitting(true);
    setError(null);
    try {
      const scheduledForMs =
        status === 'scheduled' ? new Date(scheduleValue).getTime() : undefined;
      const err = await onSaveDraft({
        id: activeDraftId,
        status,
        content,
        postType,
        imageUrls: photos.map((p) => p.dataUrl),
        imageAlts: photos.map((p) => p.alt.trim().slice(0, 220)),
        photos,
        spoiler: buildSpoilerConfig(),
        poll: pollEnabled
          ? {
              question: pollQuestion.trim() || undefined,
              options: pollOptions,
              durationHours: pollDurationHours,
            }
          : undefined,
        commentPolicy,
        linkedMangaId: linkedMangaId || undefined,
        relatedPostIds,
        scheduledForMs,
      });
      if (err) {
        setError(err);
        return;
      }
      resetAll();
      setModalTab('drafts');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scheduleEnabled && !isEditingMode) {
      await handleSaveAsDraftOrSchedule('scheduled');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const spoiler = buildSpoilerConfig();
      const imageAlts = photos.map((p) => p.alt.trim().slice(0, 220));

      if (isEditingMode && editingPost) {
        const err = await onSubmitEdit(editingPost.id, {
          content,
          postType,
          spoiler,
          imageAlts,
          commentPolicy,
          relatedPostIds,
          linkedMangaId: linkedMangaId || undefined,
        });
        if (err) {
          setError(err);
          return;
        }
        resetAll();
        onClose();
        return;
      }

      const err = await onSubmitPost({
        content,
        postType,
        photos,
        imageAlts,
        spoiler,
        poll: pollEnabled
          ? {
              question: pollQuestion,
              options: pollOptions,
              durationHours: pollDurationHours,
            }
          : undefined,
        commentPolicy,
        relatedPostIds,
        linkedMangaId: linkedMangaId || undefined,
        draftIdToRemove: activeDraftId,
      });

      if (err) {
        setError(err);
        return;
      }
      resetAll();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const trimmedLen = content.trim().length;
  const validPollCount = pollOptions.filter((o) => o.trim().length > 0).length;
  const canSubmit =
    !processingPhoto &&
    !submitting &&
    (photos.length > 0
      ? trimmedLen >= 1
      : pollEnabled
      ? validPollCount >= 2 && trimmedLen >= 3
      : trimmedLen >= 3);

  const countToneClass =
    content.length >= 960
      ? 'text-rose-400'
      : content.length >= 850
      ? 'text-amber-300'
      : 'text-slate-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEditingMode ? 'Editar publicación' : 'Crear publicación'}
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#151422] border border-[#2E2A48] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 shrink-0 gap-3">
          {isEditingMode ? (
            <h2 className="text-base font-bold text-white">Editar publicación</h2>
          ) : (
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0E0D16] border border-[#27243D]"
              role="tablist"
              aria-label="Modo de redacción"
            >
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'compose'}
                onClick={() => setModalTab('compose')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  modalTab === 'compose'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Redactar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'drafts'}
                onClick={() => setModalTab('drafts')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                  modalTab === 'drafts'
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Borradores y programadas ({drafts.length})
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Cerrar creador de publicación"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-50 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {modalTab === 'drafts' && !isEditingMode ? (
          <div className="p-5 space-y-3 overflow-y-auto flex-1">
            {drafts.length === 0 ? (
              <div className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-white">
                  No tienes borradores ni publicaciones programadas
                </p>
                <p className="text-xs text-slate-400">
                  Guarda un borrador o programa una fecha desde la pestaña Redactar.
                </p>
                <button
                  type="button"
                  onClick={() => setModalTab('compose')}
                  className="min-h-[40px] px-4 rounded-xl bg-[#7C3AED] text-white text-xs font-bold"
                >
                  Volver a redactar
                </button>
              </div>
            ) : (
              drafts.map((draft) => (
                <div
                  key={draft.id}
                  className="rounded-xl bg-[#0E0D16] border border-[#27243D] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-bold ${
                        draft.status === 'scheduled'
                          ? 'text-[#C084FC]'
                          : 'text-slate-300'
                      }`}
                    >
                      {draft.status === 'scheduled' && draft.scheduledForMs
                        ? `Programada · ${new Date(draft.scheduledForMs).toLocaleString('es-ES')}`
                        : `Borrador · ${
                            POST_TYPE_CATALOG.find((t) => t.id === draft.postType)?.label ??
                            'Discusión'
                          }`}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {new Date(draft.updatedAtMs).toLocaleDateString('es-ES')}
                    </span>
                  </div>

                  <p className="text-xs text-slate-200 line-clamp-2 whitespace-pre-line">
                    {draft.content || '[Contenido multimedia / encuesta]'}
                  </p>

                  <div className="flex items-center justify-end gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void onDeleteDraft(draft.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                    <button
                      type="button"
                      onClick={() => loadDraftIntoComposer(draft)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#1F1D33] hover:bg-[#2B2846] text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <FileEdit className="w-3.5 h-3.5 text-[#C084FC]" />
                      Seguir editando
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setSubmitting(true);
                        const err = await onPublishDraftNow(draft);
                        setSubmitting(false);
                        if (err) {
                          setError(err);
                          return;
                        }
                        onClose();
                      }}
                      className="min-h-[36px] px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Publicar ahora
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
            {/* Edit vs Live Preview Mode Switcher */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0E0D16] border border-[#27243D]"
                role="tablist"
                aria-label="Edición o vista previa"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={composeSubMode === 'edit'}
                  onClick={() => setComposeSubMode('edit')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    composeSubMode === 'edit'
                      ? 'bg-[#1F1D33] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Pencil className="w-3.5 h-3.5 text-[#C084FC]" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={composeSubMode === 'preview'}
                  onClick={() => setComposeSubMode('preview')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    composeSubMode === 'preview'
                      ? 'bg-[#1F1D33] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 text-[#C084FC]" />
                  <span>Vista previa</span>
                </button>
              </div>
              {scheduleEnabled && !isEditingMode && (
                <span className="text-[11px] font-medium text-[#C084FC]">
                  Se programará para {new Date(scheduleValue).toLocaleString('es-ES')}
                </span>
              )}
            </div>

            {composeSubMode === 'preview' ? (
              <div className="rounded-2xl bg-[#0E0D16] border border-[#2E2A48] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    avatarId={profile.avatarId}
                    name={profile.name}
                    avatarImageUrl={profile.avatarImageUrl}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-white truncate">
                        {profile.name}
                      </span>
                      <VerifiedBadge
                        tier={getEffectiveVerificationTier(profile)}
                        badgeLabel={profile.verificationNote}
                        size="sm"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
                      <span>{profile.handle}</span>
                      <span aria-hidden="true">·</span>
                      <span>Ahora</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#C084FC]">
                        {getPostTypeMeta(postType).label}
                      </span>
                      {commentPolicy === 'followers' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Solo seguidores comentan</span>
                        </>
                      )}
                      {commentPolicy === 'disabled' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Comentarios cerrados</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <SpoilerContent
                  text={content.trim() || 'Escribe un texto para previsualizar cómo se verá tu publicación en el feed.'}
                  spoiler={buildSpoilerConfig()}
                  renderPlainText={(txt) => <span>{txt}</span>}
                />

                {photos.length > 0 && (
                  <ImageCarousel
                    images={photos.map((p) => p.dataUrl)}
                    altTexts={photos.map((p) => p.alt)}
                    authorName={profile.name}
                    spoiler={buildSpoilerConfig()}
                    onOpenLightbox={() => {}}
                  />
                )}

                {pollEnabled && !isEditingMode && (() => {
                  const previewPoll = createPollPayload({
                    question: pollQuestion,
                    options: pollOptions.map((o, idx) => o.trim() || `Opción ${idx + 1}`),
                    durationHours: pollDurationHours,
                  });
                  return previewPoll.poll ? (
                    <PollCard
                      poll={previewPoll.poll}
                      myVoteOptionId={null}
                      onVote={() => {}}
                    />
                  ) : null;
                })()}

                {linkedMangaId && (() => {
                  const manga = library.find((m) => m.id === linkedMangaId);
                  return manga ? (
                    <div className="pt-2 border-t border-white/10 text-xs text-slate-400">
                      Lectura vinculada:{' '}
                      <span className="text-slate-200 font-semibold">{manga.title}</span>
                    </div>
                  ) : null;
                })()}

                {relatedPostIds.length > 0 && (
                  <div className="rounded-xl bg-[#151422] border border-[#27243D] p-3 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-400 inline-flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[#C084FC]" />
                      <span>Publicaciones vinculadas ({relatedPostIds.length})</span>
                    </p>
                    {linkablePosts
                      .filter((p) => relatedPostIds.includes(p.id))
                      .map((rel) => (
                        <p key={rel.id} className="text-xs text-slate-300 truncate">
                          <span className="text-[#C084FC] font-semibold">{rel.author}</span> · {rel.content}
                        </p>
                      ))}
                  </div>
                )}
              </div>
            ) : (
            <>
            {/* Post Type Selector */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-300">
                Tipo de publicación
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {POST_TYPE_CATALOG.map((item) => {
                  const active = postType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPostType(item.id)}
                      title={item.description}
                      aria-pressed={active}
                      className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold border transition-colors truncate ${
                        active
                          ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                          : 'bg-[#0E0D16] border-[#2E2A48] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-3">
              <div className="shrink-0 pt-0.5 hidden sm:block">
                <UserAvatar
                  avatarId={profile.avatarId}
                  name={profile.name}
                  avatarImageUrl={profile.avatarImageUrl}
                  size="md"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-bold text-white truncate">
                      {profile.name}
                    </span>
                    <VerifiedBadge
                      tier={getEffectiveVerificationTier(profile)}
                      badgeLabel={profile.verificationNote}
                      size="sm"
                    />
                    <span className="text-xs text-slate-400 truncate">
                      {profile.handle}
                    </span>
                  </div>
                  <span className={`text-[11px] font-mono tabular-nums shrink-0 ${countToneClass}`}>
                    {content.length}/1000
                  </span>
                </div>

                <div>
                  <label htmlFor="post-content-input" className="sr-only">
                    Contenido de tu publicación
                  </label>
                  <textarea
                    id="post-content-input"
                    rows={4}
                    maxLength={1000}
                    value={content}
                    onPaste={handlePaste}
                    onChange={(e) => {
                      setContent(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Comparte una opinión, reseña o teoría (#OnePiece #Seinen). Usa ||texto oculto|| para spoilers puntuales..."
                    className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#A855F7] resize-none"
                  />
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400 flex-wrap">
                    <span>Tip: envuelve texto con ||así|| para ocultarlo como spoiler</span>
                    {detectedHashtags.length > 0 && (
                      <span className="text-[#C084FC] font-medium truncate">
                        {detectedHashtags.join(' ')}
                      </span>
                    )}
                  </div>
                </div>

                {/* Multi-image Carousel Previews + Alt text */}
                {photos.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {photos.map((img, idx) => (
                        <div
                          key={img.id}
                          className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-2 space-y-2"
                        >
                          <div className="relative rounded-lg overflow-hidden bg-black/40 h-36">
                            <img
                              src={img.dataUrl}
                              alt={img.alt || `Imagen adjunta ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono tabular-nums">
                              {idx + 1}/{photos.length}
                            </span>
                            {!isEditingMode && (
                              <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                                {idx > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => movePhoto(idx, -1)}
                                    aria-label={`Mover imagen ${idx + 1} a la izquierda`}
                                    className="w-7 h-7 rounded-lg bg-black/75 text-white flex items-center justify-center hover:bg-black"
                                  >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {idx < photos.length - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => movePhoto(idx, 1)}
                                    aria-label={`Mover imagen ${idx + 1} a la derecha`}
                                    className="w-7 h-7 rounded-lg bg-black/75 text-white flex items-center justify-center hover:bg-black"
                                  >
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() =>
                                    setPhotos((prev) =>
                                      prev.filter((item) => item.id !== img.id)
                                    )
                                  }
                                  aria-label={`Quitar imagen ${idx + 1}`}
                                  className="w-7 h-7 rounded-lg bg-black/80 text-white flex items-center justify-center hover:bg-rose-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          <input
                            type="text"
                            maxLength={220}
                            value={img.alt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPhotos((prev) =>
                                prev.map((item) =>
                                  item.id === img.id ? { ...item, alt: val } : item
                                )
                              );
                            }}
                            placeholder={`Texto alternativo ALT para imagen ${idx + 1} (opcional)`}
                            className="w-full min-h-[34px] px-2.5 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quick Feature Toggles Bar */}
                <div className="flex items-center gap-2 flex-wrap">
                  {!isEditingMode && photos.length < MAX_POST_IMAGES && (
                    <>
                      <label
                        htmlFor="multi-post-photo-upload"
                        className="min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-[#A855F7] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <ImagePlus className="w-4 h-4 text-[#C084FC]" />
                        <span>
                          {processingPhoto
                            ? 'Preparando...'
                            : `Fotos (${photos.length}/${MAX_POST_IMAGES})`}
                        </span>
                      </label>
                      <input
                        id="multi-post-photo-upload"
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={processingPhoto || submitting}
                        onChange={handlePhotoChange}
                        className="sr-only"
                      />
                    </>
                  )}

                  {!isEditingMode && (
                    <button
                      type="button"
                      aria-pressed={pollEnabled}
                      onClick={() => setPollEnabled((v) => !v)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        pollEnabled
                          ? 'bg-[#A855F7]/15 border-[#A855F7] text-[#C084FC]'
                          : 'bg-[#0E0D16] border-[#2E2A48] text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <BarChart2 className="w-4 h-4" />
                      <span>Encuesta</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-pressed={spoilerEnabled}
                    onClick={() => setSpoilerEnabled((v) => !v)}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      spoilerEnabled
                        ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                        : 'bg-[#0E0D16] border-[#2E2A48] text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <EyeOff className="w-4 h-4" />
                    <span>Spoiler</span>
                  </button>

                  {!isEditingMode && (
                    <button
                      type="button"
                      aria-pressed={scheduleEnabled}
                      onClick={() => setScheduleEnabled((v) => !v)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        scheduleEnabled
                          ? 'bg-[#A855F7]/15 border-[#A855F7] text-[#C084FC]'
                          : 'bg-[#0E0D16] border-[#2E2A48] text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <CalendarClock className="w-4 h-4" />
                      <span>Programar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-expanded={showAdvanced}
                    onClick={() => setShowAdvanced((v) => !v)}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      showAdvanced
                        ? 'bg-[#1F1D33] border-[#A855F7]/60 text-white'
                        : 'bg-[#0E0D16] border-[#2E2A48] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5 text-[#C084FC]" />
                    <span>Opciones de autor</span>
                  </button>
                </div>

                {/* Spoiler Configuration Panel */}
                {spoilerEnabled && (
                  <div className="rounded-xl bg-[#0E0D16] border border-amber-400/35 p-3.5 space-y-2.5">
                    <p className="text-xs font-bold text-amber-300">
                      Aviso y protección de spoilers
                    </p>
                    <input
                      type="text"
                      maxLength={80}
                      value={spoilerLabel}
                      onChange={(e) => setSpoilerLabel(e.target.value)}
                      placeholder="Etiqueta del spoiler (ej. Capítulo 1120 de One Piece)"
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                    />
                    <div className="flex items-center gap-4 flex-wrap text-xs text-slate-300">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={spoilerHideText}
                          onChange={(e) => setSpoilerHideText(e.target.checked)}
                          className="accent-[#9333EA]"
                        />
                        <span>Ocultar texto</span>
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={spoilerHideImages}
                          onChange={(e) => setSpoilerHideImages(e.target.checked)}
                          className="accent-[#9333EA]"
                        />
                        <span>Difuminar imágenes</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Poll Builder Panel */}
                {pollEnabled && !isEditingMode && (
                  <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-white">
                        Encuesta interactiva (2 a 4 opciones)
                      </p>
                      <select
                        aria-label="Duración de la encuesta"
                        value={pollDurationHours === null ? 'none' : String(pollDurationHours)}
                        onChange={(e) =>
                          setPollDurationHours(
                            e.target.value === 'none' ? null : Number(e.target.value)
                          )
                        }
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white"
                      >
                        <option value="24">24 horas</option>
                        <option value="72">3 días</option>
                        <option value="168">7 días</option>
                        <option value="none">Sin límite</option>
                      </select>
                    </div>

                    <input
                      type="text"
                      maxLength={140}
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="Pregunta opcional de la encuesta..."
                      className="w-full min-h-[38px] px-3 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                    />

                    <div className="space-y-2">
                      {pollOptions.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={80}
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPollOptions((prev) =>
                                prev.map((item, i) => (i === idx ? val : item))
                              );
                            }}
                            placeholder={`Opción ${idx + 1}`}
                            className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
                          />
                          {pollOptions.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPollOptions((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              aria-label={`Eliminar opción ${idx + 1}`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/5"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    {pollOptions.length < MAX_POLL_OPTIONS && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => [...prev, ''])}
                        className="min-h-[34px] px-3 rounded-lg bg-[#151422] border border-[#2E2A48] hover:border-[#A855F7] text-xs font-semibold text-[#C084FC] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Añadir opción
                      </button>
                    )}
                  </div>
                )}

                {/* Schedule Datetime Panel */}
                {scheduleEnabled && !isEditingMode && (
                  <div className="rounded-xl bg-[#0E0D16] border border-[#A855F7]/35 p-3.5 space-y-2">
                    <label
                      htmlFor="schedule-datetime-input"
                      className="block text-xs font-bold text-[#C084FC]"
                    >
                      Fecha y hora de publicación programada
                    </label>
                    <input
                      id="schedule-datetime-input"
                      type="datetime-local"
                      value={scheduleValue}
                      onChange={(e) => setScheduleValue(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                    />
                  </div>
                )}

                {/* Author Controls & Related Posts Panel */}
                {showAdvanced && (
                  <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3.5 space-y-3">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="comment-policy-select"
                        className="block text-xs font-semibold text-slate-300"
                      >
                        Quién puede comentar
                      </label>
                      <select
                        id="comment-policy-select"
                        value={commentPolicy}
                        onChange={(e) =>
                          setCommentPolicy(e.target.value as CommentPolicy)
                        }
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                      >
                        {COMMENT_POLICY_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label} — {opt.description}
                          </option>
                        ))}
                      </select>
                    </div>

                    {library.length > 0 && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor="linked-manga-select"
                          className="flex items-center gap-1.5 text-xs font-semibold text-slate-300"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[#C084FC]" />
                          Vincular con lectura de tu biblioteca
                        </label>
                        <select
                          id="linked-manga-select"
                          value={linkedMangaId}
                          onChange={(e) => setLinkedMangaId(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg bg-[#151422] border border-[#2E2A48] text-xs text-white focus:outline-none focus:border-[#A855F7]"
                        >
                          <option value="">Ninguno</option>
                          {library.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {linkablePosts.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                              <Link2 className="w-3.5 h-3.5 text-[#C084FC]" />
                              Vincular publicaciones existentes (opcional, máx. {MAX_RELATED_POSTS})
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {relatedPostIds.length}/{MAX_RELATED_POSTS}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            No se vincula ninguna a menos que selecciones una de la lista.
                          </p>
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                          {linkablePosts.map((cand) => {
                            const selected = relatedPostIds.includes(cand.id);
                            return (
                              <button
                                key={cand.id}
                                type="button"
                                onClick={() => {
                                  setRelatedPostIds((prev) => {
                                    if (prev.includes(cand.id)) {
                                      return prev.filter((id) => id !== cand.id);
                                    }
                                    if (prev.length >= MAX_RELATED_POSTS) return prev;
                                    return [...prev, cand.id];
                                  });
                                }}
                                className={`w-full px-3 py-2 rounded-lg text-left text-xs border transition-colors ${
                                  selected
                                    ? 'bg-[#A855F7]/15 border-[#A855F7] text-white'
                                    : 'bg-[#151422] border-white/10 text-slate-300 hover:border-white/25'
                                }`}
                              >
                                <span className="font-semibold text-[#C084FC]">
                                  {cand.author}
                                </span>{' '}
                                <span className="text-slate-400">·</span>{' '}
                                <span className="line-clamp-1">{cand.content}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
            </>
            )}

            {error && (
              <p className="text-xs text-rose-400" role="alert">
                {error}
              </p>
            )}

            <div className="pt-3 flex items-center justify-between gap-3 border-t border-white/10 flex-wrap">
              <div>
                {!isEditingMode && (
                  <button
                    type="button"
                    disabled={submitting || processingPhoto}
                    onClick={() => void handleSaveAsDraftOrSchedule('draft')}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-[#A855F7]/60 text-xs font-semibold text-slate-200 disabled:opacity-50 transition-colors"
                  >
                    Guardar borrador
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[42px] px-4 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 disabled:opacity-50 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={scheduleEnabled ? submitting || processingPhoto : !canSubmit}
                  className="min-h-[42px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white font-bold text-sm transition-colors"
                >
                  {submitting
                    ? 'Guardando...'
                    : isEditingMode
                    ? 'Guardar edición'
                    : scheduleEnabled
                    ? 'Programar publicación'
                    : 'Publicar'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
