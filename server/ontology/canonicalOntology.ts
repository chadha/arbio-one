import type {
  CompetencyQuestion,
  KnowledgeSourceDocument,
  OntologyBusinessRule,
  OntologyVersionSnapshot,
  OwlClassDefinition,
  OwlDataPropertyDefinition,
  OwlIndividualDefinition,
  OwlObjectPropertyDefinition,
  ShaclNodeShapeDefinition,
  SkosConcept,
  SourceDocumentKind,
} from '../../shared/ontologyTypes.ts';
import { buildFormalizedArtifacts } from './formalizerAndValidators.ts';
import { GUEST_EXPERIENCE_DELIGHT_PRESET } from './guestDelightOntologyModule.ts';

export const ARBIO_DOMAIN_MODULES = [
  'Guest',
  'Owner',
  'Property',
  'Apartment',
  'Reservation',
  'Payment',
  'Asset',
  'Incident',
  'Maintenance',
  'Policy',
  'Resolution',
  'OperationalAction',
  'BusinessOutcome',
] as const;

export const SEED_CANONICAL_SOURCE: KnowledgeSourceDocument = {
  id: 'src-arbio-core-v1',
  title: 'Arbio Operational Domain Model & Hospitality Governance Manual v1.0',
  documentKind: 'schema_spec',
  authority: 'Arbio Architecture & Operations Council',
  domainModuleHint: 'Core Hospitality Ontology',
  versionLabel: '1.0.0',
  uploadedBy: 'Hannah Becker (Ontology Steward)',
  ingestedAt: '2026-09-01T09:00:00.000Z',
  sha256: 'a94f3c8e21d4b76e90c512f8a3d7e4b6c19023f8d4e5a6b7c8d9e0f1a2b3c4d5',
  wordCount: 412,
  provenanceComplete: true,
  rawContent:
    'Canonical Arbio v1.0 baseline defining Guest, Owner, Property, Apartment, Reservation, Payment, Asset, Incident, Maintenance, Policy, Resolution, OperationalAction, and BusinessOutcome with Role-Agent separation and W3C PROV-O / FOAF / SKOS / Schema.org alignment.',
};

export interface PresetBusinessDocument {
  id: string;
  title: string;
  documentKind: SourceDocumentKind;
  authority: string;
  domainModuleHint: string;
  summary: string;
  content: string;
}

export const PRESET_BUSINESS_DOCUMENTS: PresetBusinessDocument[] = [
  {
    id: 'preset-smart-keybox-sop',
    title: 'Smart Keybox & Lockout Recovery SOP (2026)',
    documentKind: 'sop',
    authority: 'Arbio Guest Access & Security Operations',
    domainModuleHint: 'Asset',
    summary:
      'Introduces SmartKeybox, TemporaryAccessPin, backup keybox routing, lockout verification rules, synonym "Unit" (reuses Apartment), and homonym "Key" (physical brass key vs digital access code) for disambiguation.',
    content: `# Arbio Smart Keybox & Lockout Recovery SOP (2026)

## Scope & Definitions
- Smart Keybox (Class, subClassOf Asset): An electronic lockbox mounted at a property entrance that dispenses verified access credentials or physical backup keys for a specific Apartment. Synonyms: Electronic Lockbox, Smart Lockbox.
- Temporary Access Pin (Class, subClassOf OperationalAction): A time-bound one-time digital PIN issued by an authorized agent after verifying guest identity and active reservation dates. Synonyms: Emergency PIN, Lockout Code.
- Lockout Event (Event, subClassOf Incident): An arrival or access failure event occurring when a verified guest cannot unlock the assigned apartment door.
- Unit (Synonym of Apartment): Colloquial field term referring to an individual rentable Apartment within an Arbio Property.
- Key (Ambiguous Homonym): In field operations, "Key" may refer either to a physical brass mechanical key or to a digital Smart Keybox access credential; do not merge without explicit scope distinction.

## Relationships & Properties
- hasBackupKeybox (ObjectProperty, domain: Apartment, range: SmartKeybox): Links an apartment to its secondary entrance Smart Keybox used during primary lock failures.
- issuesTemporaryPin (ObjectProperty, domain: Resolution, range: TemporaryAccessPin): Connects a lockout resolution workflow to the generated Temporary Access Pin.
- lockoutGraceMinutes (DataProperty, domain: SmartKeybox, datatype: xsd:integer): Maximum number of minutes a guest may wait outside before emergency locksmith escalation triggers.

## Operational Business Rules
- Rule [AccessIdentityVerificationRule] on TemporaryAccessPin: Never disclose a Smart Keybox PIN or entrance B backup code until Guest identity and confirmed Reservation check-in status are verified.
- Rule [BackupKeyboxFailoverRule] on SmartKeybox: When a guest reports a missing key at Entrance A and Apartment hasBackupKeybox at Entrance B, send verified Entrance B Smart Keybox instructions and request entry confirmation before closing the Resolution.`,
  },
  {
    id: 'preset-winter-heating-sla',
    title: 'Winter Heating SLA & Owner Compensation Policy (Berlin)',
    documentKind: 'policy',
    authority: 'Arbio Commercial & Owner Relations Board',
    domainModuleHint: 'Policy',
    summary:
      'Introduces ThermalOutageEvent, GuestCompensationVoucher, emergency relocation threshold, and extends Policy & BusinessOutcome with explicit heating SLA constraints.',
    content: `# Arbio Winter Heating SLA & Owner Compensation Policy (2026)

## Scope & Definitions
- Thermal Outage Event (Event, subClassOf Incident): A sustained loss of apartment space heating or domestic hot water dropping indoor temperature below 18 degrees Celsius during winter season. Synonyms: Heating Outage, Boiler Failure Event.
- Guest Compensation Voucher (Class, subClassOf BusinessOutcome): A governed credit or partial nightly refund issued under Arbio policy when verified thermal outage exceeds the SLA threshold. Synonyms: Comfort Credit, Heating Refund Voucher.

## Relationships & Properties
- triggersCompensation (ObjectProperty, domain: ThermalOutageEvent, range: GuestCompensationVoucher): Associates a verified winter heating outage with an authorized Guest Compensation Voucher.
- maxColdHoursThreshold (DataProperty, domain: Policy, datatype: xsd:integer): Maximum permitted continuous hours without heating before automatic compensation or relocation eligibility applies.

## Operational Business Rules
- Rule [WinterThermalEscalationRule] on ThermalOutageEvent: If indoor temperature stays below 18C for more than 4 hours, authorize a portable heater dispatch and evaluate GuestCompensationVoucher eligibility within €250 autonomous policy cap.`,
  },
  {
    id: 'preset-deposit-dispute-policy',
    title: 'Security Deposit & Damage Dispute Governance Policy',
    documentKind: 'policy',
    authority: 'Arbio Risk & Claims Compliance',
    domainModuleHint: 'Payment',
    summary:
      'Introduces SecurityDepositHold, DamageEvidenceBundle, disputeWindowHours, and flags homonym "Charge" (financial payment charge vs smart-lock battery charge).',
    content: `# Arbio Security Deposit & Damage Dispute Governance Policy

## Scope & Definitions
- Security Deposit Hold (Class, subClassOf Payment): A pre-authorized refundable payment hold placed against a Reservation to cover verified post-checkout apartment damage. Synonyms: Damage Hold, Deposit Pre-Auth.
- Damage Evidence Bundle (Class, subClassOf Resolution): A timestamped package of checkout inspection photos, maintenance quotes, and housekeeping logs substantiating a deposit claim. Synonyms: Claim Proof Pack.
- Charge (Ambiguous Homonym): Operational notes use "Charge" both for a financial fee billed to a Guest payment method and for the electrical battery charge level of a smart-lock Asset.

## Relationships & Properties
- substantiatedBy (ObjectProperty, domain: SecurityDepositHold, range: DamageEvidenceBundle): Links a contested deposit claim to the verified photographic and invoice evidence bundle.
- disputeWindowHours (DataProperty, domain: SecurityDepositHold, datatype: xsd:integer): Number of hours after checkout during which a damage claim must be filed with photographic evidence.

## Operational Business Rules
- Rule [DepositEvidenceMandatoryRule] on SecurityDepositHold: Never capture funds from a Security Deposit Hold without an attached DamageEvidenceBundle recorded within 48 hours of checkout.`,
  },
  GUEST_EXPERIENCE_DELIGHT_PRESET,
];

export function createInitialCanonicalSnapshot(): OntologyVersionSnapshot {
  const cboxConcepts: SkosConcept[] = [
    {
      uri: 'arbio:ConceptAgent',
      prefLabel: 'Operational Agent',
      altLabels: ['Actor', 'System Actor'],
      hiddenLabels: ['agt'],
      definition: 'An autonomous or human actor capable of executing governed actions within Arbio hospitality operations.',
      scopeNote: 'Separated from contextual Role per Ontology Design Heuristic 2 (Talisman, p. 197).',
      relatedUris: ['arbio:ConceptRole'],
      lifecycleStatus: 'active',
      module: 'OperationalAction',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'prov:Agent',
    },
    {
      uri: 'arbio:ConceptRole',
      prefLabel: 'Operational Role',
      altLabels: ['Actor Role', 'Stakeholder Role'],
      hiddenLabels: [],
      definition: 'A contextual function held by a HumanAgent or AIAgent relative to a property, reservation, or incident.',
      scopeNote: 'Allows one person to act as both Owner and Guest across separate stays without disjointness violations.',
      relatedUris: ['arbio:ConceptAgent'],
      lifecycleStatus: 'active',
      module: 'Guest',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'prov:Role',
    },
    {
      uri: 'arbio:ConceptGuest',
      prefLabel: 'Guest',
      altLabels: ['Traveler', 'Staying Customer', 'Tenant'],
      hiddenLabels: ['gst'],
      definition: 'A stakeholder role held by a person occupying or booked to occupy an Arbio apartment under a reservation.',
      scopeNote: 'Use arbio:Guest for booking occupants; do not conflate with Property Owner.',
      broaderUri: 'arbio:ConceptRole',
      relatedUris: ['arbio:ConceptReservation'],
      lifecycleStatus: 'active',
      module: 'Guest',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'foaf:Person',
    },
    {
      uri: 'arbio:ConceptOwner',
      prefLabel: 'Property Owner',
      altLabels: ['Landlord', 'Asset Holder', 'Host Partner'],
      hiddenLabels: ['ownr'],
      definition: 'A stakeholder role held by the legal owner or asset manager who entrusts properties to Arbio.',
      scopeNote: 'Receives commercial performance reports and approves capital maintenance above policy thresholds.',
      broaderUri: 'arbio:ConceptRole',
      relatedUris: ['arbio:ConceptProperty'],
      lifecycleStatus: 'active',
      module: 'Owner',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'foaf:Agent',
    },
    {
      uri: 'arbio:ConceptProperty',
      prefLabel: 'Property',
      altLabels: ['Building', 'Real Estate Asset', 'Site'],
      hiddenLabels: ['prop'],
      definition: 'A physical building or managed real-estate complex containing one or more rentable Arbio apartments.',
      scopeNote: 'Distinct from Apartment; apartments are located in a Property (part-of via ObjectProperty, not subclass).',
      relatedUris: ['arbio:ConceptApartment', 'arbio:ConceptOwner'],
      lifecycleStatus: 'active',
      module: 'Property',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'schema:Accommodation',
    },
    {
      uri: 'arbio:ConceptApartment',
      prefLabel: 'Apartment',
      altLabels: ['Unit', 'Listing', 'Suite', 'Flat'],
      hiddenLabels: ['apt', 'aprtment'],
      definition: 'An individual bookable residential unit located inside a managed Arbio property.',
      scopeNote: 'Preferred label is Apartment; "Unit" and "Listing" map as altLabels.',
      relatedUris: ['arbio:ConceptProperty', 'arbio:ConceptAsset'],
      lifecycleStatus: 'active',
      module: 'Apartment',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'schema:Apartment',
    },
    {
      uri: 'arbio:ConceptReservation',
      prefLabel: 'Reservation',
      altLabels: ['Booking', 'Stay', 'Check-in Contract'],
      hiddenLabels: ['res', 'bkg'],
      definition: 'A confirmed commercial agreement granting a Guest temporary occupancy of an Apartment across check-in and check-out dates.',
      scopeNote: 'Required verification anchor before disclosing access credentials.',
      relatedUris: ['arbio:ConceptGuest', 'arbio:ConceptPayment'],
      lifecycleStatus: 'active',
      module: 'Reservation',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'schema:LodgingReservation',
    },
    {
      uri: 'arbio:ConceptPayment',
      prefLabel: 'Payment',
      altLabels: ['Settlement', 'Invoice Transaction', 'Payout'],
      hiddenLabels: ['pmt'],
      definition: 'A financial transfer, authorization, refund, or owner settlement associated with a Reservation or BusinessOutcome.',
      scopeNote: 'All monetary amounts require explicit ISO 4217 currency specification.',
      relatedUris: ['arbio:ConceptReservation'],
      lifecycleStatus: 'active',
      module: 'Payment',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'schema:PayAction',
    },
    {
      uri: 'arbio:ConceptAsset',
      prefLabel: 'Physical Asset',
      altLabels: ['Appliance', 'Equipment', 'Building System', 'Hardware'],
      hiddenLabels: ['eqp'],
      definition: 'A tracked physical device, appliance, boiler, lock, or infrastructure component installed within an Apartment or Property.',
      scopeNote: 'Links fault diagnostics (e.g., boiler error codes) directly to maintenance history.',
      relatedUris: ['arbio:ConceptApartment', 'arbio:ConceptMaintenance'],
      lifecycleStatus: 'active',
      module: 'Asset',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'schema:Product',
    },
    {
      uri: 'arbio:ConceptIncident',
      prefLabel: 'Operational Incident',
      altLabels: ['Guest Issue', 'Service Disruption', 'Case', 'Complaint'],
      hiddenLabels: ['inc', 'tkt'],
      definition: 'A reported disruption to guest comfort, apartment access, asset function, or owner commercial terms requiring governed resolution.',
      scopeNote: 'Initiates the One-Conversation Resolution workflow.',
      relatedUris: ['arbio:ConceptResolution', 'arbio:ConceptPolicy'],
      lifecycleStatus: 'active',
      module: 'Incident',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'prov:Activity',
    },
    {
      uri: 'arbio:ConceptMaintenance',
      prefLabel: 'Maintenance Work Order',
      altLabels: ['Field Repair', 'Technician Dispatch', 'Service Ticket'],
      hiddenLabels: ['wo', 'maint'],
      definition: 'A scheduled or emergency technical intervention dispatched to inspect, repair, or prevent faults on an Asset.',
      scopeNote: 'Requires completion evidence before incident closure.',
      relatedUris: ['arbio:ConceptAsset', 'arbio:ConceptOperationalAction'],
      lifecycleStatus: 'active',
      module: 'Maintenance',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'prov:Activity',
    },
    {
      uri: 'arbio:ConceptPolicy',
      prefLabel: 'Governance Policy',
      altLabels: ['SOP', 'SLA Rule', 'Compliance Guardrail', 'Approval Threshold'],
      hiddenLabels: ['pol'],
      definition: 'A codified Arbio business rule, budget cap, safety boundary, or service-level requirement constraining automated decisions.',
      scopeNote: 'Governs autonomous execution vs human escalation boundaries.',
      relatedUris: ['arbio:ConceptIncident', 'arbio:ConceptOperationalAction'],
      lifecycleStatus: 'active',
      module: 'Policy',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'dcterms:Policy',
    },
    {
      uri: 'arbio:ConceptResolution',
      prefLabel: 'Service Resolution',
      altLabels: ['Case Closure', 'Verified Fix', 'Service Recovery'],
      hiddenLabels: ['resln'],
      definition: 'A verified operational settlement of an Incident combining root-cause diagnosis, executed actions, and confirmed stakeholder satisfaction.',
      scopeNote: 'Captures reusable organizational intelligence for future prevention.',
      relatedUris: ['arbio:ConceptIncident', 'arbio:ConceptBusinessOutcome'],
      lifecycleStatus: 'active',
      module: 'Resolution',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'prov:Entity',
    },
    {
      uri: 'arbio:ConceptOperationalAction',
      prefLabel: 'Operational Action',
      altLabels: ['Tool Execution', 'Corrective Action', 'Workflow Step'],
      hiddenLabels: ['act'],
      definition: 'A concrete, auditable state-changing action executed by an AI or human agent under Policy constraints to resolve an Incident.',
      scopeNote: 'Distinguishes real service recovery from passive conversation.',
      relatedUris: ['arbio:ConceptPolicy', 'arbio:ConceptResolution'],
      lifecycleStatus: 'active',
      module: 'OperationalAction',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'prov:Activity',
    },
    {
      uri: 'arbio:ConceptBusinessOutcome',
      prefLabel: 'Business Outcome',
      altLabels: ['Operational Impact', 'KPI Outcome', 'Financial Result'],
      hiddenLabels: ['kpi'],
      definition: 'A measurable hospitality, financial, retention, or effort-reduction result produced by a verified Service Resolution.',
      scopeNote: 'Tracks First-Contact Resolution (FCR), cost savings, and owner retention impact.',
      relatedUris: ['arbio:ConceptResolution'],
      lifecycleStatus: 'active',
      module: 'BusinessOutcome',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      standardAlignment: 'prov:Entity',
    },
  ];

  const tboxClasses: OwlClassDefinition[] = [
    {
      uri: 'arbio:Agent',
      label: 'Agent',
      comment: 'An autonomous software component, automated pipeline, or human actor executing actions in Arbio operations.',
      module: 'OperationalAction',
      subClassOf: [],
      disjointWith: ['arbio:Role', 'arbio:Property', 'arbio:Apartment'],
      equivalentStandards: ['prov:Agent', 'foaf:Agent'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-001', 'CQ-008'],
    },
    {
      uri: 'arbio:HumanAgent',
      label: 'Human Agent',
      comment: 'A natural person participating in Arbio hospitality operations, governance stewardship, or field service.',
      module: 'OperationalAction',
      subClassOf: ['arbio:Agent'],
      disjointWith: ['arbio:AIAgent', 'arbio:AutomatedPipeline'],
      equivalentStandards: ['foaf:Person', 'prov:Person'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-008'],
    },
    {
      uri: 'arbio:AIAgent',
      label: 'AI Agent',
      comment: 'A governed reasoning agent consuming the canonical Arbio ontology to triage, diagnose, and coordinate service resolutions.',
      module: 'OperationalAction',
      subClassOf: ['arbio:Agent'],
      disjointWith: ['arbio:HumanAgent'],
      equivalentStandards: ['prov:SoftwareAgent'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-008'],
    },
    {
      uri: 'arbio:AutomatedPipeline',
      label: 'Automated Pipeline',
      comment: 'A deterministic software workflow executing validation, synchronization, or ontology formalization tasks.',
      module: 'OperationalAction',
      subClassOf: ['arbio:Agent'],
      disjointWith: ['arbio:HumanAgent'],
      equivalentStandards: ['prov:SoftwareAgent'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-008'],
    },
    {
      uri: 'arbio:Role',
      label: 'Role',
      comment: 'A contextual responsibility or stakeholder function assigned to an Agent without conflating role identity with actor identity.',
      module: 'Guest',
      subClassOf: [],
      disjointWith: ['arbio:Agent', 'arbio:Incident'],
      equivalentStandards: ['prov:Role'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-001'],
    },
    {
      uri: 'arbio:Guest',
      label: 'Guest',
      comment: 'A contextual stakeholder role representing a verified traveler staying in or booked for an Arbio Apartment.',
      module: 'Guest',
      subClassOf: ['arbio:Role'],
      disjointWith: ['arbio:Property', 'arbio:Apartment', 'arbio:Asset'],
      equivalentStandards: ['schema:Person'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-001', 'CQ-002'],
    },
    {
      uri: 'arbio:Owner',
      label: 'Owner',
      comment: 'A contextual stakeholder role representing the legal owner or investment partner of one or more Arbio Properties.',
      module: 'Owner',
      subClassOf: ['arbio:Role'],
      disjointWith: ['arbio:Property', 'arbio:Incident'],
      equivalentStandards: ['schema:Organization', 'foaf:Agent'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-003'],
    },
    {
      uri: 'arbio:Property',
      label: 'Property',
      comment: 'A managed residential building or multi-unit hospitality site operated by Arbio in a specific city and district.',
      module: 'Property',
      subClassOf: [],
      disjointWith: ['arbio:Agent', 'arbio:Role', 'arbio:Incident', 'arbio:Payment'],
      equivalentStandards: ['schema:Accommodation'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-003', 'CQ-004'],
    },
    {
      uri: 'arbio:Apartment',
      label: 'Apartment',
      comment: 'An individual rentable residential apartment unit located inside an Arbio Property with dedicated access and assets.',
      module: 'Apartment',
      subClassOf: [],
      disjointWith: ['arbio:Agent', 'arbio:Guest', 'arbio:Payment'],
      equivalentStandards: ['schema:Apartment'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-002', 'CQ-004', 'CQ-005'],
    },
    {
      uri: 'arbio:Reservation',
      label: 'Reservation',
      comment: 'A confirmed lodging contract binding a Guest to a specific Apartment for defined check-in and check-out timestamps.',
      module: 'Reservation',
      subClassOf: [],
      disjointWith: ['arbio:Asset', 'arbio:Property'],
      equivalentStandards: ['schema:LodgingReservation'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-001', 'CQ-002', 'CQ-009'],
    },
    {
      uri: 'arbio:Payment',
      label: 'Payment',
      comment: 'A governed financial transaction, refund, pre-authorization, or owner payout linked to a Reservation or Resolution.',
      module: 'Payment',
      subClassOf: [],
      disjointWith: ['arbio:Property', 'arbio:Apartment', 'arbio:Asset'],
      equivalentStandards: ['schema:PayAction'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-009'],
    },
    {
      uri: 'arbio:Asset',
      label: 'Asset',
      comment: 'A physical appliance, HVAC boiler, smart lock, or building component installed in an Apartment or Property.',
      module: 'Asset',
      subClassOf: [],
      disjointWith: ['arbio:Guest', 'arbio:Payment', 'arbio:Policy'],
      equivalentStandards: ['schema:Product'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-005', 'CQ-006'],
    },
    {
      uri: 'arbio:Incident',
      label: 'Incident',
      comment: 'An operational disruption reported by a Guest, Owner, or sensor affecting an Apartment, Asset, or Reservation.',
      module: 'Incident',
      subClassOf: [],
      disjointWith: ['arbio:Role', 'arbio:Property', 'arbio:Policy'],
      equivalentStandards: ['prov:Activity'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-005', 'CQ-006', 'CQ-007'],
    },
    {
      uri: 'arbio:Maintenance',
      label: 'Maintenance',
      comment: 'A field technician dispatch or preventive maintenance work order executed to restore or service a physical Asset.',
      module: 'Maintenance',
      subClassOf: ['arbio:OperationalAction'],
      disjointWith: ['arbio:Policy', 'arbio:Payment'],
      equivalentStandards: ['prov:Activity'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-006'],
    },
    {
      uri: 'arbio:Policy',
      label: 'Policy',
      comment: 'An authoritative Arbio governance rule defining budget limits, safety boundaries, and verification requirements for actions.',
      module: 'Policy',
      subClassOf: [],
      disjointWith: ['arbio:Asset', 'arbio:Incident', 'arbio:Maintenance'],
      equivalentStandards: ['dcterms:Policy'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-007', 'CQ-010'],
    },
    {
      uri: 'arbio:Resolution',
      label: 'Resolution',
      comment: 'A verified closed-loop outcome settling an Incident through governed OperationalActions and stakeholder confirmation.',
      module: 'Resolution',
      subClassOf: [],
      disjointWith: ['arbio:Property', 'arbio:Asset'],
      equivalentStandards: ['prov:Entity'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-007', 'CQ-010'],
    },
    {
      uri: 'arbio:OperationalAction',
      label: 'Operational Action',
      comment: 'An auditable corrective action performed by an Agent under a Governance Policy to advance or complete a Resolution.',
      module: 'OperationalAction',
      subClassOf: [],
      disjointWith: ['arbio:Policy', 'arbio:Property'],
      equivalentStandards: ['prov:Activity'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-008', 'CQ-010'],
    },
    {
      uri: 'arbio:BusinessOutcome',
      label: 'Business Outcome',
      comment: 'A measurable operational, customer-effort, or financial outcome achieved by a verified Resolution.',
      module: 'BusinessOutcome',
      subClassOf: [],
      disjointWith: ['arbio:Asset', 'arbio:Property'],
      equivalentStandards: ['prov:Entity', 'dcat:Resource'],
      lifecycleStatus: 'active',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      competencyQuestionIds: ['CQ-010'],
    },
  ];

  const tboxObjectProperties: OwlObjectPropertyDefinition[] = [
    {
      uri: 'arbio:holdsRole',
      label: 'holds role',
      comment: 'Connects an Agent (HumanAgent or AIAgent) to a contextual operational Role.',
      module: 'Guest',
      domain: 'arbio:Agent',
      range: 'arbio:Role',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:locatedInProperty',
      label: 'located in property',
      comment: 'Relates an individual Apartment unit to its parent physical Property building (part-of relation, not subclass).',
      module: 'Apartment',
      domain: 'arbio:Apartment',
      range: 'arbio:Property',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:ownedBy',
      label: 'owned by',
      comment: 'Links a managed Property building to its legal Property Owner role.',
      module: 'Owner',
      domain: 'arbio:Property',
      range: 'arbio:Owner',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:bookedForApartment',
      label: 'booked for apartment',
      comment: 'Binds a confirmed Reservation to the specific Apartment unit assigned to the stay.',
      module: 'Reservation',
      domain: 'arbio:Reservation',
      range: 'arbio:Apartment',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:bookedByGuest',
      label: 'booked by guest',
      comment: 'Identifies the verified Guest role associated with a Reservation.',
      module: 'Reservation',
      domain: 'arbio:Reservation',
      range: 'arbio:Guest',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:hasPayment',
      label: 'has payment',
      comment: 'Connects a Reservation to its associated Payment transaction or settlement.',
      module: 'Payment',
      domain: 'arbio:Reservation',
      range: 'arbio:Payment',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:installedInApartment',
      label: 'installed in apartment',
      comment: 'Links a physical Asset (boiler, smart lock, thermostat) to the Apartment where it operates.',
      module: 'Asset',
      domain: 'arbio:Asset',
      range: 'arbio:Apartment',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:affectsApartment',
      label: 'affects apartment',
      comment: 'Identifies the Apartment impacted by a reported operational Incident.',
      module: 'Incident',
      domain: 'arbio:Incident',
      range: 'arbio:Apartment',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:involvesAsset',
      label: 'involves asset',
      comment: 'Associates an Incident with the faulty or implicated physical Asset.',
      module: 'Incident',
      domain: 'arbio:Incident',
      range: 'arbio:Asset',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:dispatchesMaintenance',
      label: 'dispatches maintenance',
      comment: 'Links an Incident to a dispatched Maintenance work order.',
      module: 'Maintenance',
      domain: 'arbio:Incident',
      range: 'arbio:Maintenance',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:governedByPolicy',
      label: 'governed by policy',
      comment: 'Binds an OperationalAction or Resolution to the authoritative Arbio Policy that authorizes or constrains it.',
      module: 'Policy',
      domain: 'arbio:OperationalAction',
      range: 'arbio:Policy',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:resolvedBy',
      label: 'resolved by',
      comment: 'Connects an Incident to its verified closed-loop Resolution record.',
      module: 'Resolution',
      domain: 'arbio:Incident',
      range: 'arbio:Resolution',
      functional: true,
      inverseOf: 'arbio:resolvesIncident',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:resolvesIncident',
      label: 'resolves incident',
      comment: 'Inverse relation connecting a verified Resolution back to the Incident it settled.',
      module: 'Resolution',
      domain: 'arbio:Resolution',
      range: 'arbio:Incident',
      functional: true,
      inverseOf: 'arbio:resolvedBy',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:executedByAgent',
      label: 'executed by agent',
      comment: 'Identifies the HumanAgent or AIAgent accountable for executing an OperationalAction.',
      module: 'OperationalAction',
      domain: 'arbio:OperationalAction',
      range: 'arbio:Agent',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:producesOutcome',
      label: 'produces outcome',
      comment: 'Links a verified Resolution to the measurable BusinessOutcome it delivered.',
      module: 'BusinessOutcome',
      domain: 'arbio:Resolution',
      range: 'arbio:BusinessOutcome',
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
  ];

  const tboxDataProperties: OwlDataPropertyDefinition[] = [
    {
      uri: 'arbio:apartmentCode',
      label: 'apartment code',
      comment: 'Canonical short identifier for an Arbio apartment (e.g., BER-MITTE-204).',
      module: 'Apartment',
      domain: 'arbio:Apartment',
      datatype: 'xsd:string',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:reservationStatus',
      label: 'reservation status',
      comment: 'Controlled lifecycle state of a Reservation (confirmed, checked_in, completed, cancelled).',
      module: 'Reservation',
      domain: 'arbio:Reservation',
      datatype: 'xsd:string',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:amountEur',
      label: 'amount EUR',
      comment: 'Monetary value denominated in Euro for a Payment, work order, or compensation outcome.',
      module: 'Payment',
      domain: 'arbio:Payment',
      datatype: 'xsd:decimal',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:autoApproveCapEur',
      label: 'auto-approve cap EUR',
      comment: 'Maximum Euro expenditure an AIAgent may authorize under a Policy without HumanAgent escalation.',
      module: 'Policy',
      domain: 'arbio:Policy',
      datatype: 'xsd:decimal',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:incidentSeverity',
      label: 'incident severity',
      comment: 'Controlled operational severity level of an Incident (low, medium, high, critical).',
      module: 'Incident',
      domain: 'arbio:Incident',
      datatype: 'xsd:string',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio:firstContactResolved',
      label: 'first contact resolved',
      comment: 'Boolean indicator verifying whether the BusinessOutcome achieved One-Conversation Resolution.',
      module: 'BusinessOutcome',
      domain: 'arbio:BusinessOutcome',
      datatype: 'xsd:boolean',
      functional: true,
      introducedInVersion: '1.0.0',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
  ];

  const aboxIndividuals: OwlIndividualDefinition[] = [
    {
      uri: 'arbio-data:agent-clara',
      label: 'Clara Weber (Human)',
      types: ['arbio:HumanAgent', 'arbio:Agent'],
      properties: {
        'arbio:holdsRole': 'arbio-data:role-guest-clara',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:agent-arbio-ai',
      label: 'Arbio Resolution Coordinator AI',
      types: ['arbio:AIAgent', 'arbio:Agent'],
      properties: {},
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:role-guest-clara',
      label: 'Guest Role — Clara Weber',
      types: ['arbio:Guest', 'arbio:Role'],
      properties: {},
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:role-owner-nord',
      label: 'Owner Role — Nordlicht Real Estate GmbH',
      types: ['arbio:Owner', 'arbio:Role'],
      properties: {},
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:prop-torstrasse-88',
      label: 'Torstrasse 88 Residence (Berlin Mitte)',
      types: ['arbio:Property'],
      properties: {
        'arbio:ownedBy': 'arbio-data:role-owner-nord',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:apt-a204',
      label: 'Apartment A-204 (Torstrasse 88)',
      types: ['arbio:Apartment'],
      properties: {
        'arbio:apartmentCode': 'BER-MITTE-A204',
        'arbio:locatedInProperty': 'arbio-data:prop-torstrasse-88',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:res-94821',
      label: 'Reservation RES-94821',
      types: ['arbio:Reservation'],
      properties: {
        'arbio:reservationStatus': 'checked_in',
        'arbio:bookedForApartment': 'arbio-data:apt-a204',
        'arbio:bookedByGuest': 'arbio-data:role-guest-clara',
        'arbio:hasPayment': 'arbio-data:pay-94821',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:pay-94821',
      label: 'Payment PAY-94821',
      types: ['arbio:Payment'],
      properties: {
        'arbio:amountEur': 640,
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:asset-boiler-vaillant-a204',
      label: 'Vaillant ecoTEC Plus Boiler (A-204)',
      types: ['arbio:Asset'],
      properties: {
        'arbio:installedInApartment': 'arbio-data:apt-a204',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:policy-autonomous-cap',
      label: 'Autonomous Field Dispatch Policy (€250 Cap)',
      types: ['arbio:Policy'],
      properties: {
        'arbio:autoApproveCapEur': 250,
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:maint-wo-401',
      label: 'Maintenance Work Order WO-401',
      types: ['arbio:Maintenance', 'arbio:OperationalAction'],
      properties: {
        'arbio:governedByPolicy': 'arbio-data:policy-autonomous-cap',
        'arbio:executedByAgent': 'arbio-data:agent-arbio-ai',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:inc-heating-101',
      label: 'Incident INC-101 — Boiler F.22 Pressure Drop',
      types: ['arbio:Incident'],
      properties: {
        'arbio:incidentSeverity': 'high',
        'arbio:affectsApartment': 'arbio-data:apt-a204',
        'arbio:involvesAsset': 'arbio-data:asset-boiler-vaillant-a204',
        'arbio:dispatchesMaintenance': 'arbio-data:maint-wo-401',
        'arbio:resolvedBy': 'arbio-data:resln-101',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:resln-101',
      label: 'Verified Resolution RESLN-101',
      types: ['arbio:Resolution'],
      properties: {
        'arbio:resolvesIncident': 'arbio-data:inc-heating-101',
        'arbio:producesOutcome': 'arbio-data:outcome-fcr-101',
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
    {
      uri: 'arbio-data:outcome-fcr-101',
      label: 'One-Conversation Resolution Outcome (A-204)',
      types: ['arbio:BusinessOutcome'],
      properties: {
        'arbio:firstContactResolved': true,
      },
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
    },
  ];

  const shaclShapes: ShaclNodeShapeDefinition[] = [
    {
      uri: 'arbio:ApartmentShape',
      label: 'Apartment Closed-World Shape',
      targetClass: 'arbio:Apartment',
      module: 'Apartment',
      properties: [
        {
          path: 'arbio:apartmentCode',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:string',
          message: 'Every Apartment must have exactly one canonical apartmentCode string.',
        },
        {
          path: 'arbio:locatedInProperty',
          minCount: 1,
          maxCount: 1,
          targetClass: 'arbio:Property',
          message: 'Every Apartment must link to exactly one parent Property.',
        },
      ],
    },
    {
      uri: 'arbio:ReservationShape',
      label: 'Reservation Closed-World Shape',
      targetClass: 'arbio:Reservation',
      module: 'Reservation',
      properties: [
        {
          path: 'arbio:bookedForApartment',
          minCount: 1,
          maxCount: 1,
          targetClass: 'arbio:Apartment',
          message: 'Every Reservation must target a valid Apartment.',
        },
        {
          path: 'arbio:bookedByGuest',
          minCount: 1,
          maxCount: 1,
          targetClass: 'arbio:Guest',
          message: 'Every Reservation must reference a verified Guest role.',
        },
        {
          path: 'arbio:reservationStatus',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:string',
          message: 'Every Reservation requires a lifecycle reservationStatus.',
        },
      ],
    },
    {
      uri: 'arbio:PaymentShape',
      label: 'Payment Closed-World Shape',
      targetClass: 'arbio:Payment',
      module: 'Payment',
      properties: [
        {
          path: 'arbio:amountEur',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:decimal',
          minInclusive: 0,
          message: 'Every Payment must specify a non-negative amountEur decimal.',
        },
      ],
    },
    {
      uri: 'arbio:IncidentShape',
      label: 'Incident Closed-World Shape',
      targetClass: 'arbio:Incident',
      module: 'Incident',
      properties: [
        {
          path: 'arbio:affectsApartment',
          minCount: 1,
          maxCount: 1,
          targetClass: 'arbio:Apartment',
          message: 'Every Incident must link to its affected Apartment.',
        },
        {
          path: 'arbio:incidentSeverity',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:string',
          message: 'Every Incident must declare a severity level.',
        },
      ],
    },
    {
      uri: 'arbio:PolicyShape',
      label: 'Governance Policy Closed-World Shape',
      targetClass: 'arbio:Policy',
      module: 'Policy',
      properties: [
        {
          path: 'arbio:autoApproveCapEur',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:decimal',
          minInclusive: 0,
          message: 'Every Policy must define a non-negative autoApproveCapEur.',
        },
      ],
    },
    {
      uri: 'arbio:OperationalActionShape',
      label: 'Operational Action Closed-World Shape',
      targetClass: 'arbio:OperationalAction',
      module: 'OperationalAction',
      properties: [
        {
          path: 'arbio:governedByPolicy',
          minCount: 1,
          targetClass: 'arbio:Policy',
          message: 'Every OperationalAction must cite its governing Policy.',
        },
        {
          path: 'arbio:executedByAgent',
          minCount: 1,
          targetClass: 'arbio:Agent',
          message: 'Every OperationalAction must record the accountable Agent.',
        },
      ],
    },
  ];

  const competencyQuestions: CompetencyQuestion[] = [
    {
      id: 'CQ-001',
      question: 'Which verified Guest role is bound to each active Reservation?',
      module: 'Guest',
      expectedClasses: ['arbio:Reservation', 'arbio:Guest'],
      expectedProperties: ['arbio:bookedByGuest', 'arbio:reservationStatus'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?res ?guest ?status WHERE {
  ?res a arbio:Reservation ;
       arbio:bookedByGuest ?guest ;
       arbio:reservationStatus ?status .
}`,
    },
    {
      id: 'CQ-002',
      question: 'Which Apartment is assigned to a Reservation and in which Property is it located?',
      module: 'Apartment',
      expectedClasses: ['arbio:Reservation', 'arbio:Apartment', 'arbio:Property'],
      expectedProperties: ['arbio:bookedForApartment'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?res ?apt ?prop WHERE {
  ?res a arbio:Reservation ; arbio:bookedForApartment ?apt .
  ?apt arbio:locatedInProperty ?prop .
}`,
    },
    {
      id: 'CQ-003',
      question: 'Which Property Owner is responsible for each managed Property?',
      module: 'Owner',
      expectedClasses: ['arbio:Property', 'arbio:Owner'],
      expectedProperties: ['arbio:ownedBy'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?prop ?owner WHERE {
  ?prop a arbio:Property ; arbio:ownedBy ?owner .
}`,
    },
    {
      id: 'CQ-004',
      question: 'What canonical code and parent Property belong to each Apartment?',
      module: 'Property',
      expectedClasses: ['arbio:Apartment', 'arbio:Property'],
      expectedProperties: ['arbio:apartmentCode', 'arbio:locatedInProperty'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?apt ?code ?prop WHERE {
  ?apt a arbio:Apartment ;
       arbio:apartmentCode ?code ;
       arbio:locatedInProperty ?prop .
}`,
    },
    {
      id: 'CQ-005',
      question: 'Which physical Assets are installed in each Apartment?',
      module: 'Asset',
      expectedClasses: ['arbio:Asset', 'arbio:Apartment'],
      expectedProperties: ['arbio:installedInApartment'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?asset ?apt WHERE {
  ?asset a arbio:Asset ; arbio:installedInApartment ?apt .
}`,
    },
    {
      id: 'CQ-006',
      question: 'Which Incidents involve an Asset and trigger a Maintenance work order?',
      module: 'Maintenance',
      expectedClasses: ['arbio:Incident', 'arbio:Asset', 'arbio:Maintenance'],
      expectedProperties: ['arbio:involvesAsset', 'arbio:dispatchesMaintenance'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?inc ?asset ?wo WHERE {
  ?inc a arbio:Incident ;
       arbio:involvesAsset ?asset ;
       arbio:dispatchesMaintenance ?wo .
}`,
    },
    {
      id: 'CQ-007',
      question: 'Which verified Resolution closed an Incident affecting an Apartment?',
      module: 'Resolution',
      expectedClasses: ['arbio:Incident', 'arbio:Resolution'],
      expectedProperties: ['arbio:affectsApartment', 'arbio:resolvedBy'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?inc ?apt ?resln WHERE {
  ?inc a arbio:Incident ;
       arbio:affectsApartment ?apt ;
       arbio:resolvedBy ?resln .
}`,
    },
    {
      id: 'CQ-008',
      question: 'Which Agent executed each OperationalAction and under which Governance Policy?',
      module: 'OperationalAction',
      expectedClasses: ['arbio:OperationalAction', 'arbio:Agent', 'arbio:Policy'],
      expectedProperties: ['arbio:executedByAgent', 'arbio:governedByPolicy'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?action ?agent ?policy WHERE {
  ?action a arbio:OperationalAction ;
          arbio:executedByAgent ?agent ;
          arbio:governedByPolicy ?policy .
}`,
    },
    {
      id: 'CQ-009',
      question: 'What Payment amount in EUR is recorded for each Reservation?',
      module: 'Payment',
      expectedClasses: ['arbio:Reservation', 'arbio:Payment'],
      expectedProperties: ['arbio:hasPayment'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?res ?pay ?eur WHERE {
  ?res a arbio:Reservation ; arbio:hasPayment ?pay .
  ?pay arbio:amountEur ?eur .
}`,
    },
    {
      id: 'CQ-010',
      question: 'Which BusinessOutcome and First-Contact Resolution status resulted from a Resolution?',
      module: 'BusinessOutcome',
      expectedClasses: ['arbio:Resolution', 'arbio:BusinessOutcome'],
      expectedProperties: ['arbio:producesOutcome'],
      minExpectedResults: 1,
      introducedInVersion: '1.0.0',
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?resln ?outcome ?fcr WHERE {
  ?resln a arbio:Resolution ; arbio:producesOutcome ?outcome .
  ?outcome arbio:firstContactResolved ?fcr .
}`,
    },
  ];

  const businessRules: OntologyBusinessRule[] = [
    {
      id: 'RULE-001',
      label: 'Autonomous Field Dispatch Budget Cap',
      module: 'Policy',
      condition: 'OperationalAction is Maintenance and estimatedCostEur <= Policy.autoApproveCapEur (€250)',
      action: 'Allow AIAgent autonomous dispatch; escalate to HumanAgent when cost exceeds €250.',
      appliesToClassUri: 'arbio:Maintenance',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      introducedInVersion: '1.0.0',
    },
    {
      id: 'RULE-002',
      label: 'Verified Resolution Closure Guard',
      module: 'Resolution',
      condition: 'Incident transitions to Resolved only when Guest confirmation and completion evidence exist.',
      action: 'Emit BusinessOutcome with firstContactResolved flag and persist organizational memory.',
      appliesToClassUri: 'arbio:Resolution',
      sourceDocumentId: SEED_CANONICAL_SOURCE.id,
      introducedInVersion: '1.0.0',
    },
  ];

  const baseWithoutArtifacts: Omit<OntologyVersionSnapshot, 'artifacts'> = {
    version: '1.0.0',
    parentVersion: null,
    status: 'active',
    immutable: true,
    publishedAt: '2026-09-01T10:00:00.000Z',
    publishedBy: 'Hannah Becker (Ontology Steward) · Dr. Lukas Meyer (Governance Authority)',
    changeSummary:
      'Initial canonical Arbio Hospitality Ontology across 13 core domain modules with Role-Agent separation, W3C standards alignment, SHACL shapes, and 10 executable SPARQL Competency Questions.',
    breakingChange: false,
    sourceDocumentIds: [SEED_CANONICAL_SOURCE.id],
    modules: [...ARBIO_DOMAIN_MODULES],
    cboxConcepts,
    tboxClasses,
    tboxObjectProperties,
    tboxDataProperties,
    aboxIndividuals,
    shaclShapes,
    competencyQuestions,
    businessRules,
    approvalHistory: [
      {
        decision: 'approved',
        stewardName: 'Hannah Becker',
        authorityName: 'Dr. Lukas Meyer',
        rationale:
          'Canonical v1.0.0 baseline passes Gates G1–G8 with 100% SHACL conformance and 10/10 SPARQL Competency Questions verified.',
        timestamp: '2026-09-01T10:00:00.000Z',
        gateSnapshot: {
          G1: 'passed',
          G2: 'passed',
          G3: 'passed',
          G4: 'passed',
          G5: 'passed',
          G6: 'passed',
          G7: 'passed',
          G8: 'passed',
          G9: 'passed',
        },
      },
    ],
  };

  return {
    ...baseWithoutArtifacts,
    artifacts: buildFormalizedArtifacts(baseWithoutArtifacts),
  };
}
