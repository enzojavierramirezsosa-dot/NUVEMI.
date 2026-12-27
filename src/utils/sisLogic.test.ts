import test from 'node:test';
import assert from 'node:assert/strict';
import type { CommunityPost, UserPreferences, UserProfile } from '../types/zanderhub';
import {
  applyCommentReaction,
  applyPostReaction,
  buildPostShareUrl,
  buildThreadedComments,
  computePostEngagementMetrics,
  createMultimediaCommentDraft,
  createSavedCollection,
  DEFAULT_SAVED_COLLECTIONS,
  editPostCommentContent,
  extractMentions,
  filterActivityNotifications,
  filterSavedPostsInCollection,
  formatActivityMessage,
  getReactionBreakdown,
  getTotalReactionsCount,
  rankFeaturedPosts,
  togglePostInCollection,
  transitionReaction,
} from './sisLogic';

const BASE_PROFILE: UserProfile = {
  uid: 'uid-1',
  name: 'Ren Sato',
  handle: '@rensato',
  bio: 'Lector de manga',
  avatarId: 'zander',
  joinedLabel: '2026',
  onboardingCompleted: true,
};

function makePost(overrides: Partial<CommunityPost> = {}): CommunityPost {
  return {
    id: 'post-1',
    authorId: 'uid-author',
    author: 'Sakura',
    handle: '@sakura',
    avatarId: 'sakura',
    timeAgo: 'Hace 1 h',
    createdAtMs: 1_700_000_000_000,
    content: 'Capítulo increíble de #OnePiece',
    hashtags: ['#OnePiece'],
    imageUrls: [],
    likes: 0,
    likedByMe: false,
    bookmarkedByMe: false,
    reactionsCount: 0,
    reactedByMe: false,
    comments: [],
    ...overrides,
  };
}

test('Reaction Engine switches primary reaction directly without removing first and toggles off on repeat click', () => {
  let posts = [makePost()];

  // 1. Add default ❤️ like
  posts = applyPostReaction(posts, 'post-1', 'like');
  assert.equal(posts[0].myReaction, 'like');
  assert.equal(posts[0].likedByMe, true);
  assert.equal(posts[0].likes, 1);

  // 2. Switch directly from ❤️ to 🔥 Épico
  posts = applyPostReaction(posts, 'post-1', 'epic');
  assert.equal(posts[0].myReaction, 'epic');
  assert.equal(posts[0].likedByMe, false);
  assert.equal(posts[0].likes, 0);
  assert.equal(posts[0].reactionCounts?.epic, 1);
  assert.equal(posts[0].reactionCounts?.like, 0);
  assert.equal(getTotalReactionsCount(posts[0].reactionCounts!), 1);

  // 3. Click 🔥 again to remove reaction
  posts = applyPostReaction(posts, 'post-1', 'epic');
  assert.equal(posts[0].myReaction, null);
  assert.equal(getTotalReactionsCount(posts[0].reactionCounts!), 0);
});

test('Reaction breakdown orders reactions by count descending', () => {
  const { nextCounts } = transitionReaction(
    { like: 5, epic: 8, funny: 2, surprised: 0, sad: 1, insightful: 0 },
    null,
    'epic'
  );
  const breakdown = getReactionBreakdown(nextCounts);
  assert.equal(breakdown[0].type, 'epic');
  assert.equal(breakdown[0].count, 9);
  assert.equal(breakdown[1].type, 'like');
  assert.equal(breakdown.length, 4);
});

test('Comment System supports multimedia comments, replies, editing, mentions, reactions, and sorting', () => {
  const draft1 = createMultimediaCommentDraft(
    {
      id: 'c1',
      text: 'Panel brutal @sakura',
      imageUrls: ['https://example.com/panel.jpg'],
      nowMs: 1000,
    },
    BASE_PROFILE
  );
  assert.ok(draft1.comment);
  assert.deepEqual(draft1.comment.mentions, ['@sakura']);
  assert.equal(draft1.comment.imageUrls?.length, 1);

  const authorProfile: UserProfile = {
    uid: 'uid-author',
    name: 'Sakura',
    handle: '@sakura',
    bio: '',
    avatarId: 'sakura',
    joinedLabel: '2026',
  };

  const replyDraft = createMultimediaCommentDraft(
    {
      id: 'c2',
      text: 'Totalmente de acuerdo!',
      parentCommentId: 'c1',
      replyToHandle: '@rensato',
      imageUrls: ['https://example.com/reply.jpg'],
      nowMs: 2000,
    },
    authorProfile
  );
  assert.ok(replyDraft.comment);
  assert.equal(replyDraft.comment.parentCommentId, 'c1');
  assert.ok(replyDraft.comment.text.startsWith('@rensato'));

  const c3 = createMultimediaCommentDraft(
    { id: 'c3', text: 'Comentario muy reciente sin likes', nowMs: 5000 },
    BASE_PROFILE
  ).comment!;

  let posts = [
    makePost({
      comments: [draft1.comment!, replyDraft.comment!, c3],
    }),
  ];

  // React to c1
  posts = applyCommentReaction(posts, 'post-1', 'c1', 'epic');
  assert.equal(posts[0].comments[0].myReaction, 'epic');
  assert.equal(posts[0].comments[0].likes, 1);

  // Edit c3
  const edited = editPostCommentContent(
    posts,
    'post-1',
    'c3',
    'Comentario editado con @zander',
    ['https://example.com/img1.jpg'],
    6000
  );
  assert.equal(edited.error, undefined);
  assert.equal(edited.posts[0].comments[2].editedAtMs, 6000);
  assert.deepEqual(edited.posts[0].comments[2].mentions, ['@zander']);

  // Sort by recent -> c3 first; Sort by popular -> c1 first
  const recentThreads = buildThreadedComments(
    edited.posts[0].comments,
    'recent',
    'uid-author',
    '@sakura'
  );
  assert.equal(recentThreads[0].comment.id, 'c3');

  const popularThreads = buildThreadedComments(
    edited.posts[0].comments,
    'popular',
    'uid-author',
    '@sakura'
  );
  assert.equal(popularThreads[0].comment.id, 'c1');
  assert.equal(popularThreads[0].replies.length, 1);
  assert.equal(popularThreads[0].replies[0].id, 'c2');
});

test('Comment validation rejects > 3 images and empty comment without image', () => {
  const tooMany = createMultimediaCommentDraft(
    {
      id: 'c-bad',
      text: 'Hola',
      imageUrls: ['1', '2', '3', '4'],
    },
    BASE_PROFILE
  );
  assert.ok(tooMany.error);

  const empty = createMultimediaCommentDraft(
    { id: 'c-empty', text: '   ', imageUrls: [] },
    BASE_PROFILE
  );
  assert.ok(empty.error);

  assert.deepEqual(extractMentions('Hola @Kenji y @kenji y @ZanderHub!'), [
    '@Kenji',
    '@ZanderHub',
  ]);
});

test('Save Manager creates custom collections and toggles post memberships', () => {
  let prefs: UserPreferences = {
    interests: ['#Manga'],
    followedHandles: [],
    mutedHandles: [],
    hiddenPostIds: [],
    tagAffinities: {},
    savedCollections: DEFAULT_SAVED_COLLECTIONS,
    savedPostCollections: {},
  };

  const createdRes = createSavedCollection(prefs, 'Teorías de One Piece', 100);
  assert.equal(createdRes.error, undefined);
  assert.ok(createdRes.created);
  prefs = createdRes.preferences;

  const toggle1 = togglePostInCollection(prefs, 'post-1', createdRes.created!.id);
  assert.deepEqual(toggle1.assignedCollectionIds, [createdRes.created!.id]);

  const toggle2 = togglePostInCollection(toggle1.preferences, 'post-1', 'col-recs');
  assert.equal(toggle2.assignedCollectionIds.length, 2);

  const toggleOff = togglePostInCollection(
    toggle2.preferences,
    'post-1',
    createdRes.created!.id
  );
  assert.deepEqual(toggleOff.assignedCollectionIds, ['col-recs']);
});

test('Engagement Analytics & Destacadas ranking rewards conversation, shares, and saves over raw likes alone', () => {
  const now = 1_700_050_000_000;
  const rawLikesPost = makePost({
    id: 'raw-likes',
    createdAtMs: now - 3600_000,
    likes: 8,
    reactionCounts: { like: 8, epic: 0, funny: 0, surprised: 0, sad: 0, insightful: 0 },
  });
  const richDiscussionPost = makePost({
    id: 'rich-discussion',
    createdAtMs: now - 3600_000,
    likes: 3,
    reactionCounts: { like: 3, epic: 3, funny: 0, surprised: 0, sad: 0, insightful: 2 },
    sharesCount: 3,
    bookmarksCount: 4,
    comments: [
      createMultimediaCommentDraft({ id: 'c1', text: 'Análisis' }, BASE_PROFILE).comment!,
      createMultimediaCommentDraft(
        { id: 'c2', text: 'Respuesta', parentCommentId: 'c1' },
        BASE_PROFILE
      ).comment!,
      createMultimediaCommentDraft({ id: 'c3', text: 'Gran aporte' }, BASE_PROFILE).comment!,
    ],
  });

  const prefs: UserPreferences = {
    interests: [],
    followedHandles: [],
    mutedHandles: [],
    hiddenPostIds: [],
    tagAffinities: {},
  };

  const ranked = rankFeaturedPosts([rawLikesPost, richDiscussionPost], prefs, '', null, now);
  assert.equal(ranked[0].post.id, 'rich-discussion');
  const metrics = computePostEngagementMetrics(richDiscussionPost, now);
  assert.equal(metrics.isHighlighted, true);
  assert.equal(metrics.totalReactions, 8);
  assert.equal(metrics.sharesCount, 3);
  assert.equal(metrics.bookmarksCount, 4);
  assert.ok(buildPostShareUrl('post-1', 'https://zanderhub.app').includes('?post=post-1'));
});

test('Activity Feed formats and filters activity types properly', () => {
  const msg = formatActivityMessage({
    type: 'reaction',
    reactionType: 'epic',
    previewText: 'Nuevo tomo publicado hoy',
  });
  assert.ok(msg.includes('🔥'));
  assert.ok(msg.includes('Épico'));

  const list = [
    {
      id: '1',
      type: 'reaction' as const,
      actor: 'Ana',
      avatarId: 'sakura' as const,
      message: msg,
      timeAgo: 'Ahora',
      read: false,
    },
    {
      id: '2',
      type: 'mention' as const,
      actor: 'Luis',
      avatarId: 'kuro' as const,
      message: 'te mencionó',
      timeAgo: 'Ahora',
      read: false,
    },
    {
      id: '3',
      type: 'share' as const,
      actor: 'Leo',
      avatarId: 'zander' as const,
      message: 'compartió',
      timeAgo: 'Ahora',
      read: true,
    },
  ];
  assert.equal(filterActivityNotifications(list, 'reactions').length, 1);
  assert.equal(filterActivityNotifications(list, 'comments').length, 1);
  assert.equal(filterActivityNotifications(list, 'shares').length, 1);
});

test('filterSavedPostsInCollection filters by collection ID and search query', () => {
  const p1 = makePost({
    id: 'saved-1',
    author: 'Kenji Mori',
    handle: '@kenji',
    content: 'Reseña completa de Vagabond tomo 10',
    hashtags: ['#Vagabond', '#Seinen'],
    bookmarkedByMe: true,
  });
  const p2 = makePost({
    id: 'saved-2',
    author: 'Sakura Hime',
    handle: '@sakurahime',
    content: 'Noticias de estreno de Dandadan',
    hashtags: ['#Dandadan'],
    bookmarkedByMe: true,
  });
  const p3 = makePost({
    id: 'not-saved',
    author: 'Kenji Mori',
    handle: '@kenji',
    content: 'Vagabond borrador',
    hashtags: ['#Vagabond'],
    bookmarkedByMe: false,
  });
  const prefs: UserPreferences = {
    interests: [],
    followedHandles: [],
    mutedHandles: [],
    hiddenPostIds: [],
    tagAffinities: {},
    savedCollections: DEFAULT_SAVED_COLLECTIONS,
    savedPostCollections: {
      'saved-1': ['col-recs'],
      'saved-2': ['col-news'],
    },
  };

  const allSaved = filterSavedPostsInCollection([p1, p2, p3], prefs, 'all', '');
  assert.deepEqual(
    allSaved.map((p) => p.id),
    ['saved-1', 'saved-2']
  );

  const byTagSearch = filterSavedPostsInCollection(
    [p1, p2, p3],
    prefs,
    'all',
    '#seinen'
  );
  assert.deepEqual(
    byTagSearch.map((p) => p.id),
    ['saved-1']
  );

  const byCollectionAndAuthor = filterSavedPostsInCollection(
    [p1, p2, p3],
    prefs,
    'col-news',
    '@sakurahime'
  );
  assert.deepEqual(
    byCollectionAndAuthor.map((p) => p.id),
    ['saved-2']
  );
});
