import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import type {
  ActivityType,
  NotificationItem,
  PostReactionRecord,
  ReactionCounts,
  ReactionType,
  UserProfile,
} from '../types/zanderhub';
import { extractHandleKey } from '../utils/zanderLogic';
import {
  formatActivityMessage,
  formatActivityTimeAgo,
  getTotalReactionsCount,
  normalizeReactionCounts,
  transitionReaction,
} from '../utils/sisLogic';
import { isHttpsMediaUrl } from '../utils/publishingLogic';

function parseReactionType(raw: unknown): ReactionType {
  if (
    raw === 'like' ||
    raw === 'epic' ||
    raw === 'funny' ||
    raw === 'surprised' ||
    raw === 'sad' ||
    raw === 'insightful'
  ) {
    return raw;
  }
  return 'like';
}

function parseAvatarId(raw: unknown): UserProfile['avatarId'] {
  if (raw === 'animelover' || raw === 'kuro' || raw === 'sakura') {
    return raw;
  }
  return 'zander';
}

export async function writeActivityNotificationRemote(
  targetUid: string,
  input: {
    actor: Pick<
      UserProfile,
      'uid' | 'name' | 'handle' | 'avatarId' | 'avatarImageUrl'
    >;
    type: ActivityType;
    reactionType?: ReactionType;
    targetPostId?: string;
    targetCommentId?: string;
    previewText?: string;
  }
): Promise<void> {
  if (!input.actor.uid || !targetUid || targetUid === input.actor.uid) return;
  const activityId = `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${targetUid}/activity/${activityId}`;
  const payload: Record<string, unknown> = {
    actorUid: input.actor.uid,
    actorName: input.actor.name.trim().slice(0, 60) || 'Usuario',
    actorHandle: input.actor.handle.trim().toLowerCase().slice(0, 32),
    actorAvatarId: parseAvatarId(input.actor.avatarId),
    type: input.type,
    read: false,
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  };
  if (input.actor.avatarImageUrl) {
    payload.actorAvatarImageUrl = input.actor.avatarImageUrl.slice(0, 45000);
  }
  if (input.reactionType) {
    payload.reactionType = input.reactionType;
  }
  if (input.targetPostId) {
    payload.targetPostId = input.targetPostId.slice(0, 128);
  }
  if (input.targetCommentId) {
    payload.targetCommentId = input.targetCommentId.slice(0, 128);
  }
  if (input.previewText) {
    payload.previewText = input.previewText.trim().slice(0, 160);
  }

  try {
    await setDoc(doc(db, 'users', targetUid, 'activity', activityId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function notifyMentionedHandlesRemote(
  mentions: string[],
  input: {
    actor: UserProfile;
    postId: string;
    commentId: string;
    previewText: string;
    excludeUids?: string[];
  }
): Promise<void> {
  if (!input.actor.uid || mentions.length === 0) return;
  const excluded = new Set([input.actor.uid, ...(input.excludeUids ?? [])]);
  const uniqueKeys = Array.from(
    new Set(mentions.map((m) => extractHandleKey(m)).filter(Boolean))
  ).slice(0, 5);

  await Promise.all(
    uniqueKeys.map(async (key) => {
      try {
        const snap = await getDoc(doc(db, 'usernames', key));
        if (!snap.exists()) return;
        const targetUid = String(snap.data().uid ?? '');
        if (!targetUid || excluded.has(targetUid)) return;
        excluded.add(targetUid);
        await writeActivityNotificationRemote(targetUid, {
          actor: input.actor,
          type: 'mention',
          targetPostId: input.postId,
          targetCommentId: input.commentId,
          previewText: input.previewText,
        });
      } catch {
        // Non-blocking mention notification lookup
      }
    })
  );
}

export async function setPostReactionRemote(params: {
  postId: string;
  actor: UserProfile;
  chosenReaction: ReactionType;
  postAuthorUid?: string;
  postPreview?: string;
}): Promise<{ nextCounts: ReactionCounts; nextReaction: ReactionType | null }> {
  const uid = params.actor.uid;
  if (!uid) {
    throw new Error('Inicia sesión para reaccionar a esta publicación.');
  }
  const postPath = `posts/${params.postId}`;
  const reactionPath = `posts/${params.postId}/reactions/${uid}`;

  try {
    const result = await runTransaction(db, async (tx) => {
      const postRef = doc(db, 'posts', params.postId);
      const reactionRef = doc(db, 'posts', params.postId, 'reactions', uid);
      const [postSnap, reactionSnap] = await Promise.all([
        tx.get(postRef),
        tx.get(reactionRef),
      ]);

      if (!postSnap.exists()) {
        throw new Error('Esta publicación ya no existe.');
      }

      const postData = postSnap.data();
      const serverCounts = normalizeReactionCounts(
        postData.reactionCounts && typeof postData.reactionCounts === 'object'
          ? (postData.reactionCounts as Partial<ReactionCounts>)
          : undefined,
        typeof postData.likesCount === 'number' ? postData.likesCount : 0,
        typeof postData.reactionsCount === 'number' ? postData.reactionsCount : 0
      );
      const prevReaction: ReactionType | null = reactionSnap.exists()
        ? parseReactionType(reactionSnap.data().reaction)
        : null;

      const { nextCounts, nextReaction } = transitionReaction(
        serverCounts,
        prevReaction,
        params.chosenReaction
      );

      if (nextReaction) {
        const existingCreatedAtMs =
          reactionSnap.exists() && typeof reactionSnap.data().createdAtMs === 'number'
            ? (reactionSnap.data().createdAtMs as number)
            : Date.now();
        const reactionPayload: Record<string, unknown> = {
          userId: uid,
          userName: params.actor.name.trim().slice(0, 60),
          userHandle: params.actor.handle.trim().toLowerCase().slice(0, 32),
          avatarId: parseAvatarId(params.actor.avatarId),
          reaction: nextReaction,
          createdAtMs: existingCreatedAtMs,
          updatedAt: serverTimestamp(),
        };
        if (params.actor.avatarImageUrl) {
          reactionPayload.avatarImageUrl = params.actor.avatarImageUrl.slice(0, 45000);
        }
        tx.set(reactionRef, reactionPayload);
      } else if (reactionSnap.exists()) {
        tx.delete(reactionRef);
      }

      if (nextReaction !== prevReaction) {
        const likesCount = nextCounts.like;
        const reactionsCount = Math.max(
          0,
          getTotalReactionsCount(nextCounts) - likesCount
        );
        tx.update(postRef, {
          reactionCounts: nextCounts,
          likesCount,
          reactionsCount,
          updatedAt: serverTimestamp(),
        });
      }

      return { nextCounts, nextReaction };
    });

    if (
      result.nextReaction &&
      params.postAuthorUid &&
      params.postAuthorUid !== uid
    ) {
      void writeActivityNotificationRemote(params.postAuthorUid, {
        actor: params.actor,
        type: 'reaction',
        reactionType: result.nextReaction,
        targetPostId: params.postId,
        previewText: params.postPreview,
      }).catch(() => {});
    }

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${postPath} (${reactionPath})`);
  }
}

export async function fetchPostReactionsRemote(
  postId: string
): Promise<PostReactionRecord[]> {
  const path = `posts/${postId}/reactions`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'reactions'),
      orderBy('createdAtMs', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: String(data.userId ?? d.id),
        userName: String(data.userName ?? 'Usuario'),
        userHandle: String(data.userHandle ?? '@usuario'),
        avatarId: parseAvatarId(data.avatarId),
        avatarImageUrl:
          typeof data.avatarImageUrl === 'string'
            ? data.avatarImageUrl
            : undefined,
        reaction: parseReactionType(data.reaction),
        createdAtMs:
          typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function uploadCommentImageToStorage(
  uid: string,
  commentId: string,
  idx: number,
  blob: Blob
): Promise<string> {
  try {
    const fileRef = ref(storage, `posts/${uid}/comment_${commentId}_${idx}.jpg`);
    await uploadBytes(fileRef, blob, {
      contentType: blob.type || 'image/jpeg',
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(fileRef);
  } catch {
    throw new Error(
      'No pudimos subir la imagen del comentario a Storage. Verifica tu conexión e inténtalo de nuevo.'
    );
  }
}

export async function updateCommentContentInFirestore(params: {
  postId: string;
  commentId: string;
  text: string;
  imageUrls?: string[];
  mentions?: string[];
  editedAtMs: number;
}): Promise<void> {
  const path = `posts/${params.postId}/comments/${params.commentId}`;
  const cleanImageUrls = (params.imageUrls ?? []).slice(0, 3).map((u) => u.trim());
  if (cleanImageUrls.some((u) => !isHttpsMediaUrl(u))) {
    throw new Error('Las imágenes del comentario deben subirse primero a Storage.');
  }
  const patch: Record<string, unknown> = {
    text: params.text.trim().slice(0, 500),
    imageUrls: cleanImageUrls,
    mentions: (params.mentions ?? []).slice(0, 10),
    editedAtMs: params.editedAtMs,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(
      doc(db, 'posts', params.postId, 'comments', params.commentId),
      patch
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setCommentReactionRemote(params: {
  postId: string;
  commentId: string;
  actor: UserProfile;
  chosenReaction: ReactionType;
}): Promise<{ nextCounts: ReactionCounts; nextReaction: ReactionType | null }> {
  const uid = params.actor.uid;
  if (!uid) {
    throw new Error('Inicia sesión para reaccionar a este comentario.');
  }
  const path = `posts/${params.postId}/comments/${params.commentId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const commentRef = doc(db, 'posts', params.postId, 'comments', params.commentId);
      const reactionRef = doc(
        db,
        'posts',
        params.postId,
        'comments',
        params.commentId,
        'reactions',
        uid
      );
      const [commentSnap, reactionSnap] = await Promise.all([
        tx.get(commentRef),
        tx.get(reactionRef),
      ]);

      if (!commentSnap.exists()) {
        throw new Error('Este comentario ya no existe.');
      }

      const commentData = commentSnap.data();
      const serverCounts = normalizeReactionCounts(
        commentData.reactionCounts && typeof commentData.reactionCounts === 'object'
          ? (commentData.reactionCounts as Partial<ReactionCounts>)
          : undefined,
        typeof commentData.likesCount === 'number' ? commentData.likesCount : 0,
        0
      );
      const prevReaction: ReactionType | null = reactionSnap.exists()
        ? parseReactionType(reactionSnap.data().reaction)
        : null;

      const { nextCounts, nextReaction, total } = transitionReaction(
        serverCounts,
        prevReaction,
        params.chosenReaction
      );

      if (nextReaction) {
        const existingCreatedAtMs =
          reactionSnap.exists() && typeof reactionSnap.data().createdAtMs === 'number'
            ? (reactionSnap.data().createdAtMs as number)
            : Date.now();
        const payload: Record<string, unknown> = {
          userId: uid,
          userName: params.actor.name.trim().slice(0, 60),
          userHandle: params.actor.handle.trim().toLowerCase().slice(0, 32),
          avatarId: parseAvatarId(params.actor.avatarId),
          reaction: nextReaction,
          createdAtMs: existingCreatedAtMs,
          updatedAt: serverTimestamp(),
        };
        if (params.actor.avatarImageUrl) {
          payload.avatarImageUrl = params.actor.avatarImageUrl.slice(0, 45000);
        }
        tx.set(reactionRef, payload);
      } else if (reactionSnap.exists()) {
        tx.delete(reactionRef);
      }

      if (nextReaction !== prevReaction) {
        tx.update(commentRef, {
          reactionCounts: nextCounts,
          likesCount: total,
          updatedAt: serverTimestamp(),
        });
      }

      return { nextCounts, nextReaction };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordPostShareRemote(params: {
  postId: string;
  actor?: UserProfile;
  postAuthorUid?: string;
  postPreview?: string;
  targetHandle?: string;
}): Promise<{ sentToHandle?: string; error?: string }> {
  const path = `posts/${params.postId}`;
  try {
    if (params.targetHandle) {
      const key = extractHandleKey(params.targetHandle);
      if (!key) {
        return { error: 'Escribe un @usuario válido.' };
      }
      const userSnap = await getDoc(doc(db, 'usernames', key));
      if (!userSnap.exists()) {
        return { error: `No encontramos la cuenta @${key} en Nuvemi.` };
      }
      const targetUid = String(userSnap.data().uid ?? '');
      if (!targetUid) {
        return { error: 'No pudimos resolver el usuario destinatario.' };
      }
      if (params.actor?.uid && targetUid === params.actor.uid) {
        return { error: 'No puedes enviarte la publicación a ti mismo.' };
      }
      if (params.actor) {
        await writeActivityNotificationRemote(targetUid, {
          actor: params.actor,
          type: 'share',
          targetPostId: params.postId,
          previewText: params.postPreview,
        });
      }
    }

    await updateDoc(doc(db, 'posts', params.postId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    if (
      params.actor?.uid &&
      params.postAuthorUid &&
      params.postAuthorUid !== params.actor.uid &&
      !params.targetHandle
    ) {
      void writeActivityNotificationRemote(params.postAuthorUid, {
        actor: params.actor,
        type: 'share',
        targetPostId: params.postId,
        previewText: params.postPreview,
      }).catch(() => {});
    }

    return {
      sentToHandle: params.targetHandle
        ? `@${extractHandleKey(params.targetHandle)}`
        : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordPostBookmarkDeltaRemote(params: {
  postId: string;
  delta: 1 | -1;
  actor?: UserProfile;
  postAuthorUid?: string;
  postPreview?: string;
}): Promise<void> {
  const path = `posts/${params.postId}`;
  try {
    await updateDoc(doc(db, 'posts', params.postId), {
      bookmarksCount: increment(params.delta),
      updatedAt: serverTimestamp(),
    });
    if (
      params.delta === 1 &&
      params.actor?.uid &&
      params.postAuthorUid &&
      params.postAuthorUid !== params.actor.uid
    ) {
      void writeActivityNotificationRemote(params.postAuthorUid, {
        actor: params.actor,
        type: 'save',
        targetPostId: params.postId,
        previewText: params.postPreview,
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordPostReachRemote(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      reachCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking reach metric
  }
}

export async function fetchUserActivityRemote(
  uid: string
): Promise<NotificationItem[]> {
  const path = `users/${uid}/activity`;
  try {
    const q = query(
      collection(db, 'users', uid, 'activity'),
      orderBy('createdAtMs', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAtMs =
        typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now();
      const rawType = String(data.type ?? 'reaction');
      const type: ActivityType =
        rawType === 'like' ||
        rawType === 'reaction' ||
        rawType === 'comment' ||
        rawType === 'reply' ||
        rawType === 'mention' ||
        rawType === 'share' ||
        rawType === 'save' ||
        rawType === 'release'
          ? rawType
          : 'reaction';
      const reactionType = data.reactionType
        ? parseReactionType(data.reactionType)
        : undefined;
      const previewText =
        typeof data.previewText === 'string' ? data.previewText : undefined;

      return {
        id: d.id,
        type,
        actor: String(data.actorName ?? 'Usuario'),
        actorUid: typeof data.actorUid === 'string' ? data.actorUid : undefined,
        actorHandle:
          typeof data.actorHandle === 'string' ? data.actorHandle : undefined,
        avatarId: parseAvatarId(data.actorAvatarId),
        actorAvatarImageUrl:
          typeof data.actorAvatarImageUrl === 'string'
            ? data.actorAvatarImageUrl
            : undefined,
        reactionType,
        message: formatActivityMessage({ type, reactionType, previewText }),
        timeAgo: formatActivityTimeAgo(createdAtMs),
        createdAtMs,
        read: Boolean(data.read),
        targetPostId:
          typeof data.targetPostId === 'string' ? data.targetPostId : undefined,
        targetCommentId:
          typeof data.targetCommentId === 'string'
            ? data.targetCommentId
            : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markActivityReadRemote(
  uid: string,
  activityId: string
): Promise<void> {
  const path = `users/${uid}/activity/${activityId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'activity', activityId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllActivityReadRemote(
  uid: string,
  activityIds: string[]
): Promise<void> {
  const path = `users/${uid}/activity`;
  if (activityIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of activityIds.slice(0, 60)) {
      batch.update(doc(db, 'users', uid, 'activity', id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
