import type {
  CompetencyQuestion,
  OntologyBusinessRule,
  OntologyVersionSnapshot,
  OwlClassDefinition,
  OwlDataPropertyDefinition,
  OwlIndividualDefinition,
  OwlObjectPropertyDefinition,
  ShaclNodeShapeDefinition,
  SkosConcept,
} from '../../shared/ontologyTypes.ts';

export const GUEST_DELIGHT_MODULE_NAME = 'Guest Experience & Delight';

export const GUEST_EXPERIENCE_DELIGHT_PRESET = {
  id: 'preset-guest-experience-delight',
  title: 'Guest Experience & Delight Framework Specification (v1.1.0)',
  documentKind: 'schema_spec' as const,
  authority: 'Arbio Guest Experience & Ontology Governance Council',
  domainModuleHint: GUEST_DELIGHT_MODULE_NAME,
  summary:
    'Adds the "Guest Experience & Delight" ontology module (JourneyStage, Touchpoint, GuestSignal, Expectation, DelightMoment, ServiceRecovery, DelightScore, RecoveryGesture), links to Guest/Reservation/Property/Incident, closed-world SHACL guardrails, and 4 SPARQL Competency Questions for v1.1.0.',
  content: `# Arbio Guest Experience & Delight Framework Specification (v1.1.0)

## Scope & Definitions
- Journey Stage (Class): One of the seven canonical phases of an Arbio guest stay (Booking, Pre-arrival, Arrival & Check-in, Stay, Problem & Recovery, Checkout, Post-stay) carrying a Peak-End weight.
- Touchpoint (Class): A concrete guest interaction surface across digital messaging, keyless access, or on-site apartment service within a Journey Stage.
- Guest Signal (Class): An observable behavioral, telemetry, or conversational signal emitted by a Guest or apartment sensor indicating satisfaction, risk, or Basic expectation failure.
- Expectation (Class): A Kano-classified guest expectation (basic, performance, or delighter) scoped to a Journey Stage.
- Delight Moment (Class): A governed positive hospitality intervention bound to exactly one Journey Stage and one Stay (Reservation), blocked whenever any Basic expectation at that stage is failing.
- Service Recovery (Class, subClassOf Resolution): A tracked incident recovery workflow linking an operational Incident, resolution duration in minutes, and a follow-up Recovery Gesture.
- Delight Score (Class): A Peak-End weighted 0 to 10 experience score computed per Property, Journey Stage, and Stay.
- Recovery Gesture (Class, subClassOf OperationalAction): A tangible service recovery offer (e.g., late checkout or breakfast voucher) whose cost in EUR above 25 requires explicit humanApproval = true.

## Relationships & Properties
- forJourneyStage (ObjectProperty, domain: DelightMoment, range: JourneyStage): Binds a DelightMoment to its single governing JourneyStage.
- forStay (ObjectProperty, domain: DelightMoment, range: Reservation): Binds a DelightMoment to the single Reservation/Stay it serves.
- recoversIncident (ObjectProperty, domain: ServiceRecovery, range: Incident): Links a ServiceRecovery workflow to the underlying operational Incident.
- followedByGesture (ObjectProperty, domain: ServiceRecovery, range: RecoveryGesture): Links a verified ServiceRecovery to its approved RecoveryGesture.
- kanoType (DataProperty, domain: Expectation, datatype: xsd:string): Kano expectation classification restricted to basic, performance, or delighter.
- costEur (DataProperty, domain: RecoveryGesture, datatype: xsd:decimal): Monetary cost in EUR of a RecoveryGesture; values above 25 require humanApproval = true.
- humanApproval (DataProperty, domain: RecoveryGesture, datatype: xsd:boolean): Explicit Operations Manager human sign-off required before executing any RecoveryGesture.

## Operational Business Rules
- Rule [DelighterBasicGateRule] on DelightMoment: A Delighter cannot be triggered while a Basic expectation at that JourneyStage is failing.
- Rule [RecoveryGestureHumanApprovalRule] on RecoveryGesture: Any RecoveryGesture with costEur > 25 requires humanApproval = true from an Operations Manager before dispatch.`,
};

export function applyGuestDelightOntologyExtension(
  draft: Omit<OntologyVersionSnapshot, 'artifacts'>,
  sourceDocumentId: string,
  version: string
): {
  addedClassesCount: number;
  addedObjPropsCount: number;
  addedDataPropsCount: number;
  addedRulesCount: number;
} {
  if (!draft.modules.includes(GUEST_DELIGHT_MODULE_NAME)) {
    draft.modules.push(GUEST_DELIGHT_MODULE_NAME);
  }

  const cboxAdditions: SkosConcept[] = [
    {
      uri: 'arbio:ConceptJourneyStage',
      prefLabel: 'Journey Stage',
      altLabels: ['Guest Lifecycle Stage', 'Stay Phase'],
      hiddenLabels: ['stage'],
      definition:
        'A canonical phase in the seven-stage Arbio guest journey carrying Kano expectations and a Peak-End weight.',
      scopeNote: 'Seven stages: Booking, Pre-arrival, Arrival & Check-in, Stay, Problem & Recovery, Checkout, Post-stay.',
      relatedUris: ['arbio:ConceptDelightMoment'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
    {
      uri: 'arbio:ConceptTouchpoint',
      prefLabel: 'Touchpoint',
      altLabels: ['Guest Interaction Channel'],
      hiddenLabels: ['tp'],
      definition:
        'A concrete guest interaction channel or physical apartment moment where expectations are met or breached.',
      scopeNote: 'Spans PMS confirmation, keyless smart lock, messaging, and in-apartment utilities.',
      relatedUris: ['arbio:ConceptGuestSignal'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
    {
      uri: 'arbio:ConceptGuestSignal',
      prefLabel: 'Guest Signal',
      altLabels: ['Experience Signal', 'Stay Telemetry Signal'],
      hiddenLabels: ['sig'],
      definition:
        'An observable event emitted by a Guest, PMS, or IoT sensor reflecting comfort, risk, or Basic failure.',
      scopeNote: 'Strictly factual observation grounded in stay records.',
      relatedUris: ['arbio:ConceptExpectation'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
    {
      uri: 'arbio:ConceptExpectation',
      prefLabel: 'Guest Expectation',
      altLabels: ['Kano Expectation'],
      hiddenLabels: ['exp'],
      definition:
        'A Kano-classified guest requirement categorized as basic, performance, or delighter.',
      scopeNote: 'Basic expectations take strict precedence over delighters via SHACL DelighterBasicGateShape.',
      relatedUris: ['arbio:ConceptDelightMoment'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
    {
      uri: 'arbio:ConceptDelightMoment',
      prefLabel: 'Delight Moment',
      altLabels: ['Governed Delight Action'],
      hiddenLabels: ['delight'],
      definition:
        'A human-approved hospitality moment bound to exactly one JourneyStage and one Stay.',
      scopeNote: 'Blocked automatically when any Basic expectation at the stage is failing.',
      relatedUris: ['arbio:ConceptDelightScore'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
    {
      uri: 'arbio:ConceptServiceRecovery',
      prefLabel: 'Service Recovery',
      altLabels: ['Incident Recovery Workflow'],
      hiddenLabels: ['recovery'],
      definition:
        'A structured incident recovery sequence combining triage, fast repair, and optional RecoveryGesture.',
      scopeNote: 'Carries Peak-End weight 0.28 when resolved swiftly (<60 min SLA).',
      relatedUris: ['arbio:ConceptRecoveryGesture'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
    {
      uri: 'arbio:ConceptDelightScore',
      prefLabel: 'Delight Score',
      altLabels: ['Peak-End Delight Score'],
      hiddenLabels: ['score'],
      definition:
        'A 0–10 Peak-End weighted guest experience score aggregated across JourneyStages for a Stay and Property.',
      scopeNote: 'Problem & Recovery and Checkout carry the highest Peak-End weights.',
      relatedUris: ['arbio:ConceptJourneyStage'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
    {
      uri: 'arbio:ConceptRecoveryGesture',
      prefLabel: 'Recovery Gesture',
      altLabels: ['Service Recovery Offer', 'Make-Good Gesture'],
      hiddenLabels: ['gesture'],
      definition:
        'A governed post-resolution hospitality gesture (e.g., late checkout or breakfast voucher) requiring Operations approval.',
      scopeNote: 'SHACL enforces humanApproval = true whenever costEur > 25.',
      relatedUris: ['arbio:ConceptServiceRecovery'],
      lifecycleStatus: 'active',
      module: GUEST_DELIGHT_MODULE_NAME,
      sourceDocumentId,
    },
  ];

  for (const c of cboxAdditions) {
    if (!draft.cboxConcepts.some((x) => x.uri === c.uri)) {
      draft.cboxConcepts.push(c);
    }
  }

  const classAdditions: OwlClassDefinition[] = [
    {
      uri: 'arbio:JourneyStage',
      label: 'Journey Stage',
      comment:
        'A canonical phase in the seven-stage Arbio guest lifecycle (Booking through Post-stay) carrying Kano expectations and Peak-End weighting.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: [],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Entity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-012'],
    },
    {
      uri: 'arbio:Touchpoint',
      label: 'Touchpoint',
      comment:
        'An operational or digital interaction surface within a Journey Stage where Arbio engages a Guest.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: [],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Entity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-011'],
    },
    {
      uri: 'arbio:GuestSignal',
      label: 'Guest Signal',
      comment:
        'An observable behavioral, telemetry, or messaging event emitted by a Guest or apartment sensor indicating comfort, risk, or Basic failure.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: [],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Activity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-011'],
    },
    {
      uri: 'arbio:Expectation',
      label: 'Expectation',
      comment:
        'A Kano-classified guest expectation (basic, performance, or delighter) evaluated at a Journey Stage.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: [],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Entity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-011'],
    },
    {
      uri: 'arbio:DelightMoment',
      label: 'Delight Moment',
      comment:
        'A governed hospitality intervention referencing exactly one Journey Stage and one Stay (Reservation), blocked while any Basic expectation fails.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: [],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Activity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-012', 'CQ-014'],
    },
    {
      uri: 'arbio:ServiceRecovery',
      label: 'Service Recovery',
      comment:
        'A structured incident recovery workflow linking an operational Incident, measured resolution duration, and any follow-up Recovery Gesture.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: ['arbio:Resolution'],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Activity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-013'],
    },
    {
      uri: 'arbio:DelightScore',
      label: 'Delight Score',
      comment:
        'A Peak-End weighted 0–10 experience score calculated for a Stay across Journey Stages and rolled up per Property.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: [],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Entity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-012', 'CQ-014'],
    },
    {
      uri: 'arbio:RecoveryGesture',
      label: 'Recovery Gesture',
      comment:
        'A governed service recovery gesture (e.g., late checkout or breakfast voucher) whose cost exceeding €25 requires explicit Operations human approval.',
      module: GUEST_DELIGHT_MODULE_NAME,
      subClassOf: ['arbio:OperationalAction'],
      disjointWith: ['arbio:Role'],
      equivalentStandards: ['prov:Activity'],
      lifecycleStatus: 'active',
      introducedInVersion: version,
      sourceDocumentId,
      competencyQuestionIds: ['CQ-013'],
    },
  ];

  let addedClassesCount = 0;
  for (const cls of classAdditions) {
    if (!draft.tboxClasses.some((c) => c.uri === cls.uri)) {
      draft.tboxClasses.push(cls);
      addedClassesCount += 1;
    }
  }

  const objPropAdditions: OwlObjectPropertyDefinition[] = [
    {
      uri: 'arbio:forJourneyStage',
      label: 'for journey stage',
      comment: 'Binds a DelightMoment to the single JourneyStage in which it occurs.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightMoment',
      range: 'arbio:JourneyStage',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:forStay',
      label: 'for stay',
      comment: 'Binds a DelightMoment to the single Reservation (Stay) it serves.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightMoment',
      range: 'arbio:Reservation',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:targetsExpectation',
      label: 'targets expectation',
      comment: 'Links a DelightMoment to the Kano Expectation it fulfills.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightMoment',
      range: 'arbio:Expectation',
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:observedForGuest',
      label: 'observed for guest',
      comment: 'Associates a GuestSignal with the verified Guest role.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:GuestSignal',
      range: 'arbio:Guest',
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:emittedAtTouchpoint',
      label: 'emitted at touchpoint',
      comment: 'Associates a GuestSignal with the Touchpoint where it was observed.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:GuestSignal',
      range: 'arbio:Touchpoint',
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:touchpointInStage',
      label: 'touchpoint in stage',
      comment: 'Associates a Touchpoint with its governing JourneyStage.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:Touchpoint',
      range: 'arbio:JourneyStage',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:recoversIncident',
      label: 'recovers incident',
      comment: 'Links a ServiceRecovery workflow to the canonical Incident it resolves.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:ServiceRecovery',
      range: 'arbio:Incident',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:followedByGesture',
      label: 'followed by gesture',
      comment: 'Links a verified ServiceRecovery to its approved RecoveryGesture.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:ServiceRecovery',
      range: 'arbio:RecoveryGesture',
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:gestureForStay',
      label: 'gesture for stay',
      comment: 'Links a RecoveryGesture to the Reservation (Stay) receiving it.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:RecoveryGesture',
      range: 'arbio:Reservation',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:atProperty',
      label: 'at property',
      comment: 'Links a DelightScore record to the canonical Property being scored.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightScore',
      range: 'arbio:Property',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:scoredForStage',
      label: 'scored for stage',
      comment: 'Links a DelightScore record to its JourneyStage.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightScore',
      range: 'arbio:JourneyStage',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:scoredForStay',
      label: 'scored for stay',
      comment: 'Links a DelightScore record to its Reservation (Stay).',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightScore',
      range: 'arbio:Reservation',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:scoredForGuest',
      label: 'scored for guest',
      comment: 'Links a DelightScore record to the canonical Guest role.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightScore',
      range: 'arbio:Guest',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
  ];

  let addedObjPropsCount = 0;
  for (const op of objPropAdditions) {
    if (!draft.tboxObjectProperties.some((p) => p.uri === op.uri)) {
      draft.tboxObjectProperties.push(op);
      addedObjPropsCount += 1;
    }
  }

  const dataPropAdditions: OwlDataPropertyDefinition[] = [
    {
      uri: 'arbio:kanoType',
      label: 'kano type',
      comment: 'Kano model classification for an Expectation: basic, performance, or delighter.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:Expectation',
      datatype: 'xsd:string',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:momentKanoType',
      label: 'moment kano type',
      comment: 'Kano category of a DelightMoment (basic, performance, or delighter).',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightMoment',
      datatype: 'xsd:string',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:basicExpectationFailingAtStage',
      label: 'basic expectation failing at stage',
      comment: 'Boolean flag indicating whether a Basic expectation is currently failing at the DelightMoment stage.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightMoment',
      datatype: 'xsd:boolean',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:openBasicFailure',
      label: 'open basic failure',
      comment: 'Indicates whether a Stay (Reservation) currently has an unresolved Basic expectation failure.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:Reservation',
      datatype: 'xsd:boolean',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:hasOpenIncident',
      label: 'has open incident',
      comment: 'Indicates whether a Stay (Reservation) currently has an open operational Incident.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:Reservation',
      datatype: 'xsd:boolean',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:delightScoreValue',
      label: 'delight score value',
      comment: 'Numeric 0–10 Peak-End Delight Score value.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:DelightScore',
      datatype: 'xsd:decimal',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:peakEndWeight',
      label: 'peak-end weight',
      comment: 'Peak-End weighting factor (0–1) applied to a JourneyStage when computing the stay Delight Score.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:JourneyStage',
      datatype: 'xsd:decimal',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:resolutionMinutes',
      label: 'resolution minutes',
      comment: 'Measured minutes from Incident open to verified physical resolution in a ServiceRecovery.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:ServiceRecovery',
      datatype: 'xsd:integer',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:costEur',
      label: 'cost EUR',
      comment: 'Monetary cost in euros for a RecoveryGesture; values above €25 trigger mandatory humanApproval.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:RecoveryGesture',
      datatype: 'xsd:decimal',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
    {
      uri: 'arbio:humanApproval',
      label: 'human approval',
      comment: 'Explicit Operations Manager approval flag required on RecoveryGesture when costEur > 25.',
      module: GUEST_DELIGHT_MODULE_NAME,
      domain: 'arbio:RecoveryGesture',
      datatype: 'xsd:boolean',
      functional: true,
      introducedInVersion: version,
      sourceDocumentId,
    },
  ];

  let addedDataPropsCount = 0;
  for (const dp of dataPropAdditions) {
    if (!draft.tboxDataProperties.some((p) => p.uri === dp.uri)) {
      draft.tboxDataProperties.push(dp);
      addedDataPropsCount += 1;
    }
  }

  // 3 Mandatory SHACL Shapes for Guest Experience & Delight
  const shaclAdditions: ShaclNodeShapeDefinition[] = [
    {
      uri: 'arbio:DelightMomentShape',
      label: 'DelightMoment Stage & Stay Cardinality Shape',
      targetClass: 'arbio:DelightMoment',
      module: GUEST_DELIGHT_MODULE_NAME,
      properties: [
        {
          path: 'arbio:forJourneyStage',
          minCount: 1,
          maxCount: 1,
          targetClass: 'arbio:JourneyStage',
          message: 'Every DelightMoment must reference exactly one JourneyStage.',
        },
        {
          path: 'arbio:forStay',
          minCount: 1,
          maxCount: 1,
          targetClass: 'arbio:Reservation',
          message: 'Every DelightMoment must reference exactly one Stay (Reservation).',
        },
      ],
    },
    {
      uri: 'arbio:DelighterBasicGateShape',
      label: 'Delighter Basic-Expectation Gate Shape',
      targetClass: 'arbio:DelightMoment',
      module: GUEST_DELIGHT_MODULE_NAME,
      properties: [
        {
          path: 'arbio:basicExpectationFailingAtStage',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:boolean',
          message: 'Every DelightMoment must explicitly assert basicExpectationFailingAtStage.',
        },
      ],
      conditionalRules: [
        {
          ruleId: 'SHACL-DELIGHTER-NO-OPEN-BASIC-FAILURE',
          description:
            'A Delighter cannot be triggered while a Basic expectation at that JourneyStage is failing.',
          sparqlConstraint: `SELECT $this WHERE {
  $this arbio:momentKanoType "delighter" ;
        arbio:basicExpectationFailingAtStage true .
}`,
          message:
            'SHACL violation: A Delighter cannot be triggered while a Basic expectation at that stage is failing.',
        },
      ],
    },
    {
      uri: 'arbio:RecoveryGestureApprovalShape',
      label: 'RecoveryGesture > €25 Human Approval Shape',
      targetClass: 'arbio:RecoveryGesture',
      module: GUEST_DELIGHT_MODULE_NAME,
      properties: [
        {
          path: 'arbio:costEur',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:decimal',
          minInclusive: 0,
          message: 'Every RecoveryGesture must record a non-negative costEur decimal.',
        },
        {
          path: 'arbio:humanApproval',
          minCount: 1,
          maxCount: 1,
          datatype: 'xsd:boolean',
          message: 'Every RecoveryGesture must explicitly record humanApproval boolean.',
        },
      ],
      conditionalRules: [
        {
          ruleId: 'SHACL-RECOVERY-GESTURE-GT-25-APPROVAL',
          description: 'Any RecoveryGesture with costEur > 25 requires humanApproval = true.',
          sparqlConstraint: `SELECT $this WHERE {
  $this arbio:costEur ?cost ;
        arbio:humanApproval ?approved .
  FILTER (?cost > 25 && ?approved != true)
}`,
          message:
            'SHACL violation: A RecoveryGesture with cost > €25 requires humanApproval = true.',
        },
      ],
    },
  ];

  for (const shape of shaclAdditions) {
    if (!draft.shaclShapes.some((s) => s.uri === shape.uri)) {
      draft.shaclShapes.push(shape);
    }
  }

  // Validation ABox individuals representing Lena's Berlin stay + Marco's active Basic-failure stay
  const aboxAdditions: OwlIndividualDefinition[] = [
    {
      uri: 'arbio-data:stage-problem-recovery',
      label: 'Journey Stage — Problem & Recovery (Peak Weight 0.28)',
      types: ['arbio:JourneyStage'],
      properties: {
        'arbio:peakEndWeight': 0.28,
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:stage-checkout',
      label: 'Journey Stage — Checkout (End Weight 0.24)',
      types: ['arbio:JourneyStage'],
      properties: {
        'arbio:peakEndWeight': 0.24,
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:tp-guest-messaging',
      label: 'Touchpoint — Arbio Guest Messaging & Photo Triage',
      types: ['arbio:Touchpoint'],
      properties: {
        'arbio:touchpointInStage': 'arbio-data:stage-problem-recovery',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:exp-heating-basic',
      label: 'Expectation — Reliable Heating & Hot Water (Basic)',
      types: ['arbio:Expectation'],
      properties: {
        'arbio:kanoType': 'basic',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:exp-recovery-delighter',
      label: 'Expectation — Late Checkout & Family Breakfast Voucher (Delighter)',
      types: ['arbio:Expectation'],
      properties: {
        'arbio:kanoType': 'delighter',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:role-guest-lena',
      label: 'Guest Role — Lena (Berlin Family of 4)',
      types: ['arbio:Guest', 'arbio:Role'],
      properties: {
        'arbio:roleOfAgent': 'arbio-data:agent-clara',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:role-guest-marco',
      label: 'Guest Role — Marco (Berlin Mitte Loft)',
      types: ['arbio:Guest', 'arbio:Role'],
      properties: {
        'arbio:roleOfAgent': 'arbio-data:agent-clara',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:res-lena-berlin',
      label: 'Stay — Lena (3 Nights · Berlin Apartment 204)',
      types: ['arbio:Reservation'],
      properties: {
        'arbio:reservationStatus': 'checked_out',
        'arbio:bookedForApartment': 'arbio-data:apt-a204',
        'arbio:bookedByGuest': 'arbio-data:role-guest-lena',
        'arbio:hasPayment': 'arbio-data:pay-94821',
        'arbio:openBasicFailure': false,
        'arbio:hasOpenIncident': false,
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:res-marco-berlin',
      label: 'Stay — Marco (4 Nights · Open Wi-Fi Basic Failure)',
      types: ['arbio:Reservation'],
      properties: {
        'arbio:reservationStatus': 'checked_in',
        'arbio:bookedForApartment': 'arbio-data:apt-a204',
        'arbio:bookedByGuest': 'arbio-data:role-guest-marco',
        'arbio:hasPayment': 'arbio-data:pay-94821',
        'arbio:openBasicFailure': true,
        'arbio:hasOpenIncident': true,
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:signal-lena-boiler-photo',
      label: 'Guest Signal — Lena Boiler F.22 Photo Triage',
      types: ['arbio:GuestSignal'],
      properties: {
        'arbio:observedForGuest': 'arbio-data:role-guest-lena',
        'arbio:emittedAtTouchpoint': 'arbio-data:tp-guest-messaging',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:gesture-lena-latecheckout-breakfast',
      label: 'Recovery Gesture — Late Checkout 14:00 + Breakfast Voucher (€38)',
      types: ['arbio:RecoveryGesture', 'arbio:OperationalAction'],
      properties: {
        'arbio:costEur': 38,
        'arbio:humanApproval': true,
        'arbio:gestureForStay': 'arbio-data:res-lena-berlin',
        'arbio:governedByPolicy': 'arbio-data:policy-autonomous-cap',
        'arbio:executedByAgent': 'arbio-data:agent-arbio-ai',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:recovery-lena-boiler-42m',
      label: 'Service Recovery — Lena Boiler F.22 Fixed in 42 min',
      types: ['arbio:ServiceRecovery', 'arbio:Resolution'],
      properties: {
        'arbio:recoversIncident': 'arbio-data:inc-heating-101',
        'arbio:resolvesIncident': 'arbio-data:inc-heating-101',
        'arbio:producesOutcome': 'arbio-data:outcome-fcr-101',
        'arbio:resolutionMinutes': 42,
        'arbio:followedByGesture': 'arbio-data:gesture-lena-latecheckout-breakfast',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:moment-lena-recovery-delight',
      label: 'Delight Moment — Lena Post-Recovery Late Checkout & Breakfast',
      types: ['arbio:DelightMoment'],
      properties: {
        'arbio:forJourneyStage': 'arbio-data:stage-problem-recovery',
        'arbio:forStay': 'arbio-data:res-lena-berlin',
        'arbio:targetsExpectation': 'arbio-data:exp-recovery-delighter',
        'arbio:momentKanoType': 'delighter',
        'arbio:basicExpectationFailingAtStage': false,
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:score-lena-checkout',
      label: 'Delight Score — Lena Checkout Peak-End Score (9.1 / 10)',
      types: ['arbio:DelightScore'],
      properties: {
        'arbio:delightScoreValue': 9.1,
        'arbio:atProperty': 'arbio-data:prop-berlin-kreuzberg',
        'arbio:scoredForStage': 'arbio-data:stage-checkout',
        'arbio:scoredForStay': 'arbio-data:res-lena-berlin',
        'arbio:scoredForGuest': 'arbio-data:role-guest-lena',
      },
      sourceDocumentId,
    },
    {
      uri: 'arbio-data:score-marco-recovery',
      label: 'Delight Score — Marco Open Wi-Fi Fault (5.0 / 10)',
      types: ['arbio:DelightScore'],
      properties: {
        'arbio:delightScoreValue': 5.0,
        'arbio:atProperty': 'arbio-data:prop-berlin-kreuzberg',
        'arbio:scoredForStage': 'arbio-data:stage-problem-recovery',
        'arbio:scoredForStay': 'arbio-data:res-marco-berlin',
        'arbio:scoredForGuest': 'arbio-data:role-guest-marco',
      },
      sourceDocumentId,
    },
  ];

  for (const ind of aboxAdditions) {
    if (!draft.aboxIndividuals.some((x) => x.uri === ind.uri)) {
      draft.aboxIndividuals.push(ind);
    }
  }

  // 4 Required SPARQL Competency Questions
  const cqAdditions: CompetencyQuestion[] = [
    {
      id: 'CQ-011',
      question: 'Which stays have an open Basic failure right now?',
      module: GUEST_DELIGHT_MODULE_NAME,
      expectedClasses: ['arbio:Reservation'],
      expectedProperties: ['arbio:openBasicFailure'],
      minExpectedResults: 1,
      introducedInVersion: version,
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?stay ?guest ?status WHERE {
  ?stay a arbio:Reservation ;
        arbio:bookedByGuest ?guest ;
        arbio:reservationStatus ?status ;
        arbio:openBasicFailure true .
}`,
    },
    {
      id: 'CQ-012',
      question: 'What is the average Delight Score per property and per stage?',
      module: GUEST_DELIGHT_MODULE_NAME,
      expectedClasses: ['arbio:DelightScore', 'arbio:Property', 'arbio:JourneyStage'],
      expectedProperties: ['arbio:atProperty', 'arbio:scoredForStage', 'arbio:delightScoreValue'],
      minExpectedResults: 1,
      introducedInVersion: version,
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?property ?stage (AVG(?val) AS ?avgDelightScore) WHERE {
  ?score a arbio:DelightScore ;
         arbio:atProperty ?property ;
         arbio:scoredForStage ?stage ;
         arbio:delightScoreValue ?val .
}
GROUP BY ?property ?stage`,
    },
    {
      id: 'CQ-013',
      question: 'Which incidents were resolved < 60 min and followed by a recovery gesture?',
      module: GUEST_DELIGHT_MODULE_NAME,
      expectedClasses: ['arbio:ServiceRecovery', 'arbio:Incident', 'arbio:RecoveryGesture'],
      expectedProperties: ['arbio:recoversIncident', 'arbio:resolutionMinutes', 'arbio:followedByGesture'],
      minExpectedResults: 1,
      introducedInVersion: version,
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?incident ?recovery ?minutes ?gesture WHERE {
  ?recovery a arbio:ServiceRecovery ;
            arbio:recoversIncident ?incident ;
            arbio:resolutionMinutes ?minutes ;
            arbio:followedByGesture ?gesture .
  FILTER (?minutes < 60)
}`,
    },
    {
      id: 'CQ-014',
      question: 'Which guests qualify for a review request (score >= 8, no open incident)?',
      module: GUEST_DELIGHT_MODULE_NAME,
      expectedClasses: ['arbio:DelightScore', 'arbio:Guest', 'arbio:Reservation'],
      expectedProperties: ['arbio:scoredForGuest', 'arbio:scoredForStay', 'arbio:delightScoreValue'],
      minExpectedResults: 1,
      introducedInVersion: version,
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?guest ?stay ?scoreVal WHERE {
  ?score a arbio:DelightScore ;
         arbio:scoredForGuest ?guest ;
         arbio:scoredForStay ?stay ;
         arbio:delightScoreValue ?scoreVal .
  ?stay arbio:hasOpenIncident false .
  FILTER (?scoreVal >= 8.0)
}`,
    },
  ];

  for (const cq of cqAdditions) {
    if (!draft.competencyQuestions.some((c) => c.id === cq.id)) {
      draft.competencyQuestions.push(cq);
    }
  }

  const ruleAdditions: OntologyBusinessRule[] = [
    {
      id: 'RULE-DELIGHT-001',
      label: 'Pause Delighters on Open Basic Failure',
      module: GUEST_DELIGHT_MODULE_NAME,
      condition: 'DelightMoment has momentKanoType = delighter AND basicExpectationFailingAtStage = true',
      action: 'Block delighter execution via SHACL DelighterBasicGateShape until Basic expectation is verified restored.',
      appliesToClassUri: 'arbio:DelightMoment',
      sourceDocumentId,
      introducedInVersion: version,
    },
    {
      id: 'RULE-DELIGHT-002',
      label: 'Recovery Gesture Human Approval (> €25)',
      module: GUEST_DELIGHT_MODULE_NAME,
      condition: 'RecoveryGesture has costEur > 25',
      action: 'Require explicit Operations Manager humanApproval = true via SHACL RecoveryGestureApprovalShape.',
      appliesToClassUri: 'arbio:RecoveryGesture',
      sourceDocumentId,
      introducedInVersion: version,
    },
  ];

  let addedRulesCount = 0;
  for (const r of ruleAdditions) {
    if (!draft.businessRules.some((x) => x.id === r.id)) {
      draft.businessRules.push(r);
      addedRulesCount += 1;
    }
  }

  return {
    addedClassesCount,
    addedObjPropsCount,
    addedDataPropsCount,
    addedRulesCount,
  };
}
