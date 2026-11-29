# System Architecture — Arbio Intelligence

## 1. Architecture Overview

Arbio Intelligence uses a **single-runtime modular TypeScript architecture** (Express + React 19 + Vite 8 + Tailwind CSS v4) running on port `3000`. All 7 agents, the deterministic 11-state finite state machine, RBAC/idempotency middleware, and versioned `/api/v1/*` routes execute cleanly in one cohesive backend without microservice sprawl.

```mermaid
flowchart TB
    subgraph UI["Four Connected Frontend Interfaces (React 19 + Vite)"]
        GuestUI["Customer Experience\n(GuestChannelPanel)"]
        OpsUI["Operations Command Center\n(CommandCenter / Intelligence / Operations)"]
        TechUI["Mobile-First Technician Workspace\n(TechnicianWorkspaceView)"]
        IntelUI["Intelligence & Memory Workspace\n(KnowledgeGraph / Predictive / Analytics)"]
    end

    subgraph API["Express API Layer (/api/v1/*)"]
        MW["RBAC + Property Isolation\n+ Idempotency-Key Middleware"]
        Router["v1Router.ts"]
    end

    subgraph Core["Deterministic Orchestration & 7 Typed Agents"]
        FSM["11-State Lifecycle Machine\n(lifecycleMachine.ts)"]
        Agents["Agent Pipeline\n(agentPipeline.ts)"]
        Graph["Portfolio Graph & Recurrence Engine\n(graphEngine.ts)"]
    end

    subgraph Data["Persistence & Integrations"]
        Store["ArbioOpsStore +\nAtomic Local Adapter (.data/arbio-state.json)"]
        FB["Firebase Firestore + Auth\n(Hardened firestore.rules)"]
        Partners["Gemini AI • Cognee Cloud Memory\nGradium EU TTS • Tavily • ClickHouse"]
    end

    GuestUI & OpsUI & TechUI & IntelUI --> MW --> Router
    Router --> FSM
    Router --> Agents
    Router --> Graph
    Agents --> Partners
    FSM --> Store
    Router --> Store
    UI --> FB
```

---

## 2. Deterministic 11-State Resolution Lifecycle

LLMs never mutate incident state directly. Every transition passes through `assertValidLifecycleTransition` in `server/workflow/lifecycleMachine.ts`, enforcing legal edges and closure guards (customer confirmation, completion evidence, learning completion, and prevention analysis).

```mermaid
stateDiagram-v2
    [*] --> Delegated
    Delegated --> Understood: CustomerUnderstandingAgent
    Understood --> Investigating: ContextIntelligenceAgent
    Investigating --> Coordinating: ResolutionCoordinatorAgent
    Investigating --> HumanEscalation: Safety Hazard / High Risk
    Coordinating --> InProgress: WorkOrder Dispatched
    Coordinating --> AwaitingVerification: Safe Autonomous Self-Fix
    Coordinating --> HumanEscalation: Spend > Policy Cap
    HumanEscalation --> Coordinating: Ops Re-routes
    HumanEscalation --> InProgress: Ops Approves Dispatch
    InProgress --> AwaitingVerification: Tech Submits Completion + Evidence
    InProgress --> HumanEscalation: Unsuccessful Repair Attempt
    AwaitingVerification --> InProgress: Customer Reopens (Still Unresolved)
    AwaitingVerification --> Resolved: Customer Confirms + Evidence Guard
    Resolved --> Learning: OrganizationalLearningAgent
    Learning --> PreventionAnalysis: PreventionIntelligenceAgent
    PreventionAnalysis --> Closed: All Closure Guards Satisfied
    Closed --> [*]
```

---

## 3. Architectural Design Choices

- **Single Runtime over Microservices:** Eliminates network serialization fragility and keeps unit, integration, and 13-step E2E testing fast and deterministic (`< 1s` execution).
- **Atomic File Persistence + Firebase Firestore:** Server operational state writes atomically (`tmp` + `rename`) to `.data/arbio-state.json` (bypassed via `ARBIO_DISABLE_FILE_PERSISTENCE=true` in CI tests), while Firebase Authentication + hardened Firestore rules provide cloud-backed audit synchronization and user identity.
- **Graceful Partner Fallbacks:** External services (Gemini, Cognee Cloud, Gradium TTS, Tavily, ClickHouse) are strictly non-blocking—timeouts, missing keys, or malformed structured AI output fall back to schema-validated deterministic logic without dropping incident or work order state.
