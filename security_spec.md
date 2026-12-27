# ZanderHub Firestore Security Specification

## 1. Data Invariants
1. A `/users/{userId}` document contains PII (`email`) and can only be read or written by `request.auth.uid == userId` with `email_verified == true`.
2. `/usernames/{handleKey}` enforces global username uniqueness. A user can create `/usernames/{handleKey}` only when `!exists(...)`, `incoming().uid == request.auth.uid`, and `getAfter(/users/{uid}).handleKey == handleKey` (or on profile update/create atomically).
3. Reserved usernames `zanderhub`, `zanderdev`, and `zander` (regardless of whether currently claimed or unclaimed) are strictly forbidden for any caller whose verified token email is not `enzojavierramirezsosa@gmail.com`.
4. Changing `handleKey` on `/users/{userId}` requires `existing().handleLastChangedAtMs == 0 || request.time.toMillis() - existing().handleLastChangedAtMs >= 604800000` (7 days).
5. All `/posts/{postId}` and `/posts/{postId}/comments/{commentId}` documents require verified authentication, valid `authorId == request.auth.uid`, server `request.time` timestamps, and strict field size limits.
6. User library (`/users/{userId}/library/{mangaId}`) and preferences (`/users/{userId}/preferences/{prefId}`) are strictly owner-isolated (`request.auth.uid == userId`).
7. Only verified email `enzojavierramirezsosa@gmail.com` can hold `creator` (gold) or grant `emerald` (business) and `ruby` (manga/novel creators) verification badges via `/verifications/{userId}`. Regular users start as `none` and can only earn `diamond` verification after 14 days account age (`request.time - createdAt >= 14 days`), photo + 50-char bio + favoriteAnime, and 7 distinct authored posts verified on the server.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Reserved Claim**: Non-owner tries `create /usernames/zanderhub` with `{ uid: attackerUid, handle: "@zanderhub", createdAt: serverTimestamp() }`.
2. **Reserved ZanderDev / Zander Claim**: Another signed-in user tries `create /usernames/zanderdev` or `/usernames/zander` even when unclaimed.
3. **PII Read Leak**: Signed-in user B attempts `get /users/{userA}` to read user A's email.
4. **Username Hijack**: Attacker tries `delete /usernames/someoneelse` or `update /usernames/someoneelse`.
5. **7-Day Cooldown Bypass**: User tries `update /users/{uid}` changing `handleKey` only 1 day after `handleLastChangedAtMs`.
6. **Verified Badge Spoofing (Diamond/Emerald/Ruby/Creator)**: Non-owner tries setting `creator`, `emerald`, or `ruby`, or tries claiming `diamond` before 14 days or with fewer than 7 real authored posts.
7. **Orphaned User Profile Without Username Lock**: User tries `create /users/{uid}` without atomically creating `/usernames/{handleKey}` in the same batch (`getAfter` / `existsAfter`).
8. **Author Spoofing**: Attacker tries `create /posts/{postId}` with `authorId: victimUid`.
9. **Comment Author Spoofing**: Attacker tries `create /posts/{postId}/comments/{cId}` with `authorId: victimUid`.
10. **Timestamp Spoofing**: User sets `createdAt` to a client past/future date instead of `request.time`.
11. **Oversized Denial-of-Wallet String**: User submits a 50KB `content` or 1MB `avatarImageUrl` string.
12. **Blanket Unfiltered List Query**: Unauthenticated user or signed-in user attempts `list /users` or `list /posts` without `visibility == 'public'`.

## 3. SDM Security Invariants & Attack Cases
1. **No Auto-Sanction / Reporter Isolation**: Creating `/reports/{reportId}` strictly enforces `status == 'pending'` and `reporterId == request.auth.uid`; users cannot read other users' reports or see who reported them.
2. **Duplicate Report Blocking**: Creating `/reports/{reportId}` atomically requires creating `/reportLocks/{uid}_{targetType}_{targetId}` when `!exists(...)`, preventing duplicate report manipulation even outside the UI.
3. **Impartial Enforcement & Admin Isolation**: Only verified `enzojavierramirezsosa@gmail.com` can review/resolve reports, create/overturn `/sanctions/{sanctionId}`, read `/moderationAudit/{auditId}`, or delete offending content.
4. **Appeal Ownership Integrity**: Creating `/appeals/{appealId}` verifies the referenced `/sanctions/{sanctionId}` belongs to `request.auth.uid` and restricts one appeal per sanction.

## 4. SIS (Sistema de Interacción Social) Security Invariants
1. **Per-User Reaction Isolation**: `/posts/{postId}/reactions/{userId}` and `/posts/{postId}/comments/{commentId}/reactions/{userId}` only permit `create/update/delete` when `request.auth.uid == userId`, preventing one user from forging or deleting another user's reaction.
2. **Bounded Counter Transitions**: Counter updates on `posts/{postId}` (`likesCount`, `reactionsCount`, `sharesCount`, `bookmarksCount`, `reachCount`) only permit +/-1 increments per action with server timestamps and no negative values.
3. **Comment Edit Ownership**: Editing a comment's `text`, `imageUrls`, or `mentions` is restricted exclusively to `existing().authorId == request.auth.uid`, with `imageUrls.size() <= 3`.
4. **Activity Feed Privacy**: `/users/{userId}/activity/{activityId}` stores zero email PII; verified peers may only create notifications where `incoming().actorUid == request.auth.uid && incoming().read == false`, and only the owner can list, read, mark read, or delete them.

## 5. Publishing Evolution Invariants
1. **Carousel & Alt Text Caps**: `/posts/{postId}` limits `imageUrls` and `imageAlts` to `size() <= 5`, and rejects documents exceeding Firestore bounds.
2. **Owner-Isolated Drafts & Scheduled Posts**: `/users/{userId}/drafts/{draftId}` is readable and writable exclusively by `isOwner(userId)` (`ownerId == userId`), preventing leaked unpublished drafts or cross-user tampering.
3. **Author-Only Post Edits & Comment Pinning**: Editing published post content (`editHistory` capped at 10 revisions, `editedAtMs >= createdAtMs`), toggling `pinnedCommentId`, or pinning a post to a profile (`pinnedPostId` on `/users/{userId}`) is strictly restricted to the owning author (`existing().authorId == request.auth.uid`).
4. **Per-User Poll Vote Isolation**: `/posts/{postId}/pollVotes/{userId}` enforces `isOwner(userId)` so each user votes once per post and can switch only their own option.
5. **Comment Policy Enforcement**: Non-authors cannot create comments on posts with `commentPolicy == 'disabled'`.

## 6. Hardened Transaction & Media Invariants (Consolidation)
1. **Atomic Reaction Sync**: Adding, switching, or removing a reaction on `/posts/{postId}` or `/posts/{postId}/comments/{commentId}` MUST happen atomically in a Firestore transaction updating both `/reactions/{uid}` and parent counters (`reactionCounts`, `likesCount`, `reactionsCount`, `updatedAt`), verified via `existsAfter`/`getAfter` rules.
2. **Atomic & Tamper-Proof Poll Votes**: Voting or switching a vote on a poll MUST happen atomically in a Firestore transaction updating both `/posts/{postId}/pollVotes/{uid}` and `/posts/{postId}.poll`, rejecting expired polls, immutable option edits, or mismatched +/-1 option vote deltas, and forbidding deletion of `/pollVotes/{uid}`.
3. **Firebase Storage-Only Media**: New posts, drafts, quoted images, and comments require `https://` Storage URLs (`maxLength <= 2048`) and reject inline `data:` base64 blobs.

## 7. Public Profiles, Library Cloud Sync & Delegated Moderators
1. **Non-PII Public Profile Isolation (`/publicProfiles/{userId}`)**: `/users/{userId}` remains strictly owner-only (`get/write`); `/publicProfiles/{userId}` omits `email` completely, disables `list` (`allow list: if false`), and only permits authenticated `get` lookups and owner writes.
2. **Delegated Moderators (`/moderators/{moderatorUid}`) & Appeal Impartiality**: Only verified `enzojavierramirezsosa@gmail.com` may list, appoint, pause, or remove delegated moderators. Active delegated moderators (`isModerator()`) gain SDM inbox/sanction/audit access, while `/appeals/{appealId}` strictly forbids a delegated moderator from resolving an appeal against a sanction they originally issued (`originalModeratorUid != request.auth.uid`).
3. **Cloud-Synced Manga Library Media**: `/users/{userId}/library/{mangaId}` restricts optional `coverImageUrl` and `pages` (capped at `<= 160` entries) to valid `https://` Storage URLs.
