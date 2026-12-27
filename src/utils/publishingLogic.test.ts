import test from 'node:test';
import assert from 'node:assert/strict';
import type { CommunityPost, UserPreferences, UserProfile } from '../types/zanderhub';
import {
  applyPollVote,
  applyPostEditWithHistory,
  buildChainedRepliesMap,
  canUserCommentOnPost,
  checkContentSpamCooldown,
  computeExpandedAnalytics,
  createPollPayload,
  getPollResultsSummary,
  getPostTypeMeta,
  hasInlineSpoilerSyntax,
  isHttpsMediaUrl,
  isPollExpired,
  isScheduledPostDue,
  parseSpoilerSegments,
  resolveRelatedPosts,
  togglePinnedComment,
  validateDraftOrSchedule,
} from './publishingLogic';

const authorProfile: UserProfile = {
  uid: 'uid-author',
  name: 'Ren Sato',
  handle: '@rensato',
  bio: '',
  avatarId: 'zander',
  joinedLabel: '2026',
};

const readerProfile: UserProfile = {
  uid: 'uid-reader',
  name: 'Sakura',
  handle: '@sakura',
  bio: '',
  avatarId: 'sakura',
  joinedLabel: '2026',
};

function makeBasePost(overrides: Partial<CommunityPost> = {}): CommunityPost {
  return {
    id: 'post-1',
    authorId: 'uid-author',
    author: 'Ren Sato',
    handle: '@rensato',
    avatarId: 'zander',
    timeAgo: 'Ahora',
    createdAtMs: 1_700_000_000_000,
    postType: 'discussion',
    content: 'Debate sobre el nuevo arco #OnePiece',
    hashtags: ['#OnePiece'],
    imageUrls: [],
    likes: 3,
    likedByMe: false,
    bookmarkedByMe: false,
    reactionsCount: 2,
    reactedByMe: false,
    reachCount: 20,
    sharesCount: 1,
    bookmarksCount: 2,
    comments: [],
    ...overrides,
  };
}

test('post types resolve labels cleanly and spoiler parser splits inline ||segments||', () => {
  assert.equal(getPostTypeMeta('theory').label, 'Teoría');
  assert.equal(getPostTypeMeta(undefined).label, 'Discusión');

  const text = 'Lo mejor del cap fue ||cuando Luffy activa el Gear 5|| sin duda.';
  assert.equal(hasInlineSpoilerSyntax(text), true);
  const segs = parseSpoilerSegments(text);
  assert.equal(segs.length, 3);
  assert.deepEqual(segs[0], { type: 'text', value: 'Lo mejor del cap fue ' });
  assert.deepEqual(segs[1], { type: 'spoiler', value: 'cuando Luffy activa el Gear 5' });
  assert.deepEqual(segs[2], { type: 'text', value: ' sin duda.' });
});

test('poll creation, voting, changing vote, percentage math, and expiration behave accurately', () => {
  const invalid = createPollPayload({
    question: 'Mejor arco',
    options: ['Marineford', 'marineford'],
    durationHours: 24,
  });
  assert.ok(invalid.error);

  const created = createPollPayload({
    question: '¿Cuál arco prefieres?',
    options: ['Marineford', 'Wano', 'Enies Lobby'],
    durationHours: 24,
    nowMs: 1_000_000,
  });
  assert.equal(created.error, null);
  assert.equal(created.poll?.options.length, 3);
  assert.equal(isPollExpired(created.poll!, 1_000_000 + 3_600_000), false);
  assert.equal(isPollExpired(created.poll!, 1_000_000 + 24 * 3_600_000), true);

  // Vote for option 1
  const v1 = applyPollVote(created.poll!, null, 'opt-1', 1_001_000);
  assert.equal(v1.error, null);
  assert.equal(v1.myVoteOptionId, 'opt-1');
  assert.equal(v1.poll.options[0].votesCount, 1);

  // Switch vote to option 2 cleanly
  const v2 = applyPollVote(v1.poll, v1.myVoteOptionId, 'opt-2', 1_002_000);
  assert.equal(v2.myVoteOptionId, 'opt-2');
  assert.equal(v2.poll.options[0].votesCount, 0);
  assert.equal(v2.poll.options[1].votesCount, 1);

  const summary = getPollResultsSummary(v2.poll);
  assert.equal(summary.totalVotes, 1);
  assert.equal(summary.options[1].percent, 100);
});

test('edit post records revision history up to max limit and updates hashtags', () => {
  const base = makeBasePost();
  const edited = applyPostEditWithHistory(
    base,
    {
      content: 'Teoría actualizada sobre #Egghead y #Vegapunk',
      postType: 'theory',
      commentPolicy: 'followers',
      relatedPostIds: ['post-2', 'post-1'],
    },
    1_700_000_100_000
  );
  assert.equal(edited.error, null);
  assert.equal(edited.updated.postType, 'theory');
  assert.equal(edited.updated.editedAtMs, 1_700_000_100_000);
  assert.equal(edited.updated.editHistory?.length, 1);
  assert.equal(edited.updated.editHistory?.[0].content, base.content);
  assert.deepEqual(edited.updated.hashtags, ['#Egghead', '#Vegapunk']);
  assert.deepEqual(edited.updated.relatedPostIds, ['post-2']);
});

test('pinned comments, multi-level reply chaining, and comment policy enforcement work accurately', () => {
  const post = makeBasePost({
    commentPolicy: 'followers',
    content: 'Opinen aquí @mencionado',
    comments: [
      {
        id: 'c1',
        authorId: 'uid-reader',
        author: 'Sakura',
        handle: '@sakura',
        avatarId: 'sakura',
        text: 'Primer comentario',
        likes: 1,
        likedByMe: false,
        createdAtMs: 100,
        createdAtLabel: 'Ahora',
      },
      {
        id: 'c2',
        authorId: 'uid-author',
        author: 'Ren Sato',
        handle: '@rensato',
        avatarId: 'zander',
        text: 'Respuesta al primero',
        parentCommentId: 'c1',
        likes: 0,
        likedByMe: false,
        createdAtMs: 200,
        createdAtLabel: 'Ahora',
      },
      {
        id: 'c3',
        authorId: 'uid-reader',
        author: 'Sakura',
        handle: '@sakura',
        avatarId: 'sakura',
        text: 'Réplica encadenada a c2',
        parentCommentId: 'c2',
        likes: 0,
        likedByMe: false,
        createdAtMs: 300,
        createdAtLabel: 'Ahora',
      },
    ],
  });

  assert.equal(togglePinnedComment(post, 'c1'), 'c1');
  assert.equal(togglePinnedComment({ ...post, pinnedCommentId: 'c1' }, 'c1'), undefined);

  const chained = buildChainedRepliesMap(post.comments);
  assert.equal(chained.topLevel.length, 1);
  assert.equal(chained.repliesByRoot.get('c1')?.length, 2);
  assert.equal(chained.repliesByRoot.get('c1')?.[0].depth, 1);
  assert.equal(chained.repliesByRoot.get('c1')?.[1].depth, 2);

  const emptyPrefs: UserPreferences = {
    interests: [],
    followedHandles: [],
    mutedHandles: [],
    hiddenPostIds: [],
    tagAffinities: {},
  };
  assert.equal(canUserCommentOnPost(post, readerProfile, emptyPrefs).allowed, false);
  assert.equal(
    canUserCommentOnPost(post, readerProfile, {
      ...emptyPrefs,
      followedHandles: ['@rensato'],
    }).allowed,
    true
  );
  assert.equal(canUserCommentOnPost(post, authorProfile, emptyPrefs).allowed, true);
  assert.equal(
    canUserCommentOnPost({ ...post, commentPolicy: 'disabled' }, readerProfile, emptyPrefs)
      .allowed,
    false
  );
});

test('draft scheduling, related post resolution, and expanded analytics compute cleanly', () => {
  const now = 1_700_000_000_000;
  const badSched = validateDraftOrSchedule(
    {
      status: 'scheduled',
      content: 'Hola comunidad #Anime',
      postType: 'news',
      imageUrls: [],
      imageAlts: [],
      commentPolicy: 'everyone',
      scheduledForMs: now + 5000,
    },
    now
  );
  assert.equal(badSched.valid, false);

  const goodSched = validateDraftOrSchedule(
    {
      status: 'scheduled',
      content: 'Estreno confirmado #Anime',
      postType: 'news',
      imageUrls: [],
      imageAlts: [],
      commentPolicy: 'everyone',
      scheduledForMs: now + 120_000,
    },
    now
  );
  assert.equal(goodSched.valid, true);
  assert.equal(isScheduledPostDue({ status: 'scheduled', scheduledForMs: now + 120_000 }, now), false);
  assert.equal(
    isScheduledPostDue({ status: 'scheduled', scheduledForMs: now + 120_000 }, now + 120_000),
    true
  );

  const p1 = makeBasePost({ id: 'p1', relatedPostIds: ['p2', 'missing', 'p1'] });
  const p2 = makeBasePost({ id: 'p2', content: 'Segundo post relacionado' });
  const resolved = resolveRelatedPosts(p1, [p1, p2]);
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].id, 'p2');

  const analytics = computeExpandedAnalytics(p1, now + 60_000);
  assert.equal(analytics.totalInteractions, 8);
  assert.equal(analytics.engagementRatePercent, 40);
});

test('HTTPS media validator and anti-spam cooldowns enforce expected limits', () => {
  assert.equal(isHttpsMediaUrl('https://firebasestorage.googleapis.com/v0/b/app/o/img.jpg'), true);
  assert.equal(isHttpsMediaUrl('data:image/jpeg;base64,/9j/4AAQ'), false);
  assert.equal(isHttpsMediaUrl('http://insecure.example/a.jpg'), false);
  assert.equal(isHttpsMediaUrl('https://x'), false);

  const now = 1_700_000_050_000;
  const postBlocked = checkContentSpamCooldown([now - 5_000], now, 'post');
  assert.equal(postBlocked.allowed, false);
  assert.equal(postBlocked.waitSeconds, 10);
  assert.ok(postBlocked.reason?.includes('10s'));

  const postAllowed = checkContentSpamCooldown([now - 16_000], now, 'post');
  assert.equal(postAllowed.allowed, true);
  assert.equal(postAllowed.waitSeconds, 0);

  const commentBlocked = checkContentSpamCooldown([now - 2_000], now, 'comment');
  assert.equal(commentBlocked.allowed, false);
  assert.equal(commentBlocked.waitSeconds, 3);

  const commentAllowed = checkContentSpamCooldown([now - 5_500], now, 'comment');
  assert.equal(commentAllowed.allowed, true);
});

