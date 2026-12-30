# Security Specification — نظام إدارة الفوج الأول – المضرية (Firestore Rules)

## 1. Data Invariants
1. Only verified users (`request.auth.token.email_verified == true`) may access any collection; the catch-all rule denies everything else.
2. Only `habbal0947182175@gmail.com` with `email_verified == true` is bootstrapped as `OWNER` (`isOwner()`). No user can self-assign `OWNER`, `ADMIN`, or any elevated role in `userLinks`.
3. `settings/group` records initialization (`initialized: true`) and branding (`groupLogoUrl`). Only `isOwner()` can create or update it.
4. Every `patrol` must reference an existing `troop` document on creation (`exists()`).
5. Member PII (`phone`, `birthDate`, `guardianName`, `guardianPhone`, `email`) is restricted to `isOwner()`, `isAdmin()`, active leaders (`isLeader()`), or the member's own verified linked account (`resource.data.linkedUid == request.auth.uid`).
6. `auditLogs` are strictly append-only (`allow update, delete: if false;`) and readable only by `isOwner()` or `isAdmin()`.
7. All `create` and `update` operations validate exact key allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict type/size limits, `isValidId()` regex guards on path IDs, immutable `createdAt`/`id`/`ownerUid`, and server-enforced `request.time` timestamps.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/members/imp-M-017` → denied by `isVerifiedUser()`.
2. Spoofed email (`habbal0947182175@gmail.com` with `email_verified: false`) writing `/settings/group` → denied by `email_verified == true`.
3. Regular user creating `/userLinks/{uid}` with `role: "OWNER"` → denied by role check.
4. Shadow field injection (`isSuperAdmin: true`) on `PATCH /members/m1` → denied by `affectedKeys().hasOnly(...)`.
5. Oversized document ID (200 chars or containing spaces/slashes) on `/troops/{badId}` → denied by `isValidId()`.
6. Orphan patrol created with non-existent `troopId: "ghost-troop"` → denied by `exists()`.
7. Forged client timestamp (`createdAt: "2020-01-01"`) on `/meetings/mt-1` → denied by `createdAt == request.time`.
8. Non-owner reading `/auditLogs/log-1` or deleting an audit log → denied by `isAdmin()` and `allow update, delete: if false`.
9. Unbounded `targetMemberIds` array (51 items) on `/meetings/mt-1` → denied by `.size() <= 50`.
10. Member modifying their own `role` or `status` via `/members/{id}` update → denied by `isOwner() || isAdmin()`.
11. Music team modification by non-owner `GROUP_LEADER` → denied by `isOwner()` guard on `category == 'MUSIC'`.
12. Cross-user PII `get` on `/members/imp-M-017` by an unrelated non-leader verified user → denied by `isLeader() || resource.data.linkedUid == request.auth.uid`.
