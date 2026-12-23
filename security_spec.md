# AgriMarket AI — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict User Ownership**: Every document under `/users/{userId}` and its subcollections (`marketObservations`, `listings`, `soilReports`, `insuranceDrafts`, `alerts`) can only be read, listed, created, updated, or deleted by the authenticated, email-verified user where `request.auth.uid == userId` and `ownerId == request.auth.uid`.
2. **Parent Existence (Master Gate)**: Subcollection document creation verifies that the parent `/users/{userId}` profile document exists and belongs to `request.auth.uid`.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
4. **Strict Schema & Bounds**: Every write validates exact required and allowed keys (`hasAll` + `hasOnly`), numeric bounds (no negative prices/areas), enum allowlists (only `Andhra Pradesh` or `Telangana`), and explicit `.size()` checks on every string.
5. **Terminal State Locking**: Once a `ProduceListing` reaches `status == 'sold'` or `'closed'`, or a `PriceAlert` reaches `status == 'dismissed'`, no further updates are allowed.
6. **PII Isolation**: User email (`UserProfile.email`) and farmer phone (`ProduceListing.contactPhone`) are isolated strictly to `request.auth.uid == userId`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-User Read**: User B attempts `get` on `/users/userA/soilReports/r1`.
2. **Cross-User List**: User B attempts `list` on `/users/userA/marketObservations`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create` on `/users/userA/alerts/a1`.
4. **Identity Spoofing**: User A creates `/users/userA/listings/l1` with `ownerId: "userB"`.
5. **Shadow Ghost Field**: User A creates `/users/userA/alerts/a1` with extra key `isAdmin: true`.
6. **ID Poisoning**: User A creates `/users/userA/alerts/<200-char-invalid-id!@#>` violating `isValidId()`.
7. **State Scope Violation**: User A creates `MarketObservation` with `state: "Karnataka"` (outside AP/Telangana allowlist).
8. **Negative Price Poisoning**: User A creates `MarketObservation` with `modalPrice: -500` or `minPrice > maxPrice`.
9. **Timestamp Forgery**: User A creates `SoilReport` with client-supplied `createdAt` instead of `request.time`.
10. **Immutable Field Mutation**: User A updates `ProduceListing` attempting to modify `createdAt` or `ownerId`.
11. **Terminal State Re-opening**: User A updates a `ProduceListing` whose existing `status` is `'sold'` back to `'active'`.
12. **Resource Exhaustion String**: User A updates `MarketObservation.notes` with a 10,000-character string exceeding `maxLength: 300`.
