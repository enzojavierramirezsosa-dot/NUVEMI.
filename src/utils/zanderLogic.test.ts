import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPostComment,
  adjustAffinityForTags,
  buildPublicProfileSummary,
  canEmailClaimHandle,
  clampPage,
  collectTakenHandles,
  createCommunityPost,
  createMangaSeriesEntry,
  deleteCommunityPost,
  deletePostComment,
  evaluateVerificationEligibility,
  extractHashtags,
  filterLibrarySeries,
  filterPosts,
  formatCompactCount,
  getEffectiveVerificationTier,
  getFeedItemsForUser,
  getHandleCooldownStatus,
  getPostDeletionPreview,
  getReadingProgressPercent,
  getVisiblePages,
  HANDLE_CHANGE_COOLDOWN_MS,
  hasAcceptedCurrentTerms,
  hidePostForUser,
  LEGAL_DOC_VERSION,
  muteHandle,
  normalizeAndValidateProfileUpdate,
  stepReaderPage,
  syncPostsWithProfile,
  toggleCommentLike,
  toggleFollowHandle,
  toggleInterestTag,
  togglePostBookmark,
  togglePostLike,
  updateMangaPageNote,
  validateOnboardingProfile,
} from './zanderLogic';
import type {
  CommunityPost,
  MangaSeries,
  ReaderSettings,
  UserPreferences,
  UserProfile,
} from '../types/zanderhub';

const sampleProfile: UserProfile = {
  name: 'ZanderDev',
  handle: '@zanderdev',
  bio: 'Lector de manga y creador.',
  avatarId: 'zander',
  joinedLabel: 'Miembro desde 2024',
};

const basePrefs: UserPreferences = {
  interests: ['#OnePiece'],
  followedHandles: ['@animelover'],
  mutedHandles: [],
  hiddenPostIds: [],
  tagAffinities: {},
};

const now = Date.now();

const samplePosts: CommunityPost[] = [
  {
    id: 'p1',
    author: 'ZanderDev',
    handle: '@zanderdev',
    avatarId: 'zander',
    timeAgo: 'Hace 2 horas',
    createdAtMs: now - 7_200_000,
    content: 'Debate del día sobre Gear 5 #OnePiece #Luffy',
    hashtags: ['#OnePiece', '#Luffy'],
    imageUrls: [],
    likes: 1300,
    likedByMe: false,
    bookmarkedByMe: false,
    reactionsCount: 34,
    reactedByMe: false,
    comments: [],
  },
  {
    id: 'p2',
    author: 'AnimeLover',
    handle: '@animelover',
    avatarId: 'animelover',
    timeAgo: 'Hace 1 hora',
    createdAtMs: now - 3_600_000,
    content: 'Leyendo Dragon Ball Super hoy #DragonBall #Manga',
    hashtags: ['#DragonBall', '#Manga'],
    imageUrls: [],
    likes: 120,
    likedByMe: false,
    bookmarkedByMe: true,
    reactionsCount: 12,
    reactedByMe: false,
    comments: [],
  },
  {
    id: 'p3',
    author: 'KuroManga',
    handle: '@kuromanga',
    avatarId: 'kuro',
    timeAgo: 'Hace 30 min',
    createdAtMs: now - 1_800_000,
    content: 'Final increíble de tomo #Seinen #Berserk',
    hashtags: ['#Seinen', '#Berserk'],
    imageUrls: [],
    likes: 85,
    likedByMe: false,
    bookmarkedByMe: false,
    reactionsCount: 5,
    reactedByMe: false,
    comments: [],
  },
];

test('formatCompactCount formats thousands and millions cleanly', () => {
  assert.equal(formatCompactCount(350), '350');
  assert.equal(formatCompactCount(1300), '1.3K');
  assert.equal(formatCompactCount(3000), '3K');
  assert.equal(formatCompactCount(1250000), '1.3M');
});

test('extractHashtags dedupes case-insensitively and preserves order', () => {
  assert.deepEqual(
    extractHashtags('Increíble episodio #OnePiece #luffy #OnePiece #AnimeTalk'),
    ['#OnePiece', '#luffy', '#AnimeTalk']
  );
});

test('personalized feed adapts to user interests, followed authors, and mutes', () => {
  // With #OnePiece interest + @zanderdev own post, p1 ranks above p3 even though p3 is newer
  const rankedInitial = getFeedItemsForUser(
    samplePosts,
    'for-you',
    basePrefs,
    [],
    '@zanderdev',
    '',
    null
  );
  assert.equal(rankedInitial[0].post.id, 'p1');
  assert.ok(rankedInitial[0].reason?.includes('#OnePiece'));

  // Switching interests to #Seinen elevates p3 to the top!
  const seinenPrefs = toggleInterestTag(
    toggleInterestTag(basePrefs, '#OnePiece'),
    '#Seinen'
  );
  const rankedSeinen = getFeedItemsForUser(
    samplePosts,
    'for-you',
    seinenPrefs,
    [],
    '@zanderdev',
    '',
    null
  );
  assert.equal(rankedSeinen[0].post.id, 'p3');
  assert.ok(rankedSeinen[0].reason?.includes('#Seinen'));

  // Muting @kuromanga hides p3 completely
  const muted = muteHandle(seinenPrefs, '@kuromanga');
  const afterMute = getFeedItemsForUser(
    samplePosts,
    'for-you',
    muted,
    [],
    '@zanderdev',
    '',
    null
  );
  assert.equal(afterMute.some((i) => i.post.id === 'p3'), false);

  // Hiding p1 removes p1
  const hidden = hidePostForUser(muted, 'p1');
  const afterHide = getFeedItemsForUser(
    samplePosts,
    'for-you',
    hidden,
    [],
    '@zanderdev',
    '',
    null
  );
  assert.equal(afterHide.some((i) => i.post.id === 'p1'), false);
});

test('following feed mode filters to followed users and interests', () => {
  const followedOnly = getFeedItemsForUser(
    samplePosts,
    'following',
    basePrefs,
    [],
    '@zanderdev',
    '',
    null
  );
  // p1 (own post + #OnePiece), p2 (@animelover followed), excludes p3
  assert.deepEqual(
    followedOnly.map((i) => i.post.id),
    ['p2', 'p1']
  );

  const toggledFollow = toggleFollowHandle(basePrefs, '@kuromanga');
  assert.equal(toggledFollow.followedHandles.includes('@kuromanga'), true);
});

test('affinity updates boost matching tag relevance', () => {
  const boosted = adjustAffinityForTags(basePrefs, ['#Berserk'], 4);
  assert.equal(boosted.tagAffinities['#berserk'], 4);
});

test('createCommunityPost supports text-only posts without images and delete removes them', () => {
  const invalid = createCommunityPost(samplePosts, { content: '  ' }, sampleProfile);
  assert.ok(invalid.error);

  const valid = createCommunityPost(
    samplePosts,
    { content: 'Texto limpio sin imágenes sobre #JujutsuKaisen' },
    sampleProfile
  );
  assert.equal(valid.error, null);
  assert.equal(valid.posts.length, 4);
  assert.deepEqual(valid.posts[0].imageUrls, []);

  const afterDelete = deleteCommunityPost(valid.posts, valid.created!.id);
  assert.equal(afterDelete.length, 3);
});

test('togglePostLike, togglePostBookmark, and addPostComment work immutably', () => {
  const liked = togglePostLike(samplePosts, 'p1');
  assert.equal(liked[0].likedByMe, true);
  assert.equal(liked[0].likes, 1301);

  const bookmarked = togglePostBookmark(samplePosts, 'p1');
  assert.equal(bookmarked[0].bookmarkedByMe, true);

  const blank = addPostComment(samplePosts, 'p1', '   ', sampleProfile);
  assert.ok(blank.error);
  const ok = addPostComment(samplePosts, 'p1', 'Gran análisis!', sampleProfile);
  assert.equal(ok.error, null);
  assert.equal(ok.posts[0].comments.length, 1);
});

test('manga creation, page notes, clamping, and RTL/LTR spread math work', () => {
  const created = createMangaSeriesEntry([], {
    title: 'Vagabond Vol. 1',
    author: 'Takehiko Inoue',
    genre: 'Seinen',
    chapterLabel: 'Tomo 1',
    totalPages: 210,
  });
  assert.equal(created.error, null);
  assert.equal(created.library.length, 1);
  assert.equal(created.library[0].totalPages, 210);

  const noted = updateMangaPageNote(
    created.library,
    created.created!.id,
    12,
    'Escena del duelo bajo la lluvia'
  );
  assert.equal(noted[0].pageNotes?.[12], 'Escena del duelo bajo la lluvia');

  const rtlDouble: ReaderSettings = {
    spreadMode: 'double',
    direction: 'rtl',
    paperTone: 'crisp',
  };
  const single: ReaderSettings = {
    spreadMode: 'single',
    direction: 'rtl',
    paperTone: 'crisp',
  };

  assert.equal(clampPage(0, 96), 1);
  assert.equal(clampPage(120, 96), 96);
  assert.equal(getReadingProgressPercent(45, 96), 47);
  assert.deepEqual(getVisiblePages(45, 96, rtlDouble), [46, 45]);
  assert.equal(stepReaderPage(45, 96, 'next', single), 46);
});

test('filterPosts and filterLibrarySeries filter accurately', () => {
  assert.equal(filterPosts(samplePosts, '', '#OnePiece').length, 1);
  assert.equal(filterPosts(samplePosts, 'Dragon Ball', null).length, 1);

  const library: MangaSeries[] = [
    {
      id: 'm1',
      title: 'Dragon Ball Super: Super Hero',
      author: 'Toyotarou',
      genre: 'Shonen',
      hashtags: ['#DragonBall'],
      chapterLabel: 'Tomo 21',
      currentPage: 45,
      totalPages: 96,
      favorite: true,
      synopsis: 'Gohan y Piccolo.',
      accentColor: '#A855F7',
    },
  ];
  assert.equal(filterLibrarySeries(library, 'reading', '').length, 1);
  assert.equal(filterLibrarySeries(library, 'completed', '').length, 0);
});

test('empty initial feed stays empty until a user publishes a post', () => {
  const initialEmpty = getFeedItemsForUser(
    [],
    'for-you',
    basePrefs,
    [],
    sampleProfile.handle,
    '',
    null
  );
  assert.equal(initialEmpty.length, 0);

  const afterPublish = createCommunityPost(
    [],
    { content: 'Mi primera reseña de #OnePiece hoy' },
    sampleProfile
  );
  assert.equal(afterPublish.error, null);

  const inComunidad = getFeedItemsForUser(
    afterPublish.posts,
    'for-you',
    basePrefs,
    [],
    sampleProfile.handle,
    '',
    null
  );
  const inSiguiendo = getFeedItemsForUser(
    afterPublish.posts,
    'following',
    basePrefs,
    [],
    sampleProfile.handle,
    '',
    null
  );
  assert.equal(inComunidad.length, 1);
  assert.equal(inSiguiendo.length, 1);
  assert.equal(inComunidad[0].post.content, 'Mi primera reseña de #OnePiece hoy');
});

test('seed data starts with zero pre-populated posts, library items, and alerts', async () => {
  const { SEED_ALERTS, SEED_LIBRARY, SEED_POSTS } = await import('../data/seedData');
  assert.equal(SEED_POSTS.length, 0);
  assert.equal(SEED_LIBRARY.length, 0);
  assert.equal(SEED_ALERTS.length, 0);
});

test('profile update enforces 7-day handle cooldown, uniqueness, and syncs posts', () => {
  const taken = collectTakenHandles(samplePosts, basePrefs, sampleProfile.handle);
  assert.equal(taken.includes('@animelover'), true);
  assert.equal(taken.includes('@kuromanga'), true);

  // Rejects invalid handle syntax
  const badHandle = normalizeAndValidateProfileUpdate(
    sampleProfile,
    { name: 'Zander', handle: 'invalid handle!' },
    { takenHandles: taken, nowMs: 1_000_000 }
  );
  assert.ok(badHandle.error);

  // Rejects duplicate handle belonging to another user
  const duplicate = normalizeAndValidateProfileUpdate(
    sampleProfile,
    { name: 'Zander', handle: '@animelover' },
    { takenHandles: taken, nowMs: 1_000_000 }
  );
  assert.ok(duplicate.error?.includes('ya está en uso'));

  // First handle change succeeds and records handleLastChangedAtMs
  const t1 = 1_700_000_000_000;
  const changed = normalizeAndValidateProfileUpdate(
    sampleProfile,
    {
      name: 'ZanderPro',
      handle: 'ZanderPro99',
      bio: 'Leyendo seinen todos los días.',
      favoriteAnime: 'Berserk',
      favoriteGenre: 'Seinen',
      avatarImageUrl: 'data:image/jpeg;base64,abc123',
    },
    { takenHandles: taken, nowMs: t1 }
  );
  assert.equal(changed.error, null);
  assert.equal(changed.profile.handle, '@zanderpro99');
  assert.equal(changed.profile.favoriteAnime, 'Berserk');
  assert.equal(changed.profile.favoriteGenre, 'Seinen');
  assert.equal(changed.profile.handleLastChangedAtMs, t1);

  // Changing handle again 2 days later is blocked by 7-day cooldown
  const twoDaysLater = t1 + 2 * 24 * 60 * 60 * 1000;
  const blocked = normalizeAndValidateProfileUpdate(
    changed.profile,
    { name: 'ZanderPro', handle: '@otrohandle' },
    { takenHandles: taken, nowMs: twoDaysLater }
  );
  assert.ok(blocked.error?.includes('7 días'));
  assert.equal(getHandleCooldownStatus(changed.profile, twoDaysLater).canChange, false);

  // Editing other fields (name/bio) during cooldown still succeeds
  const editOtherFields = normalizeAndValidateProfileUpdate(
    changed.profile,
    { name: 'ZanderActualizado', handle: '@zanderpro99', bio: 'Nueva bio' },
    { takenHandles: taken, nowMs: twoDaysLater }
  );
  assert.equal(editOtherFields.error, null);
  assert.equal(editOtherFields.profile.name, 'ZanderActualizado');

  // After 7 days pass, changing handle is allowed again
  const afterSevenDays = t1 + HANDLE_CHANGE_COOLDOWN_MS + 1000;
  const allowedAgain = normalizeAndValidateProfileUpdate(
    editOtherFields.profile,
    { name: 'ZanderActualizado', handle: '@zanderfinal' },
    { takenHandles: taken, nowMs: afterSevenDays }
  );
  assert.equal(allowedAgain.error, null);
  assert.equal(allowedAgain.profile.handle, '@zanderfinal');

  const synced = syncPostsWithProfile(samplePosts, '@zanderdev', changed.profile);
  assert.equal(synced[0].author, 'ZanderPro');
  assert.equal(synced[0].handle, '@zanderpro99');
  assert.equal(synced[0].avatarImageUrl, 'data:image/jpeg;base64,abc123');
});

test('Nuvemi, ZanderHub, ZanderDev, and Zander handles are strictly reserved for owner email even when unclaimed', () => {
  // Blocked for any other user even with zero taken handles
  for (const reserved of ['Nuvemi', '@nuvemi', 'ZanderHub', '@zanderhub', 'ZanderDev', '@ZanderDev', 'Zander', '@zander']) {
    const denied = canEmailClaimHandle(reserved, 'otra.persona@gmail.com');
    assert.equal(denied.allowed, false);
    assert.ok(denied.reason?.includes('reservado'));

    const onboardingDenied = validateOnboardingProfile(
      { name: 'Intruso', handle: reserved, bio: '' },
      { uid: 'u-other', email: 'otra.persona@gmail.com', takenHandles: [] }
    );
    assert.equal(onboardingDenied.profile, null);
    assert.ok(onboardingDenied.error);
  }

  // Allowed for enzojavierramirezsosa@gmail.com (case-insensitive)
  for (const reserved of ['Nuvemi', '@nuvemi', 'ZanderHub', '@zanderdev', 'Zander']) {
    const allowed = canEmailClaimHandle(
      reserved,
      'EnzoJavierRamirezSosa@gmail.com'
    );
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.reason, null);
  }
});

test('onboarding accepts required name + handle while allowing optional bio and extras to be omitted', () => {
  const res = validateOnboardingProfile(
    {
      name: 'Enzo Ramírez',
      handle: 'ZanderHub',
      bio: '',
      favoriteAnime: '',
      favoriteGenre: '',
    },
    {
      uid: 'uid-owner',
      email: 'enzojavierramirezsosa@gmail.com',
      takenHandles: [],
    }
  );
  assert.equal(res.error, null);
  assert.ok(res.profile);
  assert.equal(res.profile?.handle, '@zanderhub');
  assert.equal(res.profile?.bio, '');
  assert.equal(res.profile?.favoriteAnime, undefined);
  assert.equal(res.profile?.favoriteGenre, undefined);
  assert.equal(res.profile?.onboardingCompleted, true);
});

test('verification tiers grant automatic creator verification to owner email and enforce strict Diamond requirements for regular users', () => {
  // Creator email always gets creator tier automatically
  const creatorOnboarded = validateOnboardingProfile(
    { name: 'Enzo', handle: 'ZanderHub', bio: '' },
    { uid: 'u-creator', email: 'EnzoJavierRamirezSosa@gmail.com', takenHandles: [] }
  );
  assert.equal(creatorOnboarded.error, null);
  assert.equal(creatorOnboarded.profile?.verifiedTier, 'creator');
  assert.equal(getEffectiveVerificationTier({ email: 'enzojavierramirezsosa@gmail.com' }), 'creator');

  const creatorEval = evaluateVerificationEligibility(creatorOnboarded.profile!, [], []);
  assert.equal(creatorEval.eligible, true);
  assert.equal(creatorEval.tier, 'creator');

  // Non-owner cannot spoof creator tier, while diamond/emerald/ruby/legacy verified map cleanly
  assert.equal(
    getEffectiveVerificationTier({ email: 'otro@gmail.com', verifiedTier: 'creator' }),
    'none'
  );
  assert.equal(
    getEffectiveVerificationTier({ email: 'otro@gmail.com', verifiedTier: 'verified' }),
    'diamond'
  );
  assert.equal(
    getEffectiveVerificationTier({ email: 'estudio@negocio.com', verifiedTier: 'emerald' }),
    'emerald'
  );
  assert.equal(
    getEffectiveVerificationTier({ email: 'mangaka@autor.com', verifiedTier: 'ruby' }),
    'ruby'
  );

  const nowMs = 1_750_000_000_000;
  const fifteenDaysAgo = nowMs - 15 * 24 * 60 * 60 * 1000;
  const oneHourAgo = nowMs - 60 * 60 * 1000;

  const sampleLibrary3: MangaSeries[] = [1, 2, 3].map((idx) => ({
    id: `m-${idx}`,
    title: `Manga ${idx}`,
    author: 'Autor',
    genre: 'Seinen',
    hashtags: ['#Manga'],
    chapterLabel: 'Tomo 1',
    currentPage: 1,
    totalPages: 50,
    favorite: true,
    synopsis: 'Lectura activa.',
    accentColor: '#A855F7',
  }));

  const sevenOwnPosts: CommunityPost[] = [1, 2, 3, 4, 5, 6, 7].map((idx) => ({
    ...samplePosts[0],
    id: `own-${idx}`,
    authorId: 'u-regular',
    handle: '@lector99',
    likes: idx === 1 ? 19 : 1, // 19 + 6 = 25 cumulative likes
  }));

  // Regular user fails if account is only 1 hour old even with complete profile, 7 posts, 25 likes, 3 library items
  const tooNewUser: UserProfile = {
    uid: 'u-regular',
    email: 'otro@gmail.com',
    name: 'Lector',
    handle: '@lector99',
    avatarId: 'kuro',
    avatarImageUrl: 'data:image/jpeg;base64,validavatarimagepayload12345',
    bio: 'Amante del seinen, lector diario de manga y miembro activo de Nuvemi.',
    favoriteAnime: 'Berserk',
    verifiedTier: 'none',
    createdAtMs: oneHourAgo,
    joinedLabel: 'Miembro desde 2026',
  };
  const tooNewEval = evaluateVerificationEligibility(
    tooNewUser,
    sevenOwnPosts,
    sampleLibrary3,
    nowMs
  );
  assert.equal(tooNewEval.eligible, false);
  assert.equal(
    tooNewEval.requirements.find((r) => r.id === 'account-age')?.met,
    false
  );

  // Regular user fails if likes < 25 or library < 3
  const lowActivityEval = evaluateVerificationEligibility(
    { ...tooNewUser, createdAtMs: fifteenDaysAgo },
    sevenOwnPosts.map((p) => ({ ...p, likes: 2 })), // 14 likes < 25
    sampleLibrary3.slice(0, 2), // 2 items < 3
    nowMs
  );
  assert.equal(lowActivityEval.eligible, false);
  assert.equal(
    lowActivityEval.requirements.find((r) => r.id === 'likes')?.met,
    false
  );
  assert.equal(
    lowActivityEval.requirements.find((r) => r.id === 'library')?.met,
    false
  );

  // Regular user meets all 6 strict requirements (15 days, photo+fav, bio >= 50, 7 posts, 25 likes, 3 library items)
  const matureEligibleUser: UserProfile = {
    ...tooNewUser,
    createdAtMs: fifteenDaysAgo,
  };
  const eligibleEval = evaluateVerificationEligibility(
    matureEligibleUser,
    sevenOwnPosts,
    sampleLibrary3,
    nowMs
  );
  assert.equal(eligibleEval.eligible, true);
  assert.equal(eligibleEval.proofPostIds.length, 7);

  // Creating posts propagates authorVerifiedTier accurately for diamond, emerald, ruby, creator
  const diamondPost = createCommunityPost(
    [],
    { content: 'Mi primer post diamante #OnePiece' },
    { ...matureEligibleUser, verifiedTier: 'diamond' }
  );
  assert.equal(diamondPost.created?.authorVerifiedTier, 'diamond');

  const emeraldPost = createCommunityPost(
    [],
    { content: 'Anuncio de estudio #Anime' },
    { ...matureEligibleUser, email: 'studio@biz.com', verifiedTier: 'emerald' }
  );
  assert.equal(emeraldPost.created?.authorVerifiedTier, 'emerald');

  const rubyPost = createCommunityPost(
    [],
    { content: 'Capítulo nuevo de mi manga original #Manga' },
    { ...matureEligibleUser, email: 'mangaka@art.com', verifiedTier: 'ruby' }
  );
  assert.equal(rubyPost.created?.authorVerifiedTier, 'ruby');

  const creatorPost = createCommunityPost(
    [],
    { content: 'Bienvenidos a Nuvemi #Anime' },
    creatorOnboarded.profile!
  );
  assert.equal(creatorPost.created?.authorVerifiedTier, 'creator');
});

test('posts allow up to 5 photos in carousel with a comment and never exceed 5 attached images', () => {
  const emptyPost = createCommunityPost(
    [],
    { content: '  ', imageUrls: [] },
    sampleProfile
  );
  assert.ok(emptyPost.error);

  const photoWithoutComment = createCommunityPost(
    [],
    { content: '', imageUrls: ['https://firebasestorage.googleapis.com/photo.jpg'] },
    sampleProfile
  );
  assert.ok(photoWithoutComment.error);

  const multiPhotosWithComment = createCommunityPost(
    [],
    {
      content: 'Paneles increíbles de #Berserk',
      imageUrls: [
        'https://firebasestorage.googleapis.com/photo1.jpg',
        'https://firebasestorage.googleapis.com/photo2.jpg',
        'https://firebasestorage.googleapis.com/photo3.jpg',
        'https://firebasestorage.googleapis.com/photo4.jpg',
        'https://firebasestorage.googleapis.com/photo5.jpg',
        'https://firebasestorage.googleapis.com/photo6.jpg',
      ],
    },
    sampleProfile
  );
  assert.equal(multiPhotosWithComment.error, null);
  assert.equal(multiPhotosWithComment.created?.imageUrls.length, 5);
  assert.equal(
    multiPhotosWithComment.created?.imageUrls[0],
    'https://firebasestorage.googleapis.com/photo1.jpg'
  );
  assert.equal(
    multiPhotosWithComment.created?.imageUrls[4],
    'https://firebasestorage.googleapis.com/photo5.jpg'
  );
  assert.deepEqual(multiPhotosWithComment.created?.hashtags, ['#Berserk']);
});

test('addPostComment initializes likes and toggleCommentLike updates comment likes immutably', () => {
  const withComment = addPostComment(
    samplePosts,
    'p1',
    'Excelente punto sobre Gear 5',
    sampleProfile
  );
  assert.equal(withComment.error, null);
  const added = withComment.posts[0].comments[0];
  assert.equal(added.likes, 0);
  assert.equal(added.likedByMe, false);

  const liked = toggleCommentLike(withComment.posts, 'p1', added.id);
  assert.equal(liked[0].comments[0].likedByMe, true);
  assert.equal(liked[0].comments[0].likes, 1);

  const unliked = toggleCommentLike(liked, 'p1', added.id);
  assert.equal(unliked[0].comments[0].likedByMe, false);
  assert.equal(unliked[0].comments[0].likes, 0);
});

test('onboarding requires accepting terms and records current legal version', () => {
  const rejected = validateOnboardingProfile(
    {
      name: 'Sakura Fan',
      handle: 'sakurafan',
      acceptedTerms: false,
    },
    { uid: 'u-terms-1', email: 'sakura@gmail.com' }
  );
  assert.equal(rejected.profile, null);
  assert.ok(rejected.error);

  const accepted = validateOnboardingProfile(
    {
      name: 'Sakura Fan',
      handle: 'sakurafan',
      acceptedTerms: true,
    },
    { uid: 'u-terms-1', email: 'sakura@gmail.com' }
  );
  assert.equal(accepted.error, null);
  assert.equal(accepted.profile?.termsAcceptedVersion, LEGAL_DOC_VERSION);
  assert.equal(hasAcceptedCurrentTerms(accepted.profile, false), true);
  assert.equal(hasAcceptedCurrentTerms(sampleProfile, false), false);
  assert.equal(hasAcceptedCurrentTerms(sampleProfile, true), true);
});

test('deletePostComment and getPostDeletionPreview handle deletion state cleanly', () => {
  const withComment = addPostComment(
    samplePosts,
    'p1',
    'Comentario temporal para borrar',
    sampleProfile
  );
  const commentId = withComment.posts[0].comments[0].id;
  const afterCommentDelete = deletePostComment(withComment.posts, 'p1', commentId);
  assert.equal(afterCommentDelete[0].comments.length, 0);

  const afterPostDelete = deleteCommunityPost(afterCommentDelete, 'p1');
  assert.equal(afterPostDelete.some((p) => p.id === 'p1'), false);

  const shortPreview = getPostDeletionPreview({
    content: 'Gran capítulo semanal de #OnePiece',
    imageUrls: [],
  });
  assert.equal(shortPreview, 'Gran capítulo semanal de #OnePiece');

  const longText = 'A'.repeat(140);
  const truncatedPreview = getPostDeletionPreview({
    content: longText,
    imageUrls: [],
  });
  assert.equal(truncatedPreview.length, 110);
  assert.ok(truncatedPreview.endsWith('...'));

  const photoOnlyPreview = getPostDeletionPreview({
    content: '   ',
    imageUrls: ['https://example.com/pic.jpg'],
  });
  assert.equal(photoOnlyPreview, 'Publicación con foto adjunta');
});

test('buildPublicProfileSummary computes stats, pinned post, and badge cleanly without PII', () => {
  const authorPost1: CommunityPost = {
    ...samplePosts[0],
    id: 'pub-a',
    authorId: 'uid-author',
    author: 'Aoi Senpai',
    handle: '@aoisenpai',
    likes: 4,
    reactionsCount: 2,
    reactionCounts: {
      like: 4,
      epic: 2,
      funny: 0,
      surprised: 0,
      sad: 0,
      insightful: 0,
    },
    comments: [
      {
        id: 'c-1',
        author: 'Otro',
        handle: '@otro',
        avatarId: 'kuro',
        text: 'Genial!',
        likes: 0,
        likedByMe: false,
        createdAtLabel: 'Ahora',
      },
    ],
    createdAtMs: 2_000,
  };
  const authorPost2: CommunityPost = {
    ...samplePosts[0],
    id: 'pub-b',
    authorId: 'uid-author',
    author: 'Aoi Senpai',
    handle: '@aoisenpai',
    likes: 1,
    reactionsCount: 0,
    reactionCounts: {
      like: 1,
      epic: 0,
      funny: 0,
      surprised: 0,
      sad: 0,
      insightful: 0,
    },
    comments: [],
    createdAtMs: 5_000,
  };

  const summary = buildPublicProfileSummary({
    uid: 'uid-author',
    handle: '@aoisenpai',
    publicProfileDoc: {
      uid: 'uid-author',
      name: 'Aoi Senpai Oficial',
      handle: '@aoisenpai',
      bio: 'Creadora de reseñas de seinen y fantasy.',
      avatarId: 'sakura',
      favoriteAnime: 'Frieren',
      favoriteGenre: 'Fantasía',
      joinedLabel: 'Miembro desde 2025',
      pinnedPostId: 'pub-a',
    },
    posts: [authorPost1, authorPost2, samplePosts[1]],
    verificationRecord: {
      uid: 'uid-author',
      handle: '@aoisenpai',
      verifiedTier: 'ruby',
      badgeLabel: 'Mangaka verificada',
    },
  });

  assert.equal(summary.name, 'Aoi Senpai Oficial');
  assert.equal(summary.verifiedTier, 'ruby');
  assert.equal(summary.badgeLabel, 'Mangaka verificada');
  assert.equal(summary.postsCount, 2);
  assert.equal(summary.reactionsReceivedCount, 7);
  assert.equal(summary.commentsReceivedCount, 1);
  assert.equal(summary.pinnedPost?.id, 'pub-a');
  assert.equal(summary.recentPosts[0].id, 'pub-b');
  assert.equal('email' in summary, false);
});
