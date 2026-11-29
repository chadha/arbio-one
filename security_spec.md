# Arbio Intelligence — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied (`allow read, write: if false;`).
2. **PII Isolation**: User documents (`/users/{userId}`) contain email and role and are readable/writable strictly by the owning verified UID (`request.auth.uid == userId`) or a verified admin. Self-assigned privileged roles (`admin`, `ops_agent`, `technician`, `owner`) are forbidden on creation or update.
3. **Referential Integrity**: A `WorkOrder` cannot be created unless its parent `/incidents/{incidentId}` exists. A `KnowledgeRecord` cannot be created unless its parent `/incidents/{incidentId}` exists.
4. **Terminal State Locking**: Once an `Incident` reaches `lifecycleState == 'Closed'`, non-admin clients are strictly blocked from further updates. Once a `PreventiveRecommendation` reaches `approved` or `rejected`, non-admin clients cannot mutate it.
5. **Immutable Audit Trail**: `/auditEvents/{eventId}` is append-only; updates and deletes are unconditionally denied for non-admins.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`.
7. **Zero Client Query Delegation**: Every `allow list` rule evaluates `resource.data` directly against `request.auth.uid` or verified admin email without calling `get()` or `exists()`.

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST return PERMISSION_DENIED)
1. **Shadow Field Injection on Incident Create**: Adding undeclared `"isVerified": true` to `/incidents/INC-1`.
2. **Privilege Escalation on User Profile Create**: Setting `"role": "admin"` on `/users/{uid}`.
3. **Role Self-Promotion on User Profile Update**: Updating `"role"` from `"customer"` to `"ops_agent"` on `/users/{uid}`.
4. **Cross-Tenant PII Read**: Authenticated User B attempting `get` on `/users/{userA}`.
5. **Identity Spoofing on Incident Create**: User A setting `"ownerUid": "userB"` on `/incidents/INC-2`.
6. **ID Poisoning (Denial of Wallet)**: Using a 150-char invalid document ID with spaces/symbols on `/incidents/{badId}`.
7. **Orphaned WorkOrder Create**: Creating `/workOrders/WO-1` referencing a non-existent `incidentId`.
8. **Terminal State Mutation**: Attempting to update an `/incidents/INC-CLOSED` document whose `lifecycleState == 'Closed'` as a non-admin.
9. **Client Timestamp Forgery**: Creating an incident with a client-fabricated `createdAt` timestamp instead of `request.time`.
10. **Value Poisoning on Allowed Update Field**: Updating `title` on an incident with a boolean or >240-char string.
11. **Audit Log Tampering**: Attempting `update` or `delete` on `/auditEvents/EVT-1`.
12. **Unverified Admin Email Spoofing**: Claiming admin email with `email_verified: false` to read another user's incident.
