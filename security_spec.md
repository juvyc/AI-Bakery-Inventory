# Security Specification — Levain Ledger

## 1. Data Invariants
1. Every workspace document `/workspaces/{workspaceId}` is strictly owned by `workspaceId == request.auth.uid` and `ownerId == request.auth.uid`.
2. Ingredients, lots, and stock movements under `/workspaces/{workspaceId}/*` require verified email authentication (`request.auth.token.email_verified == true`), matching `workspaceId == request.auth.uid`, and parent workspace existence (`exists(...)` / `existsAfter(...)`).
3. An `IngredientLot` or `StockMovement` cannot exist without a valid parent `Ingredient` (`existsAfter(.../ingredients/$(incoming().ingredientId))`).
4. Lot states `'depleted'` and `'discarded'` are terminal; once a lot transitions to `'depleted'` or `'discarded'`, no further updates are permitted.
5. `StockMovement` documents are append-only immutable audit records; `update` and `delete` are unconditionally denied.
6. All `createdAt` and `updatedAt` timestamps must equal `request.time`; `ownerId`, `createdAt`, `ingredientId`, `initialQty`, `receivedAt`, and `unit` (on lots) are immutable after creation.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read/write**: Unauthenticated client attempts `get(/workspaces/user1/ingredients/ing1)` -> `PERMISSION_DENIED`.
2. **Unverified email write**: Authenticated user with `email_verified: false` attempts to create an ingredient -> `PERMISSION_DENIED`.
3. **Cross-tenant access**: User B (`uid: user2`) attempts to list or read `/workspaces/user1/ingredients` -> `PERMISSION_DENIED`.
4. **Identity spoofing on create**: User A creates an ingredient in `/workspaces/userA/ingredients/ing1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
5. **Shadow / ghost field injection**: User A creates an ingredient with an extra field `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` rejection).
6. **ID poisoning**: User A attempts to create `/workspaces/userA/ingredients/bad$id!` or a 200-char ID -> `PERMISSION_DENIED` (`isValidId`).
7. **Orphaned lot creation**: User A attempts to create a lot referencing a non-existent `ingredientId: "missing_ing"` -> `PERMISSION_DENIED` (`existsAfter` check).
8. **Negative stock poisoning**: User A attempts to update an ingredient's `currentQty` to `-5` or a string `"lots"` -> `PERMISSION_DENIED`.
9. **Terminal lot mutation**: User A attempts to reactivate or edit a lot whose `status` is already `'discarded'` -> `PERMISSION_DENIED`.
10. **Immutable field tampering**: User A attempts to alter `createdAt` or `ownerId` during an ingredient update -> `PERMISSION_DENIED`.
11. **Forged client timestamp**: User A sends a past `Date` for `createdAt` instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
12. **Audit log tampering**: User A attempts to `update` or `delete` a `StockMovement` record -> `PERMISSION_DENIED`.
