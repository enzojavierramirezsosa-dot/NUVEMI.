import type {
  CommentPolicy,
  CommunityPost,
  PostComment,
  PostDraftDoc,
  PostEditRevision,
  PostPoll,
  PostSpoilerConfig,
  PostType,
  UserPreferences,
  UserProfile,
} from '../types/zanderhub';
import { extractHashtags } from './zanderLogic';
import { computePostEngagementMetrics } from './sisLogic';

export const MAX_POST_IMAGES = 5;
export const MAX_POLL_OPTIONS = 4;
export const MIN_POLL_OPTIONS = 2;
export const MAX_EDIT_HISTORY = 10;
export const MAX_RELATED_POSTS = 3;

export const POST_TYPE_CATALOG: Array<{
  id: PostType;
  label: string;
  description: string;
}> = [
  { id: 'discussion', label: 'Discusión', description: 'Debate abierto con la comunidad' },
  { id: 'review', label: 'Reseña', description: 'Opinión detallada de tomo, capítulo o serie' },
  { id: 'theory', label: 'Teoría', description: 'Hipótesis o análisis de trama' },
  { id: 'question', label: 'Pregunta', description: 'Duda o recomendación para otros lectores' },
  { id: 'news', label: 'Noticia', description: 'Novedades, estrenos o anuncios oficiales' },
  { id: 'art', label: 'Arte y creación', description: 'Fanarts, ilustraciones o viñetas propias' },
];

export function getPostTypeMeta(type?: PostType): {
  id: PostType;
  label: string;
  description: string;
} {
  return (
    POST_TYPE_CATALOG.find((item) => item.id === type) ?? POST_TYPE_CATALOG[0]
  );
}

export const COMMENT_POLICY_OPTIONS: Array<{
  id: CommentPolicy;
  label: string;
  description: string;
}> = [
  {
    id: 'everyone',
    label: 'Todos',
    description: 'Cualquier miembro verificado puede comentar',
  },
  {
    id: 'followers',
    label: 'Seguidores y mencionados',
    description: 'Quienes te siguen o fueron mencionados en el texto',
  },
  {
    id: 'disabled',
    label: 'Comentarios desactivados',
    description: 'Nadie puede agregar nuevos comentarios',
  },
];

// ---------- Spoilers ----------

export interface TextSpoilerSegment {
  type: 'text' | 'spoiler';
  value: string;
}

/**
 * Splits text containing ||hidden spoiler|| segments into plain & spoiler fragments.
 */
export function parseSpoilerSegments(text: string): TextSpoilerSegment[] {
  if (!text) return [];
  const regex = /\|\|([\s\S]+?)\|\|/g;
  const segments: TextSpoilerSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        value: text.slice(lastIndex, match.index),
      });
    }
    const inner = match[1];
    if (inner.trim().length > 0) {
      segments.push({ type: 'spoiler', value: inner });
    } else {
      segments.push({ type: 'text', value: match[0] });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return segments;
}

export function hasInlineSpoilerSyntax(text: string): boolean {
  return /\|\|[\s\S]+?\|\|/.test(text);
}

export function normalizeSpoilerConfig(
  raw?: PostSpoilerConfig
): PostSpoilerConfig | undefined {
  if (!raw || !raw.enabled) return undefined;
  const warningLabel = raw.warningLabel?.trim().slice(0, 80) || undefined;
  return {
    enabled: true,
    ...(warningLabel ? { warningLabel } : {}),
    hideText: raw.hideText !== false,
    hideImages: raw.hideImages !== false,
  };
}

// ---------- Polls ----------

export function createPollPayload(input: {
  question?: string;
  options: string[];
  durationHours: number | null;
  nowMs?: number;
}): { poll: PostPoll | null; error: string | null } {
  const cleanedOptions: string[] = [];
  const seen = new Set<string>();
  for (const raw of input.options) {
    const trimmed = raw.trim().slice(0, 80);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      return {
        poll: null,
        error: 'Las opciones de la encuesta no pueden repetirse.',
      };
    }
    seen.add(key);
    cleanedOptions.push(trimmed);
  }

  if (cleanedOptions.length < MIN_POLL_OPTIONS) {
    return {
      poll: null,
      error: 'Agrega al menos 2 opciones válidas para la encuesta.',
    };
  }
  if (cleanedOptions.length > MAX_POLL_OPTIONS) {
    return {
      poll: null,
      error: `La encuesta admite como máximo ${MAX_POLL_OPTIONS} opciones.`,
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  const question = input.question?.trim().slice(0, 140) || undefined;
  const expiresAtMs =
    typeof input.durationHours === 'number' && input.durationHours > 0
      ? nowMs + Math.round(input.durationHours * 3_600_000)
      : undefined;

  return {
    error: null,
    poll: {
      ...(question ? { question } : {}),
      options: cleanedOptions.map((label, idx) => ({
        id: `opt-${idx + 1}`,
        label,
        votesCount: 0,
      })),
      ...(expiresAtMs ? { expiresAtMs } : {}),
    },
  };
}

export function isPollExpired(poll?: PostPoll, nowMs = Date.now()): boolean {
  if (!poll || typeof poll.expiresAtMs !== 'number') return false;
  return nowMs >= poll.expiresAtMs;
}

export function formatPollTimeRemaining(
  poll: PostPoll,
  nowMs = Date.now()
): string {
  if (typeof poll.expiresAtMs !== 'number') return 'Sin fecha de cierre';
  const diff = poll.expiresAtMs - nowMs;
  if (diff <= 0) return 'Encuesta cerrada';
  const hours = Math.floor(diff / 3_600_000);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days} ${days === 1 ? 'día restante' : 'días restantes'}`;
  }
  if (hours >= 1) {
    return `${hours} ${hours === 1 ? 'hora restante' : 'horas restantes'}`;
  }
  const mins = Math.max(1, Math.ceil(diff / 60_000));
  return `${mins} min restantes`;
}

export function applyPollVote(
  poll: PostPoll,
  previousOptionId: string | null | undefined,
  nextOptionId: string,
  nowMs = Date.now()
): { poll: PostPoll; myVoteOptionId: string | null; error: string | null } {
  if (isPollExpired(poll, nowMs)) {
    return {
      poll,
      myVoteOptionId: previousOptionId ?? null,
      error: 'Esta encuesta ya finalizó.',
    };
  }

  const targetExists = poll.options.some((opt) => opt.id === nextOptionId);
  if (!targetExists) {
    return {
      poll,
      myVoteOptionId: previousOptionId ?? null,
      error: 'Opción de encuesta no válida.',
    };
  }

  // Clicking the same option again leaves vote unchanged (clean vote-switching semantics)
  if (previousOptionId === nextOptionId) {
    return {
      poll,
      myVoteOptionId: nextOptionId,
      error: null,
    };
  }

  const nextOptions = poll.options.map((opt) => {
    let votes = Math.max(0, opt.votesCount || 0);
    if (previousOptionId && opt.id === previousOptionId) {
      votes = Math.max(0, votes - 1);
    }
    if (opt.id === nextOptionId) {
      votes += 1;
    }
    return { ...opt, votesCount: votes };
  });

  return {
    poll: { ...poll, options: nextOptions },
    myVoteOptionId: nextOptionId,
    error: null,
  };
}

export function getPollResultsSummary(poll: PostPoll): {
  totalVotes: number;
  options: Array<{
    id: string;
    label: string;
    votesCount: number;
    percent: number;
  }>;
} {
  const totalVotes = poll.options.reduce(
    (sum, o) => sum + Math.max(0, o.votesCount || 0),
    0
  );
  return {
    totalVotes,
    options: poll.options.map((o) => {
      const votes = Math.max(0, o.votesCount || 0);
      const percent = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
      return {
        id: o.id,
        label: o.label,
        votesCount: votes,
        percent,
      };
    }),
  };
}

// ---------- Post Edit & History ----------

export function applyPostEditWithHistory(
  post: CommunityPost,
  patch: {
    content: string;
    postType?: PostType;
    spoiler?: PostSpoilerConfig;
    imageAlts?: string[];
    commentPolicy?: CommentPolicy;
    relatedPostIds?: string[];
    linkedMangaId?: string;
  },
  nowMs = Date.now()
): { updated: CommunityPost; error: string | null } {
  const trimmed = patch.content.trim().slice(0, 1000);
  if (post.imageUrls.length === 0 && !post.poll && trimmed.length < 3) {
    return {
      updated: post,
      error: 'La publicación debe tener al menos 3 caracteres.',
    };
  }
  if (post.imageUrls.length > 0 && trimmed.length === 0) {
    return {
      updated: post,
      error: 'Añade un texto breve junto con las imágenes.',
    };
  }

  const prevRevision: PostEditRevision = {
    content: post.content,
    postType: post.postType ?? 'discussion',
    editedAtMs: nowMs,
  };
  const nextHistory = [
    prevRevision,
    ...(post.editHistory ?? []),
  ].slice(0, MAX_EDIT_HISTORY);

  const hashtags = extractHashtags(trimmed);
  const cleanAlts =
    patch.imageAlts && post.imageUrls.length > 0
      ? post.imageUrls.map((_, idx) =>
          (patch.imageAlts?.[idx] ?? '').trim().slice(0, 220)
        )
      : post.imageAlts;

  const normalizedSpoiler = normalizeSpoilerConfig(patch.spoiler);
  const cleanRelated = (patch.relatedPostIds ?? [])
    .filter((id) => id && id !== post.id)
    .slice(0, MAX_RELATED_POSTS);

  const updated: CommunityPost = {
    ...post,
    content: trimmed,
    hashtags: hashtags.length > 0 ? hashtags : ['#AnimeTalk'],
    postType: patch.postType ?? post.postType ?? 'discussion',
    spoiler: normalizedSpoiler,
    imageAlts: cleanAlts,
    commentPolicy: patch.commentPolicy ?? post.commentPolicy ?? 'everyone',
    relatedPostIds: cleanRelated.length > 0 ? cleanRelated : undefined,
    linkedMangaId: patch.linkedMangaId || undefined,
    editedAtMs: nowMs,
    editHistory: nextHistory,
  };

  return { updated, error: null };
}

// ---------- Comments: Pinned, Threading & Policy ----------

export function togglePinnedComment(
  post: CommunityPost,
  commentId: string
): string | undefined {
  return post.pinnedCommentId === commentId ? undefined : commentId;
}

export function canUserCommentOnPost(
  post: Pick<CommunityPost, 'authorId' | 'handle' | 'commentPolicy' | 'content'>,
  currentUser: Pick<UserProfile, 'uid' | 'handle'>,
  preferences: Pick<UserPreferences, 'followedHandles'>
): { allowed: boolean; reason: string | null } {
  const policy = post.commentPolicy ?? 'everyone';
  const isAuthor =
    (post.authorId && currentUser.uid && post.authorId === currentUser.uid) ||
    post.handle.toLowerCase() === currentUser.handle.toLowerCase();

  if (policy === 'disabled') {
    if (isAuthor) {
      return { allowed: true, reason: null };
    }
    return {
      allowed: false,
      reason: 'El autor desactivó los comentarios en esta publicación.',
    };
  }

  if (policy === 'followers') {
    if (isAuthor) return { allowed: true, reason: null };
    const followsAuthor = preferences.followedHandles.some(
      (h) => h.toLowerCase() === post.handle.toLowerCase()
    );
    const isMentioned = post.content
      .toLowerCase()
      .includes(currentUser.handle.toLowerCase());
    if (!followsAuthor && !isMentioned) {
      return {
        allowed: false,
        reason: `Solo seguidores de ${post.handle} o cuentas mencionadas pueden comentar aquí.`,
      };
    }
  }

  return { allowed: true, reason: null };
}

export interface FlattenedThreadReply {
  comment: PostComment;
  depth: 1 | 2;
}

/**
 * Resolves root thread replies even when someone replies directly to another reply
 * (chained conversations), capping visual indentation depth at 2 levels.
 */
export function buildChainedRepliesMap(
  comments: PostComment[]
): {
  topLevel: PostComment[];
  repliesByRoot: Map<string, FlattenedThreadReply[]>;
} {
  const byId = new Map<string, PostComment>();
  for (const c of comments) byId.set(c.id, c);

  const findRootAndDepth = (c: PostComment): { rootId: string; depth: 0 | 1 | 2 } => {
    let curr: PostComment | undefined = c;
    let steps = 0;
    const visited = new Set<string>([c.id]);
    while (curr?.parentCommentId && byId.has(curr.parentCommentId) && steps < 10) {
      const parentId = curr.parentCommentId;
      if (visited.has(parentId)) break;
      visited.add(parentId);
      curr = byId.get(parentId);
      steps += 1;
    }
    if (!curr || steps === 0) return { rootId: c.id, depth: 0 };
    return { rootId: curr.id, depth: steps >= 2 ? 2 : 1 };
  };

  const topLevel: PostComment[] = [];
  const repliesByRoot = new Map<string, FlattenedThreadReply[]>();

  for (const c of comments) {
    const { rootId, depth } = findRootAndDepth(c);
    if (depth === 0) {
      topLevel.push(c);
    } else {
      const list = repliesByRoot.get(rootId) ?? [];
      list.push({ comment: c, depth });
      repliesByRoot.set(rootId, list);
    }
  }

  for (const [, list] of repliesByRoot) {
    list.sort((a, b) => (a.comment.createdAtMs ?? 0) - (b.comment.createdAtMs ?? 0));
  }

  return { topLevel, repliesByRoot };
}

// ---------- Related Posts ----------

export function resolveRelatedPosts(
  post: Pick<CommunityPost, 'id' | 'relatedPostIds'>,
  allPosts: CommunityPost[]
): CommunityPost[] {
  const ids = post.relatedPostIds ?? [];
  if (ids.length === 0) return [];
  const byId = new Map(allPosts.map((p) => [p.id, p]));
  const result: CommunityPost[] = [];
  for (const id of ids) {
    if (id === post.id) continue;
    const found = byId.get(id);
    if (found && !result.some((r) => r.id === found.id)) {
      result.push(found);
    }
    if (result.length >= MAX_RELATED_POSTS) break;
  }
  return result;
}

// ---------- Drafts & Scheduling ----------

export function validateDraftOrSchedule(
  draft: Omit<PostDraftDoc, 'id' | 'updatedAtMs'>,
  nowMs = Date.now()
): { valid: boolean; error: string | null } {
  const hasAnyContent =
    draft.content.trim().length > 0 ||
    draft.imageUrls.length > 0 ||
    Boolean(draft.poll && draft.poll.options.some((o) => o.trim().length > 0));

  if (!hasAnyContent) {
    return {
      valid: false,
      error: 'Escribe texto, agrega imágenes o una encuesta antes de guardar.',
    };
  }

  if (draft.status === 'scheduled') {
    if (
      typeof draft.scheduledForMs !== 'number' ||
      !Number.isFinite(draft.scheduledForMs)
    ) {
      return {
        valid: false,
        error: 'Selecciona una fecha y hora válida para programar.',
      };
    }
    if (draft.scheduledForMs <= nowMs + 30_000) {
      return {
        valid: false,
        error: 'La fecha programada debe ser al menos 1 minuto en el futuro.',
      };
    }
  }

  return { valid: true, error: null };
}

export function isScheduledPostDue(
  draft: Pick<PostDraftDoc, 'status' | 'scheduledForMs'>,
  nowMs = Date.now()
): boolean {
  return (
    draft.status === 'scheduled' &&
    typeof draft.scheduledForMs === 'number' &&
    draft.scheduledForMs <= nowMs
  );
}

// ---------- Extended Analytics ----------

export function computeExpandedAnalytics(
  post: CommunityPost,
  nowMs = Date.now()
) {
  const base = computePostEngagementMetrics(post, nowMs);
  const totalInteractions =
    base.totalReactions +
    base.commentsCount +
    base.sharesCount +
    base.bookmarksCount;
  const engagementRatePercent =
    base.reachCount > 0
      ? Number(((totalInteractions / base.reachCount) * 100).toFixed(1))
      : 0;
  const pollTotalVotes = post.poll
    ? post.poll.options.reduce((s, o) => s + Math.max(0, o.votesCount || 0), 0)
    : 0;
  const uniqueCommenters = new Set(
    post.comments.map((c) => c.authorId || c.handle.toLowerCase())
  ).size;

  return {
    ...base,
    totalInteractions,
    engagementRatePercent,
    pollTotalVotes,
    uniqueCommenters,
    revisionsCount: post.editHistory?.length ?? 0,
  };
}

// ---------- Media & Anti-Spam Guards ----------

export const POST_SPAM_COOLDOWN_MS = 15_000;
export const COMMENT_SPAM_COOLDOWN_MS = 5_000;

export function isHttpsMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.length >= 10 &&
    trimmed.length <= 2048 &&
    trimmed.startsWith('https://')
  );
}

export function checkContentSpamCooldown(
  recentTimestampsMs: number[],
  nowMs: number,
  kind: 'post' | 'comment'
): { allowed: boolean; waitSeconds: number; reason: string | null } {
  const cooldownMs =
    kind === 'post' ? POST_SPAM_COOLDOWN_MS : COMMENT_SPAM_COOLDOWN_MS;
  const validPast = recentTimestampsMs.filter(
    (ts) => typeof ts === 'number' && Number.isFinite(ts) && ts > 0 && ts <= nowMs
  );
  if (validPast.length === 0) {
    return { allowed: true, waitSeconds: 0, reason: null };
  }
  const latestMs = Math.max(...validPast);
  const elapsed = nowMs - latestMs;
  if (elapsed < cooldownMs) {
    const waitSeconds = Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000));
    return {
      allowed: false,
      waitSeconds,
      reason:
        kind === 'post'
          ? `Espera ${waitSeconds}s antes de publicar otra vez para evitar spam.`
          : `Espera ${waitSeconds}s antes de enviar otro comentario.`,
    };
  }
  return { allowed: true, waitSeconds: 0, reason: null };
}

