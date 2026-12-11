# Orbit Firestore Security Specification

## 1. Data Invariants
1. **Identity & Verification Gate**: Every write operation requires an authenticated user with a verified email (`request.auth.token.email_verified == true`).
2. **PII Isolation (Split Collection)**: `/users/{userId}` contains zero PII. Email, birthDate, and inviteCode live strictly in `/users/{userId}/private/account`, while preferences live in `/users/{userId}/private/settings`, private notes/blocks live in `/users/{userId}/notes/{targetUserId}`, and personal bookmarks/reminders live in `/users/{userId}/bookmarks/*` & `/users/{userId}/reminders/*`, readable/writable exclusively by `request.auth.uid == userId`.
3. **Atomic Username Uniqueness & Account Deletion**: Creating or renaming a `/users/{userId}` profile atomically claims `/usernames/{username}` in a Firestore `writeBatch` enforced via `getAfter`. Account deletion removes `/users/{userId}`, `/users/{userId}/private/*`, and `/usernames/{username}` atomically.
4. **Master Gate Server Access**: Access to server subcollections (`members`, `categories`, `channels`, `messages`, `events`, `emojis`) requires membership in `/servers/{serverId}/members/{request.auth.uid}`.
5. **Bounded DM Isolation**: `/dmThreads/{threadId}` enforces exactly 2 participant UIDs (`participantUids.size() == 2`), `list` queries require `request.auth.uid in resource.data.participantUids`, and nested DM messages verify parent thread participation via `get()`.
6. **Bounded Group Chat Isolation**: `/groupChats/{groupId}` enforces `memberUids.size() <= 25`, owner-gated moderation/renaming/removal, `list` queries require `request.auth.uid in resource.data.memberUids`, and `/groupChats/{groupId}/messages/{messageId}` verifies active parent group membership.
7. **Scoped WebRTC Signaling Isolation**: `/rtcRooms/{roomId}` (`voice_channel`, `group_call`, `dm_call`) gates reads/writes strictly to verified members of the underlying `serverId`, `groupId`, or `dmThreadId`; participant docs are writable only by `participantUid == request.auth.uid`, and signaling docs are readable/deletable only by `fromUid` or `toUid`.
8. **Zero Unscoped Reads**: No blanket `list` on `/users`, `/usernames`, `/invites`, or `/rtcRooms`. Every `list` rule evaluates strictly against `request.auth.uid` or bounded public discovery (`resource.data.isDiscoverable == true`) without per-item `get()` loops.

## 2. Adversarial "Dirty Dozen" Payloads (All Rejected with PERMISSION_DENIED)
1. **UID Spoofing on Profile/Settings/Note/Bookmark/Reminder**: Writing another UID in payload -> rejected by `data.uid == request.auth.uid` / `data.ownerUid == request.auth.uid`.
2. **Shadow Field Injection**: Injecting `isAdmin: true` or `role: "superadmin"` on `/users` or `/servers` -> rejected by `hasOnly(...)`.
3. **Unverified Email Write**: Auth token with `email_verified: false` creating server/message/DM -> rejected by `isVerifiedUser()`.
4. **PII & Settings Leak Read**: User B reading User A's `/private/account`, `/private/settings`, `/notes`, `/bookmarks`, `/reminders`, or `/joinedServers` -> rejected by `isOwner(userId)`.
5. **Blanket User/Invite Scraping**: `list` query on `/users`, `/usernames`, or `/invites` -> `allow list: if false`.
6. **Non-Member Channel/Emoji Injection**: Non-member posting into `/servers/{id}/channels/{cid}/messages/{mid}` or `/servers/{id}/emojis/{eid}` -> rejected by `isServerMember(serverId)`.
7. **Unauthorized Channel/Invite/Emoji Mutation**: Regular member modifying channel settings, creating/revoking invites, or deleting emojis -> rejected by `isServerAdminOrOwner(serverId)`.
8. **DM Thread Eavesdropping**: User C reading or listing `/dmThreads/{threadId}` where `C` is not in `participantUids` -> rejected.
9. **DM Participant Bloating**: Creating `/dmThreads` with 3+ or duplicated UIDs -> rejected by `participantUids.size() == 2 && participantUids[0] != participantUids[1]`.
10. **1MB Resource Poisoning**: Message content > 2000 chars, channel topic > 1024 chars, custom emoji > 160000 chars, or oversized IDs -> rejected by `.size()` and `isValidId()`.
11. **Client Timestamp Forgery**: Providing custom past/future `createdAt`/`updatedAt` instead of `serverTimestamp()` -> rejected by `== request.time`.
12. **Author Impersonation in Messages**: Creating message with `authorUid` set to another member -> rejected by `data.authorUid == request.auth.uid`.
