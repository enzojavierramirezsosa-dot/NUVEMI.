import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  CommentPolicy,
  CommunityPost,
  PostDraftDoc,
  PostPoll,
  PostReactionRecord,
  PostType,
  ReactionType,
  UserProfile,
} from '../types/zanderhub';
import { applyPollVote, isHttpsMediaUrl } from '../utils/publishingLogic';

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

function parsePostType(raw: unknown): PostType {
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
}

function parseCommentPolicy(raw: unknown): CommentPolicy {
  if (raw === 'followers' || raw === 'disabled') return raw;
  return 'everyone';
}

function sanitizePollForFirestore(poll: PostPoll): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    options: poll.options.slice(0, 4).map((opt, idx) => ({
      id: opt.id || `opt-${idx + 1}`,
      label: opt.label.trim().slice(0, 80),
      votesCount: Math.max(0, Math.round(opt.votesCount || 0)),
    })),
  };
  if (poll.question?.trim()) {
    payload.question = poll.question.trim().slice(0, 140);
  }
  if (typeof poll.expiresAtMs === 'number' && poll.expiresAtMs > 0) {
    payload.expiresAtMs = Math.round(poll.expiresAtMs);
  }
  return payload;
}

export async function fetchMyPollVotesRemote(
  uid: string,
  postIds: string[]
): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(postIds.filter(Boolean))).slice(0, 30);
  if (!uid || uniqueIds.length === 0) return {};

  const entries = await Promise.all(
    uniqueIds.map(async (postId) => {
      try {
        const snap = await getDoc(doc(db, 'posts', postId, 'pollVotes', uid));
        if (!snap.exists()) return null;
        const optionId = snap.data().optionId;
        return typeof optionId === 'string' && optionId
          ? ([postId, optionId] as const)
          : null;
      } catch {
        return null;
      }
    })
  );

  const map: Record<string, string> = {};
  for (const entry of entries) {
    if (entry) map[entry[0]] = entry[1];
  }
  return map;
}

function parseServerPoll(raw: unknown): PostPoll | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (!Array.isArray(p.options) || p.options.length < 2) return null;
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
  if (options.length < 2) return null;
  return {
    ...(typeof p.question === 'string' && p.question.trim()
      ? { question: p.question.trim().slice(0, 140) }
      : {}),
    options,
    ...(typeof p.expiresAtMs === 'number' && p.expiresAtMs > 0
      ? { expiresAtMs: p.expiresAtMs }
      : {}),
  };
}

export async function voteOnPostPollRemote(params: {
  postId: string;
  uid: string;
  optionId: string;
}): Promise<{ poll: PostPoll; myVoteOptionId: string }> {
  const votePath = `posts/${params.postId}/pollVotes/${params.uid}`;
  const postPath = `posts/${params.postId}`;
  try {
    return await runTransaction(db, async (tx) => {
      const postRef = doc(db, 'posts', params.postId);
      const voteRef = doc(db, 'posts', params.postId, 'pollVotes', params.uid);
      const [postSnap, voteSnap] = await Promise.all([
        tx.get(postRef),
        tx.get(voteRef),
      ]);

      if (!postSnap.exists()) {
        throw new Error('La publicación con esta encuesta ya no existe.');
      }

      const serverPoll = parseServerPoll(postSnap.data().poll);
      if (!serverPoll) {
        throw new Error('Esta publicación no tiene una encuesta válida.');
      }

      const prevOptionId =
        voteSnap.exists() && typeof voteSnap.data().optionId === 'string'
          ? (voteSnap.data().optionId as string)
          : null;

      const applied = applyPollVote(serverPoll, prevOptionId, params.optionId);
      if (applied.error || !applied.myVoteOptionId) {
        throw new Error(applied.error || 'No se pudo registrar tu voto.');
      }

      if (prevOptionId === applied.myVoteOptionId) {
        return { poll: serverPoll, myVoteOptionId: prevOptionId };
      }

      tx.set(voteRef, {
        userId: params.uid,
        optionId: applied.myVoteOptionId.slice(0, 32),
        updatedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
      tx.update(postRef, {
        poll: sanitizePollForFirestore(applied.poll),
        updatedAt: serverTimestamp(),
      });

      return {
        poll: applied.poll,
        myVoteOptionId: applied.myVoteOptionId,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${postPath} (${votePath})`);
  }
}

export async function editPostInFirestore(post: CommunityPost): Promise<void> {
  const path = `posts/${post.id}`;
  const patch: Record<string, unknown> = {
    content: post.content.trim().slice(0, 1000),
    hashtags: post.hashtags.slice(0, 10),
    postType: post.postType ?? 'discussion',
    commentPolicy: post.commentPolicy ?? 'everyone',
    editedAtMs: Math.round(post.editedAtMs ?? Date.now()),
    editHistory: (post.editHistory ?? []).slice(0, 10).map((rev) => ({
      content: rev.content.slice(0, 1000),
      ...(rev.postType ? { postType: rev.postType } : {}),
      editedAtMs: Math.round(rev.editedAtMs),
    })),
    updatedAt: serverTimestamp(),
  };

  if (post.spoiler?.enabled) {
    const sp: Record<string, unknown> = {
      enabled: true,
      hideText: post.spoiler.hideText !== false,
      hideImages: post.spoiler.hideImages !== false,
    };
    if (post.spoiler.warningLabel?.trim()) {
      sp.warningLabel = post.spoiler.warningLabel.trim().slice(0, 80);
    }
    patch.spoiler = sp;
  } else {
    patch.spoiler = deleteField();
  }

  if (
    post.imageUrls.length > 0 &&
    post.imageAlts &&
    post.imageAlts.some((a) => a.trim().length > 0)
  ) {
    patch.imageAlts = post.imageUrls
      .slice(0, 5)
      .map((_, idx) => (post.imageAlts?.[idx] ?? '').trim().slice(0, 220));
  } else {
    patch.imageAlts = deleteField();
  }

  if (post.relatedPostIds && post.relatedPostIds.length > 0) {
    patch.relatedPostIds = post.relatedPostIds
      .filter((id) => id && id !== post.id)
      .slice(0, 3);
  } else {
    patch.relatedPostIds = deleteField();
  }

  if (post.linkedMangaId) {
    patch.linkedMangaId = post.linkedMangaId.slice(0, 128);
  } else {
    patch.linkedMangaId = deleteField();
  }

  try {
    await updateDoc(doc(db, 'posts', post.id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setPinnedCommentRemote(
  postId: string,
  commentId: string | undefined
): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      pinnedCommentId: commentId ? commentId.slice(0, 128) : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setPinnedProfilePostRemote(
  uid: string,
  postId: string | undefined
): Promise<void> {
  const path = `users/${uid}`;
  const value = postId ? postId.slice(0, 128) : deleteField();
  try {
    await updateDoc(doc(db, 'users', uid), {
      pinnedPostId: value,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'publicProfiles', uid), {
      pinnedPostId: value,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserDraftsRemote(uid: string): Promise<PostDraftDoc[]> {
  const path = `users/${uid}/drafts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'drafts'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const drafts: PostDraftDoc[] = snap.docs.map((d) => {
      const data = d.data();
      const rawPoll =
        data.poll && typeof data.poll === 'object'
          ? (data.poll as Record<string, unknown>)
          : null;
      const rawSpoiler =
        data.spoiler && typeof data.spoiler === 'object'
          ? (data.spoiler as Record<string, unknown>)
          : null;

      return {
        id: d.id,
        status: data.status === 'scheduled' ? 'scheduled' : 'draft',
        content: String(data.content ?? ''),
        postType: parsePostType(data.postType),
        imageUrls: Array.isArray(data.imageUrls)
          ? data.imageUrls.map(String).filter(Boolean).slice(0, 5)
          : [],
        imageAlts: Array.isArray(data.imageAlts)
          ? data.imageAlts.map(String).slice(0, 5)
          : [],
        spoiler:
          rawSpoiler && rawSpoiler.enabled === true
            ? {
                enabled: true,
                warningLabel:
                  typeof rawSpoiler.warningLabel === 'string'
                    ? rawSpoiler.warningLabel
                    : undefined,
                hideText: rawSpoiler.hideText !== false,
                hideImages: rawSpoiler.hideImages !== false,
              }
            : undefined,
        poll:
          rawPoll && Array.isArray(rawPoll.options)
            ? {
                question:
                  typeof rawPoll.question === 'string'
                    ? rawPoll.question
                    : undefined,
                options: rawPoll.options.map(String).slice(0, 4),
                durationHours:
                  typeof rawPoll.durationHours === 'number'
                    ? rawPoll.durationHours
                    : null,
              }
            : undefined,
        commentPolicy: parseCommentPolicy(data.commentPolicy),
        linkedMangaId:
          typeof data.linkedMangaId === 'string' ? data.linkedMangaId : undefined,
        relatedPostIds: Array.isArray(data.relatedPostIds)
          ? data.relatedPostIds.map(String).slice(0, 3)
          : undefined,
        scheduledForMs:
          typeof data.scheduledForMs === 'number' ? data.scheduledForMs : undefined,
        updatedAtMs:
          typeof data.updatedAtMs === 'number' ? data.updatedAtMs : Date.now(),
      };
    });
    return drafts.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserDraftRemote(
  uid: string,
  draft: PostDraftDoc
): Promise<void> {
  const path = `users/${uid}/drafts/${draft.id}`;
  const cleanImages = draft.imageUrls.slice(0, 5).map((u) => u.trim());
  if (cleanImages.some((u) => !isHttpsMediaUrl(u))) {
    throw new Error('Las imágenes del borrador deben subirse primero a Storage.');
  }
  const payload: Record<string, unknown> = {
    ownerId: uid,
    status: draft.status,
    content: draft.content.slice(0, 1000),
    postType: draft.postType,
    imageUrls: cleanImages,
    imageAlts: cleanImages.map((_, idx) =>
      (draft.imageAlts[idx] ?? '').trim().slice(0, 220)
    ),
    commentPolicy: draft.commentPolicy,
    updatedAtMs: Math.round(draft.updatedAtMs),
    updatedAt: serverTimestamp(),
  };

  if (draft.spoiler?.enabled) {
    const sp: Record<string, unknown> = {
      enabled: true,
      hideText: draft.spoiler.hideText !== false,
      hideImages: draft.spoiler.hideImages !== false,
    };
    if (draft.spoiler.warningLabel?.trim()) {
      sp.warningLabel = draft.spoiler.warningLabel.trim().slice(0, 80);
    }
    payload.spoiler = sp;
  }
  if (draft.poll && draft.poll.options.length > 0) {
    payload.poll = {
      ...(draft.poll.question?.trim()
        ? { question: draft.poll.question.trim().slice(0, 140) }
        : {}),
      options: draft.poll.options.slice(0, 4).map((o) => o.slice(0, 80)),
      durationHours: draft.poll.durationHours,
    };
  }
  if (draft.linkedMangaId) {
    payload.linkedMangaId = draft.linkedMangaId.slice(0, 128);
  }
  if (draft.relatedPostIds && draft.relatedPostIds.length > 0) {
    payload.relatedPostIds = draft.relatedPostIds.slice(0, 3);
  }
  if (
    draft.status === 'scheduled' &&
    typeof draft.scheduledForMs === 'number' &&
    draft.scheduledForMs > 0
  ) {
    payload.scheduledForMs = Math.round(draft.scheduledForMs);
  }

  if (JSON.stringify(payload).length > 900_000) {
    throw new Error(
      'El borrador supera el límite de tamaño. Reduce la cantidad o peso de las imágenes.'
    );
  }

  try {
    await setDoc(doc(db, 'users', uid, 'drafts', draft.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserDraftRemote(
  uid: string,
  draftId: string
): Promise<void> {
  const path = `users/${uid}/drafts/${draftId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'drafts', draftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCommentReactionsRemote(
  postId: string,
  commentId: string
): Promise<PostReactionRecord[]> {
  const path = `posts/${postId}/comments/${commentId}/reactions`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments', commentId, 'reactions'),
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
