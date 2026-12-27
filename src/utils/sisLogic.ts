import type {
  ActivityType,
  CommentSortMode,
  CommunityPost,
  FeedMode,
  MangaSeries,
  NotificationItem,
  PostComment,
  RankedPostItem,
  ReactionCounts,
  ReactionType,
  SavedCollection,
  SharedPostQuote,
  UserPreferences,
  UserProfile,
} from '../types/zanderhub';
import { getEffectiveVerificationTier } from './zanderLogic';

export const REACTION_TYPES: ReactionType[] = [
  'like',
  'epic',
  'funny',
  'surprised',
  'sad',
  'insightful',
];

export const REACTION_CATALOG: Record<
  ReactionType,
  { id: ReactionType; emoji: string; label: string; toneClass: string }
> = {
  like: {
    id: 'like',
    emoji: '❤️',
    label: 'Me gusta',
    toneClass: 'text-rose-400 border-rose-500/35 bg-rose-500/15',
  },
  epic: {
    id: 'epic',
    emoji: '🔥',
    label: 'Épico',
    toneClass: 'text-amber-300 border-amber-400/35 bg-amber-400/15',
  },
  funny: {
    id: 'funny',
    emoji: '😂',
    label: 'Divertido',
    toneClass: 'text-yellow-300 border-yellow-400/35 bg-yellow-400/15',
  },
  surprised: {
    id: 'surprised',
    emoji: '😮',
    label: 'Sorpresa',
    toneClass: 'text-sky-300 border-sky-400/35 bg-sky-400/15',
  },
  sad: {
    id: 'sad',
    emoji: '😢',
    label: 'Triste',
    toneClass: 'text-indigo-300 border-indigo-400/35 bg-indigo-400/15',
  },
  insightful: {
    id: 'insightful',
    emoji: '🤔',
    label: 'Interesante',
    toneClass: 'text-emerald-300 border-emerald-400/35 bg-emerald-400/15',
  },
};

export const DEFAULT_SAVED_COLLECTIONS: SavedCollection[] = [
  { id: 'col-mangas', name: 'Mis mangas favoritos', isDefault: true },
  { id: 'col-recs', name: 'Recomendaciones', isDefault: true },
  { id: 'col-news', name: 'Noticias de anime', isDefault: true },
  { id: 'col-art', name: 'Dibujos e ilustraciones', isDefault: true },
  { id: 'col-later', name: 'Para leer después', isDefault: true },
];

export const MAX_COMMENT_IMAGES = 3;
export const MAX_SAVED_COLLECTIONS = 20;

export function emptyReactionCounts(): ReactionCounts {
  return {
    like: 0,
    epic: 0,
    funny: 0,
    surprised: 0,
    sad: 0,
    insightful: 0,
  };
}

export function normalizeReactionCounts(
  raw?: Partial<ReactionCounts>,
  fallbackLikes = 0,
  fallbackExtraReactions = 0
): ReactionCounts {
  const base = emptyReactionCounts();
  let hasAny = false;
  if (raw) {
    for (const type of REACTION_TYPES) {
      const val = typeof raw[type] === 'number' ? Math.max(0, Math.floor(raw[type]!)) : 0;
      base[type] = val;
      if (val > 0) hasAny = true;
    }
  }
  if (!hasAny) {
    base.like = Math.max(0, Math.floor(fallbackLikes));
    base.epic = Math.max(0, Math.floor(fallbackExtraReactions));
  }
  return base;
}

export function getTotalReactionsCount(counts: Partial<ReactionCounts>): number {
  return REACTION_TYPES.reduce((sum, key) => sum + (counts[key] || 0), 0);
}

export function getReactionBreakdown(counts: Partial<ReactionCounts>): Array<{
  type: ReactionType;
  emoji: string;
  label: string;
  count: number;
}> {
  return REACTION_TYPES.map((type) => ({
    type,
    emoji: REACTION_CATALOG[type].emoji,
    label: REACTION_CATALOG[type].label,
    count: counts[type] || 0,
  }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);
}

/**
 * Applies a single primary reaction per user on a post or comment.
 * - Clicking the active reaction again removes it (returns nextReaction = null).
 * - Clicking a different reaction switches directly without needing to remove first.
 */
export function transitionReaction(
  currentCounts: ReactionCounts,
  currentReaction: ReactionType | null | undefined,
  chosenReaction: ReactionType
): { nextCounts: ReactionCounts; nextReaction: ReactionType | null; total: number } {
  const nextCounts = { ...currentCounts };
  const prev = currentReaction ?? null;

  if (prev === chosenReaction) {
    nextCounts[chosenReaction] = Math.max(0, (nextCounts[chosenReaction] || 0) - 1);
    return {
      nextCounts,
      nextReaction: null,
      total: getTotalReactionsCount(nextCounts),
    };
  }

  if (prev) {
    nextCounts[prev] = Math.max(0, (nextCounts[prev] || 0) - 1);
  }
  nextCounts[chosenReaction] = (nextCounts[chosenReaction] || 0) + 1;

  return {
    nextCounts,
    nextReaction: chosenReaction,
    total: getTotalReactionsCount(nextCounts),
  };
}

export function applyPostReaction(
  posts: CommunityPost[],
  postId: string,
  chosenReaction: ReactionType
): CommunityPost[] {
  return posts.map((post) => {
    if (post.id !== postId) return post;
    const prevReaction: ReactionType | null =
      post.myReaction ?? (post.likedByMe ? 'like' : post.reactedByMe ? 'epic' : null);
    const counts = normalizeReactionCounts(
      post.reactionCounts,
      post.likes,
      post.reactionsCount
    );
    const { nextCounts, nextReaction } = transitionReaction(
      counts,
      prevReaction,
      chosenReaction
    );
    return {
      ...post,
      reactionCounts: nextCounts,
      myReaction: nextReaction,
      likes: nextCounts.like,
      likedByMe: nextReaction === 'like',
      reactionsCount: getTotalReactionsCount(nextCounts) - nextCounts.like,
      reactedByMe: nextReaction !== null && nextReaction !== 'like',
    };
  });
}

export function applyCommentReaction(
  posts: CommunityPost[],
  postId: string,
  commentId: string,
  chosenReaction: ReactionType
): CommunityPost[] {
  return posts.map((post) => {
    if (post.id !== postId) return post;
    return {
      ...post,
      comments: post.comments.map((comment) => {
        if (comment.id !== commentId) return comment;
        const prevReaction: ReactionType | null =
          comment.myReaction ?? (comment.likedByMe ? 'like' : null);
        const counts = normalizeReactionCounts(comment.reactionCounts, comment.likes, 0);
        const { nextCounts, nextReaction, total } = transitionReaction(
          counts,
          prevReaction,
          chosenReaction
        );
        return {
          ...comment,
          reactionCounts: nextCounts,
          myReaction: nextReaction,
          likes: total,
          likedByMe: nextReaction !== null,
        };
      }),
    };
  });
}

export function extractMentions(text: string): string[] {
  const matches = text.match(/@[A-Za-z0-9_.-]{2,32}/g) ?? [];
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const m of matches) {
    const lower = m.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      ordered.push(m);
    }
  }
  return ordered;
}

export interface CommentThreadNode {
  comment: PostComment;
  replies: PostComment[];
}

export function getCommentTotalReactions(comment: PostComment): number {
  if (comment.reactionCounts) {
    return getTotalReactionsCount(
      normalizeReactionCounts(comment.reactionCounts, comment.likes, 0)
    );
  }
  return Math.max(0, comment.likes ?? 0);
}

export function computeCommentRelevanceScore(
  comment: PostComment,
  repliesCount: number,
  postAuthorId?: string,
  postAuthorHandle?: string
): number {
  const isPostAuthor =
    (postAuthorId && comment.authorId && postAuthorId === comment.authorId) ||
    (postAuthorHandle &&
      comment.handle.toLowerCase() === postAuthorHandle.toLowerCase());
  const reactions = getCommentTotalReactions(comment);
  const mediaBonus = (comment.imageUrls?.length ?? 0) > 0 ? 3 : 0;
  const authorBonus = isPostAuthor ? 6 : 0;
  const textDepthBonus = comment.text.trim().length >= 40 ? 2 : 0;
  return reactions * 3 + repliesCount * 4 + mediaBonus + authorBonus + textDepthBonus;
}

export function sortTopLevelComments(
  topLevel: PostComment[],
  sortMode: CommentSortMode,
  postAuthorId?: string,
  postAuthorHandle?: string,
  repliesByParent?: Map<string, unknown[]>
): PostComment[] {
  return [...topLevel].sort((a, b) => {
    if (sortMode === 'recent') {
      return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
    }
    if (sortMode === 'popular') {
      const diff = getCommentTotalReactions(b) - getCommentTotalReactions(a);
      if (diff !== 0) return diff;
      return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
    }
    const aReplies = repliesByParent?.get(a.id)?.length ?? 0;
    const bReplies = repliesByParent?.get(b.id)?.length ?? 0;
    const scoreDiff =
      computeCommentRelevanceScore(b, bReplies, postAuthorId, postAuthorHandle) -
      computeCommentRelevanceScore(a, aReplies, postAuthorId, postAuthorHandle);
    if (scoreDiff !== 0) return scoreDiff;
    return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
  });
}

/**
 * Organizes comments into top-level threads + nested replies and sorts top-level threads
 * by 'relevant' | 'recent' | 'popular'. Replies under each parent stay chronological.
 */
export function buildThreadedComments(
  comments: PostComment[],
  sortMode: CommentSortMode,
  postAuthorId?: string,
  postAuthorHandle?: string
): CommentThreadNode[] {
  const idSet = new Set(comments.map((c) => c.id));
  const topLevel: PostComment[] = [];
  const repliesByParent = new Map<string, PostComment[]>();

  for (const comment of comments) {
    if (comment.parentCommentId && idSet.has(comment.parentCommentId)) {
      const bucket = repliesByParent.get(comment.parentCommentId) ?? [];
      bucket.push(comment);
      repliesByParent.set(comment.parentCommentId, bucket);
    } else {
      topLevel.push(comment);
    }
  }

  for (const [, replies] of repliesByParent) {
    replies.sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
  }

  const sortedTop = sortTopLevelComments(
    topLevel,
    sortMode,
    postAuthorId,
    postAuthorHandle,
    repliesByParent
  );

  return sortedTop.map((comment) => ({
    comment,
    replies: repliesByParent.get(comment.id) ?? [],
  }));
}

export function createMultimediaCommentDraft(
  input: {
    id: string;
    text: string;
    imageUrls?: string[];
    parentCommentId?: string;
    replyToHandle?: string;
    nowMs?: number;
  },
  profile: UserProfile
): { comment: PostComment | null; error?: string } {
  const trimmed = input.text.trim();
  const images = (input.imageUrls ?? []).filter((u) => u.trim().length > 0);
  if (images.length > MAX_COMMENT_IMAGES) {
    return {
      comment: null,
      error: `Puedes adjuntar como máximo ${MAX_COMMENT_IMAGES} imágenes por comentario.`,
    };
  }
  if (!trimmed && images.length === 0) {
    return {
      comment: null,
      error: 'Escribe un comentario o adjunta una imagen antes de enviar.',
    };
  }
  if (trimmed.length > 500) {
    return {
      comment: null,
      error: 'El comentario no puede superar los 500 caracteres.',
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  const effectiveText =
    input.replyToHandle &&
    trimmed &&
    !trimmed.toLowerCase().startsWith(input.replyToHandle.toLowerCase())
      ? `${input.replyToHandle} ${trimmed}`.slice(0, 500)
      : trimmed;

  return {
    comment: {
      id: input.id,
      authorId: profile.uid,
      author: profile.name,
      handle: profile.handle,
      avatarId: profile.avatarId,
      avatarImageUrl: profile.avatarImageUrl,
      authorVerifiedTier: getEffectiveVerificationTier(profile),
      text: effectiveText,
      imageUrls: images.length > 0 ? images : undefined,
      parentCommentId: input.parentCommentId || undefined,
      replyToHandle: input.replyToHandle || undefined,
      likes: 0,
      likedByMe: false,
      reactionCounts: emptyReactionCounts(),
      myReaction: null,
      mentions: extractMentions(effectiveText),
      createdAtMs: nowMs,
      createdAtLabel: 'Ahora',
    },
  };
}

export function editPostCommentContent(
  posts: CommunityPost[],
  postId: string,
  commentId: string,
  nextText: string,
  nextImageUrls: string[] | undefined,
  nowMs = Date.now()
): { posts: CommunityPost[]; error?: string } {
  const trimmed = nextText.trim();
  const cleanImages = (nextImageUrls ?? []).filter((u) => u.trim().length > 0);
  if (cleanImages.length > MAX_COMMENT_IMAGES) {
    return {
      posts,
      error: `Máximo ${MAX_COMMENT_IMAGES} imágenes por comentario.`,
    };
  }
  if (!trimmed && cleanImages.length === 0) {
    return {
      posts,
      error: 'El comentario debe tener texto o al menos una imagen.',
    };
  }
  if (trimmed.length > 500) {
    return { posts, error: 'El comentario no puede superar los 500 caracteres.' };
  }

  return {
    posts: posts.map((post) =>
      post.id !== postId
        ? post
        : {
            ...post,
            comments: post.comments.map((c) =>
              c.id !== commentId
                ? c
                : {
                    ...c,
                    text: trimmed,
                    imageUrls: cleanImages.length > 0 ? cleanImages : undefined,
                    mentions: extractMentions(trimmed),
                    editedAtMs: nowMs,
                  }
            ),
          }
    ),
  };
}

// ---------- Save Manager (Colecciones personales) ----------

export function getEffectiveSavedCollections(
  preferences: UserPreferences
): SavedCollection[] {
  const custom = preferences.savedCollections ?? [];
  if (custom.length === 0) return DEFAULT_SAVED_COLLECTIONS;
  const byId = new Map<string, SavedCollection>();
  for (const col of DEFAULT_SAVED_COLLECTIONS) byId.set(col.id, col);
  for (const col of custom) {
    if (col.id && col.name.trim()) byId.set(col.id, col);
  }
  return Array.from(byId.values());
}

export function createSavedCollection(
  preferences: UserPreferences,
  name: string,
  nowMs = Date.now()
): { preferences: UserPreferences; created?: SavedCollection; error?: string } {
  const clean = name.trim();
  if (clean.length < 2) {
    return { preferences, error: 'El nombre de la colección debe tener al menos 2 caracteres.' };
  }
  if (clean.length > 40) {
    return { preferences, error: 'El nombre no puede superar 40 caracteres.' };
  }
  const existing = getEffectiveSavedCollections(preferences);
  if (existing.length >= MAX_SAVED_COLLECTIONS) {
    return { preferences, error: `Límite máximo de ${MAX_SAVED_COLLECTIONS} colecciones alcanzado.` };
  }
  const duplicate = existing.find((c) => c.name.toLowerCase() === clean.toLowerCase());
  if (duplicate) {
    return { preferences, error: 'Ya existe una colección con ese nombre.' };
  }

  const created: SavedCollection = {
    id: `col-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    isDefault: false,
    createdAtMs: nowMs,
  };
  return {
    created,
    preferences: {
      ...preferences,
      savedCollections: [...existing, created],
    },
  };
}

export function togglePostInCollection(
  preferences: UserPreferences,
  postId: string,
  collectionId: string
): { preferences: UserPreferences; assignedCollectionIds: string[] } {
  const currentMap = preferences.savedPostCollections ?? {};
  const existing = currentMap[postId] ?? [];
  const exists = existing.includes(collectionId);
  const nextList = exists
    ? existing.filter((id) => id !== collectionId)
    : [...existing, collectionId];

  const nextMap = { ...currentMap };
  if (nextList.length === 0) {
    delete nextMap[postId];
  } else {
    nextMap[postId] = nextList;
  }

  return {
    assignedCollectionIds: nextList,
    preferences: {
      ...preferences,
      savedCollections: getEffectiveSavedCollections(preferences),
      savedPostCollections: nextMap,
    },
  };
}

export function removePostFromAllCollections(
  preferences: UserPreferences,
  postId: string
): UserPreferences {
  const currentMap = preferences.savedPostCollections;
  if (!currentMap || !currentMap[postId]) return preferences;
  const nextMap = { ...currentMap };
  delete nextMap[postId];
  return {
    ...preferences,
    savedPostCollections: nextMap,
  };
}

export function getCollectionsForPost(
  preferences: UserPreferences,
  postId: string
): string[] {
  return preferences.savedPostCollections?.[postId] ?? [];
}

export function filterSavedPostsInCollection(
  posts: CommunityPost[],
  preferences: UserPreferences,
  collectionId: string,
  searchQuery = ''
): CommunityPost[] {
  const savedPosts = posts.filter((p) => p.bookmarkedByMe);
  const byCollection =
    collectionId === 'all'
      ? savedPosts
      : savedPosts.filter((p) =>
          getCollectionsForPost(preferences, p.id).includes(collectionId)
        );

  const q = searchQuery.trim().toLowerCase();
  if (!q) return byCollection;

  return byCollection.filter((post) => {
    const haystack = `${post.author} ${post.handle} ${post.content} ${post.hashtags.join(' ')}`.toLowerCase();
    return haystack.includes(q);
  });
}

// ---------- Sharing System ----------

export function buildPostShareUrl(postId: string, origin = ''): string {
  const base = origin ? origin.replace(/\/+$/, '') : '';
  return `${base}/?post=${encodeURIComponent(postId)}`;
}

export function createQuotePostPayload(
  sourcePost: CommunityPost
): SharedPostQuote {
  return {
    postId: sourcePost.id,
    author: sourcePost.author,
    handle: sourcePost.handle,
    content: sourcePost.content.slice(0, 260),
    imageUrl: sourcePost.imageUrls[0],
    authorVerifiedTier: sourcePost.authorVerifiedTier,
  };
}

// ---------- Engagement Analytics & Destacadas Scoring ----------

export interface PostEngagementMetrics {
  totalReactions: number;
  breakdown: Array<{
    type: ReactionType;
    emoji: string;
    label: string;
    count: number;
  }>;
  commentsCount: number;
  repliesCount: number;
  sharesCount: number;
  bookmarksCount: number;
  reachCount: number;
  engagementScore: number;
  isHighlighted: boolean;
}

/**
 * Multi-signal engagement score (Publicaciones destacadas):
 * Weighs reaction diversity/total, comment conversation & nested replies,
 * shares, saves, and time decay so sustained conversation beats raw likes alone.
 */
export function computePostEngagementMetrics(
  post: CommunityPost,
  nowMs = Date.now()
): PostEngagementMetrics {
  const counts = normalizeReactionCounts(
    post.reactionCounts,
    post.likes,
    post.reactionsCount
  );
  const totalReactions = getTotalReactionsCount(counts);
  const breakdown = getReactionBreakdown(counts);
  const commentsCount = post.comments.length;
  const repliesCount = post.comments.filter((c) => Boolean(c.parentCommentId)).length;
  const topCommentsWithMedia = post.comments.filter(
    (c) => (c.imageUrls?.length ?? 0) > 0
  ).length;
  const sharesCount = Math.max(0, post.sharesCount ?? 0);
  const bookmarksCount = Math.max(
    post.bookmarkedByMe ? 1 : 0,
    post.bookmarksCount ?? 0
  );
  const reachCount = Math.max(
    totalReactions + commentsCount + sharesCount,
    post.reachCount ?? 0
  );

  const ageHours = Math.max(0, (nowMs - post.createdAtMs) / (1000 * 60 * 60));
  const timeDecay = 1 / Math.pow(1 + ageHours / 18, 0.72);

  const rawEngagement =
    totalReactions * 2 +
    commentsCount * 4.5 +
    repliesCount * 2.5 +
    topCommentsWithMedia * 1.5 +
    sharesCount * 6 +
    bookmarksCount * 4 +
    (breakdown.length >= 2 ? 4 : 0);

  const engagementScore = Number((rawEngagement * timeDecay).toFixed(2));
  const isHighlighted =
    rawEngagement >= 12 &&
    (commentsCount >= 2 || sharesCount >= 1 || bookmarksCount >= 2 || totalReactions >= 5);

  return {
    totalReactions,
    breakdown,
    commentsCount,
    repliesCount,
    sharesCount,
    bookmarksCount,
    reachCount,
    engagementScore,
    isHighlighted,
  };
}

export function rankFeaturedPosts(
  posts: CommunityPost[],
  preferences: UserPreferences,
  searchQuery = '',
  activeHashtag: string | null = null,
  nowMs = Date.now()
): RankedPostItem[] {
  const mutedSet = new Set(preferences.mutedHandles.map((h) => h.toLowerCase()));
  const hiddenSet = new Set(preferences.hiddenPostIds);
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const normalizedTag = activeHashtag ? activeHashtag.toLowerCase() : null;

  const filtered = posts.filter((post) => {
    if (hiddenSet.has(post.id)) return false;
    if (mutedSet.has(post.handle.toLowerCase())) return false;
    if (
      normalizedTag &&
      !post.hashtags.some((h) => h.toLowerCase() === normalizedTag)
    ) {
      return false;
    }
    if (normalizedSearch) {
      const hay = `${post.author} ${post.handle} ${post.content} ${post.hashtags.join(' ')}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }
    return true;
  });

  return filtered
    .map((post) => {
      const metrics = computePostEngagementMetrics(post, nowMs);
      const reasons: string[] = [];
      if (metrics.commentsCount >= 2) reasons.push('debate activo');
      if (metrics.sharesCount >= 1) reasons.push('muy compartida');
      if (metrics.bookmarksCount >= 1) reasons.push('guardada por lectores');
      if (metrics.breakdown.length >= 2) reasons.push('múltiples reacciones');
      return {
        post,
        metrics,
        reason:
          reasons.length > 0
            ? `Destacada por ${reasons.slice(0, 2).join(' y ')}`
            : 'Publicación destacada de la comunidad',
      };
    })
    .sort((a, b) => {
      const diff = b.metrics.engagementScore - a.metrics.engagementScore;
      if (Math.abs(diff) > 0.01) return diff;
      return b.post.createdAtMs - a.post.createdAtMs;
    })
    .map(({ post, reason }) => ({ post, reason }));
}

export function getEnhancedFeedItems(
  posts: CommunityPost[],
  mode: FeedMode,
  preferences: UserPreferences,
  library: MangaSeries[],
  currentUserHandle: string,
  searchQuery: string,
  activeHashtag: string | null,
  fallbackFeed: RankedPostItem[],
  nowMs = Date.now()
): RankedPostItem[] {
  if (mode === 'featured') {
    return rankFeaturedPosts(posts, preferences, searchQuery, activeHashtag, nowMs);
  }
  void library;
  void currentUserHandle;
  return fallbackFeed;
}

// ---------- Activity Feed ----------

export function formatActivityMessage(input: {
  type: ActivityType;
  reactionType?: ReactionType;
  previewText?: string;
}): string {
  const snippet = input.previewText
    ? ` «${input.previewText.trim().slice(0, 60)}${
        input.previewText.trim().length > 60 ? '…' : ''
      }»`
    : '';
  switch (input.type) {
    case 'reaction': {
      const meta = input.reactionType
        ? REACTION_CATALOG[input.reactionType]
        : REACTION_CATALOG.like;
      return `reaccionó con ${meta.emoji} ${meta.label} a tu publicación${snippet}`;
    }
    case 'like':
      return `reaccionó con ❤️ Me gusta a tu publicación${snippet}`;
    case 'comment':
      return `comentó en tu publicación${snippet}`;
    case 'reply':
      return `respondió a tu comentario${snippet}`;
    case 'mention':
      return `te mencionó en una conversación${snippet}`;
    case 'share':
      return `compartió tu publicación${snippet}`;
    case 'save':
      return `guardó tu publicación en su colección${snippet}`;
    case 'release':
      return `publicó un nuevo capítulo${snippet}`;
  }
}

export function formatActivityTimeAgo(createdAtMs?: number, fallback = 'Reciente'): string {
  if (!createdAtMs) return fallback;
  const diffMin = Math.max(0, Math.floor((Date.now() - createdAtMs) / 60000));
  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `Hace ${diffDays} d`;
}

export function filterActivityNotifications(
  alerts: NotificationItem[],
  filter: 'all' | 'reactions' | 'comments' | 'shares'
): NotificationItem[] {
  if (filter === 'all') return alerts;
  if (filter === 'reactions') {
    return alerts.filter((a) => a.type === 'like' || a.type === 'reaction');
  }
  if (filter === 'comments') {
    return alerts.filter(
      (a) => a.type === 'comment' || a.type === 'reply' || a.type === 'mention'
    );
  }
  return alerts.filter((a) => a.type === 'share' || a.type === 'save');
}
