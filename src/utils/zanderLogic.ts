import type {
  CommunityPost,
  FeedMode,
  LibraryFilter,
  MangaSeries,
  PostComment,
  PublicProfileViewData,
  RankedPostItem,
  ReaderSettings,
  UserPreferences,
  UserProfile,
  VerificationRecord,
  VerificationTier,
} from '../types/zanderhub';

export function formatCompactCount(value: number): string {
  if (value >= 1_000_000) {
    const formatted = (value / 1_000_000).toFixed(1);
    return `${formatted.endsWith('.0') ? formatted.slice(0, -2) : formatted}M`;
  }
  if (value >= 1_000) {
    const formatted = (value / 1_000).toFixed(1);
    return `${formatted.endsWith('.0') ? formatted.slice(0, -2) : formatted}K`;
  }
  return String(Math.max(0, Math.floor(value)));
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[A-Za-zÀ-ÿ0-9_]+/g) ?? [];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const tag of matches) {
    const normalized = tag.trim();
    const key = normalized.toLowerCase();
    if (normalized.length > 1 && !seen.has(key)) {
      seen.add(key);
      unique.push(normalized);
    }
  }
  return unique;
}

export function normalizeTag(tag: string): string {
  const trimmed = tag.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('#') ? trimmed.toLowerCase() : `#${trimmed.toLowerCase()}`;
}

export function toggleInterestTag(
  preferences: UserPreferences,
  tag: string
): UserPreferences {
  const norm = normalizeTag(tag);
  if (!norm) return preferences;
  const exists = preferences.interests.some((t) => t.toLowerCase() === norm);
  const display = tag.trim().startsWith('#') ? tag.trim() : `#${tag.trim()}`;
  return {
    ...preferences,
    interests: exists
      ? preferences.interests.filter((t) => t.toLowerCase() !== norm)
      : [...preferences.interests, display],
  };
}

export function toggleFollowHandle(
  preferences: UserPreferences,
  handle: string
): UserPreferences {
  const norm = handle.trim().toLowerCase();
  const exists = preferences.followedHandles.some((h) => h.toLowerCase() === norm);
  return {
    ...preferences,
    followedHandles: exists
      ? preferences.followedHandles.filter((h) => h.toLowerCase() !== norm)
      : [...preferences.followedHandles, handle.trim()],
  };
}

export function muteHandle(
  preferences: UserPreferences,
  handle: string
): UserPreferences {
  const norm = handle.trim().toLowerCase();
  if (preferences.mutedHandles.some((h) => h.toLowerCase() === norm)) {
    return preferences;
  }
  return {
    ...preferences,
    mutedHandles: [...preferences.mutedHandles, handle.trim()],
    followedHandles: preferences.followedHandles.filter(
      (h) => h.toLowerCase() !== norm
    ),
  };
}

export function hidePostForUser(
  preferences: UserPreferences,
  postId: string
): UserPreferences {
  if (preferences.hiddenPostIds.includes(postId)) return preferences;
  return {
    ...preferences,
    hiddenPostIds: [...preferences.hiddenPostIds, postId],
  };
}

export function adjustAffinityForTags(
  preferences: UserPreferences,
  tags: string[],
  delta: number
): UserPreferences {
  const nextAffinities = { ...preferences.tagAffinities };
  for (const rawTag of tags) {
    const key = normalizeTag(rawTag);
    if (!key) continue;
    const nextVal = Math.max(0, Math.min(20, (nextAffinities[key] ?? 0) + delta));
    nextAffinities[key] = nextVal;
  }
  return {
    ...preferences,
    tagAffinities: nextAffinities,
  };
}

export function isPostVisible(
  post: CommunityPost,
  preferences: UserPreferences
): boolean {
  if (preferences.hiddenPostIds.includes(post.id)) return false;
  const mutedSet = new Set(preferences.mutedHandles.map((h) => h.toLowerCase()));
  return !mutedSet.has(post.handle.toLowerCase());
}

export function scorePostForUser(
  post: CommunityPost,
  preferences: UserPreferences,
  library: MangaSeries[],
  myHandle: string
): { score: number; reason: string | null } {
  let score = 0;
  let reason: string | null = null;

  const interestSet = new Set(preferences.interests.map((t) => t.toLowerCase()));
  const followedSet = new Set(
    preferences.followedHandles.map((h) => h.toLowerCase())
  );

  // Own recent posts stay visible and prioritized briefly
  if (post.handle.toLowerCase() === myHandle.toLowerCase()) {
    score += 18;
  }

  // Followed author signal
  if (followedSet.has(post.handle.toLowerCase())) {
    score += 32;
    reason = `Sigues a ${post.author}`;
  }

  // Explicit user interest hashtags
  const matchedInterest = post.hashtags.find((tag) =>
    interestSet.has(tag.toLowerCase())
  );
  if (matchedInterest) {
    const count = post.hashtags.filter((t) =>
      interestSet.has(t.toLowerCase())
    ).length;
    score += count * 35;
    reason = `Por tu interés en ${matchedInterest}`;
  }

  // Library reading match
  if (post.linkedMangaId) {
    const manga = library.find((m) => m.id === post.linkedMangaId);
    if (manga) {
      score += manga.favorite ? 30 : 20;
      if (!reason) {
        reason = `En tu biblioteca: ${manga.title}`;
      }
    }
  }

  // Learned implicit affinity from likes / comments / bookmarks
  let affinityBoost = 0;
  let topAffinityTag: string | null = null;
  for (const tag of post.hashtags) {
    const w = preferences.tagAffinities[tag.toLowerCase()] ?? 0;
    if (w > 0) {
      affinityBoost += Math.min(25, w * 5);
      if (!topAffinityTag) topAffinityTag = tag;
    }
  }
  score += affinityBoost;
  if (!reason && topAffinityTag) {
    reason = `Relacionado con tus interacciones en ${topAffinityTag}`;
  }

  // Recency tie-breaker (newer posts float up)
  const ageHours = Math.max(0, (Date.now() - post.createdAtMs) / 3_600_000);
  score += Math.max(0, 15 - ageHours * 0.5);

  return { score, reason };
}

export function getFeedItemsForUser(
  posts: CommunityPost[],
  mode: FeedMode,
  preferences: UserPreferences,
  library: MangaSeries[],
  myHandle: string,
  searchQuery: string,
  activeHashtag: string | null
): RankedPostItem[] {
  const filteredBySearch = filterPosts(posts, searchQuery, activeHashtag).filter(
    (p) => isPostVisible(p, preferences)
  );

  if (mode === 'recent') {
    return [...filteredBySearch]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((post) => ({ post, reason: null }));
  }

  if (mode === 'following') {
    const followedSet = new Set(
      preferences.followedHandles.map((h) => h.toLowerCase())
    );
    const interestSet = new Set(
      preferences.interests.map((t) => t.toLowerCase())
    );
    return filteredBySearch
      .filter(
        (post) =>
          post.handle.toLowerCase() === myHandle.toLowerCase() ||
          followedSet.has(post.handle.toLowerCase()) ||
          post.hashtags.some((t) => interestSet.has(t.toLowerCase()))
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((post) => ({
        post,
        reason: followedSet.has(post.handle.toLowerCase())
          ? `Sigues a ${post.author}`
          : null,
      }));
  }

  // 'for-you' adaptive ranking
  return filteredBySearch
    .map((post) => {
      const { score, reason } = scorePostForUser(
        post,
        preferences,
        library,
        myHandle
      );
      return { post, reason, score };
    })
    .sort((a, b) => b.score - a.score || b.post.createdAtMs - a.post.createdAtMs)
    .map(({ post, reason }) => ({ post, reason }));
}

export function filterPosts(
  posts: CommunityPost[],
  searchQuery: string,
  activeHashtag: string | null
): CommunityPost[] {
  const q = searchQuery.trim().toLowerCase();
  const tagFilter = activeHashtag ? activeHashtag.trim().toLowerCase() : null;

  return posts.filter((post) => {
    const matchesTag =
      !tagFilter ||
      post.hashtags.some((h) => h.toLowerCase() === tagFilter) ||
      post.content.toLowerCase().includes(tagFilter);

    if (!matchesTag) return false;
    if (!q) return true;

    return (
      post.content.toLowerCase().includes(q) ||
      post.author.toLowerCase().includes(q) ||
      post.handle.toLowerCase().includes(q) ||
      post.hashtags.some((h) => h.toLowerCase().includes(q))
    );
  });
}

export function togglePostLike(
  posts: CommunityPost[],
  postId: string
): CommunityPost[] {
  return posts.map((post) => {
    if (post.id !== postId) return post;
    const nextLiked = !post.likedByMe;
    return {
      ...post,
      likedByMe: nextLiked,
      likes: Math.max(0, post.likes + (nextLiked ? 1 : -1)),
    };
  });
}

export function togglePostReaction(
  posts: CommunityPost[],
  postId: string
): CommunityPost[] {
  return posts.map((post) => {
    if (post.id !== postId) return post;
    const nextReacted = !post.reactedByMe;
    return {
      ...post,
      reactedByMe: nextReacted,
      reactionsCount: Math.max(0, post.reactionsCount + (nextReacted ? 1 : -1)),
    };
  });
}

export function togglePostBookmark(
  posts: CommunityPost[],
  postId: string
): CommunityPost[] {
  return posts.map((post) =>
    post.id === postId
      ? { ...post, bookmarkedByMe: !post.bookmarkedByMe }
      : post
  );
}

export function toggleCommentLike(
  posts: CommunityPost[],
  postId: string,
  commentId: string
): CommunityPost[] {
  return posts.map((post) => {
    if (post.id !== postId) return post;
    return {
      ...post,
      comments: post.comments.map((comment) => {
        if (comment.id !== commentId) return comment;
        const nextLiked = !comment.likedByMe;
        return {
          ...comment,
          likedByMe: nextLiked,
          likes: Math.max(0, (comment.likes ?? 0) + (nextLiked ? 1 : -1)),
        };
      }),
    };
  });
}

export function addPostComment(
  posts: CommunityPost[],
  postId: string,
  text: string,
  profile: UserProfile
): { posts: CommunityPost[]; error: string | null } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { posts, error: 'Escribe un comentario antes de enviar.' };
  }
  const newComment: PostComment = {
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    author: profile.name,
    handle: profile.handle,
    avatarId: profile.avatarId,
    avatarImageUrl: profile.avatarImageUrl,
    authorVerifiedTier: getEffectiveVerificationTier(profile),
    text: trimmed,
    likes: 0,
    likedByMe: false,
    createdAtLabel: 'Ahora',
  };
  return {
    error: null,
    posts: posts.map((post) =>
      post.id === postId
        ? { ...post, comments: [...post.comments, newComment] }
        : post
    ),
  };
}

export function createCommunityPost(
  posts: CommunityPost[],
  input: {
    id?: string;
    content?: string;
    imageUrls?: string[];
    imageAlts?: string[];
    postType?: CommunityPost['postType'];
    spoiler?: CommunityPost['spoiler'];
    poll?: CommunityPost['poll'];
    commentPolicy?: CommunityPost['commentPolicy'];
    relatedPostIds?: string[];
    linkedMangaId?: string;
  },
  profile: UserProfile
): { posts: CommunityPost[]; error: string | null; created?: CommunityPost } {
  const cleanImages = (input.imageUrls ?? [])
    .map((url) => url.trim())
    .filter(Boolean)
    .slice(0, 5);
  const cleanAlts = cleanImages.map((_, idx) =>
    (input.imageAlts?.[idx] ?? '').trim().slice(0, 220)
  );
  const trimmed = (input.content ?? '').trim().slice(0, 1000);

  if (cleanImages.length === 0 && !input.poll && trimmed.length < 3) {
    return {
      posts,
      error: 'Tu publicación debe tener al menos 3 caracteres.',
    };
  }

  if (cleanImages.length > 0 && trimmed.length === 0) {
    return {
      posts,
      error: 'Añade un comentario breve junto con tus imágenes.',
    };
  }

  const hashtags = extractHashtags(trimmed);
  const hasAlts = cleanAlts.some((a) => a.length > 0);
  const created: CommunityPost = {
    id: input.id?.trim() || `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    author: profile.name,
    handle: profile.handle,
    avatarId: profile.avatarId,
    avatarImageUrl: profile.avatarImageUrl,
    authorVerifiedTier: getEffectiveVerificationTier(profile),
    timeAgo: 'Ahora',
    createdAtMs: Date.now(),
    postType: input.postType ?? 'discussion',
    content: trimmed,
    hashtags: hashtags.length > 0 ? hashtags : ['#AnimeTalk'],
    imageUrls: cleanImages,
    ...(hasAlts ? { imageAlts: cleanAlts } : {}),
    ...(input.spoiler?.enabled ? { spoiler: input.spoiler } : {}),
    ...(input.poll ? { poll: input.poll } : {}),
    ...(input.commentPolicy && input.commentPolicy !== 'everyone'
      ? { commentPolicy: input.commentPolicy }
      : {}),
    ...(input.relatedPostIds && input.relatedPostIds.length > 0
      ? { relatedPostIds: input.relatedPostIds.slice(0, 3) }
      : {}),
    likes: 1,
    likedByMe: true,
    bookmarkedByMe: false,
    reactionsCount: 0,
    reactedByMe: false,
    comments: [],
    linkedMangaId: input.linkedMangaId,
  };

  return {
    posts: [created, ...posts],
    error: null,
    created,
  };
}

export const HANDLE_CHANGE_COOLDOWN_DAYS = 7;
export const HANDLE_CHANGE_COOLDOWN_MS =
  HANDLE_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export const RESERVED_OWNER_EMAIL = 'enzojavierramirezsosa@gmail.com';
export const CREATOR_EXCLUSIVE_HANDLE_KEYS = ['nuvemi', 'zanderhub', 'zanderdev', 'zander'] as const;
export const SYSTEM_RESERVED_HANDLE_KEYS = ['admin', 'moderador', 'soporte'] as const;

export const VERIFICATION_MIN_BIO_LENGTH = 50;
export const VERIFICATION_MIN_POSTS = 7;
export const VERIFICATION_MIN_LIKES = 25;
export const VERIFICATION_MIN_LIBRARY_ITEMS = 3;
export const VERIFICATION_MIN_ACCOUNT_AGE_DAYS = 14;
export const VERIFICATION_MIN_ACCOUNT_AGE_MS =
  VERIFICATION_MIN_ACCOUNT_AGE_DAYS * 24 * 60 * 60 * 1000;

export interface VerificationRequirementItem {
  id: string;
  label: string;
  met: boolean;
  progressLabel: string;
}

export function isCreatorAccount(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === RESERVED_OWNER_EMAIL;
}

export function getEffectiveVerificationTier(
  profile: Pick<UserProfile, 'email' | 'verifiedTier'>
): VerificationTier {
  if (isCreatorAccount(profile.email)) {
    return 'creator';
  }
  if (profile.verifiedTier === 'diamond' || profile.verifiedTier === 'verified') {
    return 'diamond';
  }
  if (profile.verifiedTier === 'emerald' || profile.verifiedTier === 'ruby') {
    return profile.verifiedTier;
  }
  return 'none';
}

export function evaluateVerificationEligibility(
  profile: UserProfile,
  ownPosts: CommunityPost[],
  library: MangaSeries[] = [],
  nowMs = Date.now()
): {
  eligible: boolean;
  tier: VerificationTier;
  requirements: VerificationRequirementItem[];
  proofPostIds: string[];
} {
  const tier = getEffectiveVerificationTier(profile);
  const uniquePostIds = Array.from(
    new Set(ownPosts.map((p) => p.id).filter((id) => id.length > 0))
  );

  if (tier === 'creator') {
    return {
      eligible: true,
      tier: 'creator',
      proofPostIds: uniquePostIds.slice(0, VERIFICATION_MIN_POSTS),
      requirements: [
        {
          id: 'creator-email',
          label: 'Cuenta oficial del creador de Nuvemi',
          met: true,
          progressLabel: 'Oro automático',
        },
      ],
    };
  }

  if (tier === 'emerald' || tier === 'ruby') {
    return {
      eligible: true,
      tier,
      proofPostIds: uniquePostIds.slice(0, VERIFICATION_MIN_POSTS),
      requirements: [
        {
          id: 'creator-granted',
          label:
            tier === 'emerald'
              ? 'Verificación Esmeralda otorgada por el creador (Empresas/Negocios)'
              : 'Verificación Rubí otorgada por el creador (Creadores de Manga/Novelas)',
          met: true,
          progressLabel: 'Activa',
        },
      ],
    };
  }

  const ageMs =
    typeof profile.createdAtMs === 'number' && profile.createdAtMs > 0
      ? Math.max(0, nowMs - profile.createdAtMs)
      : 0;
  const ageDays = Math.floor(ageMs / (24 * 60 * 60 * 1000));
  const hasAccountAge = ageMs >= VERIFICATION_MIN_ACCOUNT_AGE_MS;

  const hasAvatar = Boolean(
    profile.avatarImageUrl && profile.avatarImageUrl.trim().length > 20
  );
  const hasFavAnime = Boolean(
    profile.favoriteAnime && profile.favoriteAnime.trim().length >= 2
  );
  const hasProfileMediaAndFav = hasAvatar && hasFavAnime;

  const bioLen = (profile.bio ?? '').trim().length;
  const hasBio = bioLen >= VERIFICATION_MIN_BIO_LENGTH;

  const hasEnoughPosts = uniquePostIds.length >= VERIFICATION_MIN_POSTS;

  const totalLikesReceived = ownPosts.reduce(
    (sum, p) => sum + Math.max(0, p.likes || 0),
    0
  );
  const hasEnoughLikes = totalLikesReceived >= VERIFICATION_MIN_LIKES;

  const libraryCount = library.length;
  const hasEnoughLibrary = libraryCount >= VERIFICATION_MIN_LIBRARY_ITEMS;

  const requirements: VerificationRequirementItem[] = [
    {
      id: 'account-age',
      label: `Antigüedad mínima de ${VERIFICATION_MIN_ACCOUNT_AGE_DAYS} días`,
      met: hasAccountAge,
      progressLabel: `${Math.min(ageDays, VERIFICATION_MIN_ACCOUNT_AGE_DAYS)}/${VERIFICATION_MIN_ACCOUNT_AGE_DAYS} d`,
    },
    {
      id: 'avatar-fav',
      label: 'Foto de perfil real y anime o manga favorito',
      met: hasProfileMediaAndFav,
      progressLabel: hasProfileMediaAndFav ? 'Listo' : 'Pendiente',
    },
    {
      id: 'bio',
      label: `Biografía detallada (mín. ${VERIFICATION_MIN_BIO_LENGTH} caracteres)`,
      met: hasBio,
      progressLabel: `${Math.min(bioLen, VERIFICATION_MIN_BIO_LENGTH)}/${VERIFICATION_MIN_BIO_LENGTH}`,
    },
    {
      id: 'posts',
      label: `Publicar al menos ${VERIFICATION_MIN_POSTS} posts reales`,
      met: hasEnoughPosts,
      progressLabel: `${Math.min(uniquePostIds.length, VERIFICATION_MIN_POSTS)}/${VERIFICATION_MIN_POSTS}`,
    },
    {
      id: 'likes',
      label: `Acumular ${VERIFICATION_MIN_LIKES} me gusta en tus posts`,
      met: hasEnoughLikes,
      progressLabel: `${Math.min(totalLikesReceived, VERIFICATION_MIN_LIKES)}/${VERIFICATION_MIN_LIKES}`,
    },
    {
      id: 'library',
      label: `Tener ${VERIFICATION_MIN_LIBRARY_ITEMS} mangas o lecturas en tu Biblioteca`,
      met: hasEnoughLibrary,
      progressLabel: `${Math.min(libraryCount, VERIFICATION_MIN_LIBRARY_ITEMS)}/${VERIFICATION_MIN_LIBRARY_ITEMS}`,
    },
  ];

  const eligible = requirements.every((req) => req.met);
  return {
    eligible,
    tier,
    requirements,
    proofPostIds: uniquePostIds.slice(0, VERIFICATION_MIN_POSTS),
  };
}

export const RESERVED_HANDLES = [
  '@admin',
  '@moderador',
  '@soporte',
];

export function extractHandleKey(raw: string): string {
  return raw.trim().replace(/\s+/g, '').replace(/^@+/, '').toLowerCase();
}

export function formatHandleInput(raw: string): string {
  const cleaned = extractHandleKey(raw);
  return cleaned ? `@${cleaned}` : '';
}

export function canEmailClaimHandle(
  rawHandleOrKey: string,
  userEmail?: string | null
): { allowed: boolean; reason: string | null } {
  const key = extractHandleKey(rawHandleOrKey);
  if (!key) {
    return { allowed: false, reason: 'Escribe un nombre de usuario.' };
  }

  if (
    (SYSTEM_RESERVED_HANDLE_KEYS as readonly string[]).includes(key)
  ) {
    return {
      allowed: false,
      reason: `El nombre de usuario @${key} está reservado por el sistema.`,
    };
  }

  if (
    (CREATOR_EXCLUSIVE_HANDLE_KEYS as readonly string[]).includes(key)
  ) {
    const normalizedEmail = (userEmail ?? '').trim().toLowerCase();
    if (normalizedEmail !== RESERVED_OWNER_EMAIL) {
      return {
        allowed: false,
        reason: `El nombre de usuario @${key} está reservado exclusivamente para su propietario.`,
      };
    }
  }

  return { allowed: true, reason: null };
}

export function collectTakenHandles(
  posts: CommunityPost[],
  preferences: UserPreferences,
  currentHandle: string
): string[] {
  const currentNorm = currentHandle.trim().toLowerCase();
  const seen = new Set<string>();
  const addIfOther = (h: string) => {
    const norm = h.trim().toLowerCase();
    if (norm && norm !== currentNorm) {
      seen.add(norm);
    }
  };

  for (const reserved of RESERVED_HANDLES) addIfOther(reserved);
  for (const h of preferences.followedHandles) addIfOther(h);
  for (const h of preferences.mutedHandles) addIfOther(h);
  for (const post of posts) {
    addIfOther(post.handle);
    for (const c of post.comments) addIfOther(c.handle);
  }

  return Array.from(seen);
}

export function getHandleCooldownStatus(
  profile: UserProfile,
  nowMs = Date.now()
): { canChange: boolean; remainingMs: number; remainingDays: number } {
  if (!profile.handleLastChangedAtMs) {
    return { canChange: true, remainingMs: 0, remainingDays: 0 };
  }
  const elapsed = nowMs - profile.handleLastChangedAtMs;
  if (elapsed >= HANDLE_CHANGE_COOLDOWN_MS) {
    return { canChange: true, remainingMs: 0, remainingDays: 0 };
  }
  const remainingMs = HANDLE_CHANGE_COOLDOWN_MS - elapsed;
  const remainingDays = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  return { canChange: false, remainingMs, remainingDays };
}

export const LEGAL_DOC_VERSION = '1.0';

export function hasAcceptedCurrentTerms(
  profile?: Pick<UserProfile, 'termsAcceptedVersion'> | null,
  localAccepted = false
): boolean {
  return profile?.termsAcceptedVersion === LEGAL_DOC_VERSION || localAccepted;
}

export function validateOnboardingProfile(
  input: {
    name: string;
    handle: string;
    bio?: string;
    favoriteAnime?: string;
    favoriteGenre?: string;
    avatarImageUrl?: string;
    acceptedTerms?: boolean;
  },
  options: {
    uid: string;
    email: string;
    takenHandles?: string[];
  }
): { profile: UserProfile | null; error: string | null } {
  if (input.acceptedTerms === false) {
    return {
      profile: null,
      error:
        'Debes aceptar los Términos y Condiciones y la Política de Privacidad para continuar.',
    };
  }

  const name = input.name.trim();
  if (name.length < 2 || name.length > 60) {
    return {
      profile: null,
      error: 'Tu nombre debe tener entre 2 y 60 caracteres.',
    };
  }

  const handleKey = extractHandleKey(input.handle);
  if (
    handleKey.length < 2 ||
    handleKey.length > 30 ||
    !/^[a-z0-9_.-]+$/.test(handleKey)
  ) {
    return {
      profile: null,
      error:
        'El nombre de usuario debe tener entre 2 y 30 caracteres sin espacios (letras, números, . o _).',
    };
  }

  const exclusivity = canEmailClaimHandle(handleKey, options.email);
  if (!exclusivity.allowed) {
    return { profile: null, error: exclusivity.reason };
  }

  const nextHandle = `@${handleKey}`;
  const takenSet = new Set(
    (options.takenHandles ?? []).map((h) => h.trim().toLowerCase())
  );
  if (takenSet.has(nextHandle)) {
    return {
      profile: null,
      error: `El nombre de usuario ${nextHandle} ya está en uso. Elige otro distinto.`,
    };
  }

  const bio = (input.bio ?? '').trim().slice(0, 300);
  const favoriteAnime = (input.favoriteAnime ?? '').trim().slice(0, 80) || undefined;
  const favoriteGenre = (input.favoriteGenre ?? '').trim().slice(0, 40) || undefined;
  const year = new Date().getFullYear();
  const isCreatorEmail =
    options.email.trim().toLowerCase() === RESERVED_OWNER_EMAIL;
  const nowMs = Date.now();

  return {
    error: null,
    profile: {
      uid: options.uid,
      email: options.email,
      name,
      handle: nextHandle,
      handleKey,
      bio,
      avatarId: 'zander',
      avatarImageUrl: input.avatarImageUrl,
      favoriteAnime,
      favoriteGenre,
      handleLastChangedAtMs: 0,
      onboardingCompleted: true,
      verifiedTier: isCreatorEmail ? 'creator' : 'none',
      joinedLabel: `Miembro desde ${year}`,
      termsAcceptedVersion: LEGAL_DOC_VERSION,
      termsAcceptedAtMs: nowMs,
    },
  };
}

export function normalizeAndValidateProfileUpdate(
  current: UserProfile,
  draft: Partial<UserProfile>,
  options?: { takenHandles?: string[]; nowMs?: number; userEmail?: string | null }
): { profile: UserProfile; error: string | null } {
  const nowMs = options?.nowMs ?? Date.now();
  const effectiveEmail = options?.userEmail ?? current.email;
  const name = (draft.name ?? current.name).trim();
  if (name.length < 2 || name.length > 60) {
    return {
      profile: current,
      error: 'El nombre visible debe tener entre 2 y 60 caracteres.',
    };
  }

  const handleKey = extractHandleKey(draft.handle ?? current.handle);
  if (
    handleKey.length < 2 ||
    handleKey.length > 30 ||
    !/^[a-z0-9_.-]+$/.test(handleKey)
  ) {
    return {
      profile: current,
      error:
        'El nombre de usuario debe tener entre 2 y 30 caracteres sin espacios (letras, números, . o _).',
    };
  }
  const nextHandle = `@${handleKey}`;
  const isHandleChanged = nextHandle !== current.handle.toLowerCase();

  if (isHandleChanged) {
    const cooldown = getHandleCooldownStatus(current, nowMs);
    if (!cooldown.canChange) {
      return {
        profile: current,
        error: `Solo puedes cambiar tu nombre de usuario cada 7 días. Faltan ${cooldown.remainingDays} ${
          cooldown.remainingDays === 1 ? 'día' : 'días'
        }.`,
      };
    }

    const exclusivity = canEmailClaimHandle(handleKey, effectiveEmail);
    if (!exclusivity.allowed) {
      return {
        profile: current,
        error: exclusivity.reason,
      };
    }

    const takenSet = new Set(
      (options?.takenHandles ?? RESERVED_HANDLES).map((h) => h.trim().toLowerCase())
    );
    if (takenSet.has(nextHandle)) {
      return {
        profile: current,
        error: `El nombre de usuario ${nextHandle} ya está en uso. Elige otro distinto.`,
      };
    }
  }

  const bio = (draft.bio ?? '').trim().slice(0, 300);
  const favoriteAnime = (draft.favoriteAnime ?? '').trim().slice(0, 80) || undefined;
  const favoriteGenre = (draft.favoriteGenre ?? '').trim().slice(0, 40) || undefined;
  const verifiedTier = getEffectiveVerificationTier({
    email: effectiveEmail,
    verifiedTier: current.verifiedTier,
  });

  return {
    error: null,
    profile: {
      ...current,
      name,
      handle: nextHandle,
      handleKey,
      bio,
      avatarImageUrl: draft.avatarImageUrl,
      favoriteAnime,
      favoriteGenre,
      verifiedTier,
      handleLastChangedAtMs: isHandleChanged
        ? nowMs
        : current.handleLastChangedAtMs,
    },
  };
}

export function syncPostsWithProfile(
  posts: CommunityPost[],
  previousHandle: string,
  nextProfile: UserProfile
): CommunityPost[] {
  const prevNorm = previousHandle.toLowerCase();
  const nextVerifiedTier = getEffectiveVerificationTier(nextProfile);
  return posts.map((post) => {
    const isPostAuthor = post.handle.toLowerCase() === prevNorm;
    const nextComments = post.comments.map((comment) =>
      comment.handle.toLowerCase() === prevNorm
        ? {
            ...comment,
            author: nextProfile.name,
            handle: nextProfile.handle,
            avatarId: nextProfile.avatarId,
            avatarImageUrl: nextProfile.avatarImageUrl,
            authorVerifiedTier: nextVerifiedTier,
          }
        : comment
    );
    if (!isPostAuthor && nextComments === post.comments) {
      return post;
    }
    return {
      ...post,
      ...(isPostAuthor
        ? {
            author: nextProfile.name,
            handle: nextProfile.handle,
            avatarId: nextProfile.avatarId,
            avatarImageUrl: nextProfile.avatarImageUrl,
            authorVerifiedTier: nextVerifiedTier,
          }
        : {}),
      comments: nextComments,
    };
  });
}

export function deleteCommunityPost(
  posts: CommunityPost[],
  postId: string
): CommunityPost[] {
  return posts.filter((p) => p.id !== postId);
}

export function deletePostComment(
  posts: CommunityPost[],
  postId: string,
  commentId: string
): CommunityPost[] {
  return posts.map((post) =>
    post.id === postId
      ? {
          ...post,
          comments: post.comments.filter((comment) => comment.id !== commentId),
        }
      : post
  );
}

export function getPostDeletionPreview(
  post: Pick<CommunityPost, 'content' | 'imageUrls'>
): string {
  const cleaned = post.content.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return post.imageUrls.length > 0 ? 'Publicación con foto adjunta' : 'Publicación';
  }
  return cleaned.length > 110 ? `${cleaned.slice(0, 107).trimEnd()}...` : cleaned;
}

export function getTrendingHashtags(
  posts: CommunityPost[],
  limit = 6
): { tag: string; count: number }[] {
  const counts = new Map<string, { display: string; count: number }>();
  for (const post of posts) {
    for (const tag of post.hashtags) {
      const key = tag.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { display: tag, count: 1 });
      }
    }
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((entry) => ({ tag: entry.display, count: entry.count }));
}

export function filterLibrarySeries(
  series: MangaSeries[],
  filter: LibraryFilter,
  searchQuery: string
): MangaSeries[] {
  const q = searchQuery.trim().toLowerCase();
  return series.filter((item) => {
    if (
      filter === 'reading' &&
      (item.currentPage <= 1 || item.currentPage >= item.totalPages)
    ) {
      return false;
    }
    if (filter === 'completed' && item.currentPage < item.totalPages) {
      return false;
    }
    if (filter === 'favorites' && !item.favorite) {
      return false;
    }
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q) ||
      item.genre.toLowerCase().includes(q)
    );
  });
}

export function createMangaSeriesEntry(
  library: MangaSeries[],
  input: {
    title: string;
    author: string;
    genre: string;
    chapterLabel: string;
    totalPages: number;
    pages?: string[];
    synopsis?: string;
  }
): { library: MangaSeries[]; error: string | null; created?: MangaSeries } {
  const title = input.title.trim();
  if (title.length < 2) {
    return { library, error: 'Escribe el título del manga o lectura.' };
  }
  const hasUploadedPages = (input.pages?.length ?? 0) > 0;
  const totalPages = hasUploadedPages
    ? input.pages!.length
    : Math.max(1, Math.min(2000, Math.round(input.totalPages || 24)));

  const created: MangaSeries = {
    id: `manga-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    author: input.author.trim() || 'Autor independiente',
    genre: input.genre.trim() || 'Manga',
    hashtags: ['#Manga'],
    chapterLabel: input.chapterLabel.trim() || 'Tomo 1',
    currentPage: 1,
    totalPages,
    favorite: true,
    synopsis:
      input.synopsis?.trim() ||
      (hasUploadedPages
        ? `Tomo importado con ${totalPages} páginas listas para leer.`
        : 'Seguimiento personal de lectura en Nuvemi.'),
    accentColor: '#A855F7',
    pages: hasUploadedPages ? input.pages : undefined,
    coverImageUrl: hasUploadedPages ? input.pages![0] : undefined,
    pageNotes: {},
  };

  return {
    library: [created, ...library],
    error: null,
    created,
  };
}

export function updateMangaPageNote(
  library: MangaSeries[],
  mangaId: string,
  page: number,
  note: string
): MangaSeries[] {
  return library.map((item) => {
    if (item.id !== mangaId) return item;
    const nextNotes = { ...(item.pageNotes ?? {}) };
    const trimmed = note.trim();
    if (!trimmed) {
      delete nextNotes[page];
    } else {
      nextNotes[page] = trimmed;
    }
    return { ...item, pageNotes: nextNotes };
  });
}

export function clampPage(page: number, totalPages: number): number {
  if (totalPages <= 1) return 1;
  if (!Number.isFinite(page)) return 1;
  return Math.max(1, Math.min(totalPages, Math.round(page)));
}

export function getReadingProgressPercent(
  currentPage: number,
  totalPages: number
): number {
  if (totalPages <= 0) return 0;
  const clamped = clampPage(currentPage, totalPages);
  return Math.round((clamped / totalPages) * 100);
}

export function getVisiblePages(
  currentPage: number,
  totalPages: number,
  settings: ReaderSettings
): number[] {
  const clamped = clampPage(currentPage, totalPages);
  if (settings.spreadMode === 'single' || totalPages === 1) {
    return [clamped];
  }

  const pairStart = clamped % 2 === 1 ? clamped : clamped - 1;
  const pairEnd = pairStart + 1 <= totalPages ? pairStart + 1 : null;

  if (!pairEnd) {
    return [pairStart];
  }

  return settings.direction === 'rtl'
    ? [pairEnd, pairStart]
    : [pairStart, pairEnd];
}

export function stepReaderPage(
  currentPage: number,
  totalPages: number,
  action: 'next' | 'prev',
  settings: ReaderSettings
): number {
  const step = settings.spreadMode === 'double' ? 2 : 1;
  const delta = action === 'next' ? step : -step;
  return clampPage(currentPage + delta, totalPages);
}

export function buildPublicProfileSummary(input: {
  uid?: string;
  handle: string;
  publicProfileDoc?: Partial<UserProfile> | null;
  posts: CommunityPost[];
  verificationRecord?: VerificationRecord | null;
}): PublicProfileViewData {
  const handleKey = extractHandleKey(
    input.publicProfileDoc?.handle ?? input.handle
  );
  const normalizedHandle = `@${handleKey || 'usuario'}`;
  const docUid = input.publicProfileDoc?.uid || input.uid;

  const authoredPosts = input.posts
    .filter((p) => {
      if (docUid && p.authorId && p.authorId === docUid) return true;
      return p.handle.toLowerCase() === normalizedHandle.toLowerCase();
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const latestPost = authoredPosts[0];
  let latestCommentAuthor: PostComment | undefined;
  if (!latestPost) {
    for (const post of input.posts) {
      const hit = post.comments.find(
        (c) =>
          (docUid && c.authorId === docUid) ||
          c.handle.toLowerCase() === normalizedHandle.toLowerCase()
      );
      if (hit) {
        latestCommentAuthor = hit;
        break;
      }
    }
  }

  let reactionsReceivedCount = 0;
  let commentsReceivedCount = 0;
  for (const post of authoredPosts) {
    const rc = post.reactionCounts;
    const rcTotal = rc
      ? (rc.like ?? 0) +
        (rc.epic ?? 0) +
        (rc.funny ?? 0) +
        (rc.surprised ?? 0) +
        (rc.sad ?? 0) +
        (rc.insightful ?? 0)
      : post.likes + post.reactionsCount;
    reactionsReceivedCount += rcTotal;
    commentsReceivedCount += post.comments.length;
  }

  const rawTier =
    input.verificationRecord?.verifiedTier ??
    input.publicProfileDoc?.verifiedTier ??
    latestPost?.authorVerifiedTier ??
    latestCommentAuthor?.authorVerifiedTier ??
    'none';
  const verifiedTier = rawTier === 'verified' ? 'diamond' : rawTier;

  const pinnedPostId = input.publicProfileDoc?.pinnedPostId;
  const pinnedPost = pinnedPostId
    ? authoredPosts.find((p) => p.id === pinnedPostId)
    : undefined;

  return {
    uid: docUid || latestPost?.authorId || latestCommentAuthor?.authorId,
    name:
      input.publicProfileDoc?.name?.trim() ||
      latestPost?.author ||
      latestCommentAuthor?.author ||
      (handleKey ? `@${handleKey}` : 'Usuario'),
    handle: normalizedHandle,
    handleKey: handleKey || 'usuario',
    bio: input.publicProfileDoc?.bio?.trim() || '',
    avatarId:
      input.publicProfileDoc?.avatarId ??
      latestPost?.avatarId ??
      latestCommentAuthor?.avatarId ??
      'zander',
    avatarImageUrl:
      input.publicProfileDoc?.avatarImageUrl ??
      latestPost?.avatarImageUrl ??
      latestCommentAuthor?.avatarImageUrl,
    favoriteAnime: input.publicProfileDoc?.favoriteAnime,
    favoriteGenre: input.publicProfileDoc?.favoriteGenre,
    verifiedTier,
    badgeLabel: input.verificationRecord?.badgeLabel,
    joinedLabel:
      input.publicProfileDoc?.joinedLabel?.trim() || 'Miembro de Nuvemi',
    pinnedPostId,
    postsCount: authoredPosts.length,
    reactionsReceivedCount,
    commentsReceivedCount,
    pinnedPost,
    recentPosts: authoredPosts,
  };
}
