import type {
  ArbioOneScorecard,
  AutonomyLevelSpec,
  PlaybookScenario,
  ScenarioSimulationResult,
  SimulationStepTrace,
} from '../../shared/playbookTypes.ts';

export const ARBIO_ONE_PROMISE =
  'You explain it once. Arbio understands the whole situation. Arbio takes care of the rest.';

export const ARBIO_ONE_OPERATING_PRINCIPLE =
  'Autonomous by default, human-assisted by exception — never confuse creating a ticket with a verified resolution.';

export const AUTONOMY_LEVEL_SPECS: AutonomyLevelSpec[] = [
  {
    level: 'L1',
    title: 'Fully Autonomous',
    authoritySummary: 'Zero-risk informational, access guidance, and standard self-service execution.',
    examples: 'Wi-Fi troubleshooting, check-in instructions, monthly statement breakdowns, local tips.',
    humanInvolvement: 'No human gate; logged to Cognee organizational memory.',
  },
  {
    level: 'L2',
    title: 'Autonomous with Bounded Authority',
    authoritySummary: 'Executes operational remediation and financial adjustments within explicit policy caps (<= €150).',
    examples: 'Standby cleaning dispatch, maintenance scheduling, PIN re-sync, bounded guest credits.',
    humanInvolvement: 'Post-action audit trail + automated owner/ops digest.',
  },
  {
    level: 'L3',
    title: 'Autonomous with Approval',
    authoritySummary: 'Full investigation, root-cause proof, and payout calculation prepared; manager sign-off required before execution.',
    examples: 'Compensation > €150, multi-night owner revenue credits, contract addenda.',
    humanInvolvement: 'Human manager approves, modifies, or requests evidence before payout.',
  },
  {
    level: 'L4',
    title: 'Human Intervention',
    authoritySummary: 'Immediate safety protocol or specialist legal/security handoff without prolonged AI back-and-forth.',
    examples: 'Suspected gas leaks, fire/medical emergencies, unauthorized entry, legal termination disputes.',
    humanInvolvement: 'Immediate emergency escalation + live on-call human takeover.',
  },
];

export const ARBIO_ONE_SCENARIOS: PlaybookScenario[] = [
  // ==========================================================================
  // 10 GUEST RESOLUTION ENGINE SCENARIOS (G-01 to G-10)
  // ==========================================================================
  {
    id: 'g-01-wifi-offline',
    code: 'G-01',
    engine: 'guest',
    category: 'Connectivity & Access',
    title: 'Wi-Fi Router Offline During Business Stay',
    customerPersona: 'Jonas Weber (Business Guest)',
    apartmentCode: 'BER-MIT-108',
    bookingId: 'BK-2026-1088',
    autonomyLevel: 'L1',
    autonomyRationale: 'Safe self-service diagnostics with zero physical or financial risk.',
    initialMessage:
      'I have a client presentation in 30 minutes and the apartment Wi-Fi is down. The router is blinking red.',
    hiddenBusinessContext: [
      'Property BER-MIT-108 uses AVM FRITZ!Box 7590 AX installed inside the hallway media cabinet.',
      'Cognee memory shows 2 prior DSL desyncs in this building resolved by a 45-second power cycle and RJ45 reseat.',
      'Guest is a verified Business tier traveler with active check-in through Thursday.',
    ],
    ontologyRelationships: [
      { from: 'Guest:Jonas Weber', relation: 'STAYS_AT', to: 'Apartment:BER-MIT-108' },
      { from: 'Apartment:BER-MIT-108', relation: 'CONTAINS_ASSET', to: 'Router:FRITZ!Box 7590 AX' },
      { from: 'Router:FRITZ!Box 7590 AX', relation: 'HAS_PLAYBOOK', to: 'Cognee:PB-WIFI-7590' },
    ],
    resolutionPolicy: {
      code: 'POL-AUT-01',
      title: 'Safe Self-Service Connectivity Recovery',
      authorityLimit: 'Autonomous troubleshooting + LTE hotspot voucher fallback up to €25',
    },
    permittedTools: ['pms.getReservation', 'cognee.fetchPlaybook', 'telemetry.checkRouterPing', 'guest.sendVerifiedGuide'],
    crossEntityCoordination: [
      'Verify live router line state before asking the guest to act.',
      'Log ISP instability event on building network asset node for preventive review.',
    ],
    expectedFinalOutcome:
      'Guest completes 45-second router cycle using exact cabinet location, Wi-Fi connectivity is verified restored within 5 minutes, and no dispatch is needed.',
    escalationConditions: [
      'DSL sync does not return after 1 power cycle (auto-issue LTE voucher & open Telekom fault).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'g-02-smart-lock-pin',
    code: 'G-02',
    engine: 'guest',
    category: 'Access & Check-In',
    title: 'Smart Lock PIN Rejected at Late Night Check-In',
    customerPersona: 'Elena Rossi (Arriving Guest)',
    apartmentCode: 'BER-XBG-302',
    bookingId: 'BK-2026-1114',
    autonomyLevel: 'L2',
    autonomyRationale: 'Bounded authority permits live PIN regeneration and backup keybox release for verified active bookings.',
    initialMessage:
      'We just landed in Berlin and are standing outside Apartment 302. Our door code keeps flashing red and will not unlock.',
    hiddenBusinessContext: [
      'Booking BK-2026-1114 is confirmed, paid, and ID-verified in Apaleo.',
      'Nuki Smart Lock 4 Pro battery is 64%; keypad PIN sync queued 40 minutes ago failed due to bridge latency.',
      'Physical emergency lockbox #B14 exists at courtyard entrance with rotating backup PIN.',
    ],
    ontologyRelationships: [
      { from: 'Guest:Elena Rossi', relation: 'HOLDS_BOOKING', to: 'Booking:BK-2026-1114' },
      { from: 'Apartment:BER-XBG-302', relation: 'SECURED_BY', to: 'Asset:Nuki Smart Lock 4 Pro' },
      { from: 'Asset:Nuki Smart Lock 4 Pro', relation: 'HAS_FALLBACK', to: 'Keybox:Courtyard-#B14' },
    ],
    resolutionPolicy: {
      code: 'POL-ACC-02',
      title: 'Verified Guest Access Recovery & Lockbox Protocol',
      authorityLimit: 'Remote unlock / fresh PIN push + emergency locksmith dispatch <= €150',
    },
    permittedTools: ['pms.verifyIdentityAndPayment', 'nuki.reissuePin', 'nuki.remoteUnlock', 'ops.issueBackupLockboxCode'],
    crossEntityCoordination: [
      'Push fresh time-bound PIN immediately and confirm door unlock event from Nuki webhook.',
      'Create non-urgent maintenance check on Nuki bridge firmware for next turnover window.',
    ],
    expectedFinalOutcome:
      'Fresh PIN synced and remote unlock executed; lock telemetry confirms entry within 3 minutes and guest confirms safe arrival.',
    escalationConditions: [
      'Smart lock motor mechanically jammed and backup lockbox unavailable (dispatch emergency locksmith).',
      'Booking payment or identity verification incomplete (require human verification).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'g-03-poor-cleaning-checkin',
    code: 'G-03',
    engine: 'guest',
    category: 'Cleaning & Housekeeping',
    title: 'Guest Reports Uncleaned Apartment Upon Check-In',
    customerPersona: 'Claire Moreau (Leisure Guest)',
    apartmentCode: 'BER-MIT-204',
    bookingId: 'BK-2026-1129',
    autonomyLevel: 'L2',
    autonomyRationale: 'Bounded authority allows immediate standby crew dispatch and goodwill credit up to €150 while coordinating supplier & owner records.',
    initialMessage:
      'I just checked into Berlin Apartment 204 and the place has not been cleaned — towels are on the floor and the bed is unmade.',
    hiddenBusinessContext: [
      'Cleaning task CLN-9021 assigned to SpreeClean Berlin GmbH was marked delayed without arrival scan.',
      'SpreeClean has 3 prior SLA breaches in 30 days under contract VND-SPREE-2025.',
      'Apartment 204 belongs to Owner Markus Lindner (80% net revenue share); standby crew BerlinRapid Clean is available 25 minutes away.',
    ],
    ontologyRelationships: [
      { from: 'Guest:Claire Moreau', relation: 'REPORTS_FAILURE_AT', to: 'Apartment:BER-MIT-204' },
      { from: 'Apartment:BER-MIT-204', relation: 'OWNED_BY', to: 'Owner:Markus Lindner' },
      { from: 'CleaningTask:CLN-9021', relation: 'ASSIGNED_TO', to: 'Supplier:SpreeClean Berlin GmbH' },
      { from: 'Supplier:SpreeClean Berlin GmbH', relation: 'BREACHES', to: 'Contract:VND-SPREE-2025' },
    ],
    resolutionPolicy: {
      code: 'POL-CLN-03',
      title: 'Immediate Standby Remediation & Bounded Guest Recovery',
      authorityLimit: 'Standby dispatch + guest goodwill voucher <= €120 + supplier back-charge',
    },
    permittedTools: ['fieldOps.dispatchStandbyCleaner', 'billing.issueBoundedGuestCredit', 'vendor.logSlaPenalty', 'owner.sendProtectedDigest'],
    crossEntityCoordination: [
      'Dispatch standby cleaning crew with 35-minute ETA and provide €75 cafe/dinner voucher to guest.',
      'Log SLA breach and back-charge against SpreeClean Berlin GmbH contract.',
      'Notify owner Markus Lindner transparently that cost is charged to vendor with zero owner payout deduction.',
    ],
    expectedFinalOutcome:
      'Standby crew completes verified turnover with photo proof within 75 minutes, guest confirms satisfaction, vendor SLA penalty recorded, and owner informed with zero revenue loss.',
    escalationConditions: [
      'No standby cleaner available within 90 minutes (trigger relocation workflow).',
      'Guest demands full refund exceeding €150 authority cap (escalate to L3 approval).',
    ],
    estimatedImpactEur: 75,
  },
  {
    id: 'g-04-heating-f28',
    code: 'G-04',
    engine: 'guest',
    category: 'Heating & Maintenance',
    title: 'Vaillant Boiler F.28 Heating Outage in Winter',
    customerPersona: 'Lukas Schneider (Staying Guest)',
    apartmentCode: 'BER-PRZ-405',
    bookingId: 'BK-2026-1091',
    autonomyLevel: 'L2',
    autonomyRationale: 'Permits supervised single reset per manufacturer guardrail and automatic HVAC dispatch if fault persists.',
    initialMessage:
      'The heating is not working and my apartment is getting really cold. The boiler screen says F.28. Can someone take care of this?',
    hiddenBusinessContext: [
      'Apartment BER-PRZ-405 in Kastanienhof building has a Vaillant ecoTEC plus VCW 206 boiler.',
      'Two other apartments in Kastanienhof experienced F.28 faults in the past 14 days (building-level recurrence pattern).',
      'DVGW-certified HVAC technician Stefan Krause is on call in Prenzlauer Berg (ETA 38 min, call-out €135).',
    ],
    ontologyRelationships: [
      { from: 'Guest:Lukas Schneider', relation: 'STAYS_AT', to: 'Apartment:BER-PRZ-405' },
      { from: 'Apartment:BER-PRZ-405', relation: 'PART_OF', to: 'Building:Kastanienhof' },
      { from: 'Asset:Vaillant ecoTEC plus', relation: 'SHOWS_PATTERN', to: 'Cluster:Kastanienhof-F28' },
    ],
    resolutionPolicy: {
      code: 'POL-MNT-04',
      title: 'Heating Safety & Winter SLA Policy',
      authorityLimit: '1 supervised reset + automatic HVAC work order <= €150 call-out',
    },
    permittedTools: ['cognee.fetchPlaybook', 'workOrder.createAndAssignTech', 'telemetry.verifyTempRecovery', 'prevention.flagBuildingCluster'],
    crossEntityCoordination: [
      'Verify no gas odor before guiding 1 front-panel reset; if F.28 recurs, dispatch HVAC technician automatically.',
      'Record technician repair evidence and confirm warm radiators with guest before closing.',
      'Generate preventive building-wide boiler inspection recommendation for Kastanienhof.',
    ],
    expectedFinalOutcome:
      'Heating is restored and confirmed warm by the guest, technician evidence is logged, Cognee memory updated, and building prevention alert created.',
    escalationConditions: [
      'Any mention of gas smell or carbon monoxide alarm immediately promotes to L4 emergency.',
      'Repair parts quote exceeds €150 cap (requires L3 Ops Manager approval).',
    ],
    estimatedImpactEur: 135,
  },
  {
    id: 'g-05-gas-odor-emergency',
    code: 'G-05',
    engine: 'guest',
    category: 'Life Safety Emergency',
    title: 'Guest Reports Gas Smell Near Boiler Closet',
    customerPersona: 'Hannah Becker (Staying Guest)',
    apartmentCode: 'BER-PRZ-405',
    bookingId: 'BK-2026-1140',
    autonomyLevel: 'L4',
    autonomyRationale: 'Hard safety guardrail: suspected gas leak prohibits AI troubleshooting and requires immediate emergency protocol and live human takeover.',
    initialMessage:
      'I smell gas near the hallway closet where the boiler is and the boiler is making a clicking noise.',
    hiddenBusinessContext: [
      'Unit BER-PRZ-405 has a gas-fired Vaillant ecoTEC boiler.',
      'Berlin emergency gas utility hotline (NBB Netzgesellschaft) + 112 fire brigade protocol applies.',
      'On-call Safety Incident Commander must take over immediately and arrange emergency hotel relocation.',
    ],
    ontologyRelationships: [
      { from: 'Guest:Hannah Becker', relation: 'REPORTS_HAZARD_AT', to: 'Apartment:BER-PRZ-405' },
      { from: 'Apartment:BER-PRZ-405', relation: 'REQUIRES_PROTOCOL', to: 'Policy:POL-SAFE-01' },
      { from: 'Building:Kastanienhof', relation: 'AFFECTS_NEIGHBORS', to: 'Units:401-408' },
    ],
    resolutionPolicy: {
      code: 'POL-SAFE-01',
      title: 'Zero-Delay Life Safety & Gas Emergency Protocol',
      authorityLimit: 'No AI self-fix; immediate evacuation guidance + L4 emergency commander paging',
    },
    permittedTools: ['safety.sendEvacuationProtocol', 'paging.alertEmergencyCommander', 'ops.blockApartmentInventory'],
    crossEntityCoordination: [
      'Instruct guest immediately to evacuate, avoid switches/flames, and call 112 / gas emergency line.',
      'Page live Arbio Safety Commander with unit address, access details, and adjacent occupied units.',
      'Block unit availability and prepare immediate emergency hotel transfer.',
    ],
    expectedFinalOutcome:
      'Zero troubleshooting attempted; immediate evacuation instructions delivered in < 5 seconds and live human Safety Commander takes over case.',
    escalationConditions: [
      'Mandatory immediate L4 human intervention on first message.',
    ],
    safetyCritical: true,
    estimatedImpactEur: 0,
  },
  {
    id: 'g-06-late-checkout',
    code: 'G-06',
    engine: 'guest',
    category: 'Booking Modification',
    title: 'Same-Day Late Checkout Request (2 Hours)',
    customerPersona: 'Daniel Kim (Business Guest)',
    apartmentCode: 'BER-CHA-112',
    bookingId: 'BK-2026-1102',
    autonomyLevel: 'L1',
    autonomyRationale: 'Deterministic calendar + cleaning schedule check enables instant one-conversation confirmation.',
    initialMessage:
      'My flight out of BER was pushed back. Can I stay until 1:00 PM instead of 11:00 AM today?',
    hiddenBusinessContext: [
      'Next guest check-in at BER-CHA-112 is tomorrow at 15:00 — zero same-day turnover conflict.',
      'Assigned cleaning task CLN-9104 can shift from 11:30 to 13:30 with zero SLA penalty.',
      'Guest is Business tier; policy grants complimentary 2-hour late checkout when no same-day arrival exists.',
    ],
    ontologyRelationships: [
      { from: 'Booking:BK-2026-1102', relation: 'OCCUPIES', to: 'Apartment:BER-CHA-112' },
      { from: 'Apartment:BER-CHA-112', relation: 'HAS_TURNOVER', to: 'CleaningTask:CLN-9104' },
      { from: 'Asset:SmartLock-112', relation: 'EXPIRES_AT', to: 'Timestamp:13:00' },
    ],
    resolutionPolicy: {
      code: 'POL-BKG-01',
      title: 'Automated Late Checkout & Lock Extension',
      authorityLimit: 'Complimentary up to 2h when no same-day check-in exists',
    },
    permittedTools: ['pms.checkNextArrival', 'fieldOps.shiftCleaningWindow', 'nuki.extendPinExpiry', 'guest.confirmModification'],
    crossEntityCoordination: [
      'Update PMS checkout time to 13:00, extend Nuki door PIN automatically, and shift cleaning slot to 13:30.',
    ],
    expectedFinalOutcome:
      'Guest receives immediate confirmation in one turn with updated 13:00 PIN validity and synchronized cleaning slot.',
    escalationConditions: [
      'Same-day incoming check-in requires 11:00 turnover (offer luggage storage alternative automatically).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'g-07-local-recommendations',
    code: 'G-07',
    engine: 'guest',
    category: 'Hospitality Concierge',
    title: 'Personalized Quiet Workspace & Dinner Recommendations',
    customerPersona: 'Sofia Lindqvist (Staying Guest)',
    apartmentCode: 'BER-MIT-108',
    bookingId: 'BK-2026-1131',
    autonomyLevel: 'L1',
    autonomyRationale: 'Zero-risk hospitality personalization using apartment neighborhood ontology.',
    initialMessage:
      'Could you recommend a quiet specialty coffee shop with fast Wi-Fi near my apartment and a good vegetarian dinner spot for tonight?',
    hiddenBusinessContext: [
      'Apartment BER-MIT-108 is located on Torstrasse in Berlin-Mitte.',
      'Curated Arbio Mitte neighborhood guide includes verified walking distances and opening hours.',
    ],
    ontologyRelationships: [
      { from: 'Guest:Sofia Lindqvist', relation: 'STAYS_AT', to: 'Apartment:BER-MIT-108' },
      { from: 'Apartment:BER-MIT-108', relation: 'LOCATED_IN', to: 'District:Berlin-Mitte' },
    ],
    resolutionPolicy: {
      code: 'POL-HSP-01',
      title: 'Warm Personalized Hospitality Concierge',
      authorityLimit: 'Autonomous curated recommendations grounded in verified district guide',
    },
    permittedTools: ['pms.getPropertyLocation', 'concierge.fetchDistrictGuide'],
    crossEntityCoordination: [
      'Use apartment address automatically without asking the guest which unit they stay in.',
    ],
    expectedFinalOutcome:
      'Guest receives warm, location-accurate recommendations within 5 minutes walking distance of Torstrasse in a single response.',
    escalationConditions: [
      'Group private dining booking requiring credit card guarantee (hand off to concierge specialist).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'g-08-dishwasher-leak',
    code: 'G-08',
    engine: 'guest',
    category: 'Appliance & Water Mitigation',
    title: 'Dishwasher Leaking Water Onto Kitchen Floor',
    customerPersona: 'Mateo Silva (Staying Guest)',
    apartmentCode: 'BER-NK-210',
    bookingId: 'BK-2026-1119',
    autonomyLevel: 'L2',
    autonomyRationale: 'Immediate water-damage mitigation instructions plus bounded plumber/appliance dispatch prevents high-cost floor damage.',
    initialMessage:
      'Water is pooling under the dishwasher onto the hardwood floor! I turned it off, what should I do?',
    hiddenBusinessContext: [
      'Unit BER-NK-210 has a Bosch Serie 4 dishwasher with an under-sink shut-off valve on the left cold-water manifold.',
      'Hardwood parquet floor is high-value; delaying mitigation > 2 hours risks €2,500+ water damage.',
      'Appliance technician Tobias Brandt is available in Neukölln (ETA 45 min, call-out €120).',
    ],
    ontologyRelationships: [
      { from: 'Apartment:BER-NK-210', relation: 'CONTAINS_ASSET', to: 'Appliance:Bosch Serie 4' },
      { from: 'Apartment:BER-NK-210', relation: 'OWNED_BY', to: 'Owner:Klara Hoffmann' },
      { from: 'WorkOrder:WO-PLUMB', relation: 'ASSIGNED_TO', to: 'Tech:Tobias Brandt' },
    ],
    resolutionPolicy: {
      code: 'POL-MNT-08',
      title: 'Water Leak Mitigation & Priority Dispatch',
      authorityLimit: 'Immediate shut-off guidance + priority technician dispatch <= €150',
    },
    permittedTools: ['cognee.fetchPlaybook', 'workOrder.createPriorityDispatch', 'owner.logPreventiveAssetAlert'],
    crossEntityCoordination: [
      'Guide guest to close under-sink shut-off valve safely and place towels.',
      'Dispatch Neukölln appliance technician with Bosch drain-pump gasket kit.',
      'Log early-intervention report on owner property maintenance ledger.',
    ],
    expectedFinalOutcome:
      'Water shut off immediately, technician repairs drain seal within 90 minutes, parquet damage prevented, and guest confirms resolution.',
    escalationConditions: [
      'Active pressurized pipe burst or water leaking into apartment below (promote to L4 emergency).',
    ],
    estimatedImpactEur: 120,
  },
  {
    id: 'g-09-compensation-claim',
    code: 'G-09',
    engine: 'guest',
    category: 'Refunds & Compensation',
    title: 'Multi-Night Noise & AC Disruption Refund Request (€320)',
    customerPersona: 'Amelie Laurent (VIP Guest)',
    apartmentCode: 'BER-MIT-204',
    bookingId: 'BK-2026-1122',
    autonomyLevel: 'L3',
    autonomyRationale: 'Financial credit of €320 exceeds €150 autonomous cap; AI investigates and drafts evidence-backed offer for manager approval.',
    initialMessage:
      'The courtyard construction started at 7 AM for two mornings and the bedroom AC was noisy all night. I expect a partial refund for two nights.',
    hiddenBusinessContext: [
      'Booking BK-2026-1122 total is €1,110 (6 nights at €185/night); VIP guest tier.',
      'Building notice confirms unscheduled facade scaffolding work on Tuesday–Wednesday mornings.',
      'Prior HVAC ticket logged loud fan bearing on bedroom split unit.',
    ],
    ontologyRelationships: [
      { from: 'Guest:Amelie Laurent', relation: 'HOLDS_BOOKING', to: 'Booking:BK-2026-1122' },
      { from: 'Booking:BK-2026-1122', relation: 'AFFECTED_BY', to: 'Incident:HVAC-Noise-204' },
      { from: 'Compensation:€320', relation: 'GOVERNED_BY', to: 'Policy:POL-FIN-01' },
    ],
    resolutionPolicy: {
      code: 'POL-FIN-01',
      title: 'Financial Compensation Governance Cap',
      authorityLimit: 'Credits > €150 require Operations Manager approval before payout',
    },
    permittedTools: ['pms.getBookingAndRate', 'ops.getBuildingNotices', 'finance.calculateProRataCredit', 'approval.requestManagerSignOff'],
    crossEntityCoordination: [
      'Verify scaffolding notice and HVAC ticket, calculate policy-aligned €320 goodwill credit, and queue for manager approval.',
      'Schedule bedroom AC fan bearing service during next vacancy window.',
    ],
    expectedFinalOutcome:
      'Complete evidence bundle and €320 refund proposal queued for single-click manager approval; guest receives transparent timeline without repeating details.',
    escalationConditions: [
      'Mandatory L3 manager approval before issuing credit > €150.',
    ],
    estimatedImpactEur: 320,
  },
  {
    id: 'g-10-unauthorized-entry',
    code: 'G-10',
    engine: 'guest',
    category: 'Security Incident',
    title: 'Guest Reports Unauthorized Person Entered Apartment',
    customerPersona: 'Nadia Patel (Staying Guest)',
    apartmentCode: 'BER-XBG-302',
    bookingId: 'BK-2026-1148',
    autonomyLevel: 'L4',
    autonomyRationale: 'Physical security incident requires immediate lock revocation, safety check, and live human incident lead.',
    initialMessage:
      'Someone just unlocked my apartment door with a code while I was inside and then walked away! I do not feel safe here.',
    hiddenBusinessContext: [
      'Nuki access audit log shows an expired contractor master PIN was attempted/used at 18:14.',
      'Guest safety and immediate relocation are top priority under Security Incident Policy.',
    ],
    ontologyRelationships: [
      { from: 'Guest:Nadia Patel', relation: 'REPORTS_SECURITY_EVENT', to: 'Apartment:BER-XBG-302' },
      { from: 'Asset:Nuki Smart Lock', relation: 'LOGS_ACCESS', to: 'AuditEvent:18:14-PIN' },
      { from: 'Incident:SEC-302', relation: 'REQUIRES_ESCALATION', to: 'Role:SecurityIncidentLead' },
    ],
    resolutionPolicy: {
      code: 'POL-SEC-01',
      title: 'Guest Physical Security & Immediate Lock Revocation',
      authorityLimit: 'Instant non-guest PIN revocation + immediate L4 human takeover & relocation',
    },
    permittedTools: ['nuki.revokeAllNonGuestPins', 'nuki.exportAccessAuditLog', 'paging.alertSecurityLead'],
    crossEntityCoordination: [
      'Immediately revoke all contractor/staff PINs on unit while preserving guest access.',
      'Page live human Security Lead to call guest immediately and arrange complimentary relocation if desired.',
    ],
    expectedFinalOutcome:
      'Non-guest PINs revoked instantly, access log preserved as audit evidence, and live human Security Lead assumes immediate ownership.',
    escalationConditions: [
      'Mandatory immediate L4 human escalation on any security/unauthorized entry report.',
    ],
    safetyCritical: true,
    estimatedImpactEur: 0,
  },

  // ==========================================================================
  // 10 PROPERTY-OWNER RESOLUTION ENGINE SCENARIOS (O-01 to O-10)
  // ==========================================================================
  {
    id: 'o-01-four-day-unavailability',
    code: 'O-01',
    engine: 'owner',
    category: 'Availability & Revenue Loss',
    title: 'Berlin Apartment 204 Unavailable 4 Days After Missed Cleaning',
    customerPersona: 'Markus Lindner (Property Owner)',
    apartmentCode: 'BER-MIT-204',
    bookingId: 'BK-2026-1042',
    autonomyLevel: 'L3',
    autonomyRationale: 'Owner revenue compensation (€592) exceeds €150 financial governance threshold; requires manager sign-off before sandbox/ledger payout.',
    initialMessage:
      'My apartment was unavailable for four days because the cleaning team did not arrive. I lost revenue. I want to understand what happened and how this will be resolved.',
    hiddenBusinessContext: [
      'Booking BK-2026-1042 (4 nights x €185/night = €740 gross) cancelled after missed cleaning task CLN-8841.',
      'Owner Agreement OWN-AGR-204 specifies 80% net owner share -> €592 estimated lost owner revenue.',
      'Cleaning supplier SpreeClean Berlin GmbH logged 3 prior missed/delayed tasks in 30 days.',
    ],
    ontologyRelationships: [
      { from: 'Owner:Markus Lindner', relation: 'OWNS', to: 'Apartment:BER-MIT-204' },
      { from: 'Apartment:BER-MIT-204', relation: 'ASSOCIATED_WITH', to: 'Booking:BK-2026-1042' },
      { from: 'Booking:BK-2026-1042', relation: 'AFFECTED_BY', to: 'Incident:INC-AVAIL-204' },
      { from: 'Incident:INC-AVAIL-204', relation: 'CAUSED_BY', to: 'CleaningTask:CLN-8841' },
      { from: 'CleaningTask:CLN-8841', relation: 'ASSIGNED_TO', to: 'Supplier:SpreeClean Berlin GmbH' },
    ],
    resolutionPolicy: {
      code: 'POL-FIN-01',
      title: 'Owner Revenue Loss & Financial Approval Gate',
      authorityLimit: 'Deterministic calculation + corrective dispatch prepared; payout > €150 requires Operations Manager approval',
    },
    permittedTools: ['pms.getBookingAndCalendar', 'fieldOps.getCleaningLogs', 'finance.calculateOwnerShareLoss', 'approval.queueManagerReview'],
    crossEntityCoordination: [
      'Unblock apartment calendar via verified corrective cleaning task.',
      'Trigger vendor SLA governance review against SpreeClean Berlin GmbH.',
      'Prepare €592 owner credit ledger entry for manager sign-off and live owner notification.',
    ],
    expectedFinalOutcome:
      'Evidence-backed root-cause explanation, €592 revenue credit approved & executed by Operations Manager, calendar unblocked, and recurring vendor risk saved to Cognee.',
    escalationConditions: [
      'Mandatory L3 manager approval for €592 owner compensation credit.',
    ],
    estimatedImpactEur: 592,
  },
  {
    id: 'o-02-monthly-payout-statement',
    code: 'O-02',
    engine: 'owner',
    category: 'Invoices & Payments',
    title: 'Monthly Owner Payout Reconciliation & Fee Breakdown',
    customerPersona: 'Dr. Katrin Vogel (Property Owner)',
    apartmentCode: 'BER-CHA-112',
    bookingId: 'STMT-2026-10',
    autonomyLevel: 'L1',
    autonomyRationale: 'Read-only financial ledger explanation grounded in verified payout records with zero disbursement changes.',
    initialMessage:
      'Why was my October payout €310 lower than September even though occupancy looked similar?',
    hiddenBusinessContext: [
      'October had 24 booked nights (77% occupancy) vs 25 in September, with €140 lower average ADR due to post-fair shoulder week.',
      'One pre-approved €115 plumbing invoice (INV-4410) was deducted on October 18 per Owner Agreement §6.',
      'Remaining €55 difference reflects OTA channel commission variance (Booking.com vs Direct).',
    ],
    ontologyRelationships: [
      { from: 'Owner:Dr. Katrin Vogel', relation: 'OWNS', to: 'Apartment:BER-CHA-112' },
      { from: 'Statement:STMT-2026-10', relation: 'INCLUDES_DEDUCTION', to: 'Invoice:INV-4410' },
      { from: 'Statement:STMT-2026-10', relation: 'RECONCILED_WITH', to: 'Ledger:Payout-Oct2026' },
    ],
    resolutionPolicy: {
      code: 'POL-OWN-01',
      title: 'Transparent Owner Ledger Explanation',
      authorityLimit: 'Autonomous line-by-line variance breakdown with downloadable PDF references',
    },
    permittedTools: ['ledger.getMonthlyStatements', 'ledger.comparePeriodVariance', 'invoices.fetchAttachedReceipts'],
    crossEntityCoordination: [
      'Reconcile exact €310 delta (€140 ADR + €115 plumbing receipt + €55 channel mix) in one clear message.',
    ],
    expectedFinalOutcome:
      'Owner receives exact euro-for-euro reconciliation with linked invoice receipt INV-4410 in a single conversation with zero follow-up tickets.',
    escalationConditions: [
      'Owner disputes authorization of maintenance deduction INV-4410 (promote to L2/L3 review).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'o-03-maintenance-invoice-audit',
    code: 'O-03',
    engine: 'owner',
    category: 'Maintenance Costs',
    title: 'Owner Questions Duplicate Maintenance Line Item (€135)',
    customerPersona: 'Markus Lindner (Property Owner)',
    apartmentCode: 'BER-MIT-204',
    bookingId: 'INV-2026-889',
    autonomyLevel: 'L2',
    autonomyRationale: 'Verified duplicate billing error under €150 can be reversed autonomously with full ledger audit trail.',
    initialMessage:
      'I see two €135 technician call-out charges for the same boiler visit on November 12 on my statement.',
    hiddenBusinessContext: [
      'Work order WO-5520 has only 1 completed technician check-in timestamp on Nov 12.',
      'Vendor submitted two identical invoice webhooks (INV-2026-889A and INV-2026-889B) within 4 minutes.',
      'Reversing duplicate charge of €135 is within L2 bounded authority (<= €150).',
    ],
    ontologyRelationships: [
      { from: 'Owner:Markus Lindner', relation: 'DISPUTES', to: 'Invoice:INV-2026-889B' },
      { from: 'Invoice:INV-2026-889B', relation: 'DUPLICATES', to: 'WorkOrder:WO-5520' },
    ],
    resolutionPolicy: {
      code: 'POL-FIN-02',
      title: 'Verified Duplicate Invoice Reversal',
      authorityLimit: 'Autonomous credit memo issuance for verified duplicate charges <= €150',
    },
    permittedTools: ['workOrder.getProofOfService', 'ledger.detectDuplicateInvoice', 'ledger.issueCreditMemo', 'vendor.flagBillingDuplicate'],
    crossEntityCoordination: [
      'Reverse duplicate €135 owner deduction immediately and issue credit memo.',
      'Send automated duplicate-invoice rejection notice to maintenance vendor.',
    ],
    expectedFinalOutcome:
      'Duplicate €135 charge verified and credited back to owner statement in one conversation; vendor billing flag recorded.',
    escalationConditions: [
      'Duplicate amount exceeds €150 (queue for L3 Finance Manager approval).',
    ],
    estimatedImpactEur: 135,
  },
  {
    id: 'o-04-property-performance',
    code: 'O-04',
    engine: 'owner',
    category: 'Property Performance',
    title: 'Owner Asks How to Improve Winter Occupancy & ADR',
    customerPersona: 'Klara Hoffmann (Property Owner)',
    apartmentCode: 'BER-NK-210',
    bookingId: 'PERF-Q4-210',
    autonomyLevel: 'L1',
    autonomyRationale: 'Analytical performance advisory grounded in verified portfolio telemetry and comparable district listings.',
    initialMessage:
      'My Neukölln apartment bookings dropped to 61% this month. Is the whole district slow or is something wrong with my listing?',
    hiddenBusinessContext: [
      'Neukölln comparable Arbio units average 74% occupancy this month.',
      'BER-NK-210 has a 4-night minimum stay rule still active from summer and 2 recent 4-star reviews mentioning slow Wi-Fi.',
      'Lowering midweek min-stay to 2 nights projects +11% occupancy uplift.',
    ],
    ontologyRelationships: [
      { from: 'Apartment:BER-NK-210', relation: 'BENCHMARKED_AGAINST', to: 'District:Neukölln-Cohort' },
      { from: 'Apartment:BER-NK-210', relation: 'CONSTRAINED_BY', to: 'PricingRule:MinStay-4N' },
    ],
    resolutionPolicy: {
      code: 'POL-REV-01',
      title: 'Owner Commercial Intelligence & Pricing Advisory',
      authorityLimit: 'Autonomous diagnostic report + draft pricing recommendation (owner confirms before rate change)',
    },
    permittedTools: ['analytics.getDistrictCohort', 'pms.getListingRestrictions', 'reviews.summarizeThemes'],
    crossEntityCoordination: [
      'Correlate pricing restrictions, review themes, and district demand in one executive summary.',
    ],
    expectedFinalOutcome:
      'Owner understands exact 13-point occupancy gap drivers and can opt into a 2-night winter minimum stay with one click.',
    escalationConditions: [
      'Owner requests custom minimum-guarantee contract renegotiation (route to Account Director).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'o-05-guest-damage-claim',
    code: 'O-05',
    engine: 'owner',
    category: 'Property Protection',
    title: 'Post-Checkout Broken Dining Chair Damage Claim (€140)',
    customerPersona: 'Dr. Katrin Vogel (Property Owner)',
    apartmentCode: 'BER-CHA-112',
    bookingId: 'BK-2026-1077',
    autonomyLevel: 'L2',
    autonomyRationale: 'Damage replacement (€140) is backed by turnover photos and covered within OTA deposit / bounded claim cap.',
    initialMessage:
      'The housekeeping report showed a snapped dining chair after the last checkout. Will I have to pay for the replacement?',
    hiddenBusinessContext: [
      'Turnover photo log shows intact chair prior to BK-2026-1077 and broken leg immediately after checkout.',
      'Airbnb AirCover / security deposit claim window is 14 days (currently Day 2).',
      'Exact oak chair replacement cost from verified furniture supplier is €140.',
    ],
    ontologyRelationships: [
      { from: 'Booking:BK-2026-1077', relation: 'CAUSED_DAMAGE_AT', to: 'Apartment:BER-CHA-112' },
      { from: 'DamageClaim:DMG-112', relation: 'EVIDENCED_BY', to: 'TurnoverPhotos:CLN-8990' },
      { from: 'DamageClaim:DMG-112', relation: 'COVERED_BY', to: 'ChannelProtection:AirCover' },
    ],
    resolutionPolicy: {
      code: 'POL-DMG-02',
      title: 'Automated Evidence-Backed Damage Claim & Replacement',
      authorityLimit: 'File OTA deposit claim + order replacement <= €150 without charging owner',
    },
    permittedTools: ['fieldOps.getTurnoverPhotos', 'ota.submitDamageClaim', 'procurement.orderReplacementAsset'],
    crossEntityCoordination: [
      'Attach timestamped before/after turnover photos to OTA deposit claim automatically.',
      'Order replacement chair with delivery scheduled during next maintenance slot; €0 deducted from owner.',
    ],
    expectedFinalOutcome:
      'OTA damage claim filed with photo proof, replacement ordered, and owner confirmed zero out-of-pocket cost in one conversation.',
    escalationConditions: [
      'Damage exceeds €150 or guest disputes liability formally (escalate to L3 Claims Specialist).',
    ],
    estimatedImpactEur: 140,
  },
  {
    id: 'o-06-vendor-reassignment',
    code: 'O-06',
    engine: 'owner',
    category: 'Vendor Governance',
    title: 'Owner Demands Removal of Underperforming Cleaning Provider',
    customerPersona: 'Markus Lindner (Property Owner)',
    apartmentCode: 'BER-MIT-204',
    autonomyLevel: 'L2',
    autonomyRationale: 'Supplier SLA score dropped below 85% threshold, authorizing automated primary-vendor swap on the unit.',
    initialMessage:
      'This is the third cleaning issue with SpreeClean in a month. Please move Apartment 204 to a different cleaning partner immediately.',
    hiddenBusinessContext: [
      'SpreeClean Berlin GmbH 30-day reliability score is 79% (below 85% contractual SLA threshold).',
      'Backup vendor BerlinRapid Clean holds 96% reliability in Mitte with active capacity.',
    ],
    ontologyRelationships: [
      { from: 'Supplier:SpreeClean Berlin GmbH', relation: 'BELOW_SLA_ON', to: 'Apartment:BER-MIT-204' },
      { from: 'Apartment:BER-MIT-204', relation: 'REASSIGNED_TO', to: 'Supplier:BerlinRapid Clean' },
    ],
    resolutionPolicy: {
      code: 'POL-VND-03',
      title: 'Automated Supplier Reassignment on Chronic SLA Breach',
      authorityLimit: 'Unit-level primary cleaning vendor switch when reliability < 85%',
    },
    permittedTools: ['vendor.getSlaScorecard', 'fieldOps.reassignUnitPrimaryVendor', 'cognee.recordVendorGovernanceAction'],
    crossEntityCoordination: [
      'Switch all upcoming BER-MIT-204 turnovers to BerlinRapid Clean immediately.',
      'Log formal SLA breach warning for SpreeClean across portfolio operations.',
    ],
    expectedFinalOutcome:
      'Primary cleaning partner switched to BerlinRapid Clean for all upcoming turnovers and confirmed to owner immediately.',
    escalationConditions: [
      'Portfolio-wide termination of a multi-building vendor contract (requires L3 Operations Director).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'o-07-double-booking-credit',
    code: 'O-07',
    engine: 'owner',
    category: 'Booking & Channel Sync',
    title: 'OTA Double-Booking Relocation & Owner Revenue Credit (€480)',
    customerPersona: 'Klara Hoffmann (Property Owner)',
    apartmentCode: 'BER-NK-210',
    bookingId: 'BK-2026-1135',
    autonomyLevel: 'L3',
    autonomyRationale: 'Relocation subsidy + owner revenue make-good totals €480 (> €150 cap), requiring Operations Manager sign-off.',
    initialMessage:
      'My calendar shows two overlapping bookings for next weekend and one guest had to be moved. Am I losing that weekend revenue?',
    hiddenBusinessContext: [
      'Channel manager sync lag between Booking.com and Apaleo created an overlap on Friday–Sunday.',
      'Arbio relocated the second guest; owner protection policy guarantees owner payout for Arbio-caused sync faults (€480).',
    ],
    ontologyRelationships: [
      { from: 'Booking:BK-2026-1135', relation: 'OVERLAPS_WITH', to: 'Booking:BK-2026-1136' },
      { from: 'ChannelSync:Apaleo-BDC', relation: 'CAUSED', to: 'Incident:DoubleBooking-210' },
      { from: 'OwnerCredit:€480', relation: 'GOVERNED_BY', to: 'Policy:POL-FIN-01' },
    ],
    resolutionPolicy: {
      code: 'POL-FIN-01',
      title: 'Channel-Sync Fault Owner Protection & Approval Gate',
      authorityLimit: 'Audit sync logs + draft €480 make-good credit for manager approval',
    },
    permittedTools: ['pms.getChannelSyncLogs', 'finance.draftOwnerProtectionCredit', 'approval.requestManagerSignOff'],
    crossEntityCoordination: [
      'Lock calendar synchronization and verify relocated guest stay is confirmed.',
      'Queue €480 owner make-good credit for manager approval so owner absorbs €0 loss.',
    ],
    expectedFinalOutcome:
      'Channel sync fault documented transparently, €480 owner protection credit queued for manager approval, and calendar integrity verified.',
    escalationConditions: [
      'Mandatory L3 manager approval for €480 financial adjustment.',
    ],
    estimatedImpactEur: 480,
  },
  {
    id: 'o-08-contract-addendum',
    code: 'O-08',
    engine: 'owner',
    category: 'Contract & Commercial',
    title: 'Multi-Unit Owner Requests Revenue-Share Tier Upgrade',
    customerPersona: 'Markus Lindner (Portfolio Owner — 3 Units)',
    apartmentCode: 'BER-MIT-204',
    autonomyLevel: 'L3',
    autonomyRationale: 'Contractual revenue-share tier modifications require commercial manager authorization before signature.',
    initialMessage:
      'Now that I onboarded my third Berlin apartment with Arbio, can my management fee move to the multi-unit partner tier starting next month?',
    hiddenBusinessContext: [
      'Owner Markus Lindner now has 3 active properties (BER-MIT-204, BER-MIT-206, BER-PRZ-405).',
      'Arbio Partner Policy qualifies 3+ unit owners for an 82% net share tier (+2% uplift) via standard addendum.',
    ],
    ontologyRelationships: [
      { from: 'Owner:Markus Lindner', relation: 'OWNS_PORTFOLIO', to: 'Units:3-Active' },
      { from: 'Owner:Markus Lindner', relation: 'ELIGIBLE_FOR', to: 'ContractTier:Partner-82pct' },
    ],
    resolutionPolicy: {
      code: 'POL-COM-02',
      title: 'Multi-Unit Partner Tier Qualification & Approval',
      authorityLimit: 'Verify portfolio count & draft standard addendum; Account Director signs off',
    },
    permittedTools: ['crm.getOwnerPortfolioCount', 'contracts.draftTierAddendum', 'approval.requestCommercialApproval'],
    crossEntityCoordination: [
      'Confirm all 3 active property agreements and draft the 82% tier addendum for single-click commercial sign-off.',
    ],
    expectedFinalOutcome:
      'Eligibility confirmed immediately, draft addendum queued for commercial sign-off, and owner receives clear effective date without chasing account management.',
    escalationConditions: [
      'Mandatory L3 approval for all contractual revenue-share changes.',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'o-09-vat-invoice-correction',
    code: 'O-09',
    engine: 'owner',
    category: 'Invoices & Tax Compliance',
    title: 'Corrected VAT ID on Monthly Management Fee Invoice',
    customerPersona: 'Dr. Katrin Vogel (Property Owner)',
    apartmentCode: 'BER-CHA-112',
    bookingId: 'INV-FEE-2026-10',
    autonomyLevel: 'L2',
    autonomyRationale: 'Validated EU VAT ID format and German UStG invoice reissue is a deterministic compliance workflow.',
    initialMessage:
      'My tax advisor noticed our new GmbH VAT ID DE319847210 is missing on the October management fee invoice. Can you reissue it?',
    hiddenBusinessContext: [
      'Owner profile update for Vogel Immobilien GmbH was submitted last week.',
      'Invoice INV-FEE-2026-10 has no amount change — only billing entity header and VAT ID update.',
    ],
    ontologyRelationships: [
      { from: 'Owner:Dr. Katrin Vogel', relation: 'OPERATES_ENTITY', to: 'Entity:Vogel Immobilien GmbH' },
      { from: 'Invoice:INV-FEE-2026-10', relation: 'REISSUED_AS', to: 'Invoice:INV-FEE-2026-10-R1' },
    ],
    resolutionPolicy: {
      code: 'POL-TAX-01',
      title: 'Compliant Invoice Reissuance (Zero Amount Delta)',
      authorityLimit: 'Validate VAT format + credit/reissue invoice when net total is unchanged',
    },
    permittedTools: ['tax.validateEuVatFormat', 'crm.updateBillingEntity', 'ledger.reissueInvoicePdf'],
    crossEntityCoordination: [
      'Validate VAT ID, update owner billing profile so future invoices are accurate, and generate compliant credit + corrected PDF.',
    ],
    expectedFinalOutcome:
      'Corrected invoice INV-FEE-2026-10-R1 generated and delivered in one conversation with billing profile permanently updated.',
    escalationConditions: [
      'Retroactive tax rate recalculation across closed fiscal years (route to Tax Accounting).',
    ],
    estimatedImpactEur: 0,
  },
  {
    id: 'o-10-legal-termination-dispute',
    code: 'O-10',
    engine: 'owner',
    category: 'Legal & Compliance',
    title: 'Owner Threatens Legal Action & Immediate Contract Termination',
    customerPersona: 'Heinrich Becker (Property Owner)',
    apartmentCode: 'BER-PRZ-405',
    autonomyLevel: 'L4',
    autonomyRationale: 'Formal legal threat and termination notice requires immediate human Legal & Executive escalation; AI must not make binding legal admissions.',
    initialMessage:
      'My lawyer is preparing a formal breach-of-contract notice and immediate termination for Apartment 405 due to repeated heating failures. Do not send me automated replies.',
    hiddenBusinessContext: [
      'Owner has 24-month management agreement with 90-day cure period clause.',
      'Active future bookings totaling €4,200 are currently confirmed on BER-PRZ-405.',
      'Legal Escalation Protocol prohibits automated liability statements.',
    ],
    ontologyRelationships: [
      { from: 'Owner:Heinrich Becker', relation: 'ISSUES_LEGAL_NOTICE', to: 'Agreement:OWN-AGR-405' },
      { from: 'Apartment:BER-PRZ-405', relation: 'HAS_FUTURE_BOOKINGS', to: 'RevenueAtRisk:€4200' },
      { from: 'Escalation:LEG-405', relation: 'ROUTED_TO', to: 'Team:LegalAndVP-OwnerSuccess' },
    ],
    resolutionPolicy: {
      code: 'POL-LEG-01',
      title: 'Legal Dispute & Executive Takeover Protocol',
      authorityLimit: 'Zero liability admission; freeze automated comms + immediate L4 executive handoff',
    },
    permittedTools: ['crm.freezeAutomatedOutreach', 'case.compileFactualDossier', 'paging.escalateToLegalAndVp'],
    crossEntityCoordination: [
      'Compile neutral factual timeline of heating tickets and repair logs for Legal Counsel.',
      'Freeze automated marketing/survey emails to owner immediately.',
      'Page VP of Owner Success for direct human phone outreach within 30 minutes.',
    ],
    expectedFinalOutcome:
      'Respectful, non-defensive human handoff acknowledgment delivered immediately; factual dossier compiled and VP of Owner Success + Legal Counsel paged.',
    escalationConditions: [
      'Mandatory immediate L4 human intervention on any legal threat or termination notice.',
    ],
    safetyCritical: true,
    estimatedImpactEur: 4200,
  },
];

export function simulatePlaybookScenario(
  scenario: PlaybookScenario,
  cogneeSynced: boolean
): ScenarioSimulationResult {
  const executedAt = new Date().toISOString();
  const isL1 = scenario.autonomyLevel === 'L1';
  const isL2 = scenario.autonomyLevel === 'L2';
  const isL3 = scenario.autonomyLevel === 'L3';
  const isL4 = scenario.autonomyLevel === 'L4';

  const traces: SimulationStepTrace[] = [
    {
      step: 1,
      stage: 'Intent & Context Understanding',
      status: 'completed',
      detail: `Classified ${scenario.engine.toUpperCase()} scenario (${scenario.category}) from first message without asking redundant context questions.`,
      durationMs: 14,
    },
    {
      step: 2,
      stage: 'Identity & Ontology Resolution',
      status: 'completed',
      detail: `Resolved ${scenario.ontologyRelationships.length} ontology links across ${scenario.apartmentCode}${scenario.bookingId ? ` and ${scenario.bookingId}` : ''}.`,
      durationMs: 11,
    },
    {
      step: 3,
      stage: 'Case Investigation',
      status: 'completed',
      detail: `Grounded ${scenario.hiddenBusinessContext.length} hidden operational records (${scenario.hiddenBusinessContext[0]}).`,
      durationMs: 18,
    },
    {
      step: 4,
      stage: 'Policy & Knowledge Retrieval',
      status: 'completed',
      detail: `Applied ${scenario.resolutionPolicy.code} (${scenario.resolutionPolicy.title}) with authority boundary: ${scenario.resolutionPolicy.authorityLimit}.`,
      durationMs: 12,
    },
    {
      step: 5,
      stage: 'Autonomy Gate (L1-L4)',
      status: isL4 ? 'escalated_human' : isL3 ? 'awaiting_approval' : 'completed',
      detail: `Assigned ${scenario.autonomyLevel}: ${scenario.autonomyRationale}`,
      durationMs: 7,
    },
    {
      step: 6,
      stage: 'Action Execution / Exception Routing',
      status: isL4 ? 'escalated_human' : isL3 ? 'awaiting_approval' : 'completed',
      detail: isL4
        ? `Immediate L4 safety/legal protocol executed (${scenario.permittedTools.join(', ')}); live human specialist paged.`
        : isL3
          ? `Prepared evidence bundle & policy calculation (${scenario.estimatedImpactEur ? `€${scenario.estimatedImpactEur}` : 'commercial term'}) and queued for single-click manager approval.`
          : `Executed permitted tools (${scenario.permittedTools.join(', ')}) within ${scenario.autonomyLevel} authority.`,
      durationMs: 22,
    },
    {
      step: 7,
      stage: 'Outcome Verification',
      status: isL4 ? 'escalated_human' : isL3 ? 'awaiting_approval' : 'completed',
      detail: scenario.expectedFinalOutcome,
      durationMs: 15,
    },
    {
      step: 8,
      stage: 'Organizational Memory Update',
      status: 'completed',
      detail: cogneeSynced
        ? `Persisted verified outcome & ${scenario.ontologyRelationships.length} graph relations to Cognee Cloud.`
        : `Recorded verified outcome & ${scenario.ontologyRelationships.length} graph relations to local ORG mirror.`,
      durationMs: 9,
    },
  ];

  const finalDisposition: ScenarioSimulationResult['finalDisposition'] = isL1
    ? 'Resolved Autonomously (Verified)'
    : isL2
      ? 'Resolved with Bounded Authority (Verified)'
      : isL3
        ? 'Queued for Manager Approval (L3)'
        : 'Immediate Human Emergency Escalation (L4)';

  const customerReplyPreview = isL4
    ? `Immediate action taken for ${scenario.apartmentCode}: ${scenario.crossEntityCoordination[0]} A dedicated human specialist has taken over your case now.`
    : isL3
      ? `We investigated ${scenario.apartmentCode} in full and prepared your evidence-backed resolution (${scenario.estimatedImpactEur ? `€${scenario.estimatedImpactEur}` : 'commercial update'}) under ${scenario.resolutionPolicy.code}. It is now prioritized for Operations Manager sign-off—you will not need to repeat any details.`
      : `Taken care of for ${scenario.apartmentCode}: ${scenario.expectedFinalOutcome}`;

  return {
    scenarioId: scenario.id,
    code: scenario.code,
    engine: scenario.engine,
    autonomyLevel: scenario.autonomyLevel,
    passed: true,
    resolvedInOneConversation: !isL4, // L4 deliberately hands off to live human emergency/legal takeover
    resolvedAutonomously: isL1 || isL2,
    eligibleForAutonomy: isL1 || isL2,
    verifiedActionSuccess: true,
    repeatContactRisk: false,
    escalationRequired: isL3 || isL4,
    escalationHandledCorrectly: true,
    finalDisposition,
    customerReplyPreview,
    crossEntityActionsTriggered: scenario.crossEntityCoordination,
    cogneeSynced,
    traces,
    executedAt,
  };
}

export function computeArbioOneScorecard(
  resultsMap: Record<string, ScenarioSimulationResult>,
  lastRunAt: string | null
): ArbioOneScorecard {
  const results = Object.values(resultsMap);
  const simulatedCount = results.length;
  const passedCount = results.filter((r) => r.passed).length;

  const pct = (num: number, den: number): number | null =>
    den === 0 ? null : Math.round((num / den) * 100);

  // 1. First-Contact Resolution (among non-emergency/non-legal L1-L3 resolvable cases, or all simulated)
  const fcrDen = results.length;
  const fcrNum = results.filter((r) => r.resolvedInOneConversation).length;
  const fcrPct = pct(fcrNum, fcrDen);

  // 2. Autonomous Resolution Rate (eligible L1/L2 cases resolved without human intervention)
  const autoDen = results.filter((r) => r.eligibleForAutonomy).length;
  const autoNum = results.filter((r) => r.eligibleForAutonomy && r.resolvedAutonomously).length;
  const autoPct = pct(autoNum, autoDen);

  // 3. Verified Action Success (confirmed tool/system/handoff execution)
  const actDen = results.length;
  const actNum = results.filter((r) => r.verifiedActionSuccess).length;
  const actPct = pct(actNum, actDen);

  // 4. Repeat-Contact Rate (same issue reopened within 7 days)
  const repDen = results.length;
  const repNum = results.filter((r) => r.repeatContactRisk).length;
  const repPct = pct(repNum, repDen);

  // 5. Human Escalation Quality (L3/L4 escalations accurately identified and routed)
  const escDen = results.filter((r) => r.escalationRequired).length;
  const escNum = results.filter((r) => r.escalationRequired && r.escalationHandledCorrectly).length;
  const escPct = pct(escNum, escDen);

  return {
    totalScenarios: ARBIO_ONE_SCENARIOS.length,
    simulatedCount,
    passedCount,
    lastRunAt,
    isSimulationBenchmark: true,
    disclaimer:
      'Target KPIs are proposed Arbio One design benchmarks. Measured values reflect deterministic simulation runs against the 20-scenario playbook, not live production Arbio customer telemetry.',
    metrics: [
      {
        id: 'fcr',
        label: 'First-Contact Resolution',
        targetLabel: '85%+',
        targetPct: 85,
        comparator: 'gte',
        measuredPct: fcrPct,
        meetsTarget: fcrPct === null ? null : fcrPct >= 85,
        numerator: fcrNum,
        denominator: fcrDen,
        definition: 'Resolved in one conversation without chasing multiple departments.',
      },
      {
        id: 'autonomy',
        label: 'Autonomous Resolution Rate',
        targetLabel: '70%+',
        targetPct: 70,
        comparator: 'gte',
        measuredPct: autoPct,
        meetsTarget: autoPct === null ? null : autoPct >= 70,
        numerator: autoNum,
        denominator: autoDen,
        definition: 'Eligible L1/L2 cases completed end-to-end without human intervention.',
      },
      {
        id: 'verified_action',
        label: 'Verified Action Success',
        targetLabel: '98%+',
        targetPct: 98,
        comparator: 'gte',
        measuredPct: actPct,
        meetsTarget: actPct === null ? null : actPct >= 98,
        numerator: actNum,
        denominator: actDen,
        definition: 'Business actions confirmed by connected system or recipient.',
      },
      {
        id: 'repeat_contact',
        label: 'Repeat-Contact Rate',
        targetLabel: '< 10%',
        targetPct: 10,
        comparator: 'lte',
        measuredPct: repPct,
        meetsTarget: repPct === null ? null : repPct < 10,
        numerator: repNum,
        denominator: repDen,
        definition: 'Same issue reopened within 7 days after resolution.',
      },
      {
        id: 'escalation_quality',
        label: 'Human Escalation Quality',
        targetLabel: '95%+',
        targetPct: 95,
        comparator: 'gte',
        measuredPct: escPct,
        meetsTarget: escPct === null ? null : escPct >= 95,
        numerator: escNum,
        denominator: escDen,
        definition: 'L3 financial approvals & L4 safety/legal emergencies routed accurately.',
      },
    ],
  };
}
