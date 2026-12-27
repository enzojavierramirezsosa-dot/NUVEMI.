import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  storage,
} from '../firebase';
import type {
  CommentPolicy,
  CommunityPost,
  MangaSeries,
  PostComment,
  PostEditRevision,
  PostPoll,
  PostSpoilerConfig,
  PostType,
  ReactionCounts,
  SharedPostQuote,
  UserPreferences,
  UserProfile,
  VerificationRecord,
  VerificationTier,
} from '../types/zanderhub';
import { DEFAULT_PREFERENCES } from '../data/seedData';
import {
  canEmailClaimHandle,
  extractHandleKey,
  getEffectiveVerificationTier,
} from '../utils/zanderLogic';
import {
  DEFAULT_SAVED_COLLECTIONS,
  emptyReactionCounts,
  normalizeReactionCounts,
} from '../utils/sisLogic';
import { isHttpsMediaUrl } from '../utils/publishingLogic';

export const PUBLIC_POSTS_PAGE_SIZE = 25;
export type PostCursorDoc = QueryDocumentSnapshot<DocumentData>;

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Ahora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `Hace ${diffDays} d`;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFromZanderHub(): Promise<void> {
  await signOut(auth);
}

export async function checkHandleAvailability(
  rawHandle: string,
  currentUid: string | undefined,
  userEmail: string | null | undefined
): Promise<{ available: boolean; reason: string | null; handleKey: string }> {
  const handleKey = extractHandleKey(rawHandle);
  if (
    handleKey.length < 2 ||
    handleKey.length > 30 ||
    !/^[a-z0-9_.-]+$/.test(handleKey)
  ) {
    return {
      available: false,
      handleKey,
      reason:
        'Usa entre 2 y 30 caracteres sin espacios (letras, números, . o _).',
    };
  }

  const exclusivity = canEmailClaimHandle(handleKey, userEmail);
  if (!exclusivity.allowed) {
    return {
      available: false,
      handleKey,
      reason: exclusivity.reason,
    };
  }

  const path = `usernames/${handleKey}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', handleKey));
    if (!snap.exists()) {
      return { available: true, handleKey, reason: null };
    }
    const data = snap.data() as { uid?: string };
    if (currentUid && data.uid === currentUid) {
      return { available: true, handleKey, reason: null };
    }
    return {
      available: false,
      handleKey,
      reason: `El nombre de usuario @${handleKey} ya está en uso por otra persona.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function parseVerificationTier(raw: unknown): VerificationTier {
  if (
    raw === 'creator' ||
    raw === 'diamond' ||
    raw === 'emerald' ||
    raw === 'ruby'
  ) {
    return raw;
  }
  if (raw === 'verified') return 'diamond';
  return 'none';
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const [snap, verSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'verifications', uid)).catch(() => null),
    ]);
    if (!snap.exists()) return null;
    const data = snap.data();
    const verData = verSnap && verSnap.exists() ? verSnap.data() : null;
    const email = typeof data.email === 'string' ? data.email : undefined;
    const rawTier = verData
      ? parseVerificationTier(verData.verifiedTier)
      : parseVerificationTier(data.verifiedTier);
    const verifiedTier = getEffectiveVerificationTier({
      email,
      verifiedTier: rawTier,
    });
    const createdAtMs =
      data.createdAt && typeof data.createdAt.toMillis === 'function'
        ? (data.createdAt.toMillis() as number)
        : undefined;
    const mappedProfile: UserProfile = {
      uid: String(data.uid ?? uid),
      email,
      name: String(data.name ?? 'Usuario').slice(0, 60),
      handle: String(data.handle ?? '@usuario').slice(0, 32),
      handleKey: typeof data.handleKey === 'string' ? data.handleKey : undefined,
      bio: typeof data.bio === 'string' ? data.bio : '',
      avatarId:
        data.avatarId === 'animelover' ||
        data.avatarId === 'kuro' ||
        data.avatarId === 'sakura'
          ? data.avatarId
          : 'zander',
      avatarImageUrl:
        typeof data.avatarImageUrl === 'string' && data.avatarImageUrl
          ? data.avatarImageUrl
          : undefined,
      favoriteAnime:
        typeof data.favoriteAnime === 'string' && data.favoriteAnime
          ? data.favoriteAnime
          : undefined,
      favoriteGenre:
        typeof data.favoriteGenre === 'string' && data.favoriteGenre
          ? data.favoriteGenre
          : undefined,
      handleLastChangedAtMs:
        typeof data.handleLastChangedAtMs === 'number'
          ? data.handleLastChangedAtMs
          : 0,
      onboardingCompleted: Boolean(data.onboardingCompleted),
      verifiedTier,
      verificationPostIds: Array.isArray(data.verificationPostIds)
        ? data.verificationPostIds.map(String).slice(0, 7)
        : undefined,
      verificationNote:
        verData && typeof verData.badgeLabel === 'string'
          ? verData.badgeLabel
          : undefined,
      createdAtMs,
      joinedLabel: String(data.joinedLabel ?? 'Miembro de Nuvemi'),
      termsAcceptedVersion:
        typeof data.termsAcceptedVersion === 'string'
          ? data.termsAcceptedVersion
          : undefined,
      termsAcceptedAtMs:
        typeof data.termsAcceptedAtMs === 'number'
          ? data.termsAcceptedAtMs
          : undefined,
      pinnedPostId:
        typeof data.pinnedPostId === 'string' && data.pinnedPostId
          ? data.pinnedPostId
          : undefined,
    };
    if (mappedProfile.onboardingCompleted) {
      void ensurePublicProfileSynced(uid, mappedProfile);
    }
    return mappedProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function buildProfilePayload(
  uid: string,
  email: string,
  profile: UserProfile,
  includeCreatedAt: boolean
) {
  const handleKey = extractHandleKey(profile.handle);
  const verifiedTier = getEffectiveVerificationTier({
    email,
    verifiedTier: profile.verifiedTier,
  });
  const payload: Record<string, unknown> = {
    uid,
    email: email.slice(0, 200),
    name: profile.name.trim().slice(0, 60),
    handle: `@${handleKey}`,
    handleKey,
    bio: (profile.bio ?? '').trim().slice(0, 300),
    avatarId: profile.avatarId,
    handleLastChangedAtMs: Math.max(0, Math.round(profile.handleLastChangedAtMs ?? 0)),
    onboardingCompleted: true,
    verifiedTier,
    joinedLabel: profile.joinedLabel.slice(0, 40),
    updatedAt: serverTimestamp(),
  };

  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (profile.avatarImageUrl) {
    payload.avatarImageUrl = profile.avatarImageUrl.slice(0, 45000);
  } else if (!includeCreatedAt) {
    payload.avatarImageUrl = deleteField();
  }
  if (profile.favoriteAnime?.trim()) {
    payload.favoriteAnime = profile.favoriteAnime.trim().slice(0, 80);
  } else if (!includeCreatedAt) {
    payload.favoriteAnime = deleteField();
  }
  if (profile.favoriteGenre?.trim()) {
    payload.favoriteGenre = profile.favoriteGenre.trim().slice(0, 40);
  } else if (!includeCreatedAt) {
    payload.favoriteGenre = deleteField();
  }
  if (profile.termsAcceptedVersion?.trim()) {
    payload.termsAcceptedVersion = profile.termsAcceptedVersion.trim().slice(0, 20);
  }
  if (typeof profile.termsAcceptedAtMs === 'number' && profile.termsAcceptedAtMs >= 0) {
    payload.termsAcceptedAtMs = Math.round(profile.termsAcceptedAtMs);
  }
  if (profile.pinnedPostId?.trim()) {
    payload.pinnedPostId = profile.pinnedPostId.trim().slice(0, 128);
  }
  return payload;
}

function buildPublicProfilePayload(
  uid: string,
  profile: UserProfile,
  email?: string
): Record<string, unknown> {
  const handleKey = extractHandleKey(profile.handle);
  const verifiedTier = getEffectiveVerificationTier({
    email: email ?? profile.email,
    verifiedTier: profile.verifiedTier,
  });
  const payload: Record<string, unknown> = {
    uid,
    name: profile.name.trim().slice(0, 60),
    handle: `@${handleKey}`,
    handleKey,
    bio: (profile.bio ?? '').trim().slice(0, 300),
    avatarId: profile.avatarId,
    verifiedTier,
    joinedLabel: profile.joinedLabel.slice(0, 40),
    updatedAt: serverTimestamp(),
  };
  if (profile.avatarImageUrl) {
    payload.avatarImageUrl = profile.avatarImageUrl.slice(0, 45000);
  }
  if (profile.favoriteAnime?.trim()) {
    payload.favoriteAnime = profile.favoriteAnime.trim().slice(0, 80);
  }
  if (profile.favoriteGenre?.trim()) {
    payload.favoriteGenre = profile.favoriteGenre.trim().slice(0, 40);
  }
  if (profile.pinnedPostId?.trim()) {
    payload.pinnedPostId = profile.pinnedPostId.trim().slice(0, 128);
  }
  return payload;
}

async function ensurePublicProfileSynced(
  uid: string,
  profile: UserProfile
): Promise<void> {
  try {
    const refDoc = doc(db, 'publicProfiles', uid);
    const existing = await getDoc(refDoc);
    if (!existing.exists()) {
      await setDoc(refDoc, buildPublicProfilePayload(uid, profile));
    }
  } catch {
    // Non-blocking public profile backfill
  }
}

export async function fetchPublicProfileByUidOrHandle(params: {
  uid?: string;
  handle?: string;
}): Promise<{
  publicProfileDoc: Partial<UserProfile> | null;
  verificationRecord: VerificationRecord | null;
  resolvedUid?: string;
}> {
  let resolvedUid = params.uid?.trim() || undefined;
  const handleKey = params.handle ? extractHandleKey(params.handle) : '';

  if (!resolvedUid && handleKey && /^[a-z0-9_.-]{2,30}$/.test(handleKey)) {
    try {
      const unameSnap = await getDoc(doc(db, 'usernames', handleKey));
      if (unameSnap.exists()) {
        const uData = unameSnap.data() as { uid?: string };
        if (typeof uData.uid === 'string' && uData.uid) {
          resolvedUid = uData.uid;
        }
      }
    } catch {
      // Best-effort handle lookup
    }
  }

  if (!resolvedUid) {
    return { publicProfileDoc: null, verificationRecord: null };
  }

  const [pubSnap, verSnap] = await Promise.all([
    getDoc(doc(db, 'publicProfiles', resolvedUid)).catch(() => null),
    getDoc(doc(db, 'verifications', resolvedUid)).catch(() => null),
  ]);

  let publicProfileDoc: Partial<UserProfile> | null = null;
  if (pubSnap && pubSnap.exists()) {
    const data = pubSnap.data();
    publicProfileDoc = {
      uid: String(data.uid ?? resolvedUid),
      name: typeof data.name === 'string' ? data.name : undefined,
      handle: typeof data.handle === 'string' ? data.handle : undefined,
      handleKey: typeof data.handleKey === 'string' ? data.handleKey : undefined,
      bio: typeof data.bio === 'string' ? data.bio : '',
      avatarId:
        data.avatarId === 'animelover' ||
        data.avatarId === 'kuro' ||
        data.avatarId === 'sakura'
          ? data.avatarId
          : 'zander',
      avatarImageUrl:
        typeof data.avatarImageUrl === 'string' && data.avatarImageUrl
          ? data.avatarImageUrl
          : undefined,
      favoriteAnime:
        typeof data.favoriteAnime === 'string' && data.favoriteAnime
          ? data.favoriteAnime
          : undefined,
      favoriteGenre:
        typeof data.favoriteGenre === 'string' && data.favoriteGenre
          ? data.favoriteGenre
          : undefined,
      verifiedTier: parseVerificationTier(data.verifiedTier),
      joinedLabel:
        typeof data.joinedLabel === 'string' ? data.joinedLabel : undefined,
      pinnedPostId:
        typeof data.pinnedPostId === 'string' && data.pinnedPostId
          ? data.pinnedPostId
          : undefined,
    };
  }

  let verificationRecord: VerificationRecord | null = null;
  if (verSnap && verSnap.exists()) {
    const verData = verSnap.data();
    verificationRecord = {
      uid: resolvedUid,
      handle: String(verData.handle ?? params.handle ?? ''),
      verifiedTier: parseVerificationTier(verData.verifiedTier),
      badgeLabel:
        typeof verData.badgeLabel === 'string' ? verData.badgeLabel : undefined,
    };
  }

  return { publicProfileDoc, verificationRecord, resolvedUid };
}

export async function completeUserOnboarding(
  user: User,
  profile: UserProfile
): Promise<UserProfile> {
  const uid = user.uid;
  const email = user.email ?? '';
  const handleKey = extractHandleKey(profile.handle);

  const availability = await checkHandleAvailability(handleKey, uid, email);
  if (!availability.available) {
    throw new Error(availability.reason || 'Nombre de usuario no disponible.');
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'usernames', handleKey), {
    uid,
    handle: `@${handleKey}`,
    createdAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'users', uid),
    buildProfilePayload(uid, email, profile, true)
  );
  batch.set(
    doc(db, 'publicProfiles', uid),
    buildPublicProfilePayload(uid, profile, email)
  );
  batch.set(doc(db, 'users', uid, 'preferences', 'settings'), {
    ownerId: uid,
    interests: DEFAULT_PREFERENCES.interests,
    followedHandles: [],
    mutedHandles: [],
    hiddenPostIds: [],
    tagAffinities: {},
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      ...profile,
      uid,
      email,
      handle: `@${handleKey}`,
      handleKey,
      handleLastChangedAtMs: 0,
      onboardingCompleted: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveUpdatedProfileRemote(
  uid: string,
  email: string,
  previousProfile: UserProfile,
  nextProfile: UserProfile,
  ownPostIds: string[]
): Promise<void> {
  const oldKey = extractHandleKey(previousProfile.handle);
  const newKey = extractHandleKey(nextProfile.handle);
  const isHandleChanged = oldKey !== newKey;

  if (isHandleChanged) {
    const check = await checkHandleAvailability(newKey, uid, email);
    if (!check.available) {
      throw new Error(check.reason || 'Nombre de usuario no disponible.');
    }
  }

  const batch = writeBatch(db);
  if (isHandleChanged) {
    if (oldKey) {
      batch.delete(doc(db, 'usernames', oldKey));
    }
    batch.set(doc(db, 'usernames', newKey), {
      uid,
      handle: `@${newKey}`,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(
    doc(db, 'users', uid),
    buildProfilePayload(uid, email, nextProfile, false),
    { merge: true }
  );
  batch.set(
    doc(db, 'publicProfiles', uid),
    buildPublicProfilePayload(uid, nextProfile, email)
  );

  const effectiveTier = getEffectiveVerificationTier({
    email,
    verifiedTier: nextProfile.verifiedTier,
  });

  for (const postId of ownPostIds.slice(0, 40)) {
    const postPatch: Record<string, unknown> = {
      author: nextProfile.name.trim().slice(0, 60),
      handle: `@${newKey}`,
      authorVerifiedTier: effectiveTier,
      updatedAt: serverTimestamp(),
      avatarImageUrl: nextProfile.avatarImageUrl
        ? nextProfile.avatarImageUrl.slice(0, 45000)
        : deleteField(),
    };
    batch.update(doc(db, 'posts', postId), postPatch);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function acceptLegalTermsRemote(
  uid: string,
  version: string,
  acceptedAtMs: number
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      termsAcceptedVersion: version.slice(0, 20),
      termsAcceptedAtMs: Math.max(0, Math.round(acceptedAtMs)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimDiamondVerificationRemote(
  uid: string,
  handle: string,
  proofPostIds: string[],
  ownPostIds: string[]
): Promise<void> {
  const proofSlice = proofPostIds.slice(0, 7);
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'verifications', uid),
    {
      uid,
      handle: handle.trim().toLowerCase().slice(0, 32),
      verifiedTier: 'diamond',
      proofPostIds: proofSlice,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  batch.update(doc(db, 'users', uid), {
    verifiedTier: 'diamond',
    verificationPostIds: proofSlice,
    updatedAt: serverTimestamp(),
  });

  for (const postId of ownPostIds.slice(0, 40)) {
    batch.update(doc(db, 'posts', postId), {
      authorVerifiedTier: 'diamond',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    await updateDoc(doc(db, 'publicProfiles', uid), {
      verifiedTier: 'diamond',
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function lookupUserByHandleForCreator(
  rawHandle: string
): Promise<VerificationRecord | null> {
  const handleKey = extractHandleKey(rawHandle);
  if (!handleKey || !/^[a-z0-9_.-]{2,30}$/.test(handleKey)) {
    return null;
  }

  const usernamePath = `usernames/${handleKey}`;
  try {
    const unameSnap = await getDoc(doc(db, 'usernames', handleKey));
    if (!unameSnap.exists()) return null;
    const unameData = unameSnap.data() as { uid?: string; handle?: string };
    if (!unameData.uid) return null;

    const verSnap = await getDoc(doc(db, 'verifications', unameData.uid)).catch(
      () => null
    );
    const verData = verSnap && verSnap.exists() ? verSnap.data() : null;
    return {
      uid: unameData.uid,
      handle: String(unameData.handle ?? `@${handleKey}`),
      verifiedTier: verData
        ? parseVerificationTier(verData.verifiedTier)
        : 'none',
      badgeLabel:
        verData && typeof verData.badgeLabel === 'string'
          ? verData.badgeLabel
          : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, usernamePath);
  }
}

export async function grantVerificationByCreatorRemote(params: {
  targetUid: string;
  targetHandle: string;
  nextTier: 'none' | 'diamond' | 'emerald' | 'ruby' | 'creator';
  badgeLabel?: string;
  grantorUid: string;
}): Promise<VerificationRecord> {
  const path = `verifications/${params.targetUid}`;
  const cleanLabel = params.badgeLabel?.trim().slice(0, 80);
  const cleanHandle = params.targetHandle.trim().toLowerCase().slice(0, 32);
  const payload: Record<string, unknown> = {
    uid: params.targetUid,
    handle: cleanHandle,
    verifiedTier: params.nextTier,
    grantedBy: params.grantorUid,
    updatedAt: serverTimestamp(),
  };
  if (cleanLabel) {
    payload.badgeLabel = cleanLabel;
  } else {
    payload.badgeLabel = deleteField();
  }

  try {
    await setDoc(doc(db, 'verifications', params.targetUid), payload, {
      merge: true,
    });
    return {
      uid: params.targetUid,
      handle: cleanHandle,
      verifiedTier: params.nextTier,
      badgeLabel: cleanLabel,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listCreatorGrantedVerifications(): Promise<
  VerificationRecord[]
> {
  const path = 'verifications';
  try {
    const q = query(collection(db, path), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          handle: String(data.handle ?? '@usuario'),
          verifiedTier: parseVerificationTier(data.verifiedTier),
          badgeLabel:
            typeof data.badgeLabel === 'string' ? data.badgeLabel : undefined,
        };
      })
      .filter((item) => item.verifiedTier !== 'none');
  } catch {
    return [];
  }
}

export async function fetchVerificationRecordsByUids(
  uids: string[]
): Promise<Record<string, VerificationRecord>> {
  const uniqueUids = Array.from(
    new Set(uids.map((id) => id.trim()).filter((id) => id.length > 0))
  ).slice(0, 30);
  if (uniqueUids.length === 0) return {};

  const entries = await Promise.all(
    uniqueUids.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'verifications', uid));
        if (!snap.exists()) return null;
        const data = snap.data();
        return [
          uid,
          {
            uid,
            handle: String(data.handle ?? ''),
            verifiedTier: parseVerificationTier(data.verifiedTier),
            badgeLabel:
              typeof data.badgeLabel === 'string' ? data.badgeLabel : undefined,
          } satisfies VerificationRecord,
        ] as const;
      } catch {
        return null;
      }
    })
  );

  const result: Record<string, VerificationRecord> = {};
  for (const entry of entries) {
    if (entry) {
      result[entry[0]] = entry[1];
    }
  }
  return result;
}

export async function syncCreatorVerificationRemote(
  uid: string,
  handle?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      verifiedTier: 'creator',
      updatedAt: serverTimestamp(),
    });
    if (handle) {
      await setDoc(
        doc(db, 'verifications', uid),
        {
          uid,
          handle: handle.trim().toLowerCase().slice(0, 32),
          verifiedTier: 'creator',
          badgeLabel: 'Creador oficial de Nuvemi',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch {
    // Non-blocking backfill for legacy creator account doc
  }
}

export async function uploadPostImageToStorage(
  uid: string,
  postId: string,
  blob: Blob,
  imageIndex?: number
): Promise<string> {
  const fileName =
    typeof imageIndex === 'number' && imageIndex > 0
      ? `${postId}_${imageIndex}.jpg`
      : `${postId}.jpg`;
  try {
    const fileRef = ref(storage, `posts/${uid}/${fileName}`);
    await uploadBytes(fileRef, blob, {
      contentType: blob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(fileRef);
  } catch {
    throw new Error(
      'No pudimos subir la imagen a Storage. Verifica tu conexión e inténtalo de nuevo.'
    );
  }
}

export async function uploadAvatarToStorage(
  uid: string,
  blob: Blob
): Promise<string> {
  try {
    const fileRef = ref(storage, `avatars/${uid}/avatar_${Date.now()}.jpg`);
    await uploadBytes(fileRef, blob, {
      contentType: blob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(fileRef);
  } catch {
    throw new Error(
      'No pudimos subir la foto de perfil a Storage. Inténtalo de nuevo.'
    );
  }
}

export async function uploadLibraryPageToStorage(
  uid: string,
  mangaId: string,
  pageIndex: number,
  blob: Blob
): Promise<string> {
  try {
    const fileRef = ref(storage, `posts/${uid}/lib_${mangaId}_p${pageIndex}.jpg`);
    await uploadBytes(fileRef, blob, {
      contentType: blob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(fileRef);
  } catch {
    throw new Error(
      'No pudimos subir las páginas del tomo a la nube. Verifica tu conexión.'
    );
  }
}

function mapPostSnapshotDoc(
  d: QueryDocumentSnapshot<DocumentData>
): CommunityPost {
  const data = d.data();
  const createdAtMs =
    typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now();
  const legacyFirstPart =
    Array.isArray(data.threadItems) &&
    data.threadItems.length > 0 &&
    data.threadItems[0] &&
    typeof data.threadItems[0] === 'object'
      ? (data.threadItems[0] as Record<string, unknown>)
      : null;
  const normalizedContent =
    String(data.content ?? '').trim() ||
    (legacyFirstPart && typeof legacyFirstPart.text === 'string'
      ? legacyFirstPart.text.trim()
      : '');
  const rawImages = Array.isArray(data.imageUrls)
    ? data.imageUrls.map(String).filter(Boolean)
    : [];
  const fallbackPartImg =
    rawImages.length === 0 &&
    legacyFirstPart &&
    typeof legacyFirstPart.imageUrl === 'string' &&
    legacyFirstPart.imageUrl.trim()
      ? [legacyFirstPart.imageUrl.trim()]
      : [];
  const rawReactionCounts =
    data.reactionCounts && typeof data.reactionCounts === 'object'
      ? (data.reactionCounts as Partial<ReactionCounts>)
      : undefined;
  const likesCount = typeof data.likesCount === 'number' ? data.likesCount : 0;
  const reactionsCount =
    typeof data.reactionsCount === 'number' ? data.reactionsCount : 0;
  const normalizedCounts = normalizeReactionCounts(
    rawReactionCounts,
    likesCount,
    reactionsCount
  );
  const rawQuoted =
    data.quotedPost && typeof data.quotedPost === 'object'
      ? (data.quotedPost as Record<string, unknown>)
      : null;
  const quotedPost: SharedPostQuote | undefined =
    rawQuoted && typeof rawQuoted.postId === 'string'
      ? {
          postId: rawQuoted.postId,
          author: String(rawQuoted.author ?? 'Usuario'),
          handle: String(rawQuoted.handle ?? '@usuario'),
          content: String(rawQuoted.content ?? ''),
          imageUrl:
            typeof rawQuoted.imageUrl === 'string'
              ? rawQuoted.imageUrl
              : undefined,
          authorVerifiedTier: parseVerificationTier(
            rawQuoted.authorVerifiedTier
          ),
        }
      : undefined;

  const parsePostType = (raw: unknown): PostType => {
    if (
      raw === 'discussion' ||
      raw === 'review' ||
      raw === 'theory' ||
      raw === 'question' ||
      raw === 'news' ||
      raw === 'art'
    ) {
      return raw;
    }
    return 'discussion';
  };

  const parseCommentPolicy = (raw: unknown): CommentPolicy => {
    if (raw === 'followers' || raw === 'disabled') return raw;
    return 'everyone';
  };

  const parseSpoiler = (raw: unknown): PostSpoilerConfig | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const sp = raw as Record<string, unknown>;
    if (sp.enabled !== true) return undefined;
    return {
      enabled: true,
      warningLabel:
        typeof sp.warningLabel === 'string' && sp.warningLabel.trim()
          ? sp.warningLabel.trim().slice(0, 80)
          : undefined,
      hideText: sp.hideText !== false,
      hideImages: sp.hideImages !== false,
    };
  };

  const parsePoll = (raw: unknown): PostPoll | undefined => {
    if (!raw || typeof raw !== 'object') return undefined;
    const p = raw as Record<string, unknown>;
    if (!Array.isArray(p.options) || p.options.length < 2) return undefined;
    const options = p.options
      .slice(0, 4)
      .map((opt, idx) => {
        if (!opt || typeof opt !== 'object') return null;
        const o = opt as Record<string, unknown>;
        const label = typeof o.label === 'string' ? o.label.trim() : '';
        if (!label) return null;
        return {
          id: typeof o.id === 'string' && o.id ? o.id : `opt-${idx + 1}`,
          label: label.slice(0, 80),
          votesCount:
            typeof o.votesCount === 'number' && o.votesCount >= 0
              ? Math.round(o.votesCount)
              : 0,
        };
      })
      .filter((o): o is PostPoll['options'][number] => o !== null);
    if (options.length < 2) return undefined;
    return {
      question:
        typeof p.question === 'string' && p.question.trim()
          ? p.question.trim().slice(0, 140)
          : undefined,
      options,
      expiresAtMs:
        typeof p.expiresAtMs === 'number' && p.expiresAtMs > 0
          ? p.expiresAtMs
          : undefined,
    };
  };

  const parseEditHistory = (raw: unknown): PostEditRevision[] | undefined => {
    if (!Array.isArray(raw) || raw.length === 0) return undefined;
    const items: PostEditRevision[] = [];
    for (const entry of raw.slice(0, 10)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      if (typeof e.content !== 'string' || typeof e.editedAtMs !== 'number') {
        continue;
      }
      items.push({
        content: e.content,
        postType: e.postType ? parsePostType(e.postType) : undefined,
        editedAtMs: e.editedAtMs,
      });
    }
    return items.length > 0 ? items : undefined;
  };

  return {
    id: d.id,
    authorId: typeof data.authorId === 'string' ? data.authorId : undefined,
    author: String(data.author ?? 'Usuario'),
    handle: String(data.handle ?? '@usuario'),
    avatarId:
      data.avatarId === 'animelover' ||
      data.avatarId === 'kuro' ||
      data.avatarId === 'sakura'
        ? data.avatarId
        : 'zander',
    avatarImageUrl:
      typeof data.avatarImageUrl === 'string'
        ? data.avatarImageUrl
        : undefined,
    authorVerifiedTier: parseVerificationTier(data.authorVerifiedTier),
    timeAgo: formatRelativeTime(createdAtMs),
    createdAtMs,
    postType: parsePostType(data.postType),
    content: normalizedContent,
    hashtags: Array.isArray(data.hashtags)
      ? data.hashtags.map(String).slice(0, 10)
      : [],
    imageUrls: (rawImages.length > 0 ? rawImages : fallbackPartImg).slice(0, 5),
    imageAlts: Array.isArray(data.imageAlts)
      ? data.imageAlts.map(String).slice(0, 5)
      : undefined,
    spoiler: parseSpoiler(data.spoiler),
    poll: parsePoll(data.poll),
    commentPolicy: parseCommentPolicy(data.commentPolicy),
    pinnedCommentId:
      typeof data.pinnedCommentId === 'string' && data.pinnedCommentId
        ? data.pinnedCommentId
        : undefined,
    relatedPostIds: Array.isArray(data.relatedPostIds)
      ? data.relatedPostIds.map(String).filter(Boolean).slice(0, 3)
      : undefined,
    editedAtMs:
      typeof data.editedAtMs === 'number' ? data.editedAtMs : undefined,
    editHistory: parseEditHistory(data.editHistory),
    likes: normalizedCounts.like,
    likedByMe: false,
    bookmarkedByMe: false,
    reactionsCount,
    reactedByMe: false,
    reactionCounts: normalizedCounts,
    myReaction: null,
    sharesCount:
      typeof data.sharesCount === 'number' ? data.sharesCount : 0,
    bookmarksCount:
      typeof data.bookmarksCount === 'number' ? data.bookmarksCount : 0,
    reachCount:
      typeof data.reachCount === 'number' ? data.reachCount : 0,
    quotedPost,
    comments: [],
    linkedMangaId:
      typeof data.linkedMangaId === 'string'
        ? data.linkedMangaId
        : undefined,
  };
}

export function subscribePublicPosts(
  onPosts: (
    posts: CommunityPost[],
    lastDoc: PostCursorDoc | null,
    hasMore: boolean
  ) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'posts';
  const q = query(
    collection(db, path),
    where('visibility', '==', 'public'),
    orderBy('createdAtMs', 'desc'),
    limit(PUBLIC_POSTS_PAGE_SIZE)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const mapped = snapshot.docs.map(mapPostSnapshotDoc);
      const lastDoc =
        snapshot.docs.length > 0
          ? snapshot.docs[snapshot.docs.length - 1]
          : null;
      onPosts(mapped, lastDoc, snapshot.docs.length === PUBLIC_POSTS_PAGE_SIZE);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function fetchOlderPublicPostsPage(
  cursorDoc: PostCursorDoc,
  pageSize = PUBLIC_POSTS_PAGE_SIZE
): Promise<{
  posts: CommunityPost[];
  lastDoc: PostCursorDoc | null;
  hasMore: boolean;
}> {
  const path = 'posts';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      orderBy('createdAtMs', 'desc'),
      startAfter(cursorDoc),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    return {
      posts: snap.docs.map(mapPostSnapshotDoc),
      lastDoc:
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPostInFirestore(
  uid: string,
  post: CommunityPost
): Promise<void> {
  const path = `posts/${post.id}`;
  const cleanImageUrls = post.imageUrls.slice(0, 5).map((u) => u.trim());
  if (cleanImageUrls.some((u) => !isHttpsMediaUrl(u))) {
    throw new Error('Las imágenes de la publicación deben subirse primero a Storage.');
  }
  const payload: Record<string, unknown> = {
    authorId: uid,
    author: post.author.trim().slice(0, 60),
    handle: post.handle.trim().toLowerCase().slice(0, 32),
    avatarId: post.avatarId,
    authorVerifiedTier: parseVerificationTier(post.authorVerifiedTier),
    postType: post.postType ?? 'discussion',
    commentPolicy: post.commentPolicy ?? 'everyone',
    content: post.content.trim().slice(0, 1000),
    hashtags: post.hashtags.slice(0, 10),
    imageUrls: cleanImageUrls,
    likesCount: Math.max(0, Math.round(post.likes)),
    reactionsCount: Math.max(0, Math.round(post.reactionsCount)),
    reactionCounts: normalizeReactionCounts(
      post.reactionCounts,
      post.likes,
      post.reactionsCount
    ),
    sharesCount: Math.max(0, Math.round(post.sharesCount ?? 0)),
    bookmarksCount: Math.max(0, Math.round(post.bookmarksCount ?? 0)),
    reachCount: Math.max(0, Math.round(post.reachCount ?? 1)),
    visibility: 'public',
    createdAtMs: post.createdAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (post.avatarImageUrl) {
    payload.avatarImageUrl = post.avatarImageUrl.slice(0, 45000);
  }
  if (post.linkedMangaId) {
    payload.linkedMangaId = post.linkedMangaId.slice(0, 128);
  }
  if (
    cleanImageUrls.length > 0 &&
    post.imageAlts &&
    post.imageAlts.some((a) => a.trim().length > 0)
  ) {
    payload.imageAlts = cleanImageUrls.map((_, idx) =>
      (post.imageAlts?.[idx] ?? '').trim().slice(0, 220)
    );
  }
  if (post.spoiler?.enabled) {
    const sp: Record<string, unknown> = {
      enabled: true,
      hideText: post.spoiler.hideText !== false,
      hideImages: post.spoiler.hideImages !== false,
    };
    if (post.spoiler.warningLabel?.trim()) {
      sp.warningLabel = post.spoiler.warningLabel.trim().slice(0, 80);
    }
    payload.spoiler = sp;
  }
  if (post.poll && post.poll.options.length >= 2) {
    const pollPayload: Record<string, unknown> = {
      options: post.poll.options.slice(0, 4).map((opt, idx) => ({
        id: opt.id || `opt-${idx + 1}`,
        label: opt.label.trim().slice(0, 80),
        votesCount: Math.max(0, Math.round(opt.votesCount ?? 0)),
      })),
    };
    if (post.poll.question?.trim()) {
      pollPayload.question = post.poll.question.trim().slice(0, 140);
    }
    if (typeof post.poll.expiresAtMs === 'number' && post.poll.expiresAtMs > 0) {
      pollPayload.expiresAtMs = Math.round(post.poll.expiresAtMs);
    }
    payload.poll = pollPayload;
  }
  if (post.relatedPostIds && post.relatedPostIds.length > 0) {
    payload.relatedPostIds = post.relatedPostIds
      .filter((id) => id && id !== post.id)
      .slice(0, 3);
  }
  if (post.quotedPost) {
    const q: Record<string, unknown> = {
      postId: post.quotedPost.postId.slice(0, 128),
      author: post.quotedPost.author.trim().slice(0, 60),
      handle: post.quotedPost.handle.trim().toLowerCase().slice(0, 32),
      content: post.quotedPost.content.trim().slice(0, 260),
    };
    if (post.quotedPost.imageUrl && isHttpsMediaUrl(post.quotedPost.imageUrl)) {
      q.imageUrl = post.quotedPost.imageUrl.trim().slice(0, 2048);
    }
    if (post.quotedPost.authorVerifiedTier) {
      q.authorVerifiedTier = parseVerificationTier(
        post.quotedPost.authorVerifiedTier
      );
    }
    payload.quotedPost = q;
  }

  if (JSON.stringify(payload).length > 920_000) {
    throw new Error(
      'El tamaño total de las fotos excede el límite permitido. Usa imágenes más ligeras.'
    );
  }

  try {
    await setDoc(doc(db, 'posts', post.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePostInFirestore(
  postId: string,
  authorUid?: string
): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId));
    if (authorUid) {
      const candidates = [
        `${postId}.jpg`,
        ...Array.from({ length: 5 }, (_, idx) => `${postId}_${idx}.jpg`),
      ];
      await Promise.allSettled(
        candidates.map((name) =>
          deleteObject(ref(storage, `posts/${authorUid}/${name}`))
        )
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCommentsForPost(postId: string): Promise<PostComment[]> {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      orderBy('createdAtMs', 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAtMs =
        typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now();
      return {
        id: d.id,
        authorId: typeof data.authorId === 'string' ? data.authorId : undefined,
        author: String(data.author ?? 'Usuario'),
        handle: String(data.handle ?? '@usuario'),
        avatarId:
          data.avatarId === 'animelover' ||
          data.avatarId === 'kuro' ||
          data.avatarId === 'sakura'
            ? data.avatarId
            : 'zander',
        avatarImageUrl:
          typeof data.avatarImageUrl === 'string'
            ? data.avatarImageUrl
            : undefined,
        authorVerifiedTier: parseVerificationTier(data.authorVerifiedTier),
        text: String(data.text ?? ''),
        imageUrls: Array.isArray(data.imageUrls)
          ? data.imageUrls.map(String).filter(Boolean).slice(0, 3)
          : undefined,
        parentCommentId:
          typeof data.parentCommentId === 'string'
            ? data.parentCommentId
            : undefined,
        replyToHandle:
          typeof data.replyToHandle === 'string' ? data.replyToHandle : undefined,
        mentions: Array.isArray(data.mentions)
          ? data.mentions.map(String).slice(0, 10)
          : undefined,
        likes: typeof data.likesCount === 'number' ? data.likesCount : 0,
        likedByMe: false,
        reactionCounts:
          data.reactionCounts && typeof data.reactionCounts === 'object'
            ? normalizeReactionCounts(
                data.reactionCounts as Partial<ReactionCounts>,
                typeof data.likesCount === 'number' ? data.likesCount : 0,
                0
              )
            : undefined,
        myReaction: null,
        createdAtMs,
        editedAtMs:
          typeof data.editedAtMs === 'number' ? data.editedAtMs : undefined,
        createdAtLabel: formatRelativeTime(createdAtMs),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addCommentInFirestore(
  postId: string,
  uid: string,
  comment: PostComment
): Promise<void> {
  const path = `posts/${postId}/comments/${comment.id}`;
  const payload: Record<string, unknown> = {
    authorId: uid,
    author: comment.author.trim().slice(0, 60),
    handle: comment.handle.trim().toLowerCase().slice(0, 32),
    avatarId: comment.avatarId,
    authorVerifiedTier: parseVerificationTier(comment.authorVerifiedTier),
    text: comment.text.trim().slice(0, 500),
    likesCount: 0,
    reactionCounts: emptyReactionCounts(),
    createdAtMs: comment.createdAtMs ?? Date.now(),
    createdAt: serverTimestamp(),
  };
  if (comment.avatarImageUrl) {
    payload.avatarImageUrl = comment.avatarImageUrl.slice(0, 45000);
  }
  if (comment.imageUrls && comment.imageUrls.length > 0) {
    const cleanCommentImgs = comment.imageUrls.slice(0, 3).map((u) => u.trim());
    if (cleanCommentImgs.some((u) => !isHttpsMediaUrl(u))) {
      throw new Error('Las imágenes del comentario deben subirse primero a Storage.');
    }
    payload.imageUrls = cleanCommentImgs;
  }
  if (comment.parentCommentId) {
    payload.parentCommentId = comment.parentCommentId.slice(0, 128);
  }
  if (comment.replyToHandle) {
    payload.replyToHandle = comment.replyToHandle.slice(0, 32);
  }
  if (comment.mentions && comment.mentions.length > 0) {
    payload.mentions = comment.mentions.slice(0, 10);
  }

  try {
    await setDoc(doc(db, 'posts', postId, 'comments', comment.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommentInFirestore(
  postId: string,
  commentId: string,
  authorUid?: string
): Promise<void> {
  const path = `posts/${postId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId, 'comments', commentId));
    if (authorUid) {
      const candidates = [
        ...Array.from({ length: 3 }, (_, idx) => `comment_${commentId}_${idx}.jpg`),
        ...Array.from({ length: 3 }, (_, idx) => `comment_${commentId}_ed_${idx}.jpg`),
      ];
      await Promise.allSettled(
        candidates.map((name) =>
          deleteObject(ref(storage, `posts/${authorUid}/${name}`))
        )
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserLibrary(uid: string): Promise<MangaSeries[]> {
  const path = `users/${uid}/library`;
  try {
    const q = query(
      collection(db, 'users', uid, 'library'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const cloudPages = Array.isArray(data.pages)
        ? data.pages.map(String).filter(isHttpsMediaUrl).slice(0, 160)
        : undefined;
      const cloudCover =
        typeof data.coverImageUrl === 'string' && isHttpsMediaUrl(data.coverImageUrl)
          ? data.coverImageUrl
          : cloudPages?.[0];
      return {
        id: d.id,
        title: String(data.title ?? ''),
        author: String(data.author ?? ''),
        genre: String(data.genre ?? 'Manga'),
        hashtags: Array.isArray(data.hashtags) ? data.hashtags.map(String) : [],
        chapterLabel: String(data.chapterLabel ?? 'Tomo 1'),
        currentPage: typeof data.currentPage === 'number' ? data.currentPage : 1,
        totalPages: typeof data.totalPages === 'number' ? data.totalPages : 24,
        favorite: Boolean(data.favorite),
        synopsis: String(data.synopsis ?? ''),
        accentColor: String(data.accentColor ?? '#A855F7'),
        coverImageUrl: cloudCover,
        pages: cloudPages && cloudPages.length > 0 ? cloudPages : undefined,
        pageNotes:
          data.pageNotes && typeof data.pageNotes === 'object'
            ? (data.pageNotes as Record<number, string>)
            : {},
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLibraryItemInFirestore(
  uid: string,
  manga: MangaSeries
): Promise<void> {
  const path = `users/${uid}/library/${manga.id}`;
  const cleanPages = Array.isArray(manga.pages)
    ? manga.pages.filter(isHttpsMediaUrl).slice(0, 160)
    : [];
  const cleanCover =
    manga.coverImageUrl && isHttpsMediaUrl(manga.coverImageUrl)
      ? manga.coverImageUrl
      : cleanPages[0];
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: manga.title.slice(0, 120),
    author: manga.author.slice(0, 80),
    genre: manga.genre.slice(0, 60),
    hashtags: manga.hashtags.slice(0, 10),
    chapterLabel: manga.chapterLabel.slice(0, 60),
    currentPage: manga.currentPage,
    totalPages: manga.totalPages,
    favorite: manga.favorite,
    synopsis: manga.synopsis.slice(0, 600),
    accentColor: manga.accentColor.slice(0, 24),
    pageNotes: manga.pageNotes ?? {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (cleanCover) {
    payload.coverImageUrl = cleanCover.slice(0, 2048);
  }
  if (cleanPages.length > 0) {
    payload.pages = cleanPages;
  }
  try {
    await setDoc(doc(db, 'users', uid, 'library', manga.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLibraryItemInFirestore(
  uid: string,
  mangaId: string,
  patch: Partial<
    Pick<MangaSeries, 'currentPage' | 'favorite' | 'pageNotes'>
  >
): Promise<void> {
  const path = `users/${uid}/library/${mangaId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'library', mangaId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLibraryItemInFirestore(
  uid: string,
  mangaId: string,
  pageCount = 0
): Promise<void> {
  const path = `users/${uid}/library/${mangaId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'library', mangaId));
    const boundedCount = Math.min(Math.max(0, pageCount), 160);
    if (boundedCount > 0) {
      await Promise.allSettled(
        Array.from({ length: boundedCount }, (_, idx) =>
          deleteObject(ref(storage, `posts/${uid}/lib_${mangaId}_p${idx}.jpg`))
        )
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserPreferences(
  uid: string
): Promise<UserPreferences | null> {
  const path = `users/${uid}/preferences/settings`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'settings'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      interests: Array.isArray(data.interests)
        ? data.interests.map(String).slice(0, 30)
        : DEFAULT_PREFERENCES.interests,
      followedHandles: Array.isArray(data.followedHandles)
        ? data.followedHandles.map(String).slice(0, 200)
        : [],
      mutedHandles: Array.isArray(data.mutedHandles)
        ? data.mutedHandles.map(String).slice(0, 200)
        : [],
      hiddenPostIds: Array.isArray(data.hiddenPostIds)
        ? data.hiddenPostIds.map(String).slice(0, 500)
        : [],
      tagAffinities:
        data.tagAffinities && typeof data.tagAffinities === 'object'
          ? (data.tagAffinities as Record<string, number>)
          : {},
      savedCollections: Array.isArray(data.savedCollections)
        ? (data.savedCollections as UserPreferences['savedCollections'])
        : DEFAULT_SAVED_COLLECTIONS,
      savedPostCollections:
        data.savedPostCollections && typeof data.savedPostCollections === 'object'
          ? (data.savedPostCollections as Record<string, string[]>)
          : {},
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferencesInFirestore(
  uid: string,
  prefs: UserPreferences
): Promise<void> {
  const path = `users/${uid}/preferences/settings`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'preferences', 'settings'),
      {
        ownerId: uid,
        interests: prefs.interests.slice(0, 30),
        followedHandles: prefs.followedHandles.slice(0, 200),
        mutedHandles: prefs.mutedHandles.slice(0, 200),
        hiddenPostIds: prefs.hiddenPostIds.slice(0, 500),
        tagAffinities: prefs.tagAffinities,
        savedCollections: (prefs.savedCollections ?? DEFAULT_SAVED_COLLECTIONS).slice(0, 25),
        savedPostCollections: prefs.savedPostCollections ?? {},
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
