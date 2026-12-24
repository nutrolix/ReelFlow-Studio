# ReelFlow Studio — Firestore Security Specification

## Data Invariants
1. All data lives strictly under `/users/{userId}/accounts/{accountId}` and `/users/{userId}/cardStates/{cardId}`.
2. Only an authenticated, email-verified user whose `request.auth.uid == userId` can read, list, create, update, or delete documents under their own `/users/{userId}` subtree.
3. `ownerId` MUST always equal `request.auth.uid` on create and remain immutable on update.
4. `createdAt` MUST equal `request.time` on create and remain immutable on update; `updatedAt` MUST equal `request.time` on both create and update.
5. Every document ID path variable and reference ID (`userId`, `accountId`, `cardId`) MUST match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
6. Every string field is strictly bounded in `.size()`, and every array (`keyPoints`, `defaultHashtags`, `hashtags`, `publishedPlatforms`) is bounded in `.size()` with element-type checks on index 0 when non-empty.
7. `accounts/{accountId}` contains per-brand Meta & Cloudinary credentials and MUST NEVER be readable by any user other than `userId`.
8. `cardStates/{cardId}` is an owner-managed synced override document; only strictly allowlisted keys may exist or be updated.

## Dirty Dozen Adversarial Payloads (must return PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1/accounts/fixfly`.
2. Unauthenticated write to `/users/u1/cardStates/fixfly-001`.
3. Cross-user read: `u2` reads `/users/u1/accounts/fixfly` (Meta/Cloudinary credential leak attempt).
4. Cross-user list: `u2` queries `/users/u1/cardStates`.
5. Unverified email write: `u1` with `email_verified: false` writes `/users/u1/cardStates/fixfly-001`.
6. Identity spoofing on create: `u1` creates `/users/u1/accounts/custom` with `ownerId: "u2"`.
7. Ghost/shadow field injection on create: `u1` creates `/users/u1/cardStates/fixfly-001` with extra key `isAdmin: true`.
8. Ghost/shadow field injection on update: `u1` updates `/users/u1/cardStates/fixfly-001` with extra key `role: "superadmin"`.
9. Immutable field hijack: `u1` updates `/users/u1/accounts/fixfly` changing `ownerId` or `createdAt`.
10. Timestamp spoofing: `u1` creates `/users/u1/cardStates/fixfly-001` with a client-provided past `updatedAt`.
11. Resource poisoning: `u1` writes a 10,000-char string to `title` or an invalid `status: "hacked"`.
12. Path ID poisoning: `u1` writes to `/users/u1/accounts/bad$id!with spaces`.
