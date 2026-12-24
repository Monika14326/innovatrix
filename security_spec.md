# AtlasMRI Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` contains PII (`email`, `displayName`, `photoURL`) and is strictly readable and writable only by the authenticated owner whose `request.auth.uid == userId`.
2. Every `caseNotes/{caseId}` and `annotations/{annotationId}` subcollection document belongs strictly to the parent `/users/{userId}` owner; `ownerId` must equal both `request.auth.uid` and the path `{userId}`.
3. Write operations require `request.auth != null && request.auth.token.email_verified == true`.
4. All document IDs (`userId`, `caseId`, `annotationId`) must match `^[a-zA-Z0-9_\\-]+$` and be at most 128 characters.
5. All timestamps (`createdAt`, `updatedAt`) must equal server time `request.time`.
6. No shadow or undocumented fields are permitted (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly()` on update).
7. Owner and creation metadata (`uid`, `ownerId`, `caseId`, `createdAt`) are immutable after creation.
8. Normalized coordinates for ROI and measurement annotations are strictly numeric and bounded between `0` and `1`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read**: `GET /users/alice` with `auth = null`.
2. **Cross-user PII read**: `GET /users/alice` with `auth.uid = "bob"`.
3. **Unverified email write**: `SET /users/alice` with `auth.uid = "alice"`, `email_verified = false`.
4. **Shadow privilege field on create**: `CREATE /users/alice` including `isAdmin: true` or `role: "admin"`.
5. **Owner UID spoofing on profile create**: `CREATE /users/alice` with `uid: "bob"`.
6. **Client-forged timestamp**: `CREATE /users/alice/caseNotes/case-01` with `updatedAt` set to a client past/future date instead of `request.time`.
7. **Oversized note DoS payload**: `CREATE /users/alice/caseNotes/case-01` with `note` string length `> 8000`.
8. **Path ID poisoning**: `CREATE /users/alice/annotations/../../../bad$id` with invalid characters or length `> 128`.
9. **Cross-user annotation list**: `LIST /users/alice/annotations` with `auth.uid = "bob"`.
10. **Immutable field tampering on update**: `UPDATE /users/alice/caseNotes/case-01` modifying `ownerId` or `caseId`.
11. **Annotation type poisoning**: `CREATE /users/alice/annotations/ann-1` with `type: "malicious"`.
12. **Out-of-bounds coordinate poisoning**: `CREATE /users/alice/annotations/ann-2` with `x: 999` or `lengthMm: -5`.
