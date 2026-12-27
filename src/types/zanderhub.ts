export type AppTab = 'feed' | 'library' | 'alerts' | 'profile';

export type FeedMode = 'for-you' | 'following' | 'recent' | 'featured';

export type LibraryFilter = 'all' | 'reading' | 'favorites' | 'completed';

export type AvatarId = 'zander' | 'animelover' | 'kuro' | 'sakura';

export type ReactionType =
  | 'like'
  | 'epic'
  | 'funny'
  | 'surprised'
  | 'sad'
  | 'insightful';

export type ReactionCounts = Record<ReactionType, number>;

export type CommentSortMode = 'relevant' | 'recent' | 'popular';

export interface SavedCollection {
  id: string;
  name: string;
  isDefault?: boolean;
  createdAtMs?: number;
}

export interface SharedPostQuote {
  postId: string;
  author: string;
  handle: string;
  content: string;
  imageUrl?: string;
  authorVerifiedTier?: VerificationTier;
}

export interface PostReactionRecord {
  userId: string;
  userName: string;
  userHandle: string;
  avatarId: AvatarId;
  avatarImageUrl?: string;
  reaction: ReactionType;
  createdAtMs: number;
}

export type VerificationTier =
  | 'none'
  | 'diamond'
  | 'emerald'
  | 'ruby'
  | 'creator'
  | 'verified';

export interface VerificationRecord {
  uid: string;
  handle: string;
  verifiedTier: VerificationTier;
  badgeLabel?: string;
}

export interface PostComment {
  id: string;
  authorId?: string;
  author: string;
  handle: string;
  avatarId: AvatarId;
  avatarImageUrl?: string;
  authorVerifiedTier?: VerificationTier;
  text: string;
  imageUrls?: string[];
  parentCommentId?: string;
  replyToHandle?: string;
  likes: number;
  likedByMe: boolean;
  reactionCounts?: Partial<ReactionCounts>;
  myReaction?: ReactionType | null;
  mentions?: string[];
  createdAtMs?: number;
  editedAtMs?: number;
  createdAtLabel: string;
}

export type PostType =
  | 'discussion'
  | 'review'
  | 'theory'
  | 'question'
  | 'news'
  | 'art';

export type CommentPolicy = 'everyone' | 'followers' | 'disabled';

export interface PostSpoilerConfig {
  enabled: boolean;
  warningLabel?: string;
  hideText?: boolean;
  hideImages?: boolean;
}

export interface PostPollOption {
  id: string;
  label: string;
  votesCount: number;
}

export interface PostPoll {
  question?: string;
  options: PostPollOption[];
  expiresAtMs?: number;
}

export interface PostEditRevision {
  content: string;
  postType?: PostType;
  editedAtMs: number;
}

export interface PostDraftDoc {
  id: string;
  status: 'draft' | 'scheduled';
  content: string;
  postType: PostType;
  imageUrls: string[];
  imageAlts: string[];
  spoiler?: PostSpoilerConfig;
  poll?: {
    question?: string;
    options: string[];
    durationHours: number | null;
  };
  commentPolicy: CommentPolicy;
  linkedMangaId?: string;
  relatedPostIds?: string[];
  scheduledForMs?: number;
  updatedAtMs: number;
}

export interface CommunityPost {
  id: string;
  authorId?: string;
  author: string;
  handle: string;
  avatarId: AvatarId;
  avatarImageUrl?: string;
  authorVerifiedTier?: VerificationTier;
  timeAgo: string;
  createdAtMs: number;
  postType?: PostType;
  content: string;
  hashtags: string[];
  /** Up to 5 uploaded photo URLs (stored in Firebase Storage) */
  imageUrls: string[];
  imageAlts?: string[];
  spoiler?: PostSpoilerConfig;
  poll?: PostPoll;
  myPollVoteOptionId?: string | null;
  commentPolicy?: CommentPolicy;
  pinnedCommentId?: string;
  relatedPostIds?: string[];
  editedAtMs?: number;
  editHistory?: PostEditRevision[];
  likes: number;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  reactionsCount: number;
  reactedByMe: boolean;
  reactionCounts?: Partial<ReactionCounts>;
  myReaction?: ReactionType | null;
  sharesCount?: number;
  bookmarksCount?: number;
  reachCount?: number;
  quotedPost?: SharedPostQuote;
  comments: PostComment[];
  linkedMangaId?: string;
}

export interface RankedPostItem {
  post: CommunityPost;
  reason: string | null;
}

export interface MangaSeries {
  id: string;
  title: string;
  author: string;
  genre: string;
  hashtags: string[];
  chapterLabel: string;
  currentPage: number;
  totalPages: number;
  favorite: boolean;
  synopsis: string;
  accentColor: string;
  /** Optional real uploaded page images (1-indexed via pages[page - 1]) */
  pages?: string[];
  /** Optional cover image URL */
  coverImageUrl?: string;
  /** User reading notes keyed by page number */
  pageNotes?: Record<number, string>;
}

export interface ReaderSettings {
  spreadMode: 'double' | 'single';
  direction: 'rtl' | 'ltr';
  paperTone: 'crisp' | 'warm' | 'dim';
}

export type ActivityType =
  | 'like'
  | 'reaction'
  | 'comment'
  | 'reply'
  | 'mention'
  | 'share'
  | 'save'
  | 'release';

export interface NotificationItem {
  id: string;
  type: ActivityType;
  actor: string;
  actorUid?: string;
  actorHandle?: string;
  avatarId: AvatarId;
  actorAvatarImageUrl?: string;
  reactionType?: ReactionType;
  message: string;
  timeAgo: string;
  createdAtMs?: number;
  read: boolean;
  targetPostId?: string;
  targetCommentId?: string;
  targetMangaId?: string;
}

export interface UserProfile {
  uid?: string;
  email?: string;
  name: string;
  handle: string;
  handleKey?: string;
  bio: string;
  avatarId: AvatarId;
  avatarImageUrl?: string;
  favoriteAnime?: string;
  favoriteGenre?: string;
  handleLastChangedAtMs?: number;
  onboardingCompleted?: boolean;
  verifiedTier?: VerificationTier;
  verificationPostIds?: string[];
  verificationNote?: string;
  createdAtMs?: number;
  joinedLabel: string;
  termsAcceptedVersion?: string;
  termsAcceptedAtMs?: number;
  pinnedPostId?: string;
}

export interface UserPreferences {
  interests: string[];
  followedHandles: string[];
  mutedHandles: string[];
  hiddenPostIds: string[];
  tagAffinities: Record<string, number>;
  savedCollections?: SavedCollection[];
  savedPostCollections?: Record<string, string[]>;
}

export type ReportCategory =
  | 'harassment'
  | 'impersonation'
  | 'inappropriate'
  | 'discrimination'
  | 'spam'
  | 'fraud'
  | 'ip'
  | 'threats'
  | 'privacy'
  | 'other';

export type ReportStatus =
  | 'pending'
  | 'reviewing'
  | 'needs_info'
  | 'resolved'
  | 'rejected';

export type ReportTargetType = 'post' | 'comment' | 'user';

export type ReportPriority = 'low' | 'medium' | 'high' | 'urgent';

export type DisciplinaryMeasure =
  | 'none'
  | 'warning'
  | 'content_removal'
  | 'temp_restriction'
  | 'temp_suspension'
  | 'perm_suspension';

export interface ModerationReport {
  id: string;
  caseCode: string;
  reporterId: string;
  reporterHandle: string;
  targetType: ReportTargetType;
  targetId: string;
  postId?: string;
  commentId?: string;
  targetUid: string;
  targetAuthorName: string;
  targetHandle: string;
  targetVerifiedTier: VerificationTier;
  targetPreview: string;
  category: ReportCategory;
  priority: ReportPriority;
  status: ReportStatus;
  description: string;
  evidenceNote?: string;
  duplicateCount: number;
  flaggedAbuse?: boolean;
  assignedModeratorId?: string;
  assignedModeratorHandle?: string;
  infoRequestMessage?: string;
  additionalInfoResponse?: string;
  decisionMeasure?: DisciplinaryMeasure;
  decisionNote?: string;
  publicResolutionSummary?: string;
  createdAtMs: number;
  updatedAtMs: number;
  resolvedAtMs?: number;
}

export interface DisciplinarySanction {
  id: string;
  reportId: string;
  caseCode: string;
  targetUid: string;
  targetHandle: string;
  targetVerifiedTier: VerificationTier;
  measure: Exclude<DisciplinaryMeasure, 'none'>;
  reason: string;
  category: ReportCategory;
  moderatorUid: string;
  moderatorHandle: string;
  status: 'active' | 'expired' | 'overturned';
  durationHours?: number;
  expiresAtMs?: number;
  createdAtMs: number;
  overturnedAtMs?: number;
  overturnedByUid?: string;
}

export type AppealStatus = 'pending' | 'reviewing' | 'approved' | 'rejected';

export interface ModerationAppeal {
  id: string;
  sanctionId: string;
  reportId: string;
  caseCode: string;
  appellantId: string;
  appellantHandle: string;
  sanctionMeasure: Exclude<DisciplinaryMeasure, 'none'>;
  originalModeratorUid: string;
  reason: string;
  additionalInfo?: string;
  status: AppealStatus;
  reviewerUid?: string;
  reviewerHandle?: string;
  resolutionNote?: string;
  createdAtMs: number;
  resolvedAtMs?: number;
}

export interface ModerationAuditEntry {
  id: string;
  reportId?: string;
  appealId?: string;
  sanctionId?: string;
  caseCode: string;
  actorUid: string;
  actorHandle: string;
  actionType:
    | 'status_change'
    | 'sanction_applied'
    | 'content_removed'
    | 'appeal_resolved'
    | 'abuse_flagged';
  measure?: DisciplinaryMeasure;
  summary: string;
  targetHandle: string;
  createdAtMs: number;
}

export interface PublicProfileViewData {
  uid?: string;
  name: string;
  handle: string;
  handleKey: string;
  bio: string;
  avatarId: AvatarId;
  avatarImageUrl?: string;
  favoriteAnime?: string;
  favoriteGenre?: string;
  verifiedTier: VerificationTier;
  badgeLabel?: string;
  joinedLabel: string;
  pinnedPostId?: string;
  postsCount: number;
  reactionsReceivedCount: number;
  commentsReceivedCount: number;
  pinnedPost?: CommunityPost;
  recentPosts: CommunityPost[];
}

export interface DelegatedModerator {
  uid: string;
  handle: string;
  handleKey: string;
  active: boolean;
  role: 'moderator';
  grantedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}
