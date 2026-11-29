# 5-Minute Live Demo Script — Arbio Intelligence

> **Goal:** Demonstrate the complete closed-loop journey (*Open. Resolve. Learn. Prevent.*) across all 4 connected interfaces without faking any state transitions.

---

## Preparation (15 seconds)
1. Open the app at `http://localhost:3000`.
2. Click **Reset Demo** in the top header (calls `POST /api/v1/demo/reset`) to restore the clean Berlin 3-building portfolio.
3. Point out the **North Star Metric · Verified Problem Resolution Rate** card at the top of the **Operations Command Center**.

---

## Act 1 — Customer Delegation (`Customer Experience`, 60 seconds)
1. In the **Guest Channel Panel**, select the **Heating Outage (BER-PB-4B — Elena Lindqvist)** scenario (or type: *"The heating isn't working. My apartment is getting cold. Can someone take care of this?"*).
2. Send the message (optionally attach a boiler photo or play the Gradium EU voice response).
3. Highlight what happened deterministically in <2 seconds:
   - `CustomerUnderstandingAgent` classified heating urgency & verified no gas hazard.
   - `ContextIntelligenceAgent` resolved reservation `res-88412`, unit `BER-PB-4B` in *Kastanienhof Prenzlauer Berg*, installed *Vaillant ecoTEC plus* boiler, and prior building heating history—without asking Elena a single redundant question.
   - `ResolutionCoordinatorAgent` created a structured `WorkOrder` and paused at `HumanEscalation` (because estimated €185 HVAC callout exceeds the €150 autonomous cap).
4. Show the **05. Closed-Loop Lifecycle Timeline** in the center **Intelligence Panel**.

---

## Act 2 — Human Governance Approval (`Operations Command Center`, 30 seconds)
1. In the **Operations Panel**, inspect the evidence-backed diagnosis, cost cap guardrail, and recommended technician (*Hans Weber — Berlin HVAC & Heating Specialists*).
2. Click **Approve & Dispatch** → lifecycle advances deterministically from `HumanEscalation → InProgress`.

---

## Act 3 — Field Execution & Completion Evidence (`Technician Workspace`, 90 seconds)
1. Click **Technician Workspace** in the left navigation (notice the open work order badge).
2. Show the mobile-first layout (`44px+` touch targets): apartment access instructions (`Nuki Smart Lock 4.0 Pro`), safety instructions, previous unit notes, and interactive diagnostic checklist.
3. Click **Accept Work Order**, then **Start Repair**, and check off diagnostic items.
4. Enter diagnosis (*"Condensate siphon airlock & low 0.8 bar loop pressure; flushed trap & repressurized to 1.6 bar"*), parts used, and actions taken.
5. **Show the guard:** Clicking **Submit Completion** before attaching evidence is blocked (`COMPLETION_EVIDENCE_REQUIRED`).
6. Attach thermal/pressure evidence (*"Radiator flow 54°C & boiler loop 1.6 bar"*), then click **Submit Completion**.
7. Highlight: Incident transitions to **`AwaitingVerification` — NOT `Closed`!** We never close tickets on technician claim alone.

---

## Act 4 — Customer Verification, Learning & Building Prevention (`Customer` + `Intelligence`, 90 seconds)
1. Return to **Command Center** → look at the **Customer Resolution Confirmation Required** banner inside `GuestChannelPanel`.
2. (Optional) Mention the **Still Unresolved (Reopen)** button that routes `AwaitingVerification → InProgress` and increments `reopenCount`.
3. Click **Confirm Problem Resolved**.
4. Watch the closed loop execute deterministically:
   - `AwaitingVerification → Resolved → Learning → PreventionAnalysis → Closed`
   - `OrganizationalLearningAgent` writes a verified `KnowledgeRecord` (and updates **Cognitive Memory** status).
   - `PreventionIntelligenceAgent` detects the recurring heating failure cluster across 3 apartments in *Kastanienhof Prenzlauer Berg* (`bld-kastanienhof`) and surfaces a building-wide preventive campaign for the 2 remaining at-risk units.
   - **North Star Metric (Verified Problem Resolution Rate)** updates live from real store data.
5. Open **Predictive Intelligence** or **Knowledge Graph** to inspect and approve the building-wide preventive recommendation.
