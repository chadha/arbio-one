# Domain Model — Arbio Intelligence

All core entities are strongly typed in [`shared/types.ts`](./shared/types.ts) and mirrored across the REST API (`/api/v1/*`), local transactional persistence, and Firebase Firestore blueprint (`firebase-blueprint.json`).

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    BUILDING ||--o{ PROPERTY : contains
    PROPERTY ||--o{ ASSET : installs
    PROPERTY ||--o{ RESERVATION : hosts
    PROPERTY ||--o{ INCIDENT : experiences
    RESERVATION ||--o{ INCIDENT : delegates
    INCIDENT ||--o| WORK_ORDER : dispatches
    TEAM ||--o{ TECHNICIAN : employs
    TECHNICIAN ||--o{ WORK_ORDER : executes
    WORK_ORDER ||--o{ EVIDENCE_ATTACHMENT : requires
    INCIDENT ||--o| DIAGNOSIS_RECORD : records
    INCIDENT ||--o| RESOLUTION_RECORD : verifies
    INCIDENT ||--o{ KNOWLEDGE_RECORD : teaches
    BUILDING ||--o{ PREVENTIVE_RECOMMENDATION : triggers
    INCIDENT ||--o{ AUDIT_EVENT : logs
```

---

## 2. Core Entities

| Entity | File / Key Fields | Responsibility |
| --- | --- | --- |
| `Building` | `id`, `name`, `address`, `district`, `propertyIds`, `heatingSystemType` | Groups apartments sharing infrastructure to detect building-wide recurrence |
| `Property` | `id`, `code`, `name`, `buildingId`, `accessInstructions`, `assets[]`, `nightlyRateEur` | Individual Arbio apartment with installed equipment & access rules |
| `Reservation` | `id`, `propertyId`, `guestName`, `guestTier`, `checkIn`, `checkOut`, `bookingValueEur` | Authorized guest stay binding tenant access scope |
| `Incident` | `id`, `propertyId`, `buildingId`, `reservationId`, `lifecycleState`, `lifecycleHistory[]`, `customerConfirmed`, `reopenCount`, `learningCompleted`, `preventionAnalyzed` | Closed-loop problem record governed by the 11-state FSM |
| `WorkOrder` | `id`, `incidentId`, `assignedTechnicianId`, `teamId`, `status`, `diagnosticChecklist[]`, `safetyInstructions[]`, `diagnosisNotes`, `partsUsed[]`, `actionsTaken[]`, `evidence[]` | Field execution contract for technicians |
| `Team` & `Technician` | `id`, `name`, `specialty`, `teamId`, `availability`, `baseCalloutEur`, `rating` | Internal/partner Berlin field service specialists |
| `EvidenceAttachment` | `id`, `kind` (`photo` \| `thermal_reading` \| `pressure_gauge` \| `note` \| `invoice`), `label`, `valueOrUrl`, `uploadedBy` | Verifiable proof required before work completion & closure |
| `DiagnosisRecord` & `ResolutionRecord` | `faultCode`, `rootCause`, `confirmedOnSite`, `actionsTaken`, `partsUsed`, `customerConfirmed`, `verifiedAt` | Structured technical & verified customer outcome records |
| `KnowledgeRecord` | `id`, `propertyId`, `buildingId`, `equipmentModel`, `symptomPattern`, `verifiedFix`, `provenance`, `syncedToCognitiveMemory` | Persistent organizational memory unit |
| `PreventiveRecommendation` | `id`, `buildingId`, `affectedApartmentCount`, `atRiskPropertyIds`, `status` (`proposed` \| `approved` \| `rejected`), `generatedWorkOrderId` | Actionable prevention proposal requiring Human Ops approval |
| `AuditEvent` | `id`, `incidentId`, `workOrderId`, `action`, `actor`, `actorRole`, `fromState`, `toState`, `detail`, `timestamp` | Immutable chronological audit trail |

---

## 3. Synthetic Berlin Portfolio Dataset (Transparent Disclosure)

Seeded deterministically in `server/data/arbioDataset.ts` and `server/data/berlinPortfolioSeed.ts` (resettable via `POST /api/v1/demo/reset`):
- **3 Berlin Buildings** (`bld-kastanienhof` *Kastanienhof Prenzlauer Berg*, `bld-torstrasse` *Torstrasse Mitte House*, `bld-oranien` *Oranienhof Kreuzberg*) across **20 Berlin properties**.
- **Deliberate Recurring Heating Cluster**: Building 1 (*Kastanienhof Prenzlauer Berg*) houses **3 apartments** (`BER-PB-4B`, `BER-PB-2C`, `BER-FH-5A` mapped to the same Vaillant ecoTEC plus Q4-2024 batch) with recurring heating failures plus **2 at-risk apartments** (`BER-PB-7A`, `BER-FH-2C`), ensuring the `PreventionIntelligenceAgent` demonstrates authentic building-level pattern detection.
- **2 Field Teams** (`Berlin HVAC & Heating Specialists`, `Berlin Rapid Access & Network Ops`) and certified technicians with realistic callout rates and availability.
- **Zero-History Units**: Several seeded units intentionally carry `0` prior incidents to exercise missing-history fallback behavior.
