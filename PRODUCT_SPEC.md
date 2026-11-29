# Product Specification — Arbio Intelligence

**Mission:** Build an AI-native operational resolution platform for Arbio.  
**North Star:** *Open. Resolve. Learn. Prevent.*  
**Product Promise:** We don't close tickets. We close problems, verify customer satisfaction, learn from every resolution, and prevent recurrence.

---

## 1. Core Product Principles

1. **Customer-first:** Guests delegate outcomes (*"The heating isn't working. My apartment is getting cold."*) rather than navigating internal teams or ticket forms.
2. **Resolution-first:** Ownership spans intake through technician repair, completion evidence, customer confirmation, organizational learning, and prevention.
3. **Context-first:** Automatically resolve guest identity, active reservation, apartment, building, installed equipment, and historical records without re-asking the customer.
4. **Evidence-first:** Every diagnosis, dispatch decision, repair completion, and preventive campaign links to traceable supporting evidence.
5. **Human-governed:** Consequential spend above policy limits, safety hazards, and preventive maintenance campaigns require explicit Human Operations approval.
6. **Learning-first:** Every verified resolution writes a structured `KnowledgeRecord` (and syncs to Cognee Cloud cognitive memory when configured).
7. **Prevention-first:** Recurring failures within a building or equipment batch automatically generate actionable `PreventiveRecommendation` items.

---

## 2. Flagship Customer Journey (Heating Outage)

A VIP guest (`Elena Lindqvist`, reservation `res-88412`, apartment `BER-PB-4B` in *Kastanienhof Prenzlauer Berg*) reports:
> *"The heating isn't working. My apartment is getting cold. Can someone take care of this?"*

The system executes 13 deterministic steps:
1. Captures voice/text/photo delegation (`Delegated`).
2. Classifies heating outage urgency and safety boundaries (`Understood`).
3. Resolves reservation, apartment, building, installed *Vaillant ecoTEC plus* boiler, and building heating history (`Investigating`).
4. Evaluates policy, estimates cost, selects certified Berlin HVAC technician, and creates a structured `WorkOrder` (`Coordinating` → `HumanEscalation` if above auto-approve cap, else `InProgress`).
5. Operations reviews and approves escalation when required (`InProgress`).
6. Technician accepts the `WorkOrder` in the mobile-first Technician Workspace, views access instructions, safety notes, and diagnostic checklist, and begins repair.
7. Technician records root-cause diagnosis, parts used, actions taken, and uploads mandatory completion evidence (thermal/pressure reading or photo).
8. Technician submits completion → incident moves to `AwaitingVerification` (**never** directly to `Closed`).
9. Customer receives proactive confirmation prompt and either confirms comfort (`Confirm Problem Resolved`) or reopens (`Still Unresolved` → `InProgress`).
10. Upon customer confirmation, incident transitions to `Resolved`.
11. `OrganizationalLearningAgent` writes verified resolution knowledge (`Learning`).
12. `PreventionIntelligenceAgent` detects the recurring heating cluster across 3+ apartments in *Kastanienhof Prenzlauer Berg* and proposes a building-wide preventive campaign (`PreventionAnalysis`).
13. Workflow closes the incident (`Closed`) and updates the North Star **Verified Problem Resolution Rate**.

---

## 3. Four Connected Interfaces

| Interface | Target Persona | Key Capabilities |
| --- | --- | --- |
| **Customer Experience** (`GuestChannelPanel`) | Staying Guest | Voice/photo/text issue delegation, proactive live status, one-tap **Confirm Problem Resolved** and **Still Unresolved (Reopen)** |
| **Operations Command Center** (`CommandCenterView`, `IntelligencePanel`, `OperationsPanel`) | Arbio Ops Team | North Star Metric & supporting KPIs, 11-state lifecycle timeline, evidence & provenance inspector, human governance dispatch/prevention approvals |
| **Technician Workspace** (`TechnicianWorkspaceView`) | Field Technicians | Mobile-first `44px+` touch targets, assigned work orders, access codes & safety rules, interactive checklist, accept / reject (auto-reassign) / escalate unsuccessful repair / upload evidence / submit completion |
| **Intelligence & Memory Workspace** (`KnowledgeGraphView`, `PredictiveIntelligenceView`, `PortfolioAnalyticsView`) | Ops Leaders & Owners | Operational knowledge graph, Cognee cognitive memory status, building & batch recurrence clusters, preventive campaign approvals |

---

## 4. North Star & Supporting Metrics

Computed strictly from persisted store records via `GET /api/v1/analytics/resolution`:
- **North Star Metric:** `verifiedProblemResolutionRatePct` — percentage of incidents that achieved verified closure (`Closed` with `customerConfirmed === true`).
- **Supporting KPIs:** First-time resolution rate (closed with `reopenCount === 0`), customer confirmation rate, reopen rate, median first-response time (seconds), active work orders, technician completion evidence rate, knowledge reuse rate, prevented incident count, and building preventive campaigns active/approved.
