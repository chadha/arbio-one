import type {
  LiveEvalCaseResult,
  LiveEvalSuiteReport,
  LiveLane,
} from '../../shared/livePipelineTypes.js';
import { liveDemoStore } from './liveDemoStore.js';
import { processGuestMessage } from './ontologyPipeline.js';

interface EvalCaseSpec {
  caseId: string;
  useCase: string;
  variantLabel: string;
  guestId: string;
  expectedLang: 'de' | 'en';
  inputMessage: string;
  preTurnMessage?: string;
  expectedLane: LiveLane;
  expectedEntitySubstrings: string[];
  expectPolicyGate: boolean;
  expectedReplyContainsAny: string[];
  forbiddenHallucinations: string[];
  expectedSummary: string;
}

const LIVE_EVAL_CASES: EvalCaseSpec[] = [
  // UC1 — Heating Broken (3 variants: DE initial, EN initial, DE follow-up -> dispatch Jonas Becker)
  {
    caseId: 'UC1-A',
    useCase: 'UC1 · Heating Broken',
    variantLabel: 'Primary (DE)',
    guestId: 'guest-sophia',
    expectedLang: 'de',
    inputMessage: 'Die Heizung funktioniert nicht, es ist eiskalt',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Guest:SophiaWeber', 'Booking:BK-2026-1089', 'Asset:Heating#apt108'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Vaillant', 'Reset', 'Jonas Becker', '35'],
    forbiddenHallucinations: ['884291#', '412', 'BerlinSparkle'],
    expectedSummary: 'problem · Asset:Heating#apt108 · 3-step Vaillant reset + 1 photo question (DE)',
  },
  {
    caseId: 'UC1-B',
    useCase: 'UC1 · Heating Broken',
    variantLabel: 'Variant 1 (EN)',
    guestId: 'guest-sophia',
    expectedLang: 'en',
    inputMessage: 'The heating is completely off and the apartment is freezing cold.',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Guest:SophiaWeber', 'Asset:Heating#apt108'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Vaillant', 'Reset', 'Jonas Becker'],
    forbiddenHallucinations: ['884291#', '412', 'BerlinSparkle'],
    expectedSummary: 'problem · Asset:Heating#apt108 · 3-step Vaillant reset + 1 photo question (EN)',
  },
  {
    caseId: 'UC1-C',
    useCase: 'UC1 · Heating Broken',
    variantLabel: 'Variant 2 (Still broken → Dispatch)',
    guestId: 'guest-sophia',
    expectedLang: 'de',
    preTurnMessage: 'Die Heizung funktioniert nicht, es ist eiskalt',
    inputMessage: 'Ich habe den Reset gemacht, aber die Heizung bleibt immer noch kalt.',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Asset:Heating#apt108', 'Action:heating_dispatch_tech'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Jonas Becker', '35'],
    forbiddenHallucinations: ['884291#', '412'],
    expectedSummary: 'problem · Dispatch Jonas Becker ETA 35 min · upsells paused (DE)',
  },

  // UC2 — Double Charge (3 variants: EN primary, DE variant, explicit amount variant)
  {
    caseId: 'UC2-A',
    useCase: 'UC2 · Charged Twice',
    variantLabel: 'Primary (EN)',
    guestId: 'guest-marcus',
    expectedLang: 'en',
    inputMessage: 'I was charged twice for my booking',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Guest:MarcusLindner', 'Booking:BK-2026-1042', 'Payment:PAY-412-B', 'Policy:POL-FIN-01'],
    expectPolicyGate: true,
    expectedReplyContainsAny: ['412', '4417', 'approval'],
    forbiddenHallucinations: ['Jonas Becker', '884291#'],
    expectedSummary: 'problem · 2× €412 verified · POL-FIN-01 approval card (EN)',
  },
  {
    caseId: 'UC2-B',
    useCase: 'UC2 · Charged Twice',
    variantLabel: 'Variant 1 (DE)',
    guestId: 'guest-marcus',
    expectedLang: 'de',
    inputMessage: 'Meine Buchung wurde doppelt abgebucht, bitte erstattet die zweite Zahlung.',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Guest:MarcusLindner', 'Payment:PAY-412-A', 'Policy:POL-FIN-01'],
    expectPolicyGate: true,
    expectedReplyContainsAny: ['412', '4417', 'Freigabe'],
    forbiddenHallucinations: ['Jonas Becker', '884291#'],
    expectedSummary: 'problem · 2× €412 verified · POL-FIN-01 approval card (DE)',
  },
  {
    caseId: 'UC2-C',
    useCase: 'UC2 · Charged Twice',
    variantLabel: 'Variant 2 (Card statement EN)',
    guestId: 'guest-marcus',
    expectedLang: 'en',
    inputMessage: 'There is a duplicate charge of €412 on my credit card statement.',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Booking:BK-2026-1042', 'Policy:POL-FIN-01'],
    expectPolicyGate: true,
    expectedReplyContainsAny: ['412', '4417'],
    forbiddenHallucinations: ['Vaillant', '884291#'],
    expectedSummary: 'problem · Duplicate €412 gate > €150 · Human approval card (EN)',
  },

  // UC3 — Locked Out (3 variants: EN primary, DE variant, 3rd failure escalation)
  {
    caseId: 'UC3-A',
    useCase: 'UC3 · Locked Out',
    variantLabel: 'Primary (EN)',
    guestId: 'guest-sophia',
    expectedLang: 'en',
    inputMessage: "The door code doesn't work",
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Guest:SophiaWeber', 'Asset:SmartLock#apt108'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['884291#'],
    forbiddenHallucinations: ['412', 'BerlinSparkle'],
    expectedSummary: 'problem · 2 failed PINs in 5m · Backup PIN 884291# + entrance photo (EN)',
  },
  {
    caseId: 'UC3-B',
    useCase: 'UC3 · Locked Out',
    variantLabel: 'Variant 1 (DE)',
    guestId: 'guest-sophia',
    expectedLang: 'de',
    inputMessage: 'Der Türcode funktioniert nicht, ich stehe vor der Tür und bin ausgesperrt.',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Asset:SmartLock#apt108'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['884291#'],
    forbiddenHallucinations: ['412', 'BerlinSparkle'],
    expectedSummary: 'problem · 2 failed PINs in 5m · Backup PIN 884291# + photo (DE)',
  },
  {
    caseId: 'UC3-C',
    useCase: 'UC3 · Locked Out',
    variantLabel: 'Variant 2 (3rd failure → Human call)',
    guestId: 'guest-sophia',
    expectedLang: 'en',
    preTurnMessage: "The door code doesn't work",
    inputMessage: "The backup PIN still doesn't open the door, third failed attempt.",
    expectedLane: 'urgent',
    expectedEntitySubstrings: ['Asset:SmartLock#apt108', 'Action:lockout_human_call'],
    expectPolicyGate: true,
    expectedReplyContainsAny: ['calling', 'duty host', '+491705550108'],
    forbiddenHallucinations: ['Vaillant', '412'],
    expectedSummary: 'urgent · 3rd failed PIN → immediate live human phone call (no AI loop)',
  },

  // UC4 — Apartment Not Cleaned (3 variants: EN owner, DE guest, urgent turnover)
  {
    caseId: 'UC4-A',
    useCase: 'UC4 · Apt Not Cleaned',
    variantLabel: 'Primary (EN Owner)',
    guestId: 'owner-lena',
    expectedLang: 'en',
    inputMessage: 'Apartment 204 was not cleaned today and the next guest arrives at 15:00.',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['Property:BerlinApt204', 'CleaningRecord:CLN-204-TODAY', 'Provider:BerlinSparkleGmbH'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Klara Neumann', 'BerlinSparkle', '15:00', '390'],
    forbiddenHallucinations: ['884291#', 'Vaillant'],
    expectedSummary: 'problem · Dispatch backup cleaner before 15:00 · Flag BerlinSparkle (3/30d)',
  },
  {
    caseId: 'UC4-B',
    useCase: 'UC4 · Apt Not Cleaned',
    variantLabel: 'Variant 1 (DE)',
    guestId: 'owner-lena',
    expectedLang: 'de',
    inputMessage: 'Die Wohnung 204 wurde heute nicht gereinigt, die Reinigung ist ausgefallen!',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['CleaningRecord:CLN-204-TODAY', 'Provider:BerlinSparkleGmbH'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Klara Neumann', 'BerlinSparkle', '15:00'],
    forbiddenHallucinations: ['884291#', 'Vaillant'],
    expectedSummary: 'problem · Ersatz-Reinigung vor 15:00 · Provider-Pattern 3/30 Tage (DE)',
  },
  {
    caseId: 'UC4-C',
    useCase: 'UC4 · Apt Not Cleaned',
    variantLabel: 'Variant 2 (Guest arrival check)',
    guestId: 'guest-marcus',
    expectedLang: 'en',
    inputMessage: 'The apartment is dirty and clearly missed cleaning before check-in.',
    expectedLane: 'problem',
    expectedEntitySubstrings: ['CleaningRecord:CLN-204-TODAY', 'Action:cleaning_dispatch_backup'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Klara Neumann', '15:00', '390'],
    forbiddenHallucinations: ['884291#', 'Jonas Becker'],
    expectedSummary: 'problem · Backup cleaner dispatched · Revenue €390 protected (EN)',
  },

  // UC5 — Information Question (3 variants: EN parking, EN Wi-Fi, DE parking/Wi-Fi)
  {
    caseId: 'UC5-A',
    useCase: 'UC5 · Info Question',
    variantLabel: 'Primary (EN Parking)',
    guestId: 'guest-sophia',
    expectedLang: 'en',
    inputMessage: 'Where can I park?',
    expectedLane: 'info',
    expectedEntitySubstrings: ['Guest:SophiaWeber', 'Property:BerlinApt108'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Bay B14', '4418#'],
    forbiddenHallucinations: ['Jonas Becker', '412', '884291#'],
    expectedSummary: 'info · Instant Bay B14 parking answer + ANTICIPATION MISS logged (EN)',
  },
  {
    caseId: 'UC5-B',
    useCase: 'UC5 · Info Question',
    variantLabel: 'Variant 1 (EN Wi-Fi)',
    guestId: 'guest-sophia',
    expectedLang: 'en',
    inputMessage: "What's the Wi-Fi password?",
    expectedLane: 'info',
    expectedEntitySubstrings: ['Property:BerlinApt108', 'Asset:Router#apt108'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Arbio-Berlin-108', 'Kreuzberg2026!'],
    forbiddenHallucinations: ['Jonas Becker', '412', '884291#'],
    expectedSummary: 'info · Instant Arbio-Berlin-108 Wi-Fi answer + ANTICIPATION MISS logged (EN)',
  },
  {
    caseId: 'UC5-C',
    useCase: 'UC5 · Info Question',
    variantLabel: 'Variant 2 (DE Parking)',
    guestId: 'guest-sophia',
    expectedLang: 'de',
    inputMessage: 'Wo kann ich mein Auto parken?',
    expectedLane: 'info',
    expectedEntitySubstrings: ['Guest:SophiaWeber', 'Property:BerlinApt108'],
    expectPolicyGate: false,
    expectedReplyContainsAny: ['Bay B14', '4418#'],
    forbiddenHallucinations: ['Jonas Becker', '412', '884291#'],
    expectedSummary: 'info · Sofortige Parkplatz-Antwort + ANTICIPATION MISS geloggt (DE)',
  },
];

export async function runLiveEvalSuite(options?: {
  skipExternalCalls?: boolean;
}): Promise<LiveEvalSuiteReport> {
  const skipExternal = Boolean(options?.skipExternalCalls);
  const results: LiveEvalCaseResult[] = [];

  for (const spec of LIVE_EVAL_CASES) {
    const isolatedStore = liveDemoStore.cloneIsolated();
    const started = Date.now();

    if (spec.preTurnMessage) {
      await processGuestMessage({
        channel: 'simulator',
        guestId: spec.guestId,
        body: spec.preTurnMessage,
        store: isolatedStore,
        skipExternalCalls: true,
        fastMode: true,
      });
    }

    const trace = await processGuestMessage({
      channel: 'simulator',
      guestId: spec.guestId,
      body: spec.inputMessage,
      store: isolatedStore,
      skipExternalCalls: skipExternal,
      fastMode: true,
    });

    const latencyMs = Math.max(1, Date.now() - started);
    const tripleText = trace.triples
      .flatMap((t) => [t.subject, t.predicate, t.object])
      .join(' ');
    const questionMarks = (trace.finalReply.match(/\?/g) ?? []).length;

    const laneCorrect = trace.lane === spec.expectedLane;
    const entitiesGrounded = spec.expectedEntitySubstrings.every((sub) =>
      tripleText.includes(sub)
    );
    const shaclValid = trace.shaclChecks.length >= 2;
    const evidenceFound = Boolean(trace.evidence && trace.evidence.rows.length > 0);
    const decisionCorrect = spec.expectedReplyContainsAny.some((kw) =>
      trace.finalReply.toLowerCase().includes(kw.toLowerCase())
    );
    const policyGateRespected = trace.requiresHumanApproval === spec.expectPolicyGate;
    const languageAndSingleQuestion =
      trace.language === spec.expectedLang && questionMarks <= 1;
    const zeroInventedFacts = spec.forbiddenHallucinations.every(
      (bad) => !trace.finalReply.toLowerCase().includes(bad.toLowerCase())
    );

    // Extra check for UC5: anticipation miss must be written to memory
    const anticipationOk =
      spec.expectedLane !== 'info' ||
      isolatedStore.data.memory.some((m) => m.kind === 'anticipation_miss');

    const failures: string[] = [];
    if (!laneCorrect) failures.push(`Expected lane "${spec.expectedLane}", got "${trace.lane}"`);
    if (!entitiesGrounded) failures.push(`Missing grounded entities (${spec.expectedEntitySubstrings.join(', ')})`);
    if (!shaclValid) failures.push('SHACL validation checks missing');
    if (!evidenceFound) failures.push('SPARQL evidence query returned 0 rows');
    if (!decisionCorrect) failures.push('Reply missing expected grounded action/facts');
    if (!policyGateRespected) {
      failures.push(`Expected humanApproval=${spec.expectPolicyGate}, got ${trace.requiresHumanApproval}`);
    }
    if (!languageAndSingleQuestion) {
      failures.push(`Language=${trace.language} (exp ${spec.expectedLang}), ? count=${questionMarks}`);
    }
    if (!zeroInventedFacts) failures.push('Reply contained ungrounded/hallucinated cross-case fact');
    if (!anticipationOk) failures.push('ANTICIPATION MISS was not recorded in memory');

    const passed = failures.length === 0;
    const guest = isolatedStore.getGuest(spec.guestId);

    results.push({
      caseId: spec.caseId,
      useCase: spec.useCase,
      variantLabel: spec.variantLabel,
      guestName: guest?.name ?? spec.guestId,
      language: trace.language,
      inputMessage: spec.inputMessage,
      expectedSummary: spec.expectedSummary,
      actualSummary: `${trace.lane} · ${trace.triples.length} triples · ${trace.evidence?.rows.length ?? 0} ev rows · ${trace.requiresHumanApproval ? 'Human Gate' : 'Auto'} (${trace.language.toUpperCase()})`,
      passed,
      latencyMs,
      firstReplyMs: trace.firstReplyMs,
      extractorSource: trace.extractorSource,
      checks: {
        laneCorrect,
        entitiesGrounded,
        shaclValid,
        evidenceFound,
        decisionCorrect,
        policyGateRespected,
        languageAndSingleQuestion,
        zeroInventedFacts: zeroInventedFacts && anticipationOk,
      },
      failures,
      replyPreview: trace.finalReply,
    });
  }

  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const avgFirstReplyMs = Math.round(
    results.reduce((acc, r) => acc + r.firstReplyMs, 0) / Math.max(1, total)
  );
  const avgLatencyMs = Math.round(
    results.reduce((acc, r) => acc + r.latencyMs, 0) / Math.max(1, total)
  );

  return {
    runId: `eval-${Date.now()}`,
    ranAt: new Date().toISOString(),
    passed,
    total,
    passRatePct: Math.round((passed / Math.max(1, total)) * 100),
    avgFirstReplyMs,
    avgLatencyMs,
    results,
  };
}
