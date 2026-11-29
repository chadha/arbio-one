<div align="center">

# Arbio One

**Guests never have to ask. Problems are fixed in one conversation.**

Big Berlin Hack 2026 · Arbio Track: *"From Guest Problem to Fixed"*

[![Live Demo](https://img.shields.io/badge/Live_Demo-Open_App-1C1B19?style=for-the-badge)](https://ais-pre-hu6hzow27s2yovgkapg2l4-1024012322636.europe-west2.run.app)
[![Demo Video](https://img.shields.io/badge/Demo_Video-Watch_on_YouTube-B08D57?style=for-the-badge&logo=youtube&logoColor=F7F4EF)](https://youtu.be/2n3IeX9XESc)
[![Narration Script](https://img.shields.io/badge/Script-Read_Timestamps-7A9A82?style=for-the-badge)](./docs/diagrams/pitch-demo-script.md)

</div>

---

## Contents

1. [The problem](#the-problem) · 2. [The approach](#the-approach) · 3. [Live demo (60 seconds)](#live-demo-60-seconds) · 4. [Architecture](#architecture) · 5. [Ontology](#ontology) · 6. [Top 5 use cases](#top-5-use-cases) · 7. [Responsible AI & guardrails](#responsible-ai--guardrails) · 8. [Evaluation](#evaluation) · 9. [Hackathon sponsors & partner technologies](#hackathon-sponsors--partner-technologies) · 10. [Architecture decisions](#architecture-decisions) · 11. [Getting started](#getting-started) · 12. [Project structure](#project-structure) · 13. [Limitations & roadmap](#limitations--roadmap) · 14. [References & books](#references--books) · 15. [Team](#team)

---

## The problem

A guest checks into Berlin Apartment 108 at 21:45 and sends a WhatsApp message at 22:00: *"Die Heizung funktioniert nicht, es ist eiskalt."* Today that single message triggers a broken relay across WhatsApp, a PMS tab, a PDF appliance manual, a spreadsheet of on-call technicians, and a shift hand-off. The guest repeats their booking number and problem twice, waits while the apartment gets colder, and leaves a 2-star review—while operations burns staff minutes and misses clean upsell revenue on healthy stays.

---

## The approach

Arbio One combines two operating pillars—**Anticipate** before the guest writes, and **React in one conversation** when something breaks—governed by a strict **Fix → Delight → Earn** hierarchy.

| Layer | Pillar / Rule | Mechanism in code | Primary KPI |
| --- | --- | --- | --- |
| **Anticipate** | Eliminate preventable messages | Stage 8 logs an `anticipation_miss` whenever a guest asks for Wi-Fi, parking, or check-in facts after arrival, queuing a 48h pre-arrival push. | Anticipation misses logged (`anticipationMissesLogged`) |
| **Fix** *(Priority 1)* | Resolve Basic expectations in one thread | 8-stage ontology pipeline grounds the stay, validates SHACL constraints, runs SPARQL evidence, dispatches technicians/codes, and pauses all paid offers. | First-contact resolution (`firstContactResolutionPct`) & time to first reply (`avgFirstReplyMs`) |
| **Delight** *(Priority 2)* | Recover emotional trust after resolution | Once Basic issues close, queues a human-approved `RecoveryGesture` (e.g., complimentary 13:00 late checkout) weighted by the Peak-End rule. | Peak-End Delight Score (`0–10`) |
| **Earn** *(Priority 3)* | Monetize only healthy stays | `Fix → Delight → Earn` middleware (`useUnifiedInbox.ts` + `POL-FDE-01`) blocks paid offers whenever any Basic incident is open. | Net Stay Value (`netStayValueEur`) & protected revenue (`revenueProtectedEur`) |

### The feedback mechanism

![Arbio One — The Guest Experience & Revenue Flywheel](docs/diagrams/flywheel.png)

- **Earn** generates revenue, satisfaction, and operational outcome signals.
- Those signals become **organizational memory**.
- The **ontology** connects outcomes to guest expectations, properties, incidents, and policies.
- **Anticipate** uses this intelligence to prevent the next problem.

![Arbio One Service Blueprint](docs/diagrams/service-blueprint.svg)
<sub>Animated 16:9 motion version: [`docs/diagrams/service-blueprint.html`](./docs/diagrams/service-blueprint.html) · Slide PNG: [`docs/diagrams/service-blueprint.png`](./docs/diagrams/service-blueprint.png)</sub>

---

## Live demo (60 seconds)

A judge can trigger the full 8-stage pipeline from WhatsApp or directly in the browser with zero setup.

### Option A — WhatsApp Sandbox (if Twilio credentials are configured)
1. In the Twilio Console (*Messaging → Try it out → Send a WhatsApp message*), join the sandbox by sending your sandbox join phrase (`join <sandbox-code>`) to your configured `TWILIO_WHATSAPP_FROM` sandbox number, and point the inbound webhook (`HTTP POST`) to `https://<your-host>/api/whatsapp/inbound`.
2. Open `/team` in the browser to watch the live 8-stage trace stream via SSE (`GET /api/v1/live-demo/stream`). Any unmapped demo sender automatically maps to **Sophia Weber** (`Booking:BK-2026-1089`, `Property:BerlinApt108`), or bind your number via `TWILIO_DEMO_PHONE_OVERRIDE`.

### Option B — In-App Guest Phone Simulator (zero external dependencies)
1. Open `/guest` (Guest Phone Simulator) and `/team` (Operations Cockpit) side by side—or toggle between them in the header.
2. Send these 5 messages (also available as 1-tap presets in `GuestPhoneSimulatorView.tsx`):

| # | Message to send | What to watch in `/team` |
| --- | --- | --- |
| 1 | `Die Heizung funktioniert nicht, es ist eiskalt` | Grounds `Asset:Heating#apt108`, sends 3-step Vaillant ecoTEC reset in German, pauses upsells. Follow up with a thermostat photo to dispatch Jonas Becker (ETA 35 min). |
| 2 | `I was charged twice for my booking` | Confirms 2× €412.00 charges (`PAY-412-A`, `PAY-412-B`), triggers `POL-FIN-01` (> €150), queues 1-tap Human Approval card. |
| 3 | `The door code doesn't work` | Checks 2 failed PINs in last 5 min, sends backup PIN `884291#` + entrance photo. A 3rd failure escalates directly to a live duty-host call (`POL-LOCK-01`). |
| 4 | `Apartment 204 was not cleaned today and the next guest arrives at 15:00.` | Dispatches backup cleaner Klara Neumann, flags `BerlinSparkle Cleaning GmbH` (3 misses / 30 days), protects €390 stay. |
| 5 | `Where can I park?` | Answers immediately with Bay B14 + gate code `4418#` and logs an `anticipation_miss` for 48h pre-arrival automation. |

Use **Reset Demo** in the top bar (or `POST /api/v1/live-demo/reset`) to restore the seeded state at any time.

---

## Architecture

One Express + TypeScript backend runs every guest channel through the same 8-stage ontology pipeline and streams state changes to the Operations cockpit in real time.

### System architecture

![Arbio One System Architecture](docs/diagrams/architecture.svg)
<sub>Animated 16:9 motion version: [`docs/diagrams/architecture.html`](./docs/diagrams/architecture.html) · Slide PNG: [`docs/diagrams/architecture.png`](./docs/diagrams/architecture.png)</sub>

<details>
<summary>Mermaid source (System architecture)</summary>

```mermaid
flowchart LR
  WA["WhatsApp\n(Twilio Webhook)"] --> WH["POST /api/whatsapp/inbound\nHMAC-SHA1 + 200 ACK < 2s"]
  SIM["In-App Guest Phone\n(/guest)"] --> API["POST /api/v1/live-demo/messages"]
  WH --> PIPE["8-Stage Ontology Pipeline\n(server/liveDemo/ontologyPipeline.ts)"]
  API --> PIPE
  PIPE <--> STORE[("Seeded & Persisted Store\n.data/arbio-live-demo.json\n+ Optional Firestore")]
  PIPE --> TOOLS["Governed Actions\nTickets · Dispatch · Approvals\nPolicy Gates (POL-FIN / LOCK / SAFE)"]
  TOOLS --> COCKPIT["Operations Cockpit (/team)\nStory · Product · Engineer\nSSE /stream + WebSocket"]
  PIPE --> MEM["Organizational Memory\nLocal ORG + Optional Cognee"]
```

</details>

### 8-stage ontology pipeline

Every message passes through eight deterministic, observable stages—shown with plain-English verbs in **Story** view and technical artifacts in **Engineer** view.

![Arbio One 8-Stage Ontology Pipeline](docs/diagrams/pipeline-steps.svg)
<sub>Animated 16:9 motion version for video recording: [`docs/diagrams/pipeline-steps.html`](./docs/diagrams/pipeline-steps.html) · Slide PNG: [`docs/diagrams/pipeline-steps.png`](./docs/diagrams/pipeline-steps.png)</sub>

<details>
<summary>Mermaid source (8-stage pipeline)</summary>

```mermaid
flowchart LR
  S1["1. Listen\nINGEST"] --> S2["2. Understand\nEXTRACT"]
  S2 --> S3["3. Connect\nGROUND (RDF)"]
  S3 --> S4["4. Check\nVALIDATE (SHACL)"]
  S4 --> S5["5. Prove\nEVIDENCE (SPARQL)"]
  S5 --> S6["6. Decide\nPOLICY GATES"]
  S6 --> S7["7. Help\nACT & REPLY"]
  S7 --> S8["8. Remember\nMEMORY WRITE-BACK"]
```

</details>

### Worked example: `"I was charged twice for my booking"`

Traced directly against `processGuestMessage()` for `guest-marcus` (`Booking:BK-2026-1042`):

| Stage | What happens | Concrete output |
| --- | --- | --- |
| **1. Listen / Ingest** | Resolves sender to seeded guest & language (`en`), attaches trace ID, broadcasts `trace:started`. | `Guest:MarcusLindner` · `Booking:BK-2026-1042` · `Property:BerlinApt204` |
| **2. Understand / Extract** | Classifies intent, lane, sentiment, and urgency via `gemini-4-hydrogen` (`ThinkingLevel.LOW`, 4.2s timeout) with deterministic fallback. | `intent: duplicate_charge`, `lane: problem`, `sentiment: frustrated`, `urgency: high` |
| **3. Connect / Ground** | Resolves booking, property, payment records, and governing policy into RDF triples. | 5 triples: `Booking:BK-2026-1042 hasPayment Payment:PAY-412-A/B`, `Issue:DuplicateCharge governedBy Policy:POL-FIN-01` |
| **4. Check / Validate** | Evaluates 4 SHACL shapes including the financial cap and `Fix → Delight → Earn` upsell gate. | `3/4 passed` · `sh:PolicyFinancialCapShape` triggers warning (`€412.00 > €150.00` cap) |
| **5. Prove / Evidence** | Executes competency query `CQ-FIN-02` (`Duplicate Payments Within 10 Minutes`) over payment records. | 2 rows: `PAY-412-A` & `PAY-412-B`, €412.00 each, card `4417`, 2 min apart |
| **6. Decide / Policy gates** | Applies `POL-FIN-01` and `POL-FDE-01`: blocks autonomous refund, pauses all upsells, adds `Action:refund_approval_card`. | `requiresHumanApproval: true`, `upsellsPaused: true` |
| **7. Help / Act & reply** | Creates ticket `TKT-FIN-*` and pending approval card; sends grounded EN reply (single-question enforced). | *"I have verified the duplicate €412.00 charge on your card ending 4417 (2 minutes apart) for booking BK-2026-1042… submitted for immediate approval."* |
| **8. Remember / Write-back** | Records root cause and idempotency recommendation to local memory (and Cognee if configured). | `kind: policy_execution` · *"Enforce payment intent idempotency key per booking checkout window."* |

---

## Ontology

Arbio's operational knowledge is modeled as a versioned three-box ontology (**C-Box** SKOS concepts, **T-Box** OWL classes/properties, **A-Box** individuals) with closed-world SHACL validation and SPARQL competency questions.

- **Modules (`v1.0.0` → `v1.1.0`)**:
  - `v1.0.0` canonical baseline (**13 modules**, 18 OWL classes, 15 object properties, 6 data properties, 6 SHACL shapes, 10 CQs): `Guest`, `Owner`, `Property`, `Apartment`, `Reservation`, `Payment`, `Asset`, `Incident`, `Maintenance`, `Policy`, `Resolution`, `OperationalAction`, `BusinessOutcome`.
  - `v1.1.0` active extension (**+1 module**, `Guest Experience & Delight` → **14 modules**, 26 classes, 9 SHACL shapes, 14 CQs): adds `JourneyStage`, `Touchpoint`, `GuestSignal`, `Expectation` (`basic | performance | delighter`), `DelightMoment`, `ServiceRecovery`, `DelightScore`, and `RecoveryGesture`.
- **Example RDF triples**:
  - `Guest:SophiaWeber arbio:hasBooking Booking:BK-2026-1089`
  - `Property:BerlinApt108 arbio:hasAsset Asset:Heating#apt108`
  - `Issue:HeatingFault arbio:affectsAsset Asset:Heating#apt108`
  - `Booking:BK-2026-1042 arbio:triggersAction Action:refund_approval_card`
- **SHACL shapes & Competency Questions**:
  - Closed-world shapes include `arbio:ReservationShape`, `arbio:PaymentShape`, `arbio:IncidentShape`, `arbio:PolicyShape`, `arbio:DelightMomentShape` (exactly 1 `JourneyStage` + 1 `Stay`), `arbio:DelighterBasicGateShape` (blocks delighters while a Basic expectation fails), and `arbio:RecoveryGestureApprovalShape` (`costEur > 25` requires `humanApproval = true`).
  - 14 SPARQL CQs (`CQ-001`–`CQ-014`) verify guest-to-booking bindings, asset ownership, open Basic failures, `< 60 min` recovery gestures, and review eligibility (`score >= 8`, zero open incidents).
- **Versioning, Change Management & Rollback**:
  - The 14-stage Ontology Factory (`/ontology`) ingests new SOPs/policies, runs Gates **G1–G8** (structural, OWL consistency, SHACL, breaking-change diff, CQ pass), requires explicit human steward approval at **Gate G9**, publishes an immutable SemVer snapshot (never overwriting `v1.0.0`), syncs runtime consumers, and supports 1-click rollback via `POST /api/v1/ontology/versions/:version/rollback`.
- **Source files**: [`server/ontology/canonicalOntology.ts`](./server/ontology/canonicalOntology.ts) · [`server/ontology/guestDelightOntologyModule.ts`](./server/ontology/guestDelightOntologyModule.ts) · [`server/ontology/formalizerAndValidators.ts`](./server/ontology/formalizerAndValidators.ts) · [`server/ontology/pipelineOrchestrator.ts`](./server/ontology/pipelineOrchestrator.ts) · [`server/ontology/ontologyRouter.ts`](./server/ontology/ontologyRouter.ts).

---

## Top 5 use cases

All five production-shaped workflows execute end-to-end through `server/liveDemo/ontologyPipeline.ts`.

| Guest message | Lane | Evidence checked (SPARQL) | Action | Human gate |
| --- | --- | --- | --- | --- |
| *"Die Heizung funktioniert nicht, es ist eiskalt"* | `problem` | `CQ-HEAT-01`: `Vaillant ecoTEC` 3-step SOP + on-call tech `Jonas Becker` (35m ETA) | Sends 3-step reset in DE; photo follow-up dispatches Jonas; confirmation queues €25 late-checkout gesture | Only for recovery gesture approval (`POL-FDE-01`) |
| *"I was charged twice for my booking"* | `problem` | `CQ-FIN-02`: 2× €412.00 captures on card `4417` within 2 min | Pauses upsells; creates `TKT-FIN` + €412 refund approval card; confirms refund on approval | **Required** (`POL-FIN-01`: > €150 cap) |
| *"The door code doesn't work"* *(+ 3rd failure)* | `problem` → `urgent` | `CQ-LOCK-03`: Failed PIN events in last 5 min + backup PIN `884291#` | Issues verified backup PIN + courtyard entrance photo; 3rd failure stops AI loop and escalates to phone call | **Required on 3rd failure** (`POL-LOCK-01`) |
| *"Apartment 204 was not cleaned today…"* | `problem` | `CQ-CLN-04`: `CLN-204-TODAY` missed; `BerlinSparkle` 3/30d misses; €390 arrival at 15:00 | Dispatches backup cleaner `Klara Neumann` (`QuickClean Berlin`), logs vendor SLA breach, protects €390 | Autonomous dispatch + Ops memory alert |
| *"Where can I park?"* / *"What's the Wi-Fi password?"* | `info` | `CQ-INFO-05`: Grounded property record (`Bay B14`, `4418#`, `Arbio-Berlin-108`) | Replies instantly with verified facts and logs `anticipation_miss` for 48h pre-arrival push | None |

---

## Responsible AI & guardrails

Every autonomous step is bounded by deterministic rules enforced in server-side code—not prompt instructions alone.

- **Data-only grounding**: Replies cite verified IDs, amounts, asset models, and PINs from the stay store; the Evaluation Lab explicitly asserts zero cross-case invented facts.
- **Financial & gesture caps**: `POL-FIN-01` blocks refunds/credits above **€150** until an operator approves in `/team`; ontology SHACL `RecoveryGestureApprovalShape` requires `humanApproval = true` for recovery gestures above **€25**.
- **Safety escalation**: `POL-SAFE-01` detects gas smell, smoke, fire, or sparks, halts autonomous troubleshooting, advises leaving the unit and calling `112`, and opens a critical human takeover card.
- **No upsell during open Basic issues**: Both `POL-FDE-01` (server pipeline) and the `Fix → Delight → Earn` middleware (`src/hooks/useUnifiedInbox.ts`, `src/components/GuestChannelPanel.tsx`) suppress all revenue/upsell cards while any Basic incident is unresolved.
- **Single-question rule**: `enforceSingleQuestion()` guarantees every outbound guest message contains at most one `?`, avoiding interrogation loops.
- **PII & access protection**: Payment records store only `cardLast4`; guest contact fields are masked in operational views; `POL-LOCK-01` halts autonomous lock recovery after 3 failed PIN attempts; Firestore rules (`firestore.rules`) scope access to authenticated accounts.
- **Secrets & webhook security**: All API keys remain server-side in `process.env`; `/api/whatsapp/inbound` verifies `X-Twilio-Signature` via HMAC-SHA1 and `crypto.timingSafeEqual`; `sanitizeMediaUrl()` permits only relative `/src/assets/` paths or `https://` URLs.

---

## Evaluation

The Evaluation Lab (`/evaluation`) verifies deterministic policy compliance, grounding accuracy, and language safety before and during demos.

**What the 15-case Live Evaluation Suite tests (`server/liveDemo/liveEvalSuite.ts`)**:
3 variants per use case (German + English + multi-turn follow-ups) scored on 8 assertions per case: lane classification, grounded RDF entity URIs, SHACL validation execution, non-empty SPARQL evidence rows, expected grounded action/facts, policy gate respect (`requiresHumanApproval`), language match + `<= 1` question mark, and zero cross-case hallucinations (plus `anticipation_miss` memory write for `info` cases).

**How to run**:
```bash
# 1. Core unit & security-rule test script (from package.json)
npm test

# 2. Full 11-suite test run (live pipeline, ontology factory, disputes, Fix->Delight->Earn)
ARBIO_DISABLE_FILE_PERSISTENCE=true npx tsx --test tests/*.test.ts

# 3. Trigger the 15-case Live Evaluation Suite via API (or click "Run 15-Case Live Suite" at /evaluation)
curl -X POST http://localhost:3000/api/v1/live-demo/eval/run -H "Content-Type: application/json" -d '{}'
```

**Verified results (run against this codebase)**:
- **Live 15-case Evaluation Suite** (`skipExternalCalls: true`, deterministic mode): **15 / 15 passed (100%)**, avg first reply **1 ms**, avg end-to-end latency **2 ms** (live `gemini-4-hydrogen` extraction activates automatically when `GEMINI_API_KEY` is configured).
- **Golden Ontology Evaluation Suite** (`POST /api/v1/ontology/evaluate` on `v1.1.0`): **9 / 9 passed (100%)**.
- **Automated Test Suites** (`tests/*.test.ts`): **64 / 64 passed (0 failed)**.

---

## Hackathon sponsors & partner technologies

Every Big Berlin Hack 2026 sponsor and partner technology listed below has a working, verifiable integration path in this repository:

- **Google Gemini (`@google/genai`)** — Intent/lane extraction (`gemini-4-hydrogen`), incident triage, portfolio/owner Q&A, and Gemini TTS (`gemini-3.8-flash-lite-tts`) voiceover
- **Google Cloud & Firebase** — Cloud Run deployment target, Firebase Authentication, and Cloud Firestore persistence (`firestore.rules`)
- **Twilio** — WhatsApp Business API inbound webhook (`X-Twilio-Signature` HMAC-SHA1 verification) and outbound REST replies
- **Cognee** — Organizational memory and ontology knowledge-graph sync
- **ClickHouse** — Real-time telemetry and SLA analytics export
- **Gradium** — EU Voice API text-to-speech for incident briefings (`/api/voice/tts`)
- **Tavily** — External appliance troubleshooting and vendor lookup search
- **Langfuse** — Evaluation trace and experiment observability export
- **Arbio** *(Track Partner)* — *"From Guest Problem to Fixed"* stay ontology, 5 live workflows, and `Fix → Delight → Earn` operating loop

| Sponsor / Technology | Role in Arbio One | Where in the code |
| --- | --- | --- |
| **Arbio** *(Track Sponsor)* | Challenge domain (*"From Guest Problem to Fixed"*): Berlin short-term rental stay ontology, 5 live hospitality workflows, and `Fix → Delight → Earn` operating loop | `server/liveDemo/`, `server/ontology/`, `server/delight/` |
| **Google Gemini (`@google/genai`)** | Structured JSON intent/lane extraction (`gemini-4-hydrogen`, `ThinkingLevel.LOW`), incident triage, portfolio/owner Q&A, and Gemini TTS (`gemini-3.8-flash-lite-tts`) demo voiceover | `server/liveDemo/ontologyPipeline.ts`, `server/services/gemini.ts`, `server/conflict/conflictAgents.ts` |
| **Google Cloud & Firebase** | Cloud Run single-container deployment target, Firebase Auth operator sign-in, and Firestore audit/incident persistence governed by `firestore.rules` | `server.ts`, `src/firebase.ts`, `src/components/FirebaseProvider.tsx`, `firestore.rules` |
| **Twilio** | WhatsApp Business API inbound webhook (`X-Twilio-Signature` HMAC-SHA1, <2s 200 ACK) + outbound REST acknowledgement & resolution replies | `server/liveDemo/whatsappRouter.ts`, `server/liveDemo/twilioService.ts` |
| **Cognee** | Knowledge-graph sync for Stage 8 organizational memory & published ontology versions (`v1.0.0` → `v1.1.0`) | `server/liveDemo/ontologyPipeline.ts`, `services/MemoryService.ts`, `server/ontology/runtimeSync.ts` |
| **ClickHouse** | Real-time HTTP telemetry & SLA analytics export | `server/services/partners.ts`, `evaluation/experiments/observability.ts` |
| **Gradium** | Real-time EU Voice API text-to-speech synthesis for operational incident briefings | `server/services/partners.ts`, `server.ts` (`/api/voice/tts`) |
| **Tavily** | External appliance troubleshooting & vendor lookup search | `server/services/partners.ts` |
| **Langfuse** | Evaluation trace & regression experiment observability export | `evaluation/experiments/observability.ts` |

---

## Architecture decisions

| ADR | Decision | Why | Trade-off |
| --- | --- | --- | --- |
| **ADR-1** | **LLM as extractor/reasoner, never source of truth** | Booking IDs, payment captures, PINs, and technician ETAs come strictly from typed stores and SPARQL queries, eliminating hallucinated policies or prices. | New entity types must be registered in the ontology/store before agents can cite them. |
| **ADR-2** | **Ontology grounding + SHACL/SPARQL before any action** | Structural validation (`Stage 4`) and evidence retrieval (`Stage 5`) run deterministically prior to `Stage 6` decisions, creating an inspectable audit trail per message. | Adds an explicit modeling step when introducing new operational SOPs (mitigated by the Ontology Factory). |
| **ADR-3** | **Human approval gates for money and safety** | `POL-FIN-01` (> €150), `POL-SAFE-01`, `POL-LOCK-01` (3rd strike), and `RecoveryGesture` (> €25) keep irreversible financial or life-safety decisions with human operators. | Slightly higher resolution time on gated cases in exchange for zero unauthorized payouts. |
| **ADR-4** | **Single 8-stage pipeline for every channel** | `/api/whatsapp/inbound` and `/api/v1/live-demo/messages` invoke the exact same `processGuestMessage()` function, ensuring simulator demos match live WhatsApp behavior identically. | Webhook handlers must acknowledge Twilio synchronously (`< 2s`) and execute the pipeline asynchronously via `setImmediate`. |

---

## Getting started

### Prerequisites
- Node.js 22+ and npm

### Clone, install & configure
```bash
git clone https://github.com/chadha-amara/arbio-one.git
cd arbio-one
npm install
cp .env.example .env
```

### Environment variables
All variables below are read server-side from `.env` (never committed). Leave optional partner keys empty to run with local/sandbox fallbacks.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FAST_MODEL` | Gemini API key and optional model overrides (`gemini-4-hydrogen` used in live extractor) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`, `TWILIO_DEMO_PHONE_OVERRIDE` | Live WhatsApp webhook signature validation, REST replies, and optional presenter phone mapping |
| `COGNEE_API_URL`, `COGNEE_API_KEY` | Optional Cognee memory graph sync |
| `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD`, `CLICKHOUSE_DATABASE` | Optional ClickHouse telemetry & SLA export |
| `GRADIUM_API_KEY`, `GRADIUM_VOICE_ID` | Optional Gradium EU text-to-speech |
| `TAVILY_API_KEY` | Optional Tavily external troubleshooting search |
| `LANGFUSE_BASE_URL`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | Optional Langfuse trace export for evaluation runs |
| `ARBIO_DISABLE_FILE_PERSISTENCE` | Set `"true"` in tests/CI to keep stores strictly in-memory (skips `.data/*.json` writes) |
| `NODE_ENV`, `DISABLE_HMR` | Production static-file serving (`production`) and Vite HMR toggle (`true`) |

### Seed, run & connect Twilio
- **Seeding**: Automatic on startup (`buildLiveDemoSeed()` in `server/liveDemo/liveDemoStore.ts` and `opsStore` in `server/store.ts`). Reset anytime via `POST /api/v1/live-demo/reset` or the **Reset Demo** header button.
- **Run locally** (serves Express API + Vite React SPA on port `3000`):
  ```bash
  npm run dev
  ```
- **Production build & run**:
  ```bash
  npm run build
  NODE_ENV=production npm start
  ```
- **Twilio webhook URL**: Configure Twilio Sandbox *"When a message comes in"* (`HTTP POST`) to `https://<your-host>/api/whatsapp/inbound`.
- **Deploy notes**: Designed for a single Node container (e.g., Google Cloud Run) listening on `0.0.0.0:3000`. Inject secrets via runtime environment variables and ensure reverse proxies forward `X-Forwarded-Proto` and `X-Forwarded-Host` so `X-Twilio-Signature` validation matches the public HTTPS URL.

---

## Project structure

```text
├── server.ts                          # Express entrypoint, Vite dev middleware, WebSocket hub (port 3000)
├── server/
│   ├── liveDemo/                      # 8-stage pipeline, Twilio webhook, SSE store, 15-case Live Eval suite
│   ├── ontology/                      # v1.0.0 canonical + v1.1.0 Delight module, 14-stage Factory, SHACL/OWL/CQ
│   ├── inbox/                         # Unified 4-lane inbox & Fix -> Delight -> Earn orchestration
│   ├── delight/                       # 7-stage Guest Journey & Peak-End Delight Score engine
│   ├── conflict/                      # Multi-agent dispute/conflict engine & WebSocket realtime hub
│   ├── playbook/                      # Arbio One playbook & Evaluation Lab API router
│   ├── routes/v1Router.ts             # Unified /api/v1 route registry
│   └── services/                      # Gemini client, partner adapters (Gradium, ClickHouse, Tavily), graph engine
├── src/
│   ├── App.tsx                        # Shared app shell & routes (/guest, /team, /owner, /evaluation, /ontology, /playbook, /platform)
│   ├── components/                    # Guest Phone, Live Ontology Trace, Command Center, Ontology Factory, Evaluation Lab
│   └── hooks/                         # useLiveOntologyDemo (SSE), useUnifiedInbox (Fix->Delight->Earn middleware)
├── shared/                            # Shared TypeScript contracts across backend and frontend
├── evaluation/                        # Golden datasets, evaluators, regression & Langfuse/ClickHouse runner
└── tests/                             # 11 Node test suites (64 tests) + firestore.rules.test.ts
```

---

## Limitations & roadmap

### What is real vs. seeded/mocked today
- **Real**: 8-stage pipeline, Twilio webhook HMAC-SHA1 verification + REST replies, Gemini structured extraction, SSE/WebSocket live cockpit updates, 14-stage Ontology Factory with OWL/SHACL/CQ validation and rollback, Cognee/ClickHouse/Gradium/Tavily/Langfuse HTTP clients, and all 64 automated tests.
- **Seeded / sandbox fallback**: Berlin properties (`BER-108`, `BER-204`), bookings, payment captures, Nuki smart-lock logs, and technician roster live in local JSON persistence (`.data/arbio-live-demo.json`); external partner calls degrade cleanly to labelled local/sandbox modes when credentials are unset.

### Next steps toward production
1. Connect live PMS (Hostaway/Mews), Stripe payment intents, and Nuki/Salto smart-lock APIs behind the existing Stage 5 evidence and Stage 7 action adapters.
2. Persist live pipeline traces, tickets, and ontology versions in a managed multi-tenant database (PostgreSQL / Firestore) instead of `.data/*.json`.
3. Add real-time Twilio media fetch with authenticated proxy download for inbound guest photos fed into Gemini multimodal diagnostics.
4. Enforce full RBAC/SSO on `/api/v1/live-demo/approvals/:actionId/decide` and `/api/v1/ontology/*` approval endpoints.

---

## References & books

Arbio One's architecture and product methodology draw directly from two foundational frameworks:

- **Ontology Pipeline** — [ontologypipeline.com/bookpage](https://www.ontologypipeline.com/bookpage): Inspires the 14-stage Ontology Factory (`/ontology`), three-box formalization (C-Box SKOS, T-Box OWL, A-Box instances), closed-world SHACL validation gates (`G1–G9`), SPARQL competency questions, and immutable SemVer governance with rollback.
- **The Product Delight Model** *(Nesrine Changuel)* — [nesrinechanguel.substack.com/p/the-product-delight-model](https://nesrinechanguel.substack.com/p/the-product-delight-model): Inspires the `Fix → Delight → Earn` operating rule, the Guest Experience & Delight ontology module (`v1.1.0`), Basic vs. Performance vs. Delighter expectation gating, and Peak-End recovery gestures.

---

## Team

| Name | Role | LinkedIn |
| --- | --- | --- |
| **Chadha Amara** | Solo Builder · AI Solutions Architecture, Ontology & Full-Stack Engineering | [linkedin.com/in/chadha-amara](https://www.linkedin.com/in/chadha-amara/) |
