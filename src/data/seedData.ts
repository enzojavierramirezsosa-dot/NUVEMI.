import type {
  CommunityPost,
  MangaSeries,
  NotificationItem,
  ReaderSettings,
  UserPreferences,
  UserProfile,
} from '../types/zanderhub';
import { DEFAULT_SAVED_COLLECTIONS } from '../utils/sisLogic';

export const AVAILABLE_INTEREST_TOPICS = [
  '#OnePiece',
  '#DragonBall',
  '#JujutsuKaisen',
  '#SoloLeveling',
  '#Seinen',
  '#Shonen',
  '#Manga',
  '#AnimeTalk',
  '#Recomendaciones',
];

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Invitado',
  handle: '@invitado',
  bio: '',
  avatarId: 'zander',
  onboardingCompleted: false,
  joinedLabel: 'Miembro de Nuvemi',
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  interests: ['#OnePiece', '#Manga'],
  followedHandles: [],
  mutedHandles: [],
  hiddenPostIds: [],
  tagAffinities: {},
  savedCollections: DEFAULT_SAVED_COLLECTIONS,
  savedPostCollections: {},
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  spreadMode: 'double',
  direction: 'rtl',
  paperTone: 'crisp',
};

/**
 * Only posts actually published by real users appear in the feed.
 */
export const SEED_POSTS: CommunityPost[] = [];

/**
 * Only readings/mangas added or imported by users appear in the library.
 */
export const SEED_LIBRARY: MangaSeries[] = [];

export const SEED_ALERTS: NotificationItem[] = [];
