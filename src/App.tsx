import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { LogOut, Scale, ShieldAlert } from 'lucide-react';
import { auth } from './firebase';
import type {
  AppTab,
  CommentPolicy,
  CommunityPost,
  DisciplinarySanction,
  FeedMode,
  LibraryFilter,
  MangaSeries,
  ModerationAppeal,
  ModerationReport,
  NotificationItem,
  PostComment,
  PostDraftDoc,
  PostSpoilerConfig,
  PostType,
  ReactionType,
  ReaderSettings,
  ReportCategory,
  ReportStatus,
  UserPreferences,
  UserProfile,
  VerificationRecord,
} from './types/zanderhub';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_READER_SETTINGS,
} from './data/seedData';
import {
  adjustAffinityForTags,
  clampPage,
  createCommunityPost,
  createMangaSeriesEntry,
  deleteCommunityPost,
  deletePostComment,
  evaluateVerificationEligibility,
  filterLibrarySeries,
  getFeedItemsForUser,
  getTrendingHashtags,
  hasAcceptedCurrentTerms,
  hidePostForUser,
  isCreatorAccount,
  LEGAL_DOC_VERSION,
  muteHandle,
  RESERVED_OWNER_EMAIL,
  syncPostsWithProfile,
  toggleFollowHandle,
  toggleInterestTag,
  updateMangaPageNote,
  VERIFICATION_MIN_POSTS,
} from './utils/zanderLogic';
import {
  applyCommentReaction,
  applyPostReaction,
  createMultimediaCommentDraft,
  createQuotePostPayload,
  createSavedCollection,
  editPostCommentContent,
  extractMentions,
  getCollectionsForPost,
  getEffectiveSavedCollections,
  getEnhancedFeedItems,
  getTotalReactionsCount,
  normalizeReactionCounts,
  removePostFromAllCollections,
  togglePostInCollection,
  transitionReaction,
} from './utils/sisLogic';
import {
  createAppealDraft,
  createModerationReportDraft,
  getActiveUserEnforcement,
  getMeasureMeta,
} from './utils/moderationLogic';
import {
  acceptLegalTermsRemote,
  addCommentInFirestore,
  claimDiamondVerificationRemote,
  completeUserOnboarding,
  createLibraryItemInFirestore,
  createPostInFirestore,
  deleteCommentInFirestore,
  deleteLibraryItemInFirestore,
  deletePostInFirestore,
  fetchCommentsForPost,
  fetchOlderPublicPostsPage,
  fetchUserLibrary,
  fetchUserPreferences,
  fetchUserProfile,
  fetchVerificationRecordsByUids,
  saveUpdatedProfileRemote,
  saveUserPreferencesInFirestore,
  signInWithGoogle,
  signOutFromZanderHub,
  subscribePublicPosts,
  syncCreatorVerificationRemote,
  updateLibraryItemInFirestore,
  uploadLibraryPageToStorage,
  uploadPostImageToStorage,
  type PostCursorDoc,
} from './services/zanderFirestore';
import { urlToCompressedJpegBlob } from './utils/cbzParser';
import {
  fetchUserActivityRemote,
  markActivityReadRemote,
  markAllActivityReadRemote,
  notifyMentionedHandlesRemote,
  recordPostBookmarkDeltaRemote,
  recordPostReachRemote,
  recordPostShareRemote,
  setCommentReactionRemote,
  setPostReactionRemote,
  updateCommentContentInFirestore,
  uploadCommentImageToStorage,
  writeActivityNotificationRemote,
} from './services/sisFirestore';
import {
  applyPollVote,
  applyPostEditWithHistory,
  checkContentSpamCooldown,
  createPollPayload,
  isHttpsMediaUrl,
  isScheduledPostDue,
  normalizeSpoilerConfig,
  togglePinnedComment,
  validateDraftOrSchedule,
} from './utils/publishingLogic';
import {
  fetchMyAppealsRemote,
  fetchMyReportsRemote,
  fetchMySanctionsRemote,
  submitAdditionalReportInfoRemote,
  submitAppealRemote,
  submitModerationReportRemote,
} from './services/moderationFirestore';
import {
  deleteUserDraftRemote,
  editPostInFirestore,
  fetchMyPollVotesRemote,
  fetchUserDraftsRemote,
  saveUserDraftRemote,
  setPinnedCommentRemote,
  setPinnedProfilePostRemote,
  voteOnPostPollRemote,
} from './services/publishingFirestore';
import {
  DesktopNavRail,
  MobileBottomNav,
  RightDiscoveryRail,
  TopAppBar,
  TopSegmentedSwitcher,
} from './components/NavigationChrome';
import { FeedView } from './components/FeedView';
import { LibraryView } from './components/LibraryView';
import { MangaReaderView } from './components/MangaReaderView';
import {
  CreatePostModal,
  type ComposerPhotoDraft,
} from './components/CreatePostModal';
import { AlertsView } from './components/AlertsView';
import { ProfileView } from './components/ProfileView';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  GoogleSignInScreen,
  ProfileOnboardingScreen,
} from './components/AuthAndOnboarding';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { TermsConditionsModal } from './components/TermsConditionsModal';
import { ReportModal, type ReportTargetDraft } from './components/ReportModal';
import { UserReportsModal } from './components/UserReportsModal';
import { SaveCollectionModal } from './components/SaveCollectionModal';
import { PublicProfileModal } from './components/PublicProfileModal';
import type { CommentImageDraft } from './components/CommentSection';

interface LocalInteractions {
  likedIds: string[];
  likedCommentIds?: string[];
  reactedIds: string[];
  bookmarkedIds: string[];
  myPostReactions?: Record<string, ReactionType>;
  myCommentReactions?: Record<string, ReactionType>;
  myPollVotes?: Record<string, string>;
}

interface LegalConsentState {
  version: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  acceptedAtMs?: number;
}

const LEGAL_CONSENT_STORAGE_KEY = 'zanderhub_legal_consent_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

function formatGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return 'Inicio de sesión cancelado. Inténtalo de nuevo cuando quieras.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Tu navegador bloqueó la ventana de Google. Permite ventanas emergentes e intenta otra vez.';
  }
  return 'No pudimos iniciar sesión con Google. Inténtalo nuevamente.';
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('feed');
  const [feedMode, setFeedMode] = useState<FeedMode>('for-you');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [legalConsent, setLegalConsent] = useState<LegalConsentState>(() =>
    readLocalJson<LegalConsentState>(LEGAL_CONSENT_STORAGE_KEY, {
      version: LEGAL_DOC_VERSION,
      termsAccepted: false,
      privacyAccepted: false,
    })
  );
  const [livePosts, setLivePosts] = useState<CommunityPost[]>([]);
  const [olderPosts, setOlderPosts] = useState<CommunityPost[]>([]);
  const [lastPostCursor, setLastPostCursor] = useState<PostCursorDoc | null>(null);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [feedSubKey, setFeedSubKey] = useState(0);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [library, setLibrary] = useState<MangaSeries[]>([]);
  const [alerts, setAlerts] = useState<NotificationItem[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() =>
    readLocalJson('zanderhub_reader_settings_v3', DEFAULT_READER_SETTINGS)
  );

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeHashtag, setActiveHashtag] = useState<string | null>(null);
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('post');
    } catch {
      return null;
    }
  });
  const [profileSavePost, setProfileSavePost] = useState<CommunityPost | null>(null);
  const [publicProfileTarget, setPublicProfileTarget] = useState<{
    uid?: string;
    handle: string;
  } | null>(null);
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('all');
  const [activeReaderMangaId, setActiveReaderMangaId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerInitialTab, setComposerInitialTab] = useState<'compose' | 'drafts'>('compose');
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [drafts, setDrafts] = useState<PostDraftDoc[]>([]);
  const [verificationMap, setVerificationMap] = useState<
    Record<string, VerificationRecord>
  >({});

  // User-only reports & sanctions state (admin panel lives outside at /moderacion.html)
  const [myReports, setMyReports] = useState<ModerationReport[]>([]);
  const [mySanctions, setMySanctions] = useState<DisciplinarySanction[]>([]);
  const [myAppeals, setMyAppeals] = useState<ModerationAppeal[]>([]);
  const [userReportsLoading, setUserReportsLoading] = useState(false);
  const [userReportsOpen, setUserReportsOpen] = useState(false);
  const [userReportsInitialTab, setUserReportsInitialTab] = useState<
    'reports' | 'sanctions'
  >('reports');
  const [reportTargetDraft, setReportTargetDraft] =
    useState<ReportTargetDraft | null>(null);
  const [suspAppealReason, setSuspAppealReason] = useState('');
  const [suspAppealExtra, setSuspAppealExtra] = useState('');
  const [suspAppealSaving, setSuspAppealSaving] = useState(false);
  const [suspAppealError, setSuspAppealError] = useState<string | null>(null);

  const likedIdsRef = useRef<Set<string>>(new Set());
  const likedCommentIdsRef = useRef<Set<string>>(new Set());
  const reactedIdsRef = useRef<Set<string>>(new Set());
  const bookmarkedIdsRef = useRef<Set<string>>(new Set());
  const myPostReactionsRef = useRef<Record<string, ReactionType>>({});
  const myCommentReactionsRef = useRef<Record<string, ReactionType>>({});
  const myPollVotesRef = useRef<Record<string, string>>({});
  const fetchedPollVoteIdsRef = useRef<Set<string>>(new Set());
  const publishingScheduledRef = useRef<Set<string>>(new Set());
  const recordedReachIdsRef = useRef<Set<string>>(new Set());
  const commentsCacheRef = useRef<Record<string, PostComment[]>>({});
  const fetchedVerificationUidsRef = useRef<Set<string>>(new Set());
  const olderPostsLoadedRef = useRef(false);
  const recentPostTimestampsRef = useRef<number[]>([]);
  const recentCommentTimestampsRef = useRef<number[]>([]);
  const localPagesCacheRef = useRef<
    Record<string, { pages?: string[]; coverImageUrl?: string }>
  >({});

  const posts = useMemo(() => {
    if (olderPosts.length === 0) return livePosts;
    const seen = new Set(livePosts.map((p) => p.id));
    return [...livePosts, ...olderPosts.filter((p) => !seen.has(p.id))];
  }, [livePosts, olderPosts]);

  const updateAllPostLists = useCallback(
    (updater: (prev: CommunityPost[]) => CommunityPost[]) => {
      setLivePosts(updater);
      setOlderPosts((prev) => (prev.length === 0 ? prev : updater(prev)));
    },
    []
  );

  const persistLocalInteractions = useCallback((uid: string) => {
    const payload: LocalInteractions = {
      likedIds: Array.from(likedIdsRef.current),
      likedCommentIds: Array.from(likedCommentIdsRef.current),
      reactedIds: Array.from(reactedIdsRef.current),
      bookmarkedIds: Array.from(bookmarkedIdsRef.current),
      myPostReactions: myPostReactionsRef.current,
      myCommentReactions: myCommentReactionsRef.current,
      myPollVotes: myPollVotesRef.current,
    };
    writeLocalJson(`zanderhub_interactions_${uid}`, payload);
  }, []);

  const hydrateRemotePosts = useCallback(
    (remotePosts: CommunityPost[]): CommunityPost[] => {
      return remotePosts.map((post) => {
        const myPostReaction: ReactionType | null =
          myPostReactionsRef.current[post.id] ??
          (likedIdsRef.current.has(post.id)
            ? 'like'
            : reactedIdsRef.current.has(post.id)
            ? 'epic'
            : null);

        return {
          ...post,
          myReaction: myPostReaction,
          likedByMe: myPostReaction === 'like',
          reactedByMe: myPostReaction !== null && myPostReaction !== 'like',
          bookmarkedByMe: bookmarkedIdsRef.current.has(post.id),
          myPollVoteOptionId: post.poll
            ? myPollVotesRef.current[post.id] ?? post.myPollVoteOptionId ?? null
            : undefined,
          comments: (commentsCacheRef.current[post.id] ?? post.comments).map((c) => {
            const cReaction: ReactionType | null =
              myCommentReactionsRef.current[c.id] ??
              (likedCommentIdsRef.current.has(c.id) ? 'like' : null);
            return {
              ...c,
              myReaction: cReaction,
              likedByMe: cReaction !== null,
            };
          }),
        };
      });
    },
    []
  );

  useEffect(() => {
    writeLocalJson('zanderhub_reader_settings_v3', readerSettings);
  }, [readerSettings]);

  const loadUserSafetyData = useCallback(async (uid: string) => {
    setUserReportsLoading(true);
    try {
      const [reportsRes, sanctionsRes, appealsRes] = await Promise.allSettled([
        fetchMyReportsRemote(uid),
        fetchMySanctionsRemote(uid),
        fetchMyAppealsRemote(uid),
      ]);
      if (reportsRes.status === 'fulfilled') setMyReports(reportsRes.value);
      if (sanctionsRes.status === 'fulfilled') setMySanctions(sanctionsRes.value);
      if (appealsRes.status === 'fulfilled') setMyAppeals(appealsRes.value);
    } finally {
      setUserReportsLoading(false);
    }
  }, []);

  // Listen to Firebase Auth state before attaching any Firestore queries
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setLivePosts([]);
        setOlderPosts([]);
        setLastPostCursor(null);
        setHasMorePosts(false);
        setLoadingMorePosts(false);
        setFeedError(null);
        setActionError(null);
        setLibrary([]);
        setAlerts([]);
        setPreferences(DEFAULT_PREFERENCES);
        setMyReports([]);
        setMySanctions([]);
        setMyAppeals([]);
        setDrafts([]);
        setEditingPost(null);
        setUserReportsOpen(false);
        setReportTargetDraft(null);
        likedIdsRef.current = new Set();
        likedCommentIdsRef.current = new Set();
        reactedIdsRef.current = new Set();
        bookmarkedIdsRef.current = new Set();
        myPostReactionsRef.current = {};
        myCommentReactionsRef.current = {};
        myPollVotesRef.current = {};
        fetchedPollVoteIdsRef.current = new Set();
        publishingScheduledRef.current = new Set();
        recordedReachIdsRef.current = new Set();
        commentsCacheRef.current = {};
        olderPostsLoadedRef.current = false;
        recentPostTimestampsRef.current = [];
        recentCommentTimestampsRef.current = [];
        localPagesCacheRef.current = {};
        setProfileSavePost(null);
        setActiveReaderMangaId(null);
        setProfileLoading(false);
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      try {
        const storedInteractions = readLocalJson<LocalInteractions>(
          `zanderhub_interactions_${user.uid}`,
          { likedIds: [], likedCommentIds: [], reactedIds: [], bookmarkedIds: [] }
        );
        likedIdsRef.current = new Set(storedInteractions.likedIds);
        likedCommentIdsRef.current = new Set(storedInteractions.likedCommentIds ?? []);
        reactedIdsRef.current = new Set(storedInteractions.reactedIds);
        bookmarkedIdsRef.current = new Set(storedInteractions.bookmarkedIds);
        myPollVotesRef.current = { ...(storedInteractions.myPollVotes ?? {}) };

        const nextPostReactions: Record<string, ReactionType> = {
          ...(storedInteractions.myPostReactions ?? {}),
        };
        for (const id of likedIdsRef.current) {
          if (!nextPostReactions[id]) nextPostReactions[id] = 'like';
        }
        for (const id of reactedIdsRef.current) {
          if (!nextPostReactions[id]) nextPostReactions[id] = 'epic';
        }
        myPostReactionsRef.current = nextPostReactions;

        const nextCommentReactions: Record<string, ReactionType> = {
          ...(storedInteractions.myCommentReactions ?? {}),
        };
        for (const cid of likedCommentIdsRef.current) {
          if (!nextCommentReactions[cid]) nextCommentReactions[cid] = 'like';
        }
        myCommentReactionsRef.current = nextCommentReactions;

        const storedPages = readLocalJson<
          Record<string, { pages?: string[]; coverImageUrl?: string }>
        >(`zanderhub_library_media_${user.uid}`, {});
        localPagesCacheRef.current = storedPages;

        const storedAlerts = readLocalJson<NotificationItem[]>(
          `zanderhub_alerts_${user.uid}`,
          []
        );
        setAlerts(storedAlerts);

        const existingProfile = await fetchUserProfile(user.uid);
        if (existingProfile && existingProfile.onboardingCompleted) {
          if (
            (user.email ?? '').trim().toLowerCase() === RESERVED_OWNER_EMAIL
          ) {
            void syncCreatorVerificationRemote(user.uid, existingProfile.handle);
          }
          setProfile(existingProfile);
          const [remotePrefs, remoteLibrary, remoteActivity, remoteDrafts] = await Promise.all([
            fetchUserPreferences(user.uid),
            fetchUserLibrary(user.uid),
            fetchUserActivityRemote(user.uid).catch(() => null),
            fetchUserDraftsRemote(user.uid).catch(() => [] as PostDraftDoc[]),
          ]);
          setDrafts(remoteDrafts);
          const effectivePrefs = remotePrefs ?? DEFAULT_PREFERENCES;
          if (effectivePrefs.savedPostCollections) {
            for (const [savedPostId, colIds] of Object.entries(
              effectivePrefs.savedPostCollections
            )) {
              if (colIds.length > 0) {
                bookmarkedIdsRef.current.add(savedPostId);
              }
            }
          }
          setPreferences(effectivePrefs);
          setLibrary(
            remoteLibrary.map((item) => {
              const cached = localPagesCacheRef.current[item.id];
              return cached
                ? {
                    ...item,
                    pages: cached.pages,
                    coverImageUrl: cached.coverImageUrl,
                  }
                : item;
            })
          );
          if (remoteActivity) {
            setAlerts(remoteActivity);
            writeLocalJson(`zanderhub_alerts_${user.uid}`, remoteActivity);
          }
          void loadUserSafetyData(user.uid);
        } else {
          setProfile(null);
        }
      } catch {
        setProfile(null);
      } finally {
        setProfileLoading(false);
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [loadUserSafetyData]);

  // Subscribe to public posts (first page) only when signed in and onboarded
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || !profile?.onboardingCompleted) {
      return;
    }

    setFeedError(null);
    const unsubscribe = subscribePublicPosts(
      (remotePosts, lastDoc, hasMore) => {
        setFeedError(null);
        setLivePosts(hydrateRemotePosts(remotePosts));
        if (!olderPostsLoadedRef.current) {
          setLastPostCursor(lastDoc);
          setHasMorePosts(hasMore);
        }
      },
      () => {
        setFeedError(
          'No pudimos sincronizar las publicaciones en este momento. Verifica tu conexión.'
        );
      }
    );

    return () => {
      unsubscribe();
    };
  }, [
    authReady,
    firebaseUser?.uid,
    profile?.onboardingCompleted,
    hydrateRemotePosts,
    feedSubKey,
  ]);

  const handleLoadMorePosts = async () => {
    if (!lastPostCursor || loadingMorePosts) return;
    setLoadingMorePosts(true);
    setActionError(null);
    try {
      const page = await fetchOlderPublicPostsPage(lastPostCursor);
      olderPostsLoadedRef.current = true;
      const hydrated = hydrateRemotePosts(page.posts);
      setOlderPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        return [...prev, ...hydrated.filter((p) => !existingIds.has(p.id))];
      });
      setLastPostCursor(page.lastDoc);
      setHasMorePosts(page.hasMore);
    } catch {
      setActionError(
        'No pudimos cargar más publicaciones anteriores. Inténtalo de nuevo.'
      );
    } finally {
      setLoadingMorePosts(false);
    }
  };

  // Fetch public verification badges once per authorId seen in posts/comments
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || posts.length === 0) return;
    const missingUids: string[] = [];
    for (const post of posts) {
      if (post.authorId && !fetchedVerificationUidsRef.current.has(post.authorId)) {
        fetchedVerificationUidsRef.current.add(post.authorId);
        missingUids.push(post.authorId);
      }
      for (const c of post.comments) {
        if (c.authorId && !fetchedVerificationUidsRef.current.has(c.authorId)) {
          fetchedVerificationUidsRef.current.add(c.authorId);
          missingUids.push(c.authorId);
        }
      }
    }
    if (missingUids.length === 0) return;
    void fetchVerificationRecordsByUids(missingUids).then((records) => {
      if (Object.keys(records).length === 0) return;
      setVerificationMap((prev) => ({ ...prev, ...records }));
    });
  }, [authReady, firebaseUser?.uid, posts]);

  // Fetch user's poll votes once per post containing a poll
  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || posts.length === 0) return;
    const missingPollPostIds = posts
      .filter(
        (p) => Boolean(p.poll) && !fetchedPollVoteIdsRef.current.has(p.id)
      )
      .map((p) => p.id);
    if (missingPollPostIds.length === 0) return;

    for (const id of missingPollPostIds) {
      fetchedPollVoteIdsRef.current.add(id);
    }
    void fetchMyPollVotesRemote(firebaseUser.uid, missingPollPostIds).then(
      (votesMap) => {
        const entries = Object.entries(votesMap);
        if (entries.length === 0) return;
        let changed = false;
        for (const [postId, optionId] of entries) {
          if (myPollVotesRef.current[postId] !== optionId) {
            myPollVotesRef.current[postId] = optionId;
            changed = true;
          }
        }
        if (changed) {
          persistLocalInteractions(firebaseUser.uid);
          updateAllPostLists((prev) =>
            prev.map((p) =>
              votesMap[p.id]
                ? { ...p, myPollVoteOptionId: votesMap[p.id] }
                : p
            )
          );
        }
      }
    );
  }, [authReady, firebaseUser?.uid, posts, persistLocalInteractions]);

  // Refresh real SIS activity notifications when opening the Alerts tab
  useEffect(() => {
    if (
      activeTab !== 'alerts' ||
      !authReady ||
      !firebaseUser?.uid ||
      !profile?.onboardingCompleted
    ) {
      return;
    }
    void fetchUserActivityRemote(firebaseUser.uid)
      .then((items) => {
        setAlerts(items);
        writeLocalJson(`zanderhub_alerts_${firebaseUser.uid}`, items);
      })
      .catch(() => {
        // Keep cached alerts on transient error
      });
  }, [activeTab, authReady, firebaseUser?.uid, profile?.onboardingCompleted]);

  // Deduplicated reach tracking per viewed post in feed
  useEffect(() => {
    if (
      activeTab !== 'feed' ||
      !authReady ||
      !firebaseUser?.uid ||
      !profile?.onboardingCompleted ||
      posts.length === 0
    ) {
      return;
    }
    const newlyViewed = posts
      .filter(
        (post) =>
          post.authorId &&
          post.authorId !== firebaseUser.uid &&
          !recordedReachIdsRef.current.has(post.id)
      )
      .slice(0, 8);
    if (newlyViewed.length === 0) return;
    for (const post of newlyViewed) {
      recordedReachIdsRef.current.add(post.id);
      void recordPostReachRemote(post.id);
    }
  }, [activeTab, authReady, firebaseUser?.uid, profile?.onboardingCompleted, posts]);

  const updatePreferencesWithSync = useCallback(
    (updater: (prev: UserPreferences) => UserPreferences) => {
      setPreferences((prev) => {
        const next = updater(prev);
        if (firebaseUser?.uid && profile?.onboardingCompleted) {
          void saveUserPreferencesInFirestore(firebaseUser.uid, next);
        }
        return next;
      });
    },
    [firebaseUser?.uid, profile?.onboardingCompleted]
  );

  const persistLegalConsent = useCallback(
    (next: LegalConsentState) => {
      setLegalConsent(next);
      writeLocalJson(LEGAL_CONSENT_STORAGE_KEY, next);
    },
    []
  );

  const syncTermsToProfileRemote = useCallback(
    (acceptedAtMs: number) => {
      if (!firebaseUser?.uid || !profile?.onboardingCompleted) return;
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              termsAcceptedVersion: LEGAL_DOC_VERSION,
              termsAcceptedAtMs: acceptedAtMs,
            }
          : prev
      );
      void acceptLegalTermsRemote(
        firebaseUser.uid,
        LEGAL_DOC_VERSION,
        acceptedAtMs
      ).catch(() => {
        // Non-blocking fallback: consent remains stored locally
      });
    },
    [firebaseUser?.uid, profile?.onboardingCompleted]
  );

  const handleToggleAllConsent = useCallback(
    (accepted: boolean) => {
      const nowMs = accepted ? Date.now() : undefined;
      persistLegalConsent({
        version: LEGAL_DOC_VERSION,
        termsAccepted: accepted,
        privacyAccepted: accepted,
        acceptedAtMs: nowMs,
      });
      if (accepted && nowMs) {
        syncTermsToProfileRemote(nowMs);
      }
    },
    [persistLegalConsent, syncTermsToProfileRemote]
  );

  const handleAcceptTermsOnly = useCallback(() => {
    const nowMs = Date.now();
    persistLegalConsent({
      version: LEGAL_DOC_VERSION,
      termsAccepted: true,
      privacyAccepted: legalConsent.privacyAccepted,
      acceptedAtMs: nowMs,
    });
    syncTermsToProfileRemote(nowMs);
  }, [legalConsent.privacyAccepted, persistLegalConsent, syncTermsToProfileRemote]);

  const handleAcceptPrivacyOnly = useCallback(() => {
    const nowMs = Date.now();
    persistLegalConsent({
      version: LEGAL_DOC_VERSION,
      termsAccepted: legalConsent.termsAccepted,
      privacyAccepted: true,
      acceptedAtMs: legalConsent.acceptedAtMs ?? nowMs,
    });
  }, [legalConsent.acceptedAtMs, legalConsent.termsAccepted, persistLegalConsent]);

  const effectiveTermsAccepted = hasAcceptedCurrentTerms(
    profile,
    legalConsent.termsAccepted
  );
  const effectivePrivacyAccepted = hasAcceptedCurrentTerms(
    profile,
    legalConsent.privacyAccepted
  );

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatGoogleAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError(null);
    await signOutFromZanderHub();
  };

  const handleCompleteOnboarding = async (draftProfile: UserProfile) => {
    if (!firebaseUser) return;
    const saved = await completeUserOnboarding(firebaseUser, draftProfile);
    setProfile(saved);
    setPreferences(DEFAULT_PREFERENCES);
    setLibrary([]);
    setActiveTab('feed');
    void loadUserSafetyData(firebaseUser.uid);
  };

  const feedItems = useMemo(() => {
    const baseFeed = getFeedItemsForUser(
      posts,
      feedMode,
      preferences,
      library,
      profile?.handle ?? '@invitado',
      searchQuery,
      activeHashtag
    );
    return getEnhancedFeedItems(
      posts,
      feedMode,
      preferences,
      library,
      profile?.handle ?? '@invitado',
      searchQuery,
      activeHashtag,
      baseFeed
    );
  }, [
    posts,
    feedMode,
    preferences,
    library,
    profile?.handle,
    searchQuery,
    activeHashtag,
  ]);

  const filteredLibrary = useMemo(
    () => filterLibrarySeries(library, libraryFilter, searchQuery),
    [library, libraryFilter, searchQuery]
  );

  const trending = useMemo(() => getTrendingHashtags(posts, 6), [posts]);
  const unreadAlertsCount = useMemo(
    () => alerts.filter((a) => !a.read).length,
    [alerts]
  );

  const isAdmin = isCreatorAccount(profile?.email ?? firebaseUser?.email);
  const enforcement = useMemo(
    () => getActiveUserEnforcement(mySanctions),
    [mySanctions]
  );
  const isRestricted = !isAdmin && enforcement.isRestricted;
  const isSuspended = !isAdmin && enforcement.isSuspended;

  const mySafetyBadge = useMemo(() => {
    const needsInfoCount = myReports.filter((r) => r.status === 'needs_info').length;
    const activeSanctionsCount =
      enforcement.activeWarnings.length +
      (enforcement.isRestricted ? 1 : 0) +
      (enforcement.isSuspended ? 1 : 0);
    return needsInfoCount + activeSanctionsCount;
  }, [myReports, enforcement]);

  const activeReaderManga = useMemo(
    () => library.find((m) => m.id === activeReaderMangaId) ?? null,
    [library, activeReaderMangaId]
  );

  const handleSelectHashtag = (tag: string) => {
    setActiveTab('feed');
    setHighlightedPostId(null);
    setActiveHashtag((prev) =>
      prev?.toLowerCase() === tag.toLowerCase() ? null : tag
    );
  };

  const handleMentionClick = (handle: string) => {
    setPublicProfileTarget({ handle });
  };

  const handleFilterByAuthor = (handle: string) => {
    setActiveTab('feed');
    setActiveHashtag(null);
    setHighlightedPostId(null);
    setSearchOpen(true);
    setSearchQuery(handle.replace(/^@/, ''));
  };

  const handleSelectPostReaction = (
    postId: string,
    chosenReaction: ReactionType
  ) => {
    const target = posts.find((p) => p.id === postId);
    if (!target || !profile) return;

    const prevReaction: ReactionType | null =
      target.myReaction ??
      myPostReactionsRef.current[postId] ??
      (target.likedByMe ? 'like' : target.reactedByMe ? 'epic' : null);

    const prevCounts = normalizeReactionCounts(
      target.reactionCounts,
      target.likes,
      target.reactionsCount
    );
    const { nextReaction } = transitionReaction(
      prevCounts,
      prevReaction,
      chosenReaction
    );

    const syncLocalReactionState = (reaction: ReactionType | null) => {
      if (reaction) {
        myPostReactionsRef.current[postId] = reaction;
      } else {
        delete myPostReactionsRef.current[postId];
      }
      if (reaction === 'like') {
        likedIdsRef.current.add(postId);
        reactedIdsRef.current.delete(postId);
      } else if (reaction) {
        likedIdsRef.current.delete(postId);
        reactedIdsRef.current.add(postId);
      } else {
        likedIdsRef.current.delete(postId);
        reactedIdsRef.current.delete(postId);
      }
      if (firebaseUser?.uid) {
        persistLocalInteractions(firebaseUser.uid);
      }
    };

    syncLocalReactionState(nextReaction);
    setActionError(null);
    updateAllPostLists((prev) => applyPostReaction(prev, postId, chosenReaction));

    const affinityDelta =
      nextReaction && !prevReaction ? 2 : !nextReaction && prevReaction ? -1 : 0;
    if (affinityDelta !== 0) {
      updatePreferencesWithSync((prev) =>
        adjustAffinityForTags(prev, target.hashtags, affinityDelta)
      );
    }

    void setPostReactionRemote({
      postId,
      actor: profile,
      chosenReaction,
      postAuthorUid: target.authorId,
      postPreview: target.content,
    })
      .then(({ nextCounts: serverCounts, nextReaction: serverReaction }) => {
        syncLocalReactionState(serverReaction);
        const serverReactionsCount = Math.max(
          0,
          getTotalReactionsCount(serverCounts) - serverCounts.like
        );
        updateAllPostLists((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  reactionCounts: serverCounts,
                  likes: serverCounts.like,
                  reactionsCount: serverReactionsCount,
                  myReaction: serverReaction,
                  likedByMe: serverReaction === 'like',
                  reactedByMe:
                    serverReaction !== null && serverReaction !== 'like',
                }
              : p
          )
        );
      })
      .catch(() => {
        syncLocalReactionState(prevReaction);
        const prevReactionsCount = Math.max(
          0,
          getTotalReactionsCount(prevCounts) - prevCounts.like
        );
        updateAllPostLists((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  reactionCounts: prevCounts,
                  likes: prevCounts.like,
                  reactionsCount: prevReactionsCount,
                  myReaction: prevReaction,
                  likedByMe: prevReaction === 'like',
                  reactedByMe:
                    prevReaction !== null && prevReaction !== 'like',
                }
              : p
          )
        );
        setActionError(
          'No pudimos guardar tu reacción. Verifica tu conexión e inténtalo de nuevo.'
        );
      });
  };

  const handleSelectCommentReaction = (
    postId: string,
    commentId: string,
    chosenReaction: ReactionType
  ) => {
    const targetPost = posts.find((p) => p.id === postId);
    const targetComment = targetPost?.comments.find((c) => c.id === commentId);
    if (!targetPost || !targetComment || !profile) return;

    const prevReaction: ReactionType | null =
      targetComment.myReaction ??
      myCommentReactionsRef.current[commentId] ??
      (targetComment.likedByMe ? 'like' : null);

    const prevCounts = normalizeReactionCounts(
      targetComment.reactionCounts,
      targetComment.likes,
      0
    );
    const { nextReaction } = transitionReaction(
      prevCounts,
      prevReaction,
      chosenReaction
    );

    const syncLocalCommentReaction = (reaction: ReactionType | null) => {
      if (reaction) {
        myCommentReactionsRef.current[commentId] = reaction;
        likedCommentIdsRef.current.add(commentId);
      } else {
        delete myCommentReactionsRef.current[commentId];
        likedCommentIdsRef.current.delete(commentId);
      }
      if (firebaseUser?.uid) {
        persistLocalInteractions(firebaseUser.uid);
      }
    };

    syncLocalCommentReaction(nextReaction);
    setActionError(null);

    updateAllPostLists((prev) => {
      const updated = applyCommentReaction(prev, postId, commentId, chosenReaction);
      const updatedPost = updated.find((p) => p.id === postId);
      if (updatedPost) {
        commentsCacheRef.current[postId] = updatedPost.comments;
      }
      return updated;
    });

    void setCommentReactionRemote({
      postId,
      commentId,
      actor: profile,
      chosenReaction,
    })
      .then(({ nextCounts: serverCounts, nextReaction: serverReaction }) => {
        syncLocalCommentReaction(serverReaction);
        const total = getTotalReactionsCount(serverCounts);
        updateAllPostLists((prev) => {
          const updated = prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: p.comments.map((c) =>
                    c.id === commentId
                      ? {
                          ...c,
                          reactionCounts: serverCounts,
                          likes: total,
                          myReaction: serverReaction,
                          likedByMe: serverReaction !== null,
                        }
                      : c
                  ),
                }
              : p
          );
          const updatedPost = updated.find((p) => p.id === postId);
          if (updatedPost) {
            commentsCacheRef.current[postId] = updatedPost.comments;
          }
          return updated;
        });
      })
      .catch(() => {
        syncLocalCommentReaction(prevReaction);
        const prevTotal = getTotalReactionsCount(prevCounts);
        updateAllPostLists((prev) => {
          const updated = prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: p.comments.map((c) =>
                    c.id === commentId
                      ? {
                          ...c,
                          reactionCounts: prevCounts,
                          likes: prevTotal,
                          myReaction: prevReaction,
                          likedByMe: prevReaction !== null,
                        }
                      : c
                  ),
                }
              : p
          );
          const updatedPost = updated.find((p) => p.id === postId);
          if (updatedPost) {
            commentsCacheRef.current[postId] = updatedPost.comments;
          }
          return updated;
        });
        setActionError(
          'No pudimos guardar tu reacción en el comentario. Inténtalo de nuevo.'
        );
      });
  };

  const handleTogglePostInCollection = (postId: string, collectionId: string) => {
    const target = posts.find((p) => p.id === postId);
    const wasSaved =
      bookmarkedIdsRef.current.has(postId) ||
      getCollectionsForPost(preferences, postId).length > 0;

    const res = togglePostInCollection(preferences, postId, collectionId);
    const nowSaved = res.assignedCollectionIds.length > 0;

    if (nowSaved) {
      bookmarkedIdsRef.current.add(postId);
    } else {
      bookmarkedIdsRef.current.delete(postId);
    }
    if (firebaseUser?.uid) {
      persistLocalInteractions(firebaseUser.uid);
    }

    updatePreferencesWithSync((prev) =>
      togglePostInCollection(prev, postId, collectionId).preferences
    );

    const delta: 1 | -1 | 0 =
      !wasSaved && nowSaved ? 1 : wasSaved && !nowSaved ? -1 : 0;

    updateAllPostLists((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              bookmarkedByMe: nowSaved,
              bookmarksCount: Math.max(0, (p.bookmarksCount ?? 0) + delta),
            }
          : p
      )
    );

    if (delta !== 0 && target) {
      updatePreferencesWithSync((prev) =>
        adjustAffinityForTags(prev, target.hashtags, delta === 1 ? 3 : -1)
      );
      void recordPostBookmarkDeltaRemote({
        postId,
        delta,
        actor: profile ?? undefined,
        postAuthorUid: target.authorId,
        postPreview: target.content,
      }).catch(() => {});
    }
  };

  const handleCreateCollection = (name: string): string | undefined => {
    const res = createSavedCollection(preferences, name);
    if (res.error) return res.error;
    updatePreferencesWithSync((prev) => createSavedCollection(prev, name).preferences);
    return undefined;
  };

  const handleRemoveBookmark = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    const wasSaved =
      bookmarkedIdsRef.current.has(postId) ||
      getCollectionsForPost(preferences, postId).length > 0;

    bookmarkedIdsRef.current.delete(postId);
    if (firebaseUser?.uid) {
      persistLocalInteractions(firebaseUser.uid);
    }

    updatePreferencesWithSync((prev) => removePostFromAllCollections(prev, postId));
    updateAllPostLists((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              bookmarkedByMe: false,
              bookmarksCount: wasSaved
                ? Math.max(0, (p.bookmarksCount ?? 1) - 1)
                : p.bookmarksCount ?? 0,
            }
          : p
      )
    );

    if (wasSaved && target) {
      updatePreferencesWithSync((prev) =>
        adjustAffinityForTags(prev, target.hashtags, -1)
      );
      void recordPostBookmarkDeltaRemote({
        postId,
        delta: -1,
      }).catch(() => {});
    }
  };

  const handleDeletePost = async (postId: string): Promise<string | null> => {
    try {
      await deletePostInFirestore(postId, firebaseUser?.uid);
      likedIdsRef.current.delete(postId);
      reactedIdsRef.current.delete(postId);
      bookmarkedIdsRef.current.delete(postId);
      delete myPostReactionsRef.current[postId];
      delete myPollVotesRef.current[postId];
      delete commentsCacheRef.current[postId];
      if (firebaseUser?.uid) {
        persistLocalInteractions(firebaseUser.uid);
        if (profile?.pinnedPostId === postId) {
          setProfile((prev) => (prev ? { ...prev, pinnedPostId: undefined } : prev));
          void setPinnedProfilePostRemote(firebaseUser.uid, undefined).catch(() => {});
        }
      }
      updatePreferencesWithSync((prev) => removePostFromAllCollections(prev, postId));
      updateAllPostLists((prev) => deleteCommunityPost(prev, postId));
      return null;
    } catch {
      return 'No pudimos eliminar la publicación en este momento. Inténtalo de nuevo.';
    }
  };

  const handleDeleteComment = async (
    postId: string,
    commentId: string
  ): Promise<string | null> => {
    const targetPost = posts.find((p) => p.id === postId);
    const targetComment = targetPost?.comments.find((c) => c.id === commentId);
    const ownerStorageUid =
      targetComment?.authorId && targetComment.authorId === firebaseUser?.uid
        ? firebaseUser.uid
        : undefined;
    try {
      await deleteCommentInFirestore(postId, commentId, ownerStorageUid);
      likedCommentIdsRef.current.delete(commentId);
      delete myCommentReactionsRef.current[commentId];
      if (firebaseUser?.uid) {
        persistLocalInteractions(firebaseUser.uid);
      }
      updateAllPostLists((prev) => {
        const updated = deletePostComment(prev, postId, commentId);
        const updatedPost = updated.find((p) => p.id === postId);
        if (updatedPost) {
          commentsCacheRef.current[postId] = updatedPost.comments;
        }
        return updated;
      });
      return null;
    } catch {
      return 'No pudimos eliminar el comentario en este momento.';
    }
  };

  const handleExpandComments = async (postId: string) => {
    try {
      const remoteComments = await fetchCommentsForPost(postId);
      const hydrated = remoteComments.map((c) => {
        const cReaction: ReactionType | null =
          myCommentReactionsRef.current[c.id] ??
          (likedCommentIdsRef.current.has(c.id) ? 'like' : null);
        return {
          ...c,
          myReaction: cReaction,
          likedByMe: cReaction !== null,
        };
      });
      commentsCacheRef.current[postId] = hydrated;
      updateAllPostLists((prev) =>
        prev.map((post) =>
          post.id === postId ? { ...post, comments: hydrated } : post
        )
      );
    } catch {
      setActionError(
        'No pudimos cargar los comentarios de esta publicación en este momento.'
      );
    }
  };

  const handleOpenMangaReader = (mangaId: string) => {
    const target = library.find((m) => m.id === mangaId);
    if (target && target.hashtags.length > 0) {
      updatePreferencesWithSync((prev) =>
        adjustAffinityForTags(prev, target.hashtags, 2)
      );
    }
    setActiveReaderMangaId(mangaId);
  };

  const handleUpdateMangaPage = (mangaId: string, page: number) => {
    const target = library.find((m) => m.id === mangaId);
    if (!target) return;
    const clamped = clampPage(page, target.totalPages);
    setLibrary((prev) =>
      prev.map((m) => (m.id === mangaId ? { ...m, currentPage: clamped } : m))
    );
    if (firebaseUser?.uid) {
      void updateLibraryItemInFirestore(firebaseUser.uid, mangaId, {
        currentPage: clamped,
      });
    }
  };

  const handleUpdateMangaNote = (mangaId: string, page: number, note: string) => {
    const nextLib = updateMangaPageNote(library, mangaId, page, note);
    setLibrary(nextLib);
    const updated = nextLib.find((m) => m.id === mangaId);
    if (firebaseUser?.uid && updated) {
      void updateLibraryItemInFirestore(firebaseUser.uid, mangaId, {
        pageNotes: updated.pageNotes ?? {},
      });
    }
  };

  const handleToggleFavoriteManga = (mangaId: string) => {
    const target = library.find((m) => m.id === mangaId);
    if (!target) return;
    const nextFav = !target.favorite;
    setLibrary((prev) =>
      prev.map((m) => (m.id === mangaId ? { ...m, favorite: nextFav } : m))
    );
    if (firebaseUser?.uid) {
      void updateLibraryItemInFirestore(firebaseUser.uid, mangaId, {
        favorite: nextFav,
      });
    }
  };

  const handleAddMangaSeries = async (
    input: {
      title: string;
      author: string;
      genre: string;
      chapterLabel: string;
      totalPages: number;
      pages?: string[];
      synopsis?: string;
    },
    onUploadProgress?: (done: number, total: number) => void
  ): Promise<string | null> => {
    const result = createMangaSeriesEntry(library, input);
    if (result.error || !result.created) return result.error;
    let created = result.created;

    if (firebaseUser?.uid) {
      if (created.pages && created.pages.length > 0) {
        const sourcePages = created.pages.slice(0, 160);
        const cloudUrls: string[] = new Array(sourcePages.length);
        let doneCount = 0;
        onUploadProgress?.(0, sourcePages.length);

        try {
          const batchSize = 3;
          for (let i = 0; i < sourcePages.length; i += batchSize) {
            const batchIndices = Array.from(
              { length: Math.min(batchSize, sourcePages.length - i) },
              (_, offset) => i + offset
            );
            await Promise.all(
              batchIndices.map(async (pageIdx) => {
                const rawUrl = sourcePages[pageIdx];
                if (isHttpsMediaUrl(rawUrl)) {
                  cloudUrls[pageIdx] = rawUrl;
                } else {
                  const blob = await urlToCompressedJpegBlob(rawUrl, 1200);
                  const downloadUrl = await uploadLibraryPageToStorage(
                    firebaseUser.uid,
                    created.id,
                    pageIdx,
                    blob
                  );
                  cloudUrls[pageIdx] = downloadUrl;
                }
                doneCount += 1;
                onUploadProgress?.(doneCount, sourcePages.length);
              })
            );
          }
          for (const rawUrl of sourcePages) {
            if (rawUrl.startsWith('blob:')) {
              URL.revokeObjectURL(rawUrl);
            }
          }
          created = {
            ...created,
            pages: cloudUrls,
            coverImageUrl: cloudUrls[0],
            totalPages: cloudUrls.length,
          };
        } catch (err) {
          return err instanceof Error && err.message
            ? err.message
            : 'No pudimos guardar las páginas en la nube. Inténtalo de nuevo.';
        }
      }

      try {
        await createLibraryItemInFirestore(firebaseUser.uid, created);
      } catch {
        return 'No pudimos guardar el tomo en Firestore. Verifica tu conexión.';
      }
    }

    setLibrary((prev) => [created, ...prev]);
    return null;
  };

  const handleDeleteMangaSeries = async (
    mangaId: string
  ): Promise<string | null> => {
    const target = library.find((m) => m.id === mangaId);
    if (!target) return null;
    if (firebaseUser?.uid) {
      try {
        await deleteLibraryItemInFirestore(
          firebaseUser.uid,
          mangaId,
          target.pages?.length ?? 0
        );
      } catch {
        return 'No pudimos eliminar el tomo de la nube. Inténtalo de nuevo.';
      }
    }
    delete localPagesCacheRef.current[mangaId];
    setLibrary((prev) => prev.filter((m) => m.id !== mangaId));
    setActiveReaderMangaId((prev) => (prev === mangaId ? null : prev));
    return null;
  };

  const handleOpenComposer = (tab: 'compose' | 'drafts' = 'compose') => {
    if (isRestricted) {
      setUserReportsInitialTab('sanctions');
      setUserReportsOpen(true);
      return;
    }
    setEditingPost(null);
    setComposerInitialTab(tab);
    setComposerOpen(true);
  };

  const handleStartEditPost = (post: CommunityPost) => {
    if (isRestricted) {
      setUserReportsInitialTab('sanctions');
      setUserReportsOpen(true);
      return;
    }
    setEditingPost(post);
    setComposerInitialTab('compose');
    setComposerOpen(true);
  };

  const handleCreatePost = async (
    input: {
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
    },
    options?: { silent?: boolean }
  ): Promise<string | null> => {
    if (!profile || !firebaseUser) {
      return 'Inicia sesión para publicar en la comunidad.';
    }
    if (isRestricted) {
      return 'Tu cuenta tiene una restricción temporal activa y no puede publicar por el momento.';
    }
    if (!options?.silent && !input.draftIdToRemove) {
      const cooldown = checkContentSpamCooldown(
        recentPostTimestampsRef.current,
        Date.now(),
        'post'
      );
      if (!cooldown.allowed) {
        return (
          cooldown.reason ||
          'Espera unos segundos antes de publicar otra vez.'
        );
      }
    }

    let builtPoll = undefined;
    if (input.poll) {
      const pollRes = createPollPayload({
        question: input.poll.question,
        options: input.poll.options,
        durationHours: input.poll.durationHours,
      });
      if (pollRes.error || !pollRes.poll) {
        return pollRes.error || 'La encuesta no es válida.';
      }
      builtPoll = pollRes.poll;
    }

    const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const normalizedSpoiler = normalizeSpoilerConfig(input.spoiler);

    const preCheck = createCommunityPost(
      posts,
      {
        id: postId,
        content: input.content,
        imageUrls: input.photos.slice(0, 5).map((p) => p.dataUrl),
        imageAlts: input.imageAlts.slice(0, 5),
        postType: input.postType,
        spoiler: normalizedSpoiler,
        poll: builtPoll,
        commentPolicy: input.commentPolicy,
        relatedPostIds: input.relatedPostIds.slice(0, 3),
        linkedMangaId: input.linkedMangaId,
      },
      profile
    );
    if (preCheck.error || !preCheck.created) {
      return preCheck.error || 'No pudimos crear la publicación.';
    }

    const finalImageUrls: string[] = [];
    try {
      for (let idx = 0; idx < input.photos.slice(0, 5).length; idx += 1) {
        const photo = input.photos[idx];
        if (photo.blob) {
          const uploadedUrl = await uploadPostImageToStorage(
            firebaseUser.uid,
            postId,
            photo.blob,
            idx
          );
          finalImageUrls.push(uploadedUrl);
        } else if (photo.dataUrl && isHttpsMediaUrl(photo.dataUrl)) {
          finalImageUrls.push(photo.dataUrl.trim());
        } else if (photo.dataUrl) {
          return 'Una de las imágenes no se pudo preparar para Storage. Vuelve a seleccionarla.';
        }
      }
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'No pudimos subir las imágenes a Storage.';
    }

    const postWithAuthorId: CommunityPost = {
      ...preCheck.created,
      id: postId,
      authorId: firebaseUser.uid,
      imageUrls: finalImageUrls,
    };

    try {
      await createPostInFirestore(firebaseUser.uid, postWithAuthorId);
      recentPostTimestampsRef.current = [
        ...recentPostTimestampsRef.current.slice(-4),
        Date.now(),
      ];
      likedIdsRef.current.add(postWithAuthorId.id);
      persistLocalInteractions(firebaseUser.uid);
      setLivePosts((prev) =>
        prev.some((p) => p.id === postWithAuthorId.id)
          ? prev
          : [postWithAuthorId, ...prev]
      );
      if (input.draftIdToRemove) {
        setDrafts((prev) => prev.filter((d) => d.id !== input.draftIdToRemove));
        void deleteUserDraftRemote(firebaseUser.uid, input.draftIdToRemove).catch(() => {});
      }
      updatePreferencesWithSync((prev) =>
        adjustAffinityForTags(prev, postWithAuthorId.hashtags, 2)
      );
      if (!options?.silent) {
        setActiveTab('feed');
        setActiveHashtag(null);
      }
      return null;
    } catch (err) {
      return err instanceof Error &&
        (err.message.includes('límite') || err.message.includes('Storage'))
        ? err.message
        : 'No pudimos publicar en este momento. Inténtalo de nuevo.';
    }
  };

  const handleEditPostSubmit = async (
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
  ): Promise<string | null> => {
    if (!profile || !firebaseUser) {
      return 'Inicia sesión para editar tu publicación.';
    }
    const target = posts.find((p) => p.id === postId);
    if (!target) {
      return 'No encontramos la publicación que quieres editar.';
    }
    const res = applyPostEditWithHistory(target, patch);
    if (res.error) return res.error;

    try {
      await editPostInFirestore(res.updated);
      updateAllPostLists((prev) =>
        prev.map((p) => (p.id === postId ? res.updated : p))
      );
      return null;
    } catch {
      return 'No pudimos guardar los cambios de tu publicación.';
    }
  };

  const handleVotePoll = (postId: string, optionId: string) => {
    if (!firebaseUser || !profile) return;
    const target = posts.find((p) => p.id === postId);
    if (!target?.poll) return;

    const prevPoll = target.poll;
    const prevVote =
      target.myPollVoteOptionId ?? myPollVotesRef.current[postId] ?? null;
    const res = applyPollVote(prevPoll, prevVote, optionId);
    if (res.error || !res.myVoteOptionId) {
      if (res.error) setActionError(res.error);
      return;
    }

    myPollVotesRef.current[postId] = res.myVoteOptionId;
    persistLocalInteractions(firebaseUser.uid);
    setActionError(null);

    updateAllPostLists((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, poll: res.poll, myPollVoteOptionId: res.myVoteOptionId }
          : p
      )
    );

    void voteOnPostPollRemote({
      postId,
      uid: firebaseUser.uid,
      optionId: res.myVoteOptionId,
    })
      .then(({ poll: serverPoll, myVoteOptionId }) => {
        myPollVotesRef.current[postId] = myVoteOptionId;
        persistLocalInteractions(firebaseUser.uid);
        updateAllPostLists((prev) =>
          prev.map((p) =>
            p.id === postId
              ? { ...p, poll: serverPoll, myPollVoteOptionId: myVoteOptionId }
              : p
          )
        );
      })
      .catch(() => {
        if (prevVote) {
          myPollVotesRef.current[postId] = prevVote;
        } else {
          delete myPollVotesRef.current[postId];
        }
        persistLocalInteractions(firebaseUser.uid);
        updateAllPostLists((prev) =>
          prev.map((p) =>
            p.id === postId
              ? { ...p, poll: prevPoll, myPollVoteOptionId: prevVote }
              : p
          )
        );
        setActionError(
          'No pudimos registrar tu voto en la encuesta. Verifica tu conexión.'
        );
      });
  };

  const handleTogglePinComment = async (postId: string, commentId: string) => {
    if (!firebaseUser) return;
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const nextPinnedId = togglePinnedComment(target, commentId);
    updateAllPostLists((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, pinnedCommentId: nextPinnedId } : p
      )
    );
    try {
      await setPinnedCommentRemote(postId, nextPinnedId);
    } catch {
      updateAllPostLists((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, pinnedCommentId: target.pinnedCommentId } : p
        )
      );
      setActionError('No pudimos fijar el comentario en este momento.');
    }
  };

  const handlePinPostToProfile = async (postId: string) => {
    if (!profile || !firebaseUser) return;
    const prevPinned = profile.pinnedPostId;
    const nextPinned = prevPinned === postId ? undefined : postId;
    setProfile((prev) => (prev ? { ...prev, pinnedPostId: nextPinned } : prev));
    try {
      await setPinnedProfilePostRemote(firebaseUser.uid, nextPinned);
    } catch {
      setProfile((prev) => (prev ? { ...prev, pinnedPostId: prevPinned } : prev));
      setActionError('No pudimos fijar la publicación en tu perfil.');
    }
  };

  const handleSaveDraft = async (
    draftInput: Omit<PostDraftDoc, 'id' | 'updatedAtMs'> & {
      id?: string;
      photos?: ComposerPhotoDraft[];
    }
  ): Promise<string | null> => {
    if (!firebaseUser || !profile) {
      return 'Inicia sesión para guardar borradores.';
    }
    const draftId =
      draftInput.id || `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const uploadedUrls: string[] = [];
    try {
      if (draftInput.photos && draftInput.photos.length > 0) {
        for (let idx = 0; idx < draftInput.photos.slice(0, 5).length; idx += 1) {
          const photo = draftInput.photos[idx];
          if (photo.blob) {
            const url = await uploadPostImageToStorage(
              firebaseUser.uid,
              draftId,
              photo.blob,
              idx
            );
            uploadedUrls.push(url);
          } else if (photo.dataUrl && isHttpsMediaUrl(photo.dataUrl)) {
            uploadedUrls.push(photo.dataUrl.trim());
          }
        }
      } else {
        uploadedUrls.push(
          ...draftInput.imageUrls
            .slice(0, 5)
            .filter((u) => isHttpsMediaUrl(u))
        );
      }
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'No pudimos subir las imágenes del borrador a Storage.';
    }

    const cleanDraftPayload: Omit<PostDraftDoc, 'id' | 'updatedAtMs'> = {
      status: draftInput.status,
      content: draftInput.content.trim().slice(0, 1000),
      postType: draftInput.postType,
      imageUrls: uploadedUrls,
      imageAlts: draftInput.imageAlts.slice(0, 5),
      spoiler: normalizeSpoilerConfig(draftInput.spoiler),
      poll: draftInput.poll,
      commentPolicy: draftInput.commentPolicy,
      linkedMangaId: draftInput.linkedMangaId,
      relatedPostIds: draftInput.relatedPostIds,
      scheduledForMs: draftInput.scheduledForMs,
    };

    const validation = validateDraftOrSchedule(cleanDraftPayload);
    if (!validation.valid) {
      return validation.error || 'Revisa los datos del borrador.';
    }

    const fullDraft: PostDraftDoc = {
      ...cleanDraftPayload,
      id: draftId,
      updatedAtMs: Date.now(),
    };

    try {
      await saveUserDraftRemote(firebaseUser.uid, fullDraft);
      setDrafts((prev) => [fullDraft, ...prev.filter((d) => d.id !== draftId)]);
      return null;
    } catch (err) {
      return err instanceof Error &&
        (err.message.includes('límite') || err.message.includes('Storage'))
        ? err.message
        : 'No pudimos guardar el borrador en este momento.';
    }
  };

  const handleDeleteDraft = async (draftId: string) => {
    if (!firebaseUser) return;
    setDrafts((prev) => prev.filter((d) => d.id !== draftId));
    try {
      await deleteUserDraftRemote(firebaseUser.uid, draftId);
    } catch {
      // Non-blocking cleanup
    }
  };

  const handlePublishDraftNow = async (
    draft: PostDraftDoc,
    options?: { silent?: boolean }
  ): Promise<string | null> => {
    return handleCreatePost(
      {
        content: draft.content,
        postType: draft.postType,
        photos: draft.imageUrls.map((url, idx) => ({
          id: `draft-img-${idx}-${draft.id}`,
          dataUrl: url,
          alt: draft.imageAlts[idx] ?? '',
        })),
        imageAlts: draft.imageAlts,
        spoiler: draft.spoiler,
        poll: draft.poll,
        commentPolicy: draft.commentPolicy,
        relatedPostIds: draft.relatedPostIds ?? [],
        linkedMangaId: draft.linkedMangaId,
        draftIdToRemove: draft.id,
      },
      options
    );
  };

  // Scheduled posts auto-publisher (checks every 20s while user session is active)
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser?.uid ||
      !profile?.onboardingCompleted ||
      isRestricted ||
      isSuspended ||
      drafts.length === 0
    ) {
      return;
    }

    const checkDueDrafts = () => {
      const due = drafts.filter(
        (d) => isScheduledPostDue(d) && !publishingScheduledRef.current.has(d.id)
      );
      if (due.length === 0) return;
      for (const draft of due) {
        publishingScheduledRef.current.add(draft.id);
        void handlePublishDraftNow(draft, { silent: true }).finally(() => {
          publishingScheduledRef.current.delete(draft.id);
        });
      }
    };

    checkDueDrafts();
    const timer = window.setInterval(checkDueDrafts, 20_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authReady,
    firebaseUser?.uid,
    profile?.onboardingCompleted,
    isRestricted,
    isSuspended,
    drafts,
  ]);

  const handleAddComment = async (
    postId: string,
    payload: {
      text: string;
      images: CommentImageDraft[];
      parentCommentId?: string;
      replyToHandle?: string;
    }
  ): Promise<string | null> => {
    if (!profile || !firebaseUser) {
      return 'Inicia sesión para comentar.';
    }
    if (isRestricted) {
      return 'Tu cuenta tiene una restricción temporal activa y no puede comentar por el momento.';
    }
    const cooldown = checkContentSpamCooldown(
      recentCommentTimestampsRef.current,
      Date.now(),
      'comment'
    );
    if (!cooldown.allowed) {
      return cooldown.reason || 'Espera unos segundos antes de comentar otra vez.';
    }

    const target = posts.find((p) => p.id === postId);
    const commentId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const uploadedUrls: string[] = [];
    try {
      for (let idx = 0; idx < payload.images.slice(0, 3).length; idx += 1) {
        const img = payload.images[idx];
        if (img.blob) {
          const url = await uploadCommentImageToStorage(
            firebaseUser.uid,
            commentId,
            idx,
            img.blob
          );
          uploadedUrls.push(url);
        } else if (img.dataUrl && isHttpsMediaUrl(img.dataUrl)) {
          uploadedUrls.push(img.dataUrl.trim());
        }
      }
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'No pudimos subir la imagen del comentario a Storage.';
    }

    const draftResult = createMultimediaCommentDraft(
      {
        id: commentId,
        text: payload.text,
        imageUrls: uploadedUrls,
        parentCommentId: payload.parentCommentId,
        replyToHandle: payload.replyToHandle,
      },
      profile
    );
    if (draftResult.error || !draftResult.comment) {
      return draftResult.error || 'No pudimos agregar el comentario.';
    }

    const commentWithUid: PostComment = {
      ...draftResult.comment,
      authorId: firebaseUser.uid,
    };

    try {
      await addCommentInFirestore(postId, firebaseUser.uid, commentWithUid);
      recentCommentTimestampsRef.current = [
        ...recentCommentTimestampsRef.current.slice(-4),
        Date.now(),
      ];
      const nextComments = [
        ...(commentsCacheRef.current[postId] ?? target?.comments ?? []),
        commentWithUid,
      ];
      commentsCacheRef.current[postId] = nextComments;
      updateAllPostLists((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments: nextComments } : p
        )
      );
      if (target) {
        updatePreferencesWithSync((prev) =>
          adjustAffinityForTags(prev, target.hashtags, 2)
        );
      }

      const notifiedUids: string[] = [];
      const parentComment = payload.parentCommentId
        ? target?.comments.find((c) => c.id === payload.parentCommentId)
        : undefined;

      if (
        parentComment?.authorId &&
        parentComment.authorId !== firebaseUser.uid
      ) {
        notifiedUids.push(parentComment.authorId);
        void writeActivityNotificationRemote(parentComment.authorId, {
          actor: profile,
          type: 'reply',
          targetPostId: postId,
          targetCommentId: commentId,
          previewText: commentWithUid.text || 'Imagen adjunta',
        }).catch(() => {});
      }

      if (
        target?.authorId &&
        target.authorId !== firebaseUser.uid &&
        target.authorId !== parentComment?.authorId
      ) {
        notifiedUids.push(target.authorId);
        void writeActivityNotificationRemote(target.authorId, {
          actor: profile,
          type: 'comment',
          targetPostId: postId,
          targetCommentId: commentId,
          previewText: commentWithUid.text || 'Imagen adjunta',
        }).catch(() => {});
      }

      if (commentWithUid.mentions && commentWithUid.mentions.length > 0) {
        void notifyMentionedHandlesRemote(commentWithUid.mentions, {
          actor: profile,
          postId,
          commentId,
          previewText: commentWithUid.text,
          excludeUids: notifiedUids,
        }).catch(() => {});
      }

      return null;
    } catch {
      return 'No pudimos enviar tu respuesta. Inténtalo de nuevo.';
    }
  };

  const handleEditComment = async (
    postId: string,
    commentId: string,
    payload: { text: string; images: CommentImageDraft[] }
  ): Promise<string | null> => {
    if (!profile || !firebaseUser) {
      return 'Inicia sesión para editar tu comentario.';
    }
    const finalUrls: string[] = [];
    try {
      for (let idx = 0; idx < payload.images.slice(0, 3).length; idx += 1) {
        const img = payload.images[idx];
        if (img.blob) {
          const url = await uploadCommentImageToStorage(
            firebaseUser.uid,
            `${commentId}_ed`,
            idx,
            img.blob
          );
          finalUrls.push(url);
        } else if (img.dataUrl && isHttpsMediaUrl(img.dataUrl)) {
          finalUrls.push(img.dataUrl.trim());
        }
      }
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'No pudimos subir las imágenes del comentario a Storage.';
    }

    const editedAtMs = Date.now();
    const res = editPostCommentContent(
      posts,
      postId,
      commentId,
      payload.text,
      finalUrls,
      editedAtMs
    );
    if (res.error) return res.error;

    const updatedPost = res.posts.find((p) => p.id === postId);
    const mentions = extractMentions(payload.text);
    try {
      await updateCommentContentInFirestore({
        postId,
        commentId,
        text: payload.text,
        imageUrls: finalUrls,
        mentions,
        editedAtMs,
      });
      if (updatedPost) {
        commentsCacheRef.current[postId] = updatedPost.comments;
        updateAllPostLists((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, comments: updatedPost.comments } : p
          )
        );
      }
      if (mentions.length > 0) {
        void notifyMentionedHandlesRemote(mentions, {
          actor: profile,
          postId,
          commentId,
          previewText: payload.text,
        }).catch(() => {});
      }
      return null;
    } catch {
      return 'No pudimos guardar los cambios de tu comentario.';
    }
  };

  const handleRepostInHub = async (
    sourcePost: CommunityPost,
    commentary: string
  ): Promise<string | null> => {
    if (!profile || !firebaseUser) {
      return 'Inicia sesión para compartir en Nuvemi.';
    }
    if (isRestricted) {
      return 'Tu cuenta tiene una restricción temporal activa y no puede publicar por el momento.';
    }
    const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const contentText =
      commentary.trim() || `Compartido de ${sourcePost.handle}`;
    const preCheck = createCommunityPost(
      posts,
      {
        id: postId,
        content: contentText,
        imageUrls: [],
        linkedMangaId: sourcePost.linkedMangaId,
      },
      profile
    );
    if (preCheck.error || !preCheck.created) {
      return preCheck.error || 'No pudimos compartir la publicación.';
    }

    const quotedPost = createQuotePostPayload(sourcePost);
    const newPost: CommunityPost = {
      ...preCheck.created,
      id: postId,
      authorId: firebaseUser.uid,
      quotedPost,
    };

    try {
      await createPostInFirestore(firebaseUser.uid, newPost);
      setLivePosts((prev) => [newPost, ...prev]);
      updateAllPostLists((prev) =>
        prev.map((p) =>
          p.id === sourcePost.id
            ? { ...p, sharesCount: (p.sharesCount ?? 0) + 1 }
            : p
        )
      );
      void recordPostShareRemote({
        postId: sourcePost.id,
        actor: profile,
        postAuthorUid: sourcePost.authorId,
        postPreview: sourcePost.content,
      }).catch(() => {});
      setActiveTab('feed');
      setHighlightedPostId(newPost.id);
      return null;
    } catch {
      return 'No pudimos compartir la publicación dentro de Nuvemi.';
    }
  };

  const handleSendPostToUser = async (
    post: CommunityPost,
    targetHandle: string
  ): Promise<string | null> => {
    if (!profile || !firebaseUser) {
      return 'Inicia sesión para enviar publicaciones a otros usuarios.';
    }
    try {
      const res = await recordPostShareRemote({
        postId: post.id,
        actor: profile,
        postAuthorUid: post.authorId,
        postPreview: post.content,
        targetHandle,
      });
      if (res.error) return res.error;
      updateAllPostLists((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, sharesCount: (p.sharesCount ?? 0) + 1 }
            : p
        )
      );
      return null;
    } catch {
      return 'No pudimos enviar la publicación en este momento.';
    }
  };

  const handleRecordShareLink = (post: CommunityPost) => {
    updateAllPostLists((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, sharesCount: (p.sharesCount ?? 0) + 1 } : p
      )
    );
    void recordPostShareRemote({
      postId: post.id,
      actor: profile ?? undefined,
      postAuthorUid: post.authorId,
      postPreview: post.content,
    }).catch(() => {});
  };

  const handleUpdateProfile = async (
    nextProfile: UserProfile
  ): Promise<string | null> => {
    if (!profile || !firebaseUser) return 'Sesión no disponible.';
    const ownPostIds = posts
      .filter((p) =>
        p.authorId
          ? p.authorId === firebaseUser.uid
          : p.handle.toLowerCase() === profile.handle.toLowerCase()
      )
      .map((p) => p.id);

    try {
      await saveUpdatedProfileRemote(
        firebaseUser.uid,
        firebaseUser.email ?? profile.email ?? '',
        profile,
        nextProfile,
        ownPostIds
      );
      const previousHandle = profile.handle;
      setProfile(nextProfile);
      updateAllPostLists((prevPosts) =>
        syncPostsWithProfile(prevPosts, previousHandle, nextProfile)
      );
      return null;
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'No pudimos guardar los cambios de tu perfil.';
    }
  };

  const handleClaimVerification = async (): Promise<string | null> => {
    if (!profile || !firebaseUser) return 'Sesión no disponible.';
    const ownPosts = posts.filter((p) =>
      p.authorId
        ? p.authorId === firebaseUser.uid
        : p.handle.toLowerCase() === profile.handle.toLowerCase()
    );
    const evaluation = evaluateVerificationEligibility(
      profile,
      ownPosts,
      library
    );
    if (
      !evaluation.eligible ||
      evaluation.proofPostIds.length < VERIFICATION_MIN_POSTS
    ) {
      return 'Aún no cumples todos los requisitos para activar la insignia Diamante.';
    }

    try {
      await claimDiamondVerificationRemote(
        firebaseUser.uid,
        profile.handle,
        evaluation.proofPostIds,
        ownPosts.map((p) => p.id)
      );
      const verifiedProfile: UserProfile = {
        ...profile,
        verifiedTier: 'diamond',
        verificationPostIds: evaluation.proofPostIds,
      };
      setProfile(verifiedProfile);
      setVerificationMap((prev) => ({
        ...prev,
        [firebaseUser.uid]: {
          uid: firebaseUser.uid,
          handle: profile.handle,
          verifiedTier: 'diamond',
        },
      }));
      updateAllPostLists((prevPosts) =>
        syncPostsWithProfile(prevPosts, profile.handle, verifiedProfile)
      );
      return null;
    } catch {
      return 'No pudimos activar tu insignia Diamante. Verifica que cumplas los 14 días y todos tus datos estén guardados.';
    }
  };

  const handleOpenAlert = (alert: NotificationItem) => {
    setAlerts((prev) => {
      const next = prev.map((item) =>
        item.id === alert.id ? { ...item, read: true } : item
      );
      if (firebaseUser?.uid) {
        writeLocalJson(`zanderhub_alerts_${firebaseUser.uid}`, next);
      }
      return next;
    });
    if (firebaseUser?.uid && !alert.read) {
      void markActivityReadRemote(firebaseUser.uid, alert.id).catch(() => {});
    }
    if (alert.targetMangaId) {
      handleOpenMangaReader(alert.targetMangaId);
      return;
    }
    if (alert.targetPostId) {
      setHighlightedPostId(alert.targetPostId);
    }
    setActiveTab('feed');
  };

  const handleMarkAllAlertsRead = () => {
    const unreadIds = alerts.filter((a) => !a.read).map((a) => a.id);
    setAlerts((prev) => {
      const next = prev.map((a) => ({ ...a, read: true }));
      if (firebaseUser?.uid) {
        writeLocalJson(`zanderhub_alerts_${firebaseUser.uid}`, next);
      }
      return next;
    });
    if (firebaseUser?.uid && unreadIds.length > 0) {
      void markAllActivityReadRemote(firebaseUser.uid, unreadIds).catch(() => {});
    }
  };

  const handleSubmitModerationReport = async (input: {
    target: ReportTargetDraft;
    category: ReportCategory;
    description: string;
    evidenceNote?: string;
  }): Promise<{ report: ModerationReport | null; error: string | null }> => {
    if (!profile || !firebaseUser) {
      return { report: null, error: 'Inicia sesión para enviar una denuncia.' };
    }
    const draft = createModerationReportDraft(
      {
        reporterId: firebaseUser.uid,
        reporterHandle: profile.handle,
        targetType: input.target.targetType,
        targetId: input.target.targetId,
        postId: input.target.postId,
        commentId: input.target.commentId,
        targetUid: input.target.targetUid,
        targetAuthorName: input.target.targetAuthorName,
        targetHandle: input.target.targetHandle,
        targetVerifiedTier: input.target.targetVerifiedTier,
        targetPreview: input.target.targetPreview,
        category: input.category,
        description: input.description,
        evidenceNote: input.evidenceNote,
      },
      myReports
    );
    if (draft.error || !draft.report) {
      return { report: null, error: draft.error || 'Datos inválidos.' };
    }

    try {
      const saved = await submitModerationReportRemote(draft.report);
      setMyReports((prev) => [saved, ...prev]);
      return { report: saved, error: null };
    } catch (err) {
      return {
        report: null,
        error:
          err instanceof Error
            ? err.message
            : 'No pudimos registrar tu denuncia en este momento.',
      };
    }
  };

  const handleSubmitAdditionalInfo = async (
    reportId: string,
    additionalInfo: string
  ): Promise<string | null> => {
    try {
      await submitAdditionalReportInfoRemote(reportId, additionalInfo);
      const nowMs = Date.now();
      setMyReports((list) =>
        list.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: 'reviewing' as ReportStatus,
                additionalInfoResponse: additionalInfo.trim(),
                updatedAtMs: nowMs,
              }
            : r
        )
      );
      return null;
    } catch {
      return 'No pudimos enviar la información adicional en este momento.';
    }
  };

  const handleSubmitAppeal = async (
    appeal: ModerationAppeal
  ): Promise<string | null> => {
    try {
      const saved = await submitAppealRemote(appeal);
      setMyAppeals((prev) => [saved, ...prev]);
      return null;
    } catch {
      return 'No pudimos registrar tu apelación en este momento.';
    }
  };

  const handleSubmitSuspensionAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const sanction = enforcement.suspensionSanction;
    if (!sanction || !firebaseUser || !profile || suspAppealSaving) return;

    const draft = createAppealDraft(
      {
        sanction,
        appellantId: firebaseUser.uid,
        appellantHandle: profile.handle,
        reason: suspAppealReason,
        additionalInfo: suspAppealExtra,
      },
      myAppeals
    );
    if (draft.error || !draft.appeal) {
      setSuspAppealError(draft.error || 'Revisa los datos de tu apelación.');
      return;
    }

    setSuspAppealSaving(true);
    setSuspAppealError(null);
    try {
      const err = await handleSubmitAppeal(draft.appeal);
      if (err) {
        setSuspAppealError(err);
        return;
      }
      setSuspAppealReason('');
      setSuspAppealExtra('');
    } finally {
      setSuspAppealSaving(false);
    }
  };

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-[#09090F] text-slate-100 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <img
            src="/assets/aistudio/file_000000006964820e95f2543aa5f87bb4_0ea7d2d9.png"
            alt="Logo Nuvemi"
            className="w-16 h-16 rounded-2xl object-cover border border-[#A855F7]/40 animate-pulse"
          />
          <p className="text-sm text-slate-300">Cargando Nuvemi...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <GoogleSignInScreen
          loading={authLoading}
          error={authError}
          termsAccepted={legalConsent.termsAccepted}
          privacyAccepted={legalConsent.privacyAccepted}
          onToggleConsent={handleToggleAllConsent}
          onSignIn={handleGoogleSignIn}
          onOpenPrivacyPolicy={() => setPrivacyOpen(true)}
          onOpenTerms={() => setTermsOpen(true)}
        />
        <PrivacyPolicyModal
          isOpen={privacyOpen}
          accepted={legalConsent.privacyAccepted}
          onAccept={handleAcceptPrivacyOnly}
          onClose={() => setPrivacyOpen(false)}
        />
        <TermsConditionsModal
          isOpen={termsOpen}
          accepted={legalConsent.termsAccepted}
          onAccept={handleAcceptTermsOnly}
          onClose={() => setTermsOpen(false)}
        />
      </>
    );
  }

  if (!profile || !profile.onboardingCompleted) {
    return (
      <>
        <ProfileOnboardingScreen
          user={firebaseUser}
          termsAccepted={legalConsent.termsAccepted}
          privacyAccepted={legalConsent.privacyAccepted}
          onToggleConsent={handleToggleAllConsent}
          onComplete={handleCompleteOnboarding}
          onSignOut={handleSignOut}
          onOpenPrivacyPolicy={() => setPrivacyOpen(true)}
          onOpenTerms={() => setTermsOpen(true)}
        />
        <PrivacyPolicyModal
          isOpen={privacyOpen}
          accepted={legalConsent.privacyAccepted}
          onAccept={handleAcceptPrivacyOnly}
          onClose={() => setPrivacyOpen(false)}
        />
        <TermsConditionsModal
          isOpen={termsOpen}
          accepted={legalConsent.termsAccepted}
          onAccept={handleAcceptTermsOnly}
          onClose={() => setTermsOpen(false)}
        />
      </>
    );
  }

  if (isSuspended && enforcement.suspensionSanction) {
    const sanction = enforcement.suspensionSanction;
    const measureMeta = getMeasureMeta(sanction.measure);
    const existingAppeal = myAppeals.find((a) => a.sanctionId === sanction.id);

    return (
      <div className="min-h-screen bg-[#09090F] text-slate-100 p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-xl rounded-2xl bg-[#151422] border border-rose-500/40 p-6 sm:p-7 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/file_000000006964820e95f2543aa5f87bb4_0ea7d2d9.png"
                alt="Logo Nuvemi"
                className="w-10 h-10 rounded-xl object-cover border border-[#A855F7]/40 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-base font-bold text-white truncate">
                  {measureMeta.label}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {profile.handle} ·{' '}
                  <span className="font-mono tabular-nums text-[#C084FC]">
                    {sanction.caseCode}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] hover:border-rose-400/50 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar sesión</span>
            </button>
          </div>

          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-bold text-white">
                {sanction.measure === 'perm_suspension'
                  ? 'Tu cuenta ha sido suspendida de forma permanente.'
                  : 'Tu cuenta se encuentra suspendida temporalmente.'}
              </p>
              <p className="text-slate-200 leading-relaxed">{sanction.reason}</p>
              {sanction.expiresAtMs && (
                <p className="text-amber-300 tabular-nums pt-1">
                  Vencimiento estimado:{' '}
                  {new Date(sanction.expiresAtMs).toLocaleString('es-ES')}
                </p>
              )}
            </div>
          </div>

          {existingAppeal ? (
            <div className="rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">Apelación registrada</span>
                <span
                  className={`font-bold ${
                    existingAppeal.status === 'approved'
                      ? 'text-emerald-400'
                      : existingAppeal.status === 'rejected'
                      ? 'text-rose-400'
                      : 'text-amber-300'
                  }`}
                >
                  {existingAppeal.status === 'approved'
                    ? 'Aceptada'
                    : existingAppeal.status === 'rejected'
                    ? 'Rechazada'
                    : 'Pendiente de revisión'}
                </span>
              </div>
              <p className="text-slate-300 leading-relaxed">{existingAppeal.reason}</p>
              {existingAppeal.resolutionNote && (
                <p className="text-slate-200 pt-2 border-t border-white/10">
                  <strong className="text-[#C084FC]">Resolución: </strong>
                  {existingAppeal.resolutionNote}
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmitSuspensionAppeal} className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Scale className="w-4 h-4 text-[#C084FC]" />
                <span>Solicitar revisión (Apelación)</span>
              </div>
              <textarea
                rows={3}
                maxLength={1000}
                required
                value={suspAppealReason}
                onChange={(e) => setSuspAppealReason(e.target.value)}
                placeholder="Explica por qué consideras que esta sanción debe revisarse (mín. 15 caracteres)..."
                className="w-full rounded-xl bg-[#0E0D16] border border-[#2E2A48] p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7] resize-none"
              />
              <input
                type="text"
                maxLength={500}
                value={suspAppealExtra}
                onChange={(e) => setSuspAppealExtra(e.target.value)}
                placeholder="Información o contexto adicional (opcional)..."
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#0E0D16] border border-[#2E2A48] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#A855F7]"
              />
              {suspAppealError && (
                <p className="text-xs text-rose-400" role="alert">
                  {suspAppealError}
                </p>
              )}
              <button
                type="submit"
                disabled={suspAppealSaving}
                className="w-full min-h-[44px] rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] disabled:opacity-50 text-white text-xs font-bold transition-colors"
              >
                {suspAppealSaving ? 'Enviando apelación...' : 'Enviar apelación'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090F] text-slate-100 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-10">
      <TopAppBar
        searchOpen={searchOpen}
        searchQuery={searchQuery}
        onToggleSearch={() => setSearchOpen((prev) => !prev)}
        onChangeSearch={setSearchQuery}
        onSelectFeed={() => {
          setActiveTab('feed');
          setActiveHashtag(null);
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-6 grid grid-cols-1 lg:grid-cols-[235px_minmax(0,1fr)_300px] gap-6">
        <DesktopNavRail
          activeTab={activeTab}
          unreadAlerts={unreadAlertsCount}
          onSelectTab={setActiveTab}
          onOpenComposer={() => handleOpenComposer('compose')}
        />

        <main className="min-w-0">
          {!effectiveTermsAccepted && (
            <div className="mb-4 rounded-2xl bg-[#151422] border border-[#A855F7]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-white">
                  Términos y Condiciones y Política de Privacidad (v1.0)
                </p>
                <p className="text-xs text-slate-300">
                  Revisa las condiciones de uso de Nuvemi y confirma tu aceptación.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setTermsOpen(true)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#1F1D33] hover:bg-[#2B2846] text-xs font-semibold text-slate-200 transition-colors"
                >
                  Leer términos
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleAllConsent(true)}
                  className="min-h-[38px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-xs font-bold text-white transition-colors"
                >
                  Aceptar
                </button>
              </div>
            </div>
          )}

          {activeTab === 'feed' && (
            <TopSegmentedSwitcher
              feedMode={feedMode}
              onSelectComunidad={() =>
                setFeedMode((prev) => (prev === 'following' ? 'for-you' : prev))
              }
              onSelectSiguiendo={() => setFeedMode('following')}
            />
          )}

          {activeTab === 'feed' && (
            <FeedView
              feedItems={feedItems}
              allPosts={posts}
              feedMode={feedMode}
              preferences={preferences}
              library={library}
              profile={profile}
              verificationMap={verificationMap}
              activeHashtag={activeHashtag}
              searchQuery={searchQuery}
              highlightedPostId={highlightedPostId}
              draftsCount={drafts.length}
              onChangeFeedMode={setFeedMode}
              onToggleInterest={(tag) =>
                updatePreferencesWithSync((prev) => toggleInterestTag(prev, tag))
              }
              onToggleFollow={(handle) =>
                updatePreferencesWithSync((prev) =>
                  toggleFollowHandle(prev, handle)
                )
              }
              onMuteAuthor={(handle) =>
                updatePreferencesWithSync((prev) => muteHandle(prev, handle))
              }
              onHidePost={(postId) =>
                updatePreferencesWithSync((prev) => hidePostForUser(prev, postId))
              }
              onDeletePost={handleDeletePost}
              onEditPost={handleStartEditPost}
              onPinPostToProfile={handlePinPostToProfile}
              onVotePoll={handleVotePoll}
              onTogglePinComment={handleTogglePinComment}
              onJumpToPost={(postId) => {
                setActiveTab('feed');
                setActiveHashtag(null);
                setSearchQuery('');
                setHighlightedPostId(postId);
              }}
              onDeleteComment={handleDeleteComment}
              onClearFilters={() => {
                setActiveHashtag(null);
                setSearchQuery('');
                setHighlightedPostId(null);
              }}
              onSelectHashtag={handleSelectHashtag}
              onMentionClick={handleMentionClick}
              onOpenPublicProfile={setPublicProfileTarget}
              onSelectPostReaction={handleSelectPostReaction}
              onSelectCommentReaction={handleSelectCommentReaction}
              onTogglePostInCollection={handleTogglePostInCollection}
              onCreateCollection={handleCreateCollection}
              onRemoveBookmark={handleRemoveBookmark}
              onAddComment={handleAddComment}
              onEditComment={handleEditComment}
              onRepostInHub={handleRepostInHub}
              onSendPostToUser={handleSendPostToUser}
              onRecordShareLink={handleRecordShareLink}
              onExpandComments={handleExpandComments}
              onOpenManga={handleOpenMangaReader}
              onOpenComposer={() => handleOpenComposer('compose')}
              onOpenDrafts={() => handleOpenComposer('drafts')}
              onReportTarget={setReportTargetDraft}
              isRestricted={isRestricted}
              onOpenModeration={() => {
                setUserReportsInitialTab('sanctions');
                setUserReportsOpen(true);
              }}
              feedError={feedError}
              onRetryFeed={() => setFeedSubKey((k) => k + 1)}
              actionError={actionError}
              onDismissActionError={() => setActionError(null)}
              hasMorePosts={hasMorePosts}
              loadingMorePosts={loadingMorePosts}
              onLoadMorePosts={handleLoadMorePosts}
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              series={filteredLibrary}
              allSeriesCount={library.length}
              filter={libraryFilter}
              onChangeFilter={setLibraryFilter}
              onOpenReader={handleOpenMangaReader}
              onToggleFavorite={handleToggleFavoriteManga}
              onDeleteSeries={handleDeleteMangaSeries}
              onAddSeries={handleAddMangaSeries}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsView
              alerts={alerts}
              onMarkAllRead={handleMarkAllAlertsRead}
              onOpenAlert={handleOpenAlert}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              preferences={preferences}
              posts={posts}
              library={library}
              onUpdateProfile={handleUpdateProfile}
              onDeletePost={handleDeletePost}
              onEditPost={handleStartEditPost}
              onPinPostToProfile={handlePinPostToProfile}
              draftsCount={drafts.length}
              onOpenDrafts={() => handleOpenComposer('drafts')}
              onClaimVerification={handleClaimVerification}
              onCreatorVerificationUpdated={(record) => {
                setVerificationMap((prev) => ({ ...prev, [record.uid]: record }));
              }}
              onRestoreMutedAndHidden={() =>
                updatePreferencesWithSync((prev) => ({
                  ...prev,
                  mutedHandles: [],
                  hiddenPostIds: [],
                }))
              }
              onSelectPostTab={() => setActiveTab('feed')}
              onManageCollections={(post) => setProfileSavePost(post)}
              onOpenPostInFeed={(postId) => {
                setActiveTab('feed');
                setHighlightedPostId(postId);
              }}
              onSignOut={handleSignOut}
              onOpenPrivacyPolicy={() => setPrivacyOpen(true)}
              onOpenTerms={() => setTermsOpen(true)}
              termsAccepted={effectiveTermsAccepted}
              onAcceptTerms={() => handleToggleAllConsent(true)}
              onOpenMyReports={() => {
                setUserReportsInitialTab('reports');
                setUserReportsOpen(true);
              }}
              myReportsBadge={mySafetyBadge}
            />
          )}
        </main>

        <RightDiscoveryRail
          trending={trending}
          preferences={preferences}
          activeHashtag={activeHashtag}
          spotlightManga={library[0]}
          onSelectHashtag={handleSelectHashtag}
          onOpenReader={handleOpenMangaReader}
          onOpenPrivacyPolicy={() => setPrivacyOpen(true)}
          onOpenTerms={() => setTermsOpen(true)}
        />
      </div>

      <MobileBottomNav
        activeTab={activeTab}
        unreadAlerts={unreadAlertsCount}
        onSelectTab={setActiveTab}
        onOpenComposer={() => handleOpenComposer('compose')}
      />

      <CreatePostModal
        isOpen={composerOpen}
        profile={profile}
        library={library}
        availablePosts={posts}
        editingPost={editingPost}
        drafts={drafts}
        initialTab={composerInitialTab}
        onClose={() => {
          setComposerOpen(false);
          setEditingPost(null);
        }}
        onSubmitPost={(input) => handleCreatePost(input)}
        onSubmitEdit={handleEditPostSubmit}
        onSaveDraft={handleSaveDraft}
        onDeleteDraft={handleDeleteDraft}
        onPublishDraftNow={(draft) => handlePublishDraftNow(draft)}
      />

      <ReportModal
        isOpen={reportTargetDraft !== null}
        target={reportTargetDraft}
        onClose={() => setReportTargetDraft(null)}
        onSubmitReport={handleSubmitModerationReport}
        onOpenModerationCenter={() => {
          setUserReportsInitialTab('reports');
          setUserReportsOpen(true);
        }}
      />

      <UserReportsModal
        isOpen={userReportsOpen}
        profile={profile}
        reports={myReports}
        sanctions={mySanctions}
        appeals={myAppeals}
        loading={userReportsLoading}
        initialTab={userReportsInitialTab}
        onClose={() => setUserReportsOpen(false)}
        onSubmitAdditionalInfo={handleSubmitAdditionalInfo}
        onSubmitAppeal={handleSubmitAppeal}
        onRefresh={() => {
          if (firebaseUser?.uid) {
            void loadUserSafetyData(firebaseUser.uid);
          }
        }}
      />

      <PrivacyPolicyModal
        isOpen={privacyOpen}
        accepted={effectivePrivacyAccepted}
        onAccept={handleAcceptPrivacyOnly}
        onClose={() => setPrivacyOpen(false)}
      />

      <TermsConditionsModal
        isOpen={termsOpen}
        accepted={effectiveTermsAccepted}
        onAccept={handleAcceptTermsOnly}
        onClose={() => setTermsOpen(false)}
      />

      <SaveCollectionModal
        isOpen={profileSavePost !== null}
        post={profileSavePost}
        collections={getEffectiveSavedCollections(preferences)}
        assignedCollectionIds={
          profileSavePost
            ? getCollectionsForPost(preferences, profileSavePost.id)
            : []
        }
        onToggleCollection={handleTogglePostInCollection}
        onCreateCollection={handleCreateCollection}
        onRemoveBookmark={handleRemoveBookmark}
        onClose={() => setProfileSavePost(null)}
      />

      <PublicProfileModal
        isOpen={publicProfileTarget !== null}
        target={publicProfileTarget}
        currentProfile={profile}
        preferences={preferences}
        posts={posts}
        verificationMap={verificationMap}
        onClose={() => setPublicProfileTarget(null)}
        onToggleFollow={(handle) =>
          updatePreferencesWithSync((prev) => toggleFollowHandle(prev, handle))
        }
        onMuteAuthor={(handle) =>
          updatePreferencesWithSync((prev) => muteHandle(prev, handle))
        }
        onFilterByAuthor={handleFilterByAuthor}
        onJumpToPost={(postId) => {
          setActiveTab('feed');
          setActiveHashtag(null);
          setSearchQuery('');
          setHighlightedPostId(postId);
        }}
        onReportUser={setReportTargetDraft}
      />

      {activeReaderManga && (
        <MangaReaderView
          manga={activeReaderManga}
          settings={readerSettings}
          onUpdatePage={handleUpdateMangaPage}
          onUpdateNote={handleUpdateMangaNote}
          onUpdateSettings={setReaderSettings}
          onClose={() => setActiveReaderMangaId(null)}
        />
      )}
      <OfflineIndicator />
    </div>
  );
}
