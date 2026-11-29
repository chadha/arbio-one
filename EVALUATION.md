# Evaluation & Verification — Arbio Intelligence

## 1. North Star & Supporting Metrics

All metrics are computed dynamically from live persisted store records via `ArbioOpsStore.getResolutionAnalytics()` (`GET /api/v1/analytics/resolution`). No KPI values are fabricated or hardcoded.

| Metric | Type | Exact Formula |
| --- | --- | --- |
| **Verified Problem Resolution Rate** | **North Star** | `(Closed incidents with customerConfirmed === true) / (Total incidents) × 100` |
| **First-Time Resolution Rate** | Supporting | `(Verified closed incidents with reopenCount === 0) / (Verified closed incidents) × 100` |
| **Customer Confirmation Rate** | Supporting | `(Incidents with customerConfirmed === true) / (Incidents reaching AwaitingVerification or Closed) × 100` |
| **Reopen Rate** | Supporting | `(Incidents with reopenCount > 0) / (Total incidents) × 100` |
| **Median First-Response Time** | Supporting | Median `firstResponseSeconds` across all incidents |
| **Completion Evidence Compliance** | Supporting | `(Completed work orders with >= 1 EvidenceAttachment) / (Completed work orders) × 100` |
| **Knowledge Reuse Rate** | Supporting | `(Incidents utilizing matched historical/tribal knowledge) / (Total incidents) × 100` |
| **Active Work Orders** | Supporting | Count of work orders in `assigned`, `accepted`, or `in_progress` |
| **Preventive Recommendations** | Supporting | Count of `proposed` vs `approved` building/fleet preventive campaigns |
| **Lifecycle State Distribution** | Supporting | Exact count of incidents across all 11 deterministic lifecycle states |

> **Honest Dataset Disclosure:** The default seeded metrics reflect a synthetic Berlin 3-building / 20-property demo portfolio (`berlinPortfolioSeed.ts`) designed to demonstrate closed-loop heating resolution and building-level recurrence detection. Every state mutation via the UI or `/api/v1/*` API recalculates these metrics in real time.

---

## 2. Automated Verification Matrix (`npm test`)

Executed via `tsx --test tests/arbio.test.ts firestore.rules.test.ts`:

1. **Unit Tests — Deterministic 11-State FSM**:
   - Verifies all 11 states and allowed transition graph.
   - Confirms illegal transitions (`Delegated → Closed`, `InProgress → Closed`) throw `LifecycleTransitionError`.
   - Confirms closure guards reject `Resolved` without `customerConfirmed` or field `hasCompletionEvidence`, and reject `Closed` without `learningCompleted` and `preventionAnalyzed`.
2. **Unit Tests — Typed Agents**:
   - `CustomerUnderstandingAgent`: heating classification + gas/smoke hazard detection (`severity: critical`).
   - `TechnicianSupportAgent`: structured checklist, access instructions, safety guardrails.
   - `VerificationAgent`: blocks closure when field work order lacks evidence.
   - `PreventionIntelligenceAgent`: detects recurring heating cluster in *Kastanienhof Prenzlauer Berg* (`bld-kastanienhof`).
3. **Full 13-Step Flagship Heating E2E**:
   - Exercises live Express `/api/v1/*` router end-to-end from Elena Lindqvist's voice/text delegation through Ops coordination, technician accept/diagnose, evidence guard (`400` without evidence), evidence upload (`201`), work completion (`AwaitingVerification`), customer confirmation (`Resolved → Learning → PreventionAnalysis → Closed`), property knowledge verification, Ops approval of building preventive recommendation, ordered audit timeline, and North Star analytics recalculation.
4. **All 10 Mandatory Adversarial Edge Cases**:
   1. Unknown customer / invalid reservation (`404 UNKNOWN_CUSTOMER_OR_RESERVATION`)
   2. Unauthorized cross-property access (`403 UNAUTHORIZED_PROPERTY_ACCESS`)
   3. Duplicate customer message with `Idempotency-Key` (`X-Idempotent-Replay: true`, zero duplicates)
   4. Missing historical data (`missingHistoryFallbackUsed: true`)
   5. Technician rejects assignment (automatic backup technician reassignment)
   6. Unsuccessful repair attempt (`HumanEscalation` + proactive customer notification)
   7. Customer refuses resolution (`AwaitingVerification → InProgress`, `reopenCount++`)
   8. Invalid AI structured output (schema validation + deterministic fallback)
   9. Unavailable knowledge service (`knowledgeSourceStatus: 'fallback_unavailable'`)
   10. Notification delivery failure (`notificationWarning` + `notification_retry_queued` audit log)
5. **Firestore Security Rules Verification (`firestore.rules.test.ts` + `npx eslint firestore.rules`)**:
   - Validates deny-by-default posture, role immutability, self-signup privilege-escalation prevention, strict field allowlisting, and zero ESLint security-rule violations.
