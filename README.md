# Arbio Intelligence

> **Open. Resolve. Learn. Prevent.**  
> *We don't close tickets. We close problems, verify customer satisfaction, learn from every resolution, and prevent recurrence.*

Arbio Intelligence is an AI-native, closed-loop operational resolution platform built for short-term rental hospitality operations. Guests delegate problems in natural language (text, voice, or photo), and the platform deterministically orchestrates diagnosis, field technician dispatch, completion evidence verification, customer confirmation, organizational memory ingestion, and building-level preventive maintenance.

---

## Core Architecture Highlights

- **Strict 11-State Resolution Lifecycle (`server/workflow/lifecycleMachine.ts`)**: Deterministic finite state machine (`Delegated → Understood → Investigating → Coordinating → InProgress → AwaitingVerification → Resolved → Learning → PreventionAnalysis → Closed`, with `HumanEscalation` and `AwaitingVerification → InProgress` reopen paths). AI agents recommend actions; only deterministic transition guards advance state.
- **7 Explicit Typed Agents (`server/agents/agentPipeline.ts`)**: `CustomerUnderstandingAgent`, `ContextIntelligenceAgent`, `ResolutionCoordinatorAgent`, `TechnicianSupportAgent`, `VerificationAgent`, `OrganizationalLearningAgent`, and `PreventionIntelligenceAgent`.
- **4 Connected Interfaces**:
  1. **Customer Experience (`src/components/GuestChannelPanel.tsx`)**: Voice/photo/chat issue delegation, proactive updates, **Confirm Problem Resolved**, and **Still Unresolved (Reopen)**.
  2. **Operations Command Center (`src/components/CommandCenterView.tsx`, `IntelligencePanel.tsx`, `OperationsPanel.tsx`)**: **North Star Metric: Verified Problem Resolution Rate**, live 11-state lifecycle timeline, evidence inspector, and human governance approvals.
  3. **Mobile-First Technician Workspace (`src/components/TechnicianWorkspaceView.tsx`)**: Assigned work orders, access instructions, safety guardrails, interactive diagnostic checklist, accept/reject (with auto-reassignment), unsuccessful-repair escalation, completion evidence upload, and completion submission.
  4. **Intelligence & Memory Workspace (`src/components/KnowledgeGraphView.tsx`, `PredictiveIntelligenceView.tsx`, `PortfolioAnalyticsView.tsx`)**: Cognee Cloud cognitive memory (`services/MemoryService.ts`), building-level recurring heating detection, and human-approved preventive maintenance campaigns.
- **Versioned API & Durability**: `/api/v1/*` REST API with RBAC, customer property isolation, `Idempotency-Key` deduplication, atomic local persistence (`.data/arbio-state.json`), and hardened Firebase Firestore rules (`firestore.rules`).

---

## Quickstart

```bash
# 1. Install dependencies
npm install

# 2. Configure optional environment variables
cp .env.example .env

# 3. Start full-stack server (Express API + Vite frontend on port 3000)
npm run dev

# 4. Run automated tests (Unit + Integration + 13-Step E2E + 10 Adversarial Cases + Firestore Rules)
npm test

# 5. Typecheck & Production build
npm run lint && npm run build
```

---

## Key API Endpoints (`/api/v1`)

| Method & Path | Purpose |
| --- | --- |
| `POST /api/v1/customer/messages` | Delegate a guest issue (supports `Idempotency-Key`, RBAC, property isolation) |
| `GET /api/v1/incidents` / `POST /api/v1/incidents` | List/create incidents |
| `GET /api/v1/incidents/:id` / `:id/timeline` | Full incident detail + ordered lifecycle & audit trail |
| `POST /api/v1/incidents/:id/coordinate` | Operations approval & technician dispatch coordination |
| `POST /api/v1/incidents/:id/verify` | Customer confirms resolution (triggers Learning → Prevention → Closed) or reopens |
| `POST /api/v1/incidents/:id/reopen` | Explicit incident reopen back to `InProgress` |
| `GET /api/v1/work-orders` / `PATCH /api/v1/work-orders/:id` | Technician accept, reject (auto-reassign), start, escalate unsuccessful repair, or complete |
| `POST /api/v1/work-orders/:id/evidence` | Attach mandatory completion evidence (photo, thermal, pressure gauge) |
| `GET /api/v1/properties/:id/knowledge` / `:id/incidents` | Property knowledge records & incident history |
| `GET /api/v1/prevention/recommendations` / `POST .../:id/approve` | Building/fleet preventive recommendations & human approval |
| `GET /api/v1/analytics/resolution` | North Star **Verified Problem Resolution Rate** + 9 supporting KPIs |
| `GET /api/v1/health` / `GET /api/v1/openapi.json` / `POST /api/v1/demo/reset` | Health, OpenAPI spec, and synthetic Berlin dataset reset |

---

## Documentation Index

- [`PRODUCT_SPEC.md`](./PRODUCT_SPEC.md) — Mission, North Star metric, 7 core principles, 4 user interfaces
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — System architecture & 11-state lifecycle Mermaid diagrams
- [`DOMAIN_MODEL.md`](./DOMAIN_MODEL.md) — Entity relationships & synthetic 3-building Berlin portfolio dataset
- [`AGENT_CONTRACTS.md`](./AGENT_CONTRACTS.md) — Input/output schemas, guardrails, and fallbacks for all 7 agents
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) — Phased implementation record & architectural assumptions
- [`EVALUATION.md`](./EVALUATION.md) — North Star + 9 supporting KPIs, automated test results, honest data disclosure
- [`SECURITY.md`](./SECURITY.md) — RBAC matrix, tenant isolation, Firestore security rules, auditability
- [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md) — 5-minute end-to-end live walkthrough script
