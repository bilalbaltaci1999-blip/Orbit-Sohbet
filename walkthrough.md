# Security Summary

- **Pinned Firebase Target & Non-Anonymous Auth**: `src/client/firebase.ts` pins `projectId` (`top-indexer-5pjks`) and `firestoreDatabaseId` (`ai-studio-orbit-63867d78-d003-4a6b-a799-2de0e7857b54`) directly from `firebase-applet-config.json`, enforces `browserLocalPersistence`, and supports Email/Password and Google Authentication with anonymous access disabled across both client helpers and `firestore.rules`.
- **Non-Destructive Cloud Sync (`{ merge: true }` & Tombstone Protection)**: `syncUserToFirestore` and `syncWorkspaceServersToFirestore` read existing cloud documents first, skip records flagged with `deleted: true`, merge `channels`, `roles`, `members`, `invitations`, and `joinedServerIds` without overwriting intact fields, and avoid clearing local/cloud state on network, permission, or timeout errors.
- **PII Isolation**: Sensitive account fields (`email`, `authProvider`) are excluded from `/users/{uid}` and isolated in owner-only `/users/{uid}/private/account`.
- **Soft Deletes Across Stack & Zero Physical Deletions**: SQLite (`users`, `servers`, `channels`, `messages`, `direct_messages`) and Firestore (`users`, `ownedServers`, `servers`, `channels`, `messages`) mark records with `deleted` (`deleted = 1` / `deleted: true`), `deleted_at`/`deletedAt`, and `deleted_by`/`deletedBy` instead of issuing physical `DELETE FROM` or `deleteDoc` operations. All `allow delete:` clauses in `firestore.rules` enforce `if false;`.
- **Shared Server, Channel & Message Access Controls**: `/servers/{serverId}` and `/servers/{serverId}/channels/{channelId}` restrict reads to server members/owner and updates/soft-deletes exclusively to `ownerId` (with `ownerId` and `createdAt` immutable). `/servers/{serverId}/channels/{channelId}/messages/{messageId}` restricts reads/creates to server members and edits/soft-deletes exclusively to `authorId`. `/test/connection` requires authenticated non-anonymous access.

## PoC Verification

- **Firestore Security Rules Linting**:
  - Command: `npx eslint firestore.rules`
  - Result: Exit code `0`, 0 errors and 0 warnings under `@firebase/eslint-plugin-security-rules`.
- **Rule Deployment**:
  - Action: `fax.DeployRules`
  - Result: Succeeded (`{}`) against pinned project `top-indexer-5pjks` / database `ai-studio-orbit-63867d78-d003-4a6b-a799-2de0e7857b54`.
- **Automated Integration & Security Regression Suite**:
  - Command: `npx tsx --test tests/*.test.ts`
  - Coverage verified:
    - Soft-delete lifecycle on `/api/messages/:id`, `/api/channels/:id`, `/api/servers/:id`, and `/api/users/me` confirms rows remain in SQLite with `deleted = 1`, `deleted_at`, and `deleted_by`, are hidden from active list/detail queries, and deleted user sessions/logins return `401`/`403`.
    - Static invariants confirm `browserLocalPersistence`, zero `signInAnonymously`, zero `deleteDoc`/`writeBatch`, `{ merge: true }` writes, PII split into `/users/{uid}/private/account`, authenticated `/test/connection`, and `allow delete: if false;` on all Firestore collections.
