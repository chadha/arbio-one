# Security & Governance Architecture — Arbio Intelligence

## 1. Role-Based Access Control (RBAC) Matrix

Enforced server-side via `server/middleware/rbacAndIdempotency.ts` (`attachAuthContext`, `requireRoles`, `assertPropertyAccess`) and mirrored in deployed Firebase Firestore rules (`firestore.rules`).

| Endpoint / Capability | `customer` | `technician` | `owner` | `ops_agent` | `admin` |
| --- | :---: | :---: | :---: | :---: | :---: |
| `POST /api/v1/customer/messages` | Own reservation/property only | No | No | Yes | Yes |
| `GET /api/v1/incidents` & `:id` | Own property only | Yes | Own scope | Yes | Yes |
| `POST /api/v1/incidents/:id/coordinate` | Denied (403) | Denied (403) | Denied (403) | Yes | Yes |
| `POST /api/v1/incidents/:id/verify` & `:id/reopen` | Own property only | No | No | Yes | Yes |
| `GET/PATCH /api/v1/work-orders` & `:id/evidence` | Denied (403) | Yes | Denied (403) | Yes | Yes |
| `GET /api/v1/properties/:id/knowledge` | Own property only | Yes | Own scope | Yes | Yes |
| `GET /api/v1/prevention/recommendations` | Denied (403) | Denied (403) | Read-only | Yes | Yes |
| `POST /api/v1/prevention/recommendations/:id/approve` | Denied (403) | Denied (403) | Denied (403) | Yes | Yes |
| `POST /api/v1/demo/reset` | Denied (403) | Denied (403) | Denied (403) | Yes | Yes |

---

## 2. Tenant & Property Isolation

- Customers cannot access, delegate on behalf of, or read knowledge/incidents for any property outside their active reservation (`403 UNAUTHORIZED_PROPERTY_ACCESS`).
- Unknown customer or non-existent reservation queries fail closed (`404 UNKNOWN_CUSTOMER_OR_RESERVATION`) without revealing apartment addresses, door access codes, or equipment details.

---

## 3. Firebase Firestore Security Rules (`firestore.rules`)

Hardened and deployed following all eight security pillars (validated with `npx eslint firestore.rules` and `firestore.rules.test.ts`):
- **Default-Deny Catch-All:** Unmatched document paths are explicitly denied.
- **No Unauthenticated PII Reads:** Every collection requires `request.auth != null` and verified role or resource ownership.
- **Privilege Escalation Prevention:** Self-registration in `/users/{uid}` is strictly locked to `role == 'customer'`; `role` and `email` fields are immutable on self-updates.
- **Strict Field Validation & Allowlisting:** `hasOnly(...)` schema enforcement, bounded string lengths, and allowed enum checks across `/users`, `/incidents`, `/workOrders`, `/knowledgeRecords`, `/preventiveRecommendations`, and `/auditEvents`.
- **Immutable Audit Events:** `/auditEvents` denies all `update` and `delete` operations.

---

## 4. Operational Integrity & Secret Management

- **Server-Side API Keys Only:** `GEMINI_API_KEY`, `GRADIUM_API_KEY`, `TAVILY_API_KEY`, `COGNEE_API_KEY`, and `CLICKHOUSE_PASSWORD` remain strictly server-side in `process.env` and are never exposed in client bundles or UI inputs.
- **Idempotency Protection:** `Idempotency-Key` header deduplicates customer delegations, incident creation, and work order creation (`X-Idempotent-Replay: true`).
- **Human Governance Gates:** Safety hazards (gas, smoke, fire) and repairs exceeding policy spend limits automatically route to `HumanEscalation`; preventive maintenance campaigns require explicit Human Ops approval.
- **Complete Auditability:** Every lifecycle transition, work order update, evidence upload, notification retry, and approval writes an ordered `AuditEvent`.
