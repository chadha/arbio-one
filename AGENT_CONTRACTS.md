# Agent Contracts — Arbio Intelligence

All 7 agents are explicitly implemented as typed modules in [`server/agents/agentPipeline.ts`](./server/agents/agentPipeline.ts). Every agent accepts structured context, returns schema-validated output, and **never** mutates incident lifecycle state directly.

---

## 1. `CustomerUnderstandingAgent`
- **Function:** `runCustomerUnderstandingAgent(input)`
- **Inputs:** `{ message, guestName, propertyName }`
- **Outputs:** `{ agent, category, urgency, severity, containsSafetyHazard, safetyReason?, summary, customerAcknowledgment }`
- **Guardrails:** Detects safety hazards (gas smell, smoke, fire, electrical sparks, flooding) deterministically and sets `containsSafetyHazard = true`, `severity = 'critical'`. Generates an empathetic, ownership-first acknowledgment without exposing internal org structure.

## 2. `ContextIntelligenceAgent`
- **Function:** `runContextIntelligenceAgent(input)`
- **Inputs:** `{ message, property, building, reservation, historicalIncidents, tribalMemory, simulateKnowledgeUnavailable?, skipExternalCalls? }`
- **Outputs:** `{ agent, property, building, reservation, historicalIncidents, buildingHeatingHistoryCount, evidence[], knowledgeSourceStatus, missingHistoryFallbackUsed }`
- **Guardrails & Fallback:** Strictly operates on already-authorized property/reservation records. When `historicalIncidents.length === 0`, flags `missingHistoryFallbackUsed = true` and uses manufacturer baselines. When external knowledge (Cognee/Tavily) is unavailable, degrades cleanly (`knowledgeSourceStatus = 'fallback_unavailable'`) without blocking workflow execution.

## 3. `ResolutionCoordinatorAgent`
- **Function:** `runResolutionCoordinatorAgent(input)`
- **Inputs:** `{ message, understanding, context, teams, technicians, imageUrl?, imageDataUrl?, skipExternalAi?, simulateInvalidAiOutput? }`
- **Outputs:** `{ agent, diagnosis, policy, requiresWorkOrder, requiresHumanEscalation, escalationReason?, recommendedTeam?, recommendedTechnician?, usedDeterministicFallback }`
- **Guardrails & Fallback:** Validates every AI-generated diagnosis against required schema fields (`detectedDevice`, `detectedErrorCode`, `category`, `severity`, `confidence`, `guestReply`). Invalid or malformed AI outputs trigger deterministic fallback (`usedDeterministicFallback = true`). Enforces spend cap governance (`estimatedCostEur > autoApproveBudgetLimitEur` → `HumanEscalation`) and mandatory escalation for safety hazards.

## 4. `TechnicianSupportAgent`
- **Function:** `runTechnicianSupportAgent(input)`
- **Inputs:** `{ property, building, category, equipmentModel, previousIncidents }`
- **Outputs:** `{ agent, accessInstructions, checklist: DiagnosticChecklistItem[], safetyInstructions: string[], previousIncidentNotes: string[] }`
- **Guardrails:** Populates category-specific diagnostic steps (heating condensate trap, pressure gauge 1.2–1.8 bar, radiator bleed, flow temperature verification) and explicit safety precautions (never bypass gas interlocks).

## 5. `VerificationAgent`
- **Function:** `runVerificationAgent(input)`
- **Inputs:** `{ incident, workOrder, confirmed, customerFeedback? }`
- **Outputs:** `{ agent, canClose, shouldReopen, rationale, customerReply }`
- **Guardrails:** Enforces the core product promise:
  - If `confirmed === false` → `canClose = false`, `shouldReopen = true` (transitions `AwaitingVerification → InProgress` and increments `reopenCount`).
  - If `confirmed === true` on a field-dispatched work order with `workOrder.evidence.length === 0` → `canClose = false` (blocks premature closure).

## 6. `OrganizationalLearningAgent`
- **Function:** `runOrganizationalLearningAgent(input)`
- **Inputs:** `{ incident, property, workOrder, verificationNote, skipExternalSync? }`
- **Outputs:** `{ agent, knowledgeRecord: KnowledgeRecord, syncedExternal: boolean }`
- **Guardrails:** Runs only after verified customer confirmation (`Resolved → Learning`). Records traceable provenance (`incidentId`, `workOrderId`, equipment model, verified fix, parts used) and synchronizes to Cognee Cloud via `MemoryService` when available, while persisting locally regardless of external network status.

## 7. `PreventionIntelligenceAgent`
- **Function:** `runPreventionIntelligenceAgent(input)`
- **Inputs:** `{ incident, property, building, allProperties, historicalIncidents, liveIncidents, existingRecommendations }`
- **Outputs:** `{ agent, patternDetected: boolean, recommendation?: PreventiveRecommendation, rationale: string }`
- **Guardrails:** Evaluates building-level and equipment-batch recurrence (threshold: `>= 2` heating incidents in the same building or batch). Generates or updates a `PreventiveRecommendation` in `proposed` status—requiring explicit Human Operations approval (`POST /api/v1/prevention/recommendations/:id/approve`) before generating preventive maintenance work orders.
