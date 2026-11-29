import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  LiveApprovalAction,
  LiveChannel,
  LiveConversation,
  LiveLane,
  LiveTicket,
  OrganizationalMemoryItem,
  PipelineRunTrace,
  PipelineStageName,
  PipelineStageRecord,
  RdfTriple,
  ShaclCheckResult,
  SparqlEvidenceResult,
} from '../../shared/livePipelineTypes.ts';
import { LiveDemoStore, liveDemoStore } from './liveDemoStore.ts';
import { sanitizeMediaUrl, sendTwilioWhatsAppMessage } from './twilioService.ts';

export interface ProcessGuestMessageInput {
  channel: LiveChannel;
  senderPhone?: string;
  guestId?: string;
  body: string;
  mediaUrl?: string;
  /** Optional isolated store for evaluation suite / unit tests */
  store?: LiveDemoStore;
  /** Skip external Gemini / Twilio / Cognee HTTP calls during deterministic unit tests */
  skipExternalCalls?: boolean;
  /** Skip tiny stage streaming pauses for fast batch evaluation runs */
  fastMode?: boolean;
}

interface ExtractedPayload {
  intent:
    | 'heating_issue'
    | 'heating_followup_still_broken'
    | 'heating_followup_fixed'
    | 'duplicate_charge'
    | 'lockout'
    | 'lockout_third_failure'
    | 'missed_cleaning'
    | 'info_parking'
    | 'info_wifi'
    | 'info_checkin_checkout'
    | 'safety_hazard'
    | 'general_request';
  lane: LiveLane;
  language: 'de' | 'en';
  sentiment: 'calm' | 'frustrated' | 'urgent' | 'positive';
  urgency: 'low' | 'medium' | 'high' | 'critical';
  mentionedAsset?: 'heating' | 'smart_lock' | 'router' | 'ac' | 'cleaning' | 'payment' | 'none';
  mentionedAmountEur?: number;
  summary: string;
}

const STAGE_META: Record<PipelineStageName, { order: number; label: string }> = {
  INGEST: { order: 1, label: '1. INGEST' },
  EXTRACT: { order: 2, label: '2. EXTRACT' },
  GROUND: { order: 3, label: '3. GROUND' },
  VALIDATE: { order: 4, label: '4. VALIDATE' },
  EVIDENCE: { order: 5, label: '5. EVIDENCE' },
  DECIDE: { order: 6, label: '6. DECIDE' },
  ACT_REPLY: { order: 7, label: '7. ACT & REPLY' },
  LEARN: { order: 8, label: '8. LEARN' },
};

const ALL_STAGES: PipelineStageName[] = [
  'INGEST',
  'EXTRACT',
  'GROUND',
  'VALIDATE',
  'EVIDENCE',
  'DECIDE',
  'ACT_REPLY',
  'LEARN',
];

function detectLanguage(text: string, fallback: 'de' | 'en'): 'de' | 'en' {
  const lower = text.toLowerCase();
  const germanSignals = [
    'heizung',
    'eiskalt',
    'funktioniert nicht',
    'kalt',
    'doppelt',
    'abgebucht',
    'türcode',
    'tuer',
    'tür',
    'schloss',
    'wlan',
    'parken',
    'parkplatz',
    'gereinigt',
    'sauber',
    'danke',
    'funktioniert wieder',
    'warm',
    'immer noch',
    'bitte',
    'wohnung',
    'gasgeruch',
    'rauch',
    'wo kann ich',
    'passwort',
    'können',
    'nicht',
    'es ist',
  ];
  const englishSignals = [
    'heating',
    'cold',
    'charged twice',
    'duplicate',
    'double charge',
    'door code',
    'locked out',
    'lock',
    'where can i park',
    'parking',
    'wi-fi',
    'wifi',
    'password',
    'not cleaned',
    'cleaning',
    'dirty',
    'still broken',
    'works now',
    'fixed',
    'thank you',
    'gas smell',
    'smoke',
  ];

  const deHits = germanSignals.filter((s) => lower.includes(s)).length;
  const enHits = englishSignals.filter((s) => lower.includes(s)).length;
  if (deHits > enHits) return 'de';
  if (enHits > deHits) return 'en';
  return fallback;
}

function deterministicExtract(
  text: string,
  conversation: LiveConversation,
  hasMedia: boolean
): ExtractedPayload {
  const lower = text.toLowerCase();
  const language = detectLanguage(text, conversation.guestLanguage);

  // Safety hazard check (POL-SAFE-01)
  if (/(gas\s*smell|smell\s*gas|gasgeruch|smoke|rauch|fire|feuer|sparks|funken)/i.test(lower)) {
    return {
      intent: 'safety_hazard',
      lane: 'urgent',
      language,
      sentiment: 'urgent',
      urgency: 'critical',
      mentionedAsset: 'heating',
      summary: 'Potential safety hazard reported by guest; immediate human escalation required.',
    };
  }

  // UC2: Duplicate payment / charged twice
  if (
    /(charged\s*twice|double\s*charge|duplicate\s*(charge|payment|booking)|doppelt\s*(abgebucht|belastet|berechnet)|zweimal\s*(bezahlt|abgebucht)|412)/i.test(
      lower
    )
  ) {
    return {
      intent: 'duplicate_charge',
      lane: 'problem',
      language,
      sentiment: 'frustrated',
      urgency: 'high',
      mentionedAsset: 'payment',
      mentionedAmountEur: 412,
      summary: 'Guest reports duplicate booking payment charge; financial verification required.',
    };
  }

  // UC4: Missed cleaning / apartment not cleaned
  if (
    /(not\s*clean|wasn't\s*clean|was\s*not\s*clean|missed\s*clean|cleaning\s*missed|dirty|uncleaned|nicht\s*gereinigt|reinigung\s*(verpasst|ausgefallen|nicht\s*da)|unclean|apt\s*204.*clean|204.*clean)/i.test(
      lower
    )
  ) {
    return {
      intent: 'missed_cleaning',
      lane: 'problem',
      language,
      sentiment: 'urgent',
      urgency: 'high',
      mentionedAsset: 'cleaning',
      summary: 'Missed apartment cleaning reported ahead of upcoming guest check-in.',
    };
  }

  // UC3: Lockout & 3rd attempt follow-up
  if (
    /(door\s*code|smart\s*lock|locked\s*out|pin\s*(code)?\s*(doesn't|does\s*not|didn't|won't|not)\s*work|keypad|türcode|tuer|tür\s*geht\s*nicht|ausgesperrt|code\s*(funktioniert|klappt)\s*nicht|backup\s*(pin|code)\s*(still|also|failed|doesn't|nicht))/i.test(
      lower
    )
  ) {
    const isThirdAttempt =
      conversation.backupPinIssued ||
      /(3rd|third|dritte|still\s*(won't|doesn't|not|failed)|backup\s*(pin|code)\s*(failed|didn't|doesn't|nicht)|immer\s*noch\s*nicht\s*auf)/i.test(
        lower
      );
    return {
      intent: isThirdAttempt ? 'lockout_third_failure' : 'lockout',
      lane: isThirdAttempt ? 'urgent' : 'problem',
      language,
      sentiment: 'urgent',
      urgency: isThirdAttempt ? 'critical' : 'high',
      mentionedAsset: 'smart_lock',
      summary: isThirdAttempt
        ? 'Third failed smart lock attempt after backup PIN; immediate live human call required.'
        : 'Guest unable to open smart lock with door PIN.',
    };
  }

  // UC1: Heating multi-turn follow-ups (confirm fixed vs still broken/photo)
  if (
    conversation.activeUseCase === 'UC1_HEATING' ||
    /(heizung|heating|thermostat|radiator|vaillant|boiler|warm\s*now|eiskalt|f28)/i.test(lower)
  ) {
    const isFixed =
      /(works\s*now|working\s*now|it\s*worked|fixed|warm\s*now|getting\s*warm|funktioniert\s*wieder|klappt\s*wieder|wird\s*warm|es\s*ist\s*warm|alles\s*gut|behoben)/i.test(
        lower
      );
    if (isFixed) {
      return {
        intent: 'heating_followup_fixed',
        lane: 'request',
        language,
        sentiment: 'positive',
        urgency: 'low',
        mentionedAsset: 'heating',
        summary: 'Guest confirmed heating is working again after reset procedure.',
      };
    }

    const isStillBroken =
      conversation.heatingResetSent &&
      (hasMedia ||
        /(still|immer\s*noch|didn't\s*work|doesn't\s*work|klappt\s*nicht|funktioniert\s*nicht|photo|foto|bild|f28|red\s*light|rotes\s*licht|tried\s*reset|reset\s*gemacht|gemacht)/i.test(
          lower
        ));
    if (isStillBroken) {
      return {
        intent: 'heating_followup_still_broken',
        lane: 'problem',
        language,
        sentiment: 'frustrated',
        urgency: 'high',
        mentionedAsset: 'heating',
        summary: 'Heating remains faulty after 3-step reset; dispatch on-call technician.',
      };
    }

    if (
      /(heizung|heating|thermostat|radiator|vaillant|boiler|eiskalt|freezing|cold\s*(in|apartment|here)|kalt)/i.test(
        lower
      )
    ) {
      return {
        intent: 'heating_issue',
        lane: 'problem',
        language,
        sentiment: 'frustrated',
        urgency: 'high',
        mentionedAsset: 'heating',
        summary: 'Guest reports heating not working in apartment.',
      };
    }
  }

  // UC5: Info queries (parking, Wi-Fi, check-in/out)
  if (/(park|parking|garage|parkplatz|parken|auto\s*abstellen)/i.test(lower)) {
    return {
      intent: 'info_parking',
      lane: 'info',
      language,
      sentiment: 'calm',
      urgency: 'low',
      mentionedAsset: 'none',
      summary: 'Guest asking for apartment parking instructions.',
    };
  }
  if (/(wi-?fi|wlan|internet|password|passwort|router|network)/i.test(lower)) {
    return {
      intent: 'info_wifi',
      lane: 'info',
      language,
      sentiment: 'calm',
      urgency: 'low',
      mentionedAsset: 'router',
      summary: 'Guest asking for apartment Wi-Fi credentials.',
    };
  }
  if (/(check-?in|check-?out|checkout|arrival|abreise|anreise|address|adresse)/i.test(lower)) {
    return {
      intent: 'info_checkin_checkout',
      lane: 'info',
      language,
      sentiment: 'calm',
      urgency: 'low',
      mentionedAsset: 'none',
      summary: 'Guest asking for stay check-in/check-out or address details.',
    };
  }

  return {
    intent: 'general_request',
    lane: 'request',
    language,
    sentiment: 'calm',
    urgency: 'low',
    mentionedAsset: 'none',
    summary: 'General stay request from guest.',
  };
}

async function runGeminiExtractor(
  text: string,
  conversation: LiveConversation,
  hasMedia: boolean,
  skipExternalCalls: boolean
): Promise<{
  extracted: ExtractedPayload;
  source: 'gemini_live' | 'deterministic_fallback';
  notice?: string;
}> {
  const baseline = deterministicExtract(text, conversation, hasMedia);
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();

  if (skipExternalCalls || !apiKey) {
    return {
      extracted: baseline,
      source: 'deterministic_fallback',
      notice: skipExternalCalls
        ? 'Deterministic mode enabled for test execution.'
        : 'GEMINI_API_KEY not configured; used structured ontology extractor fallback.',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4200);

    const prompt = `Classify this hospitality guest message into structured JSON.
Conversation state: activeUseCase=${conversation.activeUseCase ?? 'none'}, heatingResetSent=${Boolean(conversation.heatingResetSent)}, backupPinIssued=${Boolean(conversation.backupPinIssued)}, hasAttachedPhoto=${hasMedia}.
Guest message: "${text.slice(0, 800)}"

Rules:
- intent must be one of: heating_issue, heating_followup_still_broken, heating_followup_fixed, duplicate_charge, lockout, lockout_third_failure, missed_cleaning, info_parking, info_wifi, info_checkin_checkout, safety_hazard, general_request.
- lane must be one of: info, request, problem, urgent.
- language must be 'de' (German) or 'en' (English) matching the guest message.
- If heatingResetSent is true and the guest says it still doesn't work or sends a thermostat photo, return intent='heating_followup_still_broken'.
- If backupPinIssued is true and the guest says the code still fails, return intent='lockout_third_failure' and lane='urgent'.`;

    const callPromise = ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            lane: { type: Type.STRING },
            language: { type: Type.STRING },
            sentiment: { type: Type.STRING },
            urgency: { type: Type.STRING },
            mentionedAsset: { type: Type.STRING },
            summary: { type: Type.STRING },
          },
          required: ['intent', 'lane', 'language', 'sentiment', 'urgency', 'summary'],
        },
      },
    });

    const response = await Promise.race([
      callPromise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini extraction timeout (4.2s)')), 4200)
      ),
    ]);
    clearTimeout(timeout);

    const rawText = response.text;
    if (!rawText) {
      throw new Error('Empty JSON payload from Gemini.');
    }

    const parsed = JSON.parse(rawText) as Partial<ExtractedPayload>;
    const validIntents: ExtractedPayload['intent'][] = [
      'heating_issue',
      'heating_followup_still_broken',
      'heating_followup_fixed',
      'duplicate_charge',
      'lockout',
      'lockout_third_failure',
      'missed_cleaning',
      'info_parking',
      'info_wifi',
      'info_checkin_checkout',
      'safety_hazard',
      'general_request',
    ];
    const validLanes: LiveLane[] = ['info', 'request', 'problem', 'urgent'];

    const intent = validIntents.includes(parsed.intent as ExtractedPayload['intent'])
      ? (parsed.intent as ExtractedPayload['intent'])
      : baseline.intent;
    const lane = validLanes.includes(parsed.lane as LiveLane)
      ? (parsed.lane as LiveLane)
      : baseline.lane;
    const language: 'de' | 'en' =
      parsed.language === 'de' || parsed.language === 'en' ? parsed.language : baseline.language;

    return {
      extracted: {
        intent,
        lane,
        language,
        sentiment: (parsed.sentiment as ExtractedPayload['sentiment']) || baseline.sentiment,
        urgency: (parsed.urgency as ExtractedPayload['urgency']) || baseline.urgency,
        mentionedAsset:
          (parsed.mentionedAsset as ExtractedPayload['mentionedAsset']) || baseline.mentionedAsset,
        mentionedAmountEur: baseline.mentionedAmountEur,
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : baseline.summary,
      },
      source: 'gemini_live',
    };
  } catch (err) {
    return {
      extracted: baseline,
      source: 'deterministic_fallback',
      notice: `Gemini fallback active: ${err instanceof Error ? err.message : 'unreachable'}`,
    };
  }
}

async function syncToCogneeIfConfigured(
  item: OrganizationalMemoryItem,
  skipExternalCalls: boolean
): Promise<{ synced: boolean; status: string }> {
  const url = (process.env.COGNEE_API_URL ?? '').trim();
  const key = (process.env.COGNEE_API_KEY ?? '').trim();
  if (skipExternalCalls || !url || !key) {
    return {
      synced: false,
      status: 'Stored in local organizational memory (set COGNEE_API_URL & COGNEE_API_KEY for live Cognee sync)',
    };
  }

  try {
    const endpoint = `${url.replace(/\/+$/, '')}/api/v1/add`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        datasetName: 'arbio_live_ontology_memory',
        data: JSON.stringify(item),
      }),
    });
    if (!res.ok) {
      return {
        synced: false,
        status: `Stored locally (Cognee HTTP ${res.status})`,
      };
    }
    return { synced: true, status: 'Synced live to Cognee memory graph' };
  } catch (err) {
    return {
      synced: false,
      status: `Stored locally (Cognee error: ${err instanceof Error ? err.message : 'network'})`,
    };
  }
}

/** Ensures every outgoing guest reply asks at most ONE question. */
function enforceSingleQuestion(reply: string): string {
  const firstQ = reply.indexOf('?');
  if (firstQ === -1) return reply;
  const secondQ = reply.indexOf('?', firstQ + 1);
  if (secondQ === -1) return reply;
  return reply.slice(0, firstQ + 1) + reply.slice(firstQ + 1).replace(/\?/g, '.');
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function processGuestMessage(
  input: ProcessGuestMessageInput
): Promise<PipelineRunTrace> {
  const store = input.store ?? liveDemoStore;
  const skipExternal = Boolean(input.skipExternalCalls);
  const fastMode = Boolean(input.fastMode || skipExternal);
  const runStartedAt = Date.now();
  const cleanBody = input.body.trim().slice(0, 1800);
  const safeMediaUrl = sanitizeMediaUrl(input.mediaUrl);

  // Resolve guest & conversation from seeded DB
  let guest = input.guestId ? store.getGuest(input.guestId) : undefined;
  let mappedViaFallback = false;
  if (!guest && input.senderPhone) {
    const lookup = store.findGuestByPhone(input.senderPhone);
    guest = lookup.guest;
    mappedViaFallback = lookup.mappedViaFallback;
  }
  if (!guest) {
    guest = store.data.guests[0];
    mappedViaFallback = true;
  }

  // If message explicitly mentions Apt 204 cleaning while sent from another thread, ground to Apt 204 cleanly
  const mentionsApt204Cleaning =
    /(204|cleaning|gereinigt|reinigung)/i.test(cleanBody) &&
    /(not\s*clean|missed|nicht\s*gereinigt|dirty|ausgefallen)/i.test(cleanBody);

  const initialBooking = store.getBookingForGuest(guest.id) ?? store.data.bookings[0];
  const targetBooking = mentionsApt204Cleaning
    ? store.data.bookings.find((b) => b.propertyId === 'apt204') ?? initialBooking
    : initialBooking;
  const property = store.getProperty(targetBooking.propertyId) ?? store.data.properties[0];
  const conversation = store.getConversationForGuest(guest.id);
  conversation.channel = input.channel;

  const traceId = store.nextId('trace');
  const nowIso = new Date().toISOString();

  // Append inbound guest message immediately and broadcast
  const inboundMsg = {
    id: store.nextId('msg'),
    conversationId: conversation.id,
    sender: 'guest' as const,
    senderName: guest.name,
    channel: input.channel,
    language: detectLanguage(cleanBody, guest.language),
    text: cleanBody,
    mediaUrl: safeMediaUrl,
    timestamp: nowIso,
    traceId,
  };
  conversation.messages.push(inboundMsg);
  conversation.updatedAt = nowIso;

  const stages: PipelineStageRecord[] = ALL_STAGES.map((stage) => ({
    stage,
    order: STAGE_META[stage].order,
    label: STAGE_META[stage].label,
    status: 'pending',
    startedAt: nowIso,
    durationMs: 0,
    summary: 'Waiting...',
    data: {},
  }));

  const trace: PipelineRunTrace = {
    id: traceId,
    conversationId: conversation.id,
    guestId: guest.id,
    guestName: guest.name,
    bookingId: targetBooking.id,
    propertyId: property.id,
    propertyName: property.name,
    channel: input.channel,
    language: inboundMsg.language,
    lane: 'problem',
    useCase: 'CLASSIFYING',
    inputMessage: cleanBody,
    inputMediaUrl: safeMediaUrl,
    startedAt: nowIso,
    firstReplyMs: 0,
    totalDurationMs: 0,
    extractorSource: 'deterministic_fallback',
    stages,
    triples: [],
    shaclChecks: [],
    finalReply: '',
    decisionSummary: '',
    requiresHumanApproval: false,
    upsellsPaused: targetBooking.upsellsPaused,
  };

  store.data.traces.unshift(trace);
  store.broadcast('trace:started', { trace, message: inboundMsg, conversation });

  const runStage = async (
    name: PipelineStageName,
    fn: () => Promise<{ summary: string; data: Record<string, unknown>; status?: 'completed' | 'warning' }>
  ) => {
    const idx = stages.findIndex((s) => s.stage === name);
    const stageStart = Date.now();
    stages[idx].status = 'running';
    stages[idx].startedAt = new Date().toISOString();
    store.broadcast('stage:updated', { traceId, stage: stages[idx], trace });

    if (!fastMode) {
      await delay(90);
    }

    const result = await fn();
    const durationMs = Math.max(1, Date.now() - stageStart);
    stages[idx].status = result.status ?? 'completed';
    stages[idx].completedAt = new Date().toISOString();
    stages[idx].durationMs = durationMs;
    stages[idx].summary = result.summary;
    stages[idx].data = result.data;
    store.broadcast('stage:updated', { traceId, stage: stages[idx], trace });
  };

  // --------------------------------------------------------------------------
  // STAGE 1: INGEST
  // --------------------------------------------------------------------------
  await runStage('INGEST', async () => {
    const detectedLang = inboundMsg.language;
    return {
      summary: `Ingested via ${input.channel === 'whatsapp' ? 'WhatsApp (Twilio)' : 'In-App Guest Phone'} · ${guest!.name} (${detectedLang.toUpperCase()})${safeMediaUrl ? ' · +1 photo' : ''}`,
      data: {
        channel: input.channel,
        senderPhone: input.senderPhone ?? guest!.phone,
        mappedGuest: guest!.ontologyUri,
        mappedViaDemoFallback: mappedViaFallback,
        language: detectedLang,
        rawText: cleanBody,
        mediaUrl: safeMediaUrl ?? null,
      },
    };
  });

  // --------------------------------------------------------------------------
  // STAGE 2: EXTRACT (Gemini gemini-4-hydrogen LOW thinking + deterministic fallback)
  // --------------------------------------------------------------------------
  let extracted!: ExtractedPayload;
  await runStage('EXTRACT', async () => {
    const extResult = await runGeminiExtractor(
      cleanBody,
      conversation,
      Boolean(safeMediaUrl),
      skipExternal
    );
    extracted = extResult.extracted;
    trace.lane = extracted.lane;
    trace.language = extracted.language;
    trace.extractorSource = extResult.source;
    trace.extractorNotice = extResult.notice;
    conversation.guestLanguage = extracted.language;

    return {
      summary: `Intent: ${extracted.intent} · Lane: ${extracted.lane.toUpperCase()} · Sentiment: ${extracted.sentiment} · Urgency: ${extracted.urgency} (${extResult.source === 'gemini_live' ? 'Gemini 4 LOW' : 'Structured fallback'})`,
      status: extResult.source === 'gemini_live' ? 'completed' : 'completed',
      data: {
        model: extResult.source === 'gemini_live' ? 'gemini-4-hydrogen (ThinkingLevel.LOW)' : 'deterministic_fallback',
        notice: extResult.notice ?? null,
        extracted,
      },
    };
  });

  // Determine canonical Use Case tag
  const useCaseMap: Record<ExtractedPayload['intent'], string> = {
    heating_issue: 'UC1_HEATING',
    heating_followup_still_broken: 'UC1_HEATING',
    heating_followup_fixed: 'UC1_HEATING',
    duplicate_charge: 'UC2_DOUBLE_CHARGE',
    lockout: 'UC3_LOCKOUT',
    lockout_third_failure: 'UC3_LOCKOUT',
    missed_cleaning: 'UC4_CLEANING',
    info_parking: 'UC5_INFO',
    info_wifi: 'UC5_INFO',
    info_checkin_checkout: 'UC5_INFO',
    safety_hazard: 'SAFETY',
    general_request: 'UC5_INFO',
  };
  const useCase = useCaseMap[extracted.intent];
  trace.useCase = useCase;

  // --------------------------------------------------------------------------
  // STAGE 3: GROUND (Map entities to real ontology classes & seeded DB IDs + RDF triples)
  // --------------------------------------------------------------------------
  let groundedAsset = store.data.assets.find((a) => a.propertyId === property.id);
  const heatingAsset = store.data.assets.find(
    (a) => a.propertyId === property.id && a.type === 'heating'
  );
  const lockAsset = store.data.assets.find(
    (a) => a.propertyId === property.id && a.type === 'smart_lock'
  );
  const routerAsset = store.data.assets.find(
    (a) => a.propertyId === property.id && a.type === 'router'
  );
  const cleaningRecord = store.data.cleaningRecords.find((c) => c.propertyId === 'apt204');
  const duplicatePayments = store.data.payments.filter(
    (p) => p.bookingId === targetBooking.id && p.amountEur === 412
  );
  const jonasTech = store.data.technicians.find((t) => t.id === 'tech-jonas')!;

  await runStage('GROUND', async () => {
    const triples: RdfTriple[] = [
      {
        subject: guest!.ontologyUri,
        predicate: 'hasBooking',
        object: targetBooking.ontologyUri,
        subjectType: 'Guest',
        objectType: 'Booking',
      },
      {
        subject: targetBooking.ontologyUri,
        predicate: 'locatedAt',
        object: property.ontologyUri,
        subjectType: 'Booking',
        objectType: 'Property',
      },
    ];

    if (useCase === 'UC1_HEATING' && heatingAsset) {
      groundedAsset = heatingAsset;
      triples.push(
        {
          subject: property.ontologyUri,
          predicate: 'hasAsset',
          object: heatingAsset.ontologyUri,
          subjectType: 'Property',
          objectType: 'Asset',
        },
        {
          subject: 'Issue:HeatingFault',
          predicate: 'affectsAsset',
          object: heatingAsset.ontologyUri,
          subjectType: 'Issue',
          objectType: 'Asset',
        }
      );
    } else if (useCase === 'UC2_DOUBLE_CHARGE') {
      const targetPayments =
        duplicatePayments.length > 0
          ? duplicatePayments
          : store.data.payments.filter((p) => p.amountEur === 412);
      for (const p of targetPayments) {
        triples.push({
          subject: targetBooking.ontologyUri,
          predicate: 'hasPayment',
          object: p.ontologyUri,
          subjectType: 'Booking',
          objectType: 'Payment',
        });
      }
      triples.push({
        subject: 'Issue:DuplicateCharge',
        predicate: 'governedBy',
        object: 'Policy:POL-FIN-01',
        subjectType: 'Issue',
        objectType: 'Policy',
      });
    } else if (useCase === 'UC3_LOCKOUT' && lockAsset) {
      groundedAsset = lockAsset;
      triples.push(
        {
          subject: property.ontologyUri,
          predicate: 'hasAsset',
          object: lockAsset.ontologyUri,
          subjectType: 'Property',
          objectType: 'Asset',
        },
        {
          subject: 'Issue:LockoutAccess',
          predicate: 'affectsAsset',
          object: lockAsset.ontologyUri,
          subjectType: 'Issue',
          objectType: 'Asset',
        }
      );
    } else if (useCase === 'UC4_CLEANING' && cleaningRecord) {
      triples.push(
        {
          subject: 'Property:BerlinApt204',
          predicate: 'hasCleaningRecord',
          object: cleaningRecord.ontologyUri,
          subjectType: 'Property',
          objectType: 'Issue',
        },
        {
          subject: cleaningRecord.ontologyUri,
          predicate: 'assignedProvider',
          object: 'Provider:BerlinSparkleGmbH',
          subjectType: 'Issue',
          objectType: 'Provider',
        }
      );
    } else if (useCase === 'UC5_INFO' && extracted.intent === 'info_wifi' && routerAsset) {
      groundedAsset = routerAsset;
      triples.push({
        subject: property.ontologyUri,
        predicate: 'hasAsset',
        object: routerAsset.ontologyUri,
        subjectType: 'Property',
        objectType: 'Asset',
      });
    } else if (useCase === 'SAFETY') {
      triples.push({
        subject: 'Issue:SafetyHazard',
        predicate: 'governedBy',
        object: 'Policy:POL-SAFE-01',
        subjectType: 'Issue',
        objectType: 'Policy',
      });
    }

    trace.triples = triples;
    const groundedEntities = Array.from(
      new Set(triples.flatMap((t) => [t.subject, t.object]))
    );

    return {
      summary: `Grounded ${groundedEntities.length} entities · ${triples.length} RDF triples (${groundedEntities.slice(0, 3).join(', ')})`,
      data: {
        groundedEntities,
        triples,
        propertyCode: property.code,
        bookingId: targetBooking.id,
        assetUri: groundedAsset?.ontologyUri ?? null,
      },
    };
  });

  // --------------------------------------------------------------------------
  // STAGE 4: VALIDATE (SHACL-style structural & policy constraints)
  // --------------------------------------------------------------------------
  let requiresHumanApproval = false;
  await runStage('VALIDATE', async () => {
    const checks: ShaclCheckResult[] = [
      {
        shapeId: 'sh:BookingActiveShape',
        label: 'Booking exists & active',
        passed: Boolean(targetBooking && targetBooking.status !== 'checked_out'),
        detail: `${targetBooking.ontologyUri} status = ${targetBooking.status}`,
        severity: 'violation',
      },
      {
        shapeId: 'sh:GuestOwnsBookingShape',
        label: 'Guest owns booking / property access',
        passed:
          targetBooking.guestId === guest!.id ||
          (useCase === 'UC4_CLEANING' && property.id === 'apt204'),
        detail: `${guest!.ontologyUri} verified for ${property.ontologyUri}`,
        severity: 'violation',
      },
    ];

    if (useCase === 'UC1_HEATING' && heatingAsset) {
      checks.push({
        shapeId: 'sh:AssetPropertyShape',
        label: 'Heating asset belongs to property',
        passed: heatingAsset.propertyId === property.id,
        detail: `${heatingAsset.ontologyUri} linked to ${property.ontologyUri}`,
        severity: 'violation',
      });
    } else if (useCase === 'UC3_LOCKOUT' && lockAsset) {
      checks.push({
        shapeId: 'sh:AssetPropertyShape',
        label: 'Smart lock belongs to property',
        passed: lockAsset.propertyId === property.id,
        detail: `${lockAsset.ontologyUri} linked to ${property.ontologyUri}`,
        severity: 'violation',
      });
    } else if (useCase === 'UC2_DOUBLE_CHARGE') {
      requiresHumanApproval = true;
      checks.push({
        shapeId: 'sh:PolicyFinancialCapShape',
        label: 'POL-FIN-01 cap (€150) — Human approval gate',
        passed: false,
        detail: 'Refund €412.00 > €150.00 autonomous limit → Human Approval required before refund executes.',
        severity: 'warning',
      });
    } else if (useCase === 'SAFETY') {
      requiresHumanApproval = true;
      checks.push({
        shapeId: 'sh:SafetyEscalationShape',
        label: 'POL-SAFE-01 immediate human escalation',
        passed: false,
        detail: 'Safety hazard detected → Autonomous handling blocked; immediate human escalation triggered.',
        severity: 'violation',
      });
    }

    const basicFailureOpen =
      extracted.lane === 'problem' ||
      extracted.lane === 'urgent' ||
      useCase === 'UC4_CLEANING';
    checks.push({
      shapeId: 'sh:FixDelightEarnGateShape',
      label: 'Fix → Delight → Earn upsell gate',
      passed: true,
      detail: basicFailureOpen
        ? 'Basic issue open → All paid upsells paused automatically.'
        : 'All Basic expectations healthy → Delight & Earn eligible.',
      severity: 'info',
    });

    trace.shaclChecks = checks;
    const passedCount = checks.filter((c) => c.passed).length;
    const hasPolicyGate = checks.some((c) => !c.passed);

    return {
      summary: hasPolicyGate
        ? `${passedCount}/${checks.length} SHACL shapes passed · Policy gate triggered (Human Approval required)`
        : `${passedCount}/${checks.length} SHACL shapes passed · All constraints valid`,
      status: hasPolicyGate ? 'warning' : 'completed',
      data: { checks },
    };
  });

  // --------------------------------------------------------------------------
  // STAGE 5: EVIDENCE (SPARQL-style competency query against seeded DB)
  // --------------------------------------------------------------------------
  let evidence!: SparqlEvidenceResult;
  await runStage('EVIDENCE', async () => {
    if (useCase === 'UC1_HEATING' && heatingAsset) {
      evidence = {
        queryName: 'CQ-HEAT-01: Asset Reset SOP & On-Call HVAC Technician',
        sparqlQuery: `SELECT ?asset ?model ?stepsCount ?techName ?etaMin WHERE {
  <${property.ontologyUri}> arbio:hasAsset ?asset .
  ?asset a arbio:HeatingAsset ; arbio:model ?model ; arbio:resetSteps ?stepsCount .
  ?tech a arbio:Technician ; arbio:specialty "heating" ; arbio:onCall true ; arbio:etaMinutes ?etaMin .
}`,
        rows: [
          {
            asset: heatingAsset.ontologyUri,
            model: heatingAsset.model,
            resetSteps: heatingAsset.resetProcedure?.length ?? 3,
            technician: jonasTech.name,
            etaMinutes: jonasTech.etaMinutes,
            onCall: jonasTech.onCall,
          },
        ],
        summary: `Found ${heatingAsset.model} (3-step reset procedure) and on-call technician ${jonasTech.name} (ETA ${jonasTech.etaMinutes} min).`,
      };
    } else if (useCase === 'UC2_DOUBLE_CHARGE') {
      const matched = store.data.payments.filter(
        (p) => p.bookingId === 'BK-2026-1042' && p.amountEur === 412
      );
      evidence = {
        queryName: 'CQ-FIN-02: Duplicate Payments Within 10 Minutes',
        sparqlQuery: `SELECT ?p1 ?p2 ?amount ?cardLast4 ?gapMinutes WHERE {
  <Booking:BK-2026-1042> arbio:hasPayment ?p1, ?p2 .
  ?p1 arbio:amountEur ?amount ; arbio:cardLast4 ?cardLast4 ; arbio:timestamp ?t1 .
  ?p2 arbio:amountEur ?amount ; arbio:cardLast4 ?cardLast4 ; arbio:timestamp ?t2 .
  FILTER(?p1 != ?p2 && ABS(?t2 - ?t1) <= 600)
}`,
        rows: matched.map((p, idx) => ({
          paymentId: p.id,
          bookingId: p.bookingId,
          amountEur: p.amountEur,
          cardLast4: p.cardLast4,
          status: p.status,
          gapMinutes: idx === 0 ? 0 : 2,
        })),
        summary: `Confirmed ${matched.length} identical charges of €412.00 on card ending 4417 (2 minutes apart).`,
      };
    } else if (useCase === 'UC3_LOCKOUT') {
      // If third failure, append the 3rd failed attempt event now
      if (extracted.intent === 'lockout_third_failure') {
        store.data.lockEvents.push({
          id: store.nextId('lock-ev'),
          assetId: lockAsset?.id ?? 'asset-smartlock-apt108',
          propertyId: property.id,
          bookingId: targetBooking.id,
          result: 'failed_pin',
          minutesAgo: 0,
          timestamp: new Date().toISOString(),
          note: '3rd failed PIN entry reported after backup PIN issued.',
        });
      }
      const failedEvents = store.data.lockEvents.filter(
        (e) => e.propertyId === property.id && e.result === 'failed_pin' && e.minutesAgo <= 5
      );
      evidence = {
        queryName: 'CQ-LOCK-03: Failed Smart Lock PIN Attempts (Last 5 Min)',
        sparqlQuery: `SELECT ?event ?result ?minutesAgo ?backupPin WHERE {
  <${lockAsset?.ontologyUri ?? 'Asset:SmartLock#apt108'}> arbio:hasLockEvent ?event ;
      arbio:backupPin ?backupPin .
  ?event arbio:result "failed_pin" ; arbio:minutesAgo ?minutesAgo .
  FILTER(?minutesAgo <= 5)
}`,
        rows: failedEvents.map((e) => ({
          eventId: e.id,
          result: e.result,
          minutesAgo: e.minutesAgo,
          backupPinAvailable: lockAsset?.backupPin ?? '884291#',
        })),
        summary: `Found ${failedEvents.length} failed PIN attempts in the last 5 minutes on ${lockAsset?.ontologyUri ?? 'Asset:SmartLock#apt108'}.`,
      };
    } else if (useCase === 'UC4_CLEANING' && cleaningRecord) {
      evidence = {
        queryName: 'CQ-CLN-04: Missed Cleaning & Provider 30-Day Pattern',
        sparqlQuery: `SELECT ?record ?status ?provider ?misses30d ?nextArrival ?backupCleaner WHERE {
  <Property:BerlinApt204> arbio:hasCleaningRecord ?record .
  ?record arbio:status "missed" ; arbio:provider ?provider ;
          arbio:providerMissesLast30Days ?misses30d ;
          arbio:nextGuestArrivalTime ?nextArrival ;
          arbio:backupCleaner ?backupCleaner .
}`,
        rows: [
          {
            recordId: cleaningRecord.id,
            status: cleaningRecord.status,
            provider: cleaningRecord.providerName,
            missesIn30Days: cleaningRecord.providerMissesLast30Days,
            nextArrival: cleaningRecord.nextGuestArrivalTime,
            backupCleaner: `${cleaningRecord.backupCleanerName} (${cleaningRecord.backupCleanerCompany})`,
            protectedRevenueEur: cleaningRecord.protectedRevenueEur,
          },
        ],
        summary: `Cleaning ${cleaningRecord.id} = missed (${cleaningRecord.providerName}: ${cleaningRecord.providerMissesLast30Days}rd miss in 30 days). Backup cleaner available before ${cleaningRecord.nextGuestArrivalTime}.`,
      };
    } else if (useCase === 'SAFETY') {
      evidence = {
        queryName: 'CQ-SAFE-01: Mandatory Safety Escalation Policy',
        sparqlQuery: `SELECT ?policy ?rule ?requiresHuman WHERE {
  <Policy:POL-SAFE-01> arbio:rule ?rule ; arbio:requiresHumanApproval ?requiresHuman .
}`,
        rows: [
          {
            policyId: 'POL-SAFE-01',
            requiresHuman: true,
            escalationChannel: 'Emergency Ops Phone Bridge',
          },
        ],
        summary: 'POL-SAFE-01 matched: mandatory immediate human escalation.',
      };
    } else {
      evidence = {
        queryName: 'CQ-INFO-05: Verified Property Stay Facts',
        sparqlQuery: `SELECT ?property ?wifiNetwork ?wifiPassword ?parking ?checkOut WHERE {
  <${property.ontologyUri}> arbio:wifiNetwork ?wifiNetwork ;
      arbio:wifiPassword ?wifiPassword ;
      arbio:parkingDetails ?parking ;
      arbio:checkOutTime ?checkOut .
}`,
        rows: [
          {
            property: property.name,
            wifiNetwork: property.wifiNetwork,
            wifiPassword: property.wifiPassword,
            parking: property.parkingDetails,
            checkOutTime: property.checkOutTime,
          },
        ],
        summary: `Retrieved grounded property record for ${property.name} (Wi-Fi + parking + check-in/out).`,
      };
    }

    trace.evidence = evidence;
    return {
      summary: `${evidence.queryName} → ${evidence.rows.length} row(s): ${evidence.summary}`,
      data: {
        queryName: evidence.queryName,
        sparqlQuery: evidence.sparqlQuery,
        rows: evidence.rows,
      },
    };
  });

  // --------------------------------------------------------------------------
  // STAGE 6: DECIDE (Fix -> Delight -> Earn, policy gates, upsell pause)
  // --------------------------------------------------------------------------
  let decisionActionType:
    | 'heating_reset_guide'
    | 'heating_dispatch_tech'
    | 'heating_confirm_resolved'
    | 'refund_approval_card'
    | 'lockout_backup_pin'
    | 'lockout_human_call'
    | 'cleaning_dispatch_backup'
    | 'info_instant_reply'
    | 'safety_human_escalation' = 'info_instant_reply';
  let decisionSummary = '';

  await runStage('DECIDE', async () => {
    if (extracted.intent === 'safety_hazard') {
      decisionActionType = 'safety_human_escalation';
      requiresHumanApproval = true;
      targetBooking.upsellsPaused = true;
      targetBooking.upsellsPausedReason = 'Paused under POL-SAFE-01 (safety escalation active).';
      decisionSummary = 'FIX FIRST (POL-SAFE-01): Immediate human escalation, pause all upsells.';
    } else if (extracted.intent === 'heating_issue') {
      decisionActionType = 'heating_reset_guide';
      targetBooking.upsellsPaused = true;
      targetBooking.upsellsPausedReason = 'Paused under Fix → Delight → Earn (heating fault open).';
      decisionSummary =
        'FIX FIRST: Send Vaillant ecoTEC 3-step reset guide & ask once for thermostat photo; keep Jonas Becker on standby (ETA 35 min); pause all upsells.';
    } else if (extracted.intent === 'heating_followup_still_broken') {
      decisionActionType = 'heating_dispatch_tech';
      targetBooking.upsellsPaused = true;
      targetBooking.upsellsPausedReason = 'Paused while Jonas Becker resolves heating fault.';
      decisionSummary =
        'FIX FIRST: Dispatch on-call HVAC technician Jonas Becker (ETA 35 min); keep all upsells paused until comfort verified.';
    } else if (extracted.intent === 'heating_followup_fixed') {
      decisionActionType = 'heating_confirm_resolved';
      targetBooking.upsellsPaused = false;
      targetBooking.upsellsPausedReason = undefined;
      requiresHumanApproval = true; // Money/recovery gesture approval card for ops
      decisionSummary =
        'FIXED → DELIGHT: Close heating ticket, resume stay comfort, queue complimentary late checkout recovery gesture for 1-tap Ops approval.';
    } else if (extracted.intent === 'duplicate_charge') {
      decisionActionType = 'refund_approval_card';
      requiresHumanApproval = true;
      targetBooking.upsellsPaused = true;
      targetBooking.upsellsPausedReason = 'Paused while duplicate €412.00 charge is being refunded.';
      decisionSummary =
        'POL-FIN-01 GATE: Verified duplicate €412.00 charge (card 4417, 2 min apart). Amount > €150 → create Human Approval Card; pause upsells.';
    } else if (extracted.intent === 'lockout') {
      decisionActionType = 'lockout_backup_pin';
      targetBooking.upsellsPaused = true;
      targetBooking.upsellsPausedReason = 'Paused while guest smart lock entry is resolved.';
      decisionSummary =
        'FIX FIRST: 2 failed PINs verified in last 5 min → issue verified backup PIN 884291# + courtyard entrance photo guide; pause upsells.';
    } else if (extracted.intent === 'lockout_third_failure') {
      decisionActionType = 'lockout_human_call';
      requiresHumanApproval = true;
      targetBooking.upsellsPaused = true;
      targetBooking.upsellsPausedReason = 'Paused during immediate human lockout escalation.';
      decisionSummary =
        'POL-LOCK-01 ESCALATION: 3rd failed PIN attempt → immediate live human phone call escalation (no AI troubleshooting loop).';
    } else if (extracted.intent === 'missed_cleaning') {
      decisionActionType = 'cleaning_dispatch_backup';
      targetBooking.upsellsPaused = true;
      targetBooking.upsellsPausedReason = 'Paused until Apt 204 backup cleaning finishes before 15:00.';
      decisionSummary =
        'FIX FIRST + PROTECT REVENUE: Dispatch backup cleaner Klara Neumann (QuickClean Berlin) before 15:00 arrival; flag BerlinSparkle Cleaning GmbH (3/30 days); protect €390 stay.';
    } else {
      decisionActionType = 'info_instant_reply';
      decisionSummary =
        'INSTANT INFO: Answer directly from grounded property record + log ANTICIPATION MISS to push proactively 48h before arrival.';
    }

    conversation.upsellsPaused = targetBooking.upsellsPaused;
    trace.upsellsPaused = targetBooking.upsellsPaused;
    trace.requiresHumanApproval = requiresHumanApproval;
    trace.decisionSummary = decisionSummary;

    // Add Action node to RDF triples for the live Knowledge Graph
    trace.triples.push({
      subject: targetBooking.ontologyUri,
      predicate: 'triggersAction',
      object: `Action:${decisionActionType}`,
      subjectType: 'Booking',
      objectType: 'Action',
    });

    return {
      summary: decisionSummary,
      data: {
        decisionActionType,
        fixDelightEarnPhase:
          decisionActionType === 'info_instant_reply'
            ? 'DELIGHT'
            : decisionActionType === 'heating_confirm_resolved'
              ? 'DELIGHT'
              : 'FIX',
        upsellsPaused: targetBooking.upsellsPaused,
        requiresHumanApproval,
      },
    };
  });

  // --------------------------------------------------------------------------
  // STAGE 7: ACT & REPLY (Execute ticket/dispatch/approval + grounded reply)
  // --------------------------------------------------------------------------
  let finalReply = '';
  let finalReplyMediaUrl: string | undefined;
  let createdApproval: LiveApprovalAction | undefined;
  let createdTicket: LiveTicket | undefined;

  await runStage('ACT_REPLY', async () => {
    const lang = extracted.language;
    const ts = new Date().toISOString();

    if (decisionActionType === 'heating_reset_guide') {
      conversation.activeUseCase = 'UC1_HEATING';
      conversation.heatingResetSent = true;
      conversation.status = 'active';
      createdTicket = {
        id: store.nextId('TKT-HEAT'),
        ontologyUri: 'Ticket:HeatingApt108',
        bookingId: targetBooking.id,
        propertyId: property.id,
        guestId: guest!.id,
        category: 'heating',
        status: 'open',
        summary: `Vaillant ecoTEC heating fault at ${property.name} — 3-step reset guide sent.`,
        createdAt: ts,
      };
      store.data.tickets.unshift(createdTicket);

      finalReply =
        lang === 'de'
          ? `Es tut mir sehr leid, dass es in der ${property.name} kalt ist, ${guest!.name.split(' ')[0]}. Bitte versuche kurz diesen 3-Schritte-Reset am Vaillant ecoTEC Gerät: 1) Prüfe den Druck (sollte 1,2–1,8 bar sein), 2) halte die Reset-Taste (durchgestrichene Flamme) 3 Sekunden gedrückt, 3) stelle das Wandthermostat auf 21°C — unser Techniker Jonas Becker ist in Bereitschaft (Anfahrt 35 Min). Kannst du mir kurz ein Foto vom Thermostat-Display schicken, falls es nach 2 Minuten nicht warm wird?`
          : `I'm really sorry it's cold in ${property.name}, ${guest!.name.split(' ')[0]}. Please try this quick 3-step reset on the Vaillant ecoTEC unit: 1) check the pressure gauge is between 1.2–1.8 bar, 2) hold the crossed-flame Reset button for 3 seconds, 3) set the wall thermostat to 21°C — our on-call technician Jonas Becker is on standby (35 min ETA). Could you send a quick photo of the thermostat display if it doesn't warm up within 2 minutes?`;
    } else if (decisionActionType === 'heating_dispatch_tech') {
      conversation.activeUseCase = 'UC1_HEATING';
      conversation.status = 'active';
      const existingTicket = store.data.tickets.find(
        (t) => t.bookingId === targetBooking.id && t.category === 'heating' && t.status !== 'resolved'
      );
      if (existingTicket) {
        existingTicket.status = 'dispatched';
        existingTicket.assignedTo = jonasTech.name;
        existingTicket.etaMinutes = jonasTech.etaMinutes;
        createdTicket = existingTicket;
      } else {
        createdTicket = {
          id: store.nextId('TKT-HEAT'),
          ontologyUri: 'Ticket:HeatingApt108',
          bookingId: targetBooking.id,
          propertyId: property.id,
          guestId: guest!.id,
          category: 'heating',
          status: 'dispatched',
          summary: `Dispatched ${jonasTech.name} to ${property.name} for Vaillant ecoTEC repair.`,
          assignedTo: jonasTech.name,
          etaMinutes: jonasTech.etaMinutes,
          createdAt: ts,
        };
        store.data.tickets.unshift(createdTicket);
      }
      store.data.revenueProtectedEur += 140;

      finalReply =
        lang === 'de'
          ? `Danke für deine Rückmeldung, ${guest!.name.split(' ')[0]}. Ich habe unseren Heizungstechniker Jonas Becker (${jonasTech.company}) sofort für die ${property.name} losgeschickt — seine Ankunftszeit beträgt ca. 35 Minuten. Passt es dir, wenn Jonas direkt an deiner Tür klingelt?`
          : `Thank you for letting us know right away, ${guest!.name.split(' ')[0]}. I have dispatched our heating technician Jonas Becker (${jonasTech.company}) to ${property.name} now — his ETA is 35 minutes. Is it alright for Jonas to ring your apartment doorbell directly on arrival?`;
    } else if (decisionActionType === 'heating_confirm_resolved') {
      conversation.activeUseCase = 'UC1_HEATING';
      conversation.status = 'resolved';
      const existingTicket = store.data.tickets.find(
        (t) => t.bookingId === targetBooking.id && t.category === 'heating' && t.status !== 'resolved'
      );
      if (existingTicket) {
        existingTicket.status = 'resolved';
        existingTicket.resolvedAt = ts;
        createdTicket = existingTicket;
      }
      if (heatingAsset) {
        heatingAsset.status = 'operational';
      }

      createdApproval = {
        id: store.nextId('apr'),
        ontologyUri: 'Action:RecoveryLateCheckout',
        conversationId: conversation.id,
        traceId,
        bookingId: targetBooking.id,
        guestId: guest!.id,
        guestName: guest!.name,
        propertyName: property.name,
        actionType: 'recovery_gesture',
        policyId: 'POL-FDE-01',
        title: `Recovery Gesture · Complimentary Late Checkout (13:00) for ${guest!.name}`,
        description: `Heating resolved at ${property.name}. Offer complimentary late checkout (value €25) to turn recovery into lasting delight.`,
        amountEur: 25,
        status: 'pending',
        channel: input.channel,
        guestPhone: input.senderPhone ?? guest!.phone,
        guestLanguage: lang,
        createdAt: ts,
      };
      store.data.approvals.unshift(createdApproval);
      trace.approvalActionId = createdApproval.id;
      store.broadcast('approval:created', createdApproval);

      finalReply =
        lang === 'de'
          ? `Das freut mich sehr zu hören, ${guest!.name.split(' ')[0]} — ich schließe das Heizungsticket für die ${property.name} jetzt ab. Als kleines Dankeschön für deine Geduld habe ich unserem Team gerade einen kostenfreien Late Check-out bis 13:00 Uhr für dich vorgelegt und melde mich gleich mit der Bestätigung.`
          : `So glad to hear the apartment is warm again, ${guest!.name.split(' ')[0]} — I am closing the heating ticket for ${property.name} now. As a small thank-you for your patience, I have queued a complimentary 13:00 late checkout with our team and will confirm it shortly.`;
    } else if (decisionActionType === 'refund_approval_card') {
      conversation.activeUseCase = 'UC2_DOUBLE_CHARGE';
      conversation.status = 'awaiting_human';
      const dupPayment = store.data.payments.find((p) => p.id === 'PAY-412-B');
      if (dupPayment) {
        dupPayment.status = 'refund_pending_approval';
      }

      createdTicket = {
        id: store.nextId('TKT-FIN'),
        ontologyUri: 'Ticket:DuplicatePayment1042',
        bookingId: targetBooking.id,
        propertyId: property.id,
        guestId: guest!.id,
        category: 'billing',
        status: 'awaiting_approval',
        summary: 'Duplicate €412.00 charge verified (PAY-412-A & PAY-412-B, card 4417). Awaiting POL-FIN-01 approval.',
        createdAt: ts,
      };
      store.data.tickets.unshift(createdTicket);

      createdApproval = {
        id: store.nextId('apr'),
        ontologyUri: 'Action:RefundPAY412B',
        conversationId: conversation.id,
        traceId,
        bookingId: 'BK-2026-1042',
        guestId: guest!.id,
        guestName: guest!.name,
        propertyName: property.name,
        actionType: 'refund_duplicate_payment',
        policyId: 'POL-FIN-01',
        title: `Approve €412.00 Duplicate Payment Refund · ${guest!.name}`,
        description:
          'SPARQL evidence verified 2 identical €412.00 charges (PAY-412-A & PAY-412-B, 2 min apart, card ending 4417). Exceeds €150 autonomous cap (POL-FIN-01).',
        amountEur: 412,
        status: 'pending',
        channel: input.channel,
        guestPhone: input.senderPhone ?? guest!.phone,
        guestLanguage: lang,
        createdAt: ts,
        paymentId: 'PAY-412-B',
      };
      store.data.approvals.unshift(createdApproval);
      trace.approvalActionId = createdApproval.id;
      store.broadcast('approval:created', createdApproval);

      finalReply =
        lang === 'de'
          ? `Vielen Dank für deinen Hinweis, ${guest!.name.split(' ')[0]} — ich habe die doppelte Abbuchung von €412,00 auf deiner Karte (Endung 4417, 2 Minuten auseinander) für Buchung BK-2026-1042 eindeutig bestätigt. Da Erstattungen über €150 von unserem Finance-Team freigegeben werden, habe ich die Rückerstattung von €412,00 bereits mit höchster Priorität zur sofortigen Freigabe eingereicht und bestätige sie dir direkt hier im Chat.`
          : `Thank you for flagging this, ${guest!.name.split(' ')[0]} — I have verified the duplicate €412.00 charge on your card ending 4417 (2 minutes apart) for booking BK-2026-1042. Because refunds above €150 require a quick sign-off from our operations team, I have submitted the €412.00 refund for immediate approval and will confirm right here as soon as it is released.`;
    } else if (decisionActionType === 'lockout_backup_pin') {
      conversation.activeUseCase = 'UC3_LOCKOUT';
      conversation.backupPinIssued = true;
      conversation.status = 'active';
      finalReplyMediaUrl = property.entrancePhotoUrl;
      store.data.lockEvents.push({
        id: store.nextId('lock-ev'),
        assetId: lockAsset?.id ?? 'asset-smartlock-apt108',
        propertyId: property.id,
        bookingId: targetBooking.id,
        result: 'backup_pin_issued',
        minutesAgo: 0,
        timestamp: ts,
        note: `Issued verified backup PIN ${lockAsset?.backupPin ?? '884291#'} with entrance guide.`,
      });
      createdTicket = {
        id: store.nextId('TKT-LOCK'),
        ontologyUri: 'Ticket:SmartLockApt108',
        bookingId: targetBooking.id,
        propertyId: property.id,
        guestId: guest!.id,
        category: 'lockout',
        status: 'open',
        summary: `Issued backup PIN ${lockAsset?.backupPin ?? '884291#'} after 2 failed PIN attempts on ${property.code}.`,
        createdAt: ts,
      };
      store.data.tickets.unshift(createdTicket);

      finalReply =
        lang === 'de'
          ? `Ich sehe die 2 fehlgeschlagenen PIN-Versuche am Smart Lock der ${property.name}, ${guest!.name.split(' ')[0]}. Bitte nutze deinen verifizierten Backup-Code ${lockAsset?.backupPin ?? '884291#'} (inklusive # am Ende) am Eingang laut beigefügtem Foto-Guide. Klappt das Öffnen damit sofort?`
          : `I can see the 2 failed PIN attempts on the smart lock at ${property.name}, ${guest!.name.split(' ')[0]}. Please enter your verified backup PIN ${lockAsset?.backupPin ?? '884291#'} (including the # key) at the courtyard entrance shown in the attached photo guide. Does the door unlock right away with that code?`;
    } else if (decisionActionType === 'lockout_human_call') {
      conversation.activeUseCase = 'UC3_LOCKOUT';
      conversation.status = 'awaiting_human';
      createdTicket = {
        id: store.nextId('TKT-LOCK-ESC'),
        ontologyUri: 'Ticket:LockoutHumanCall',
        bookingId: targetBooking.id,
        propertyId: property.id,
        guestId: guest!.id,
        category: 'lockout',
        status: 'escalated_human',
        summary: `3rd failed lock attempt on ${property.code} — escalated immediately to live human call.`,
        assignedTo: 'Berlin 24/7 Duty Host',
        etaMinutes: 2,
        createdAt: ts,
      };
      store.data.tickets.unshift(createdTicket);

      createdApproval = {
        id: store.nextId('apr'),
        ontologyUri: 'Action:LiveHumanLockoutCall',
        conversationId: conversation.id,
        traceId,
        bookingId: targetBooking.id,
        guestId: guest!.id,
        guestName: guest!.name,
        propertyName: property.name,
        actionType: 'human_escalation',
        policyId: 'POL-LOCK-01',
        title: `URGENT: Call ${guest!.name} Now · 3rd Failed Lock Attempt (${property.code})`,
        description: `3 failed PIN attempts verified at ${property.name}. AI troubleshooting halted per POL-LOCK-01 — call ${guest!.phone} immediately and trigger remote unlock or locksmith.`,
        amountEur: 0,
        status: 'pending',
        channel: input.channel,
        guestPhone: input.senderPhone ?? guest!.phone,
        guestLanguage: lang,
        createdAt: ts,
      };
      store.data.approvals.unshift(createdApproval);
      trace.approvalActionId = createdApproval.id;
      store.broadcast('approval:created', createdApproval);

      finalReply =
        lang === 'de'
          ? `Es tut mir sehr leid, dass auch der Backup-Code nicht funktioniert hat, ${guest!.name.split(' ')[0]}. Ich habe sofort unseren 24/7 Duty Host alarmiert — ein Mitarbeiter ruft dich jetzt direkt auf ${guest!.phone} an, um dich umgehend in die ${property.name} zu lassen.`
          : `I'm really sorry the backup code didn't open the door either, ${guest!.name.split(' ')[0]}. I have escalated this immediately to our 24/7 Berlin duty host — a team member is calling you right now on ${guest!.phone} to get you inside ${property.name} right away.`;
    } else if (decisionActionType === 'cleaning_dispatch_backup' && cleaningRecord) {
      conversation.activeUseCase = 'UC4_CLEANING';
      conversation.status = 'active';
      cleaningRecord.status = 'backup_dispatched';
      store.data.revenueProtectedEur += cleaningRecord.protectedRevenueEur;

      createdTicket = {
        id: store.nextId('TKT-CLN'),
        ontologyUri: 'Ticket:BackupCleaningApt204',
        bookingId: targetBooking.id,
        propertyId: 'apt204',
        guestId: guest!.id,
        category: 'cleaning',
        status: 'dispatched',
        summary: `Dispatched backup cleaner ${cleaningRecord.backupCleanerName} (${cleaningRecord.backupCleanerCompany}) before ${cleaningRecord.nextGuestArrivalTime}; flagged ${cleaningRecord.providerName} (3/30 days).`,
        assignedTo: cleaningRecord.backupCleanerName,
        etaMinutes: 40,
        createdAt: ts,
      };
      store.data.tickets.unshift(createdTicket);

      finalReply =
        lang === 'de'
          ? `Danke für die schnelle Meldung zu Berlin Apartment 204 Mitte. Die Reinigung durch ${cleaningRecord.providerName} wurde als verpasst markiert (3. Ausfall in 30 Tagen) — ich habe sofort unsere Ersatz-Reinigungskraft ${cleaningRecord.backupCleanerName} (${cleaningRecord.backupCleanerCompany}) disponiert, sodass die Wohnung rechtzeitig vor dem Check-in um ${cleaningRecord.nextGuestArrivalTime} Uhr bezugsfertig ist und €${cleaningRecord.protectedRevenueEur} Buchungsumsatz geschützt bleiben.`
          : `Thank you for flagging Berlin Apartment 204 Mitte immediately. Today's cleaning by ${cleaningRecord.providerName} is confirmed missed (3rd miss in 30 days) — I have dispatched backup cleaner ${cleaningRecord.backupCleanerName} (${cleaningRecord.backupCleanerCompany}) to finish by ${cleaningRecord.backupCleanerEta}, protecting the €${cleaningRecord.protectedRevenueEur} stay ahead of the ${cleaningRecord.nextGuestArrivalTime} arrival.`;
    } else if (decisionActionType === 'safety_human_escalation') {
      conversation.activeUseCase = 'SAFETY';
      conversation.status = 'awaiting_human';
      createdTicket = {
        id: store.nextId('TKT-SAFE'),
        ontologyUri: 'Ticket:SafetyEscalation',
        bookingId: targetBooking.id,
        propertyId: property.id,
        guestId: guest!.id,
        category: 'safety',
        status: 'escalated_human',
        summary: `POL-SAFE-01 triggered at ${property.name} — immediate human intervention.`,
        assignedTo: 'Emergency Safety Lead',
        createdAt: ts,
      };
      store.data.tickets.unshift(createdTicket);

      createdApproval = {
        id: store.nextId('apr'),
        ontologyUri: 'Action:SafetyHumanTakeover',
        conversationId: conversation.id,
        traceId,
        bookingId: targetBooking.id,
        guestId: guest!.id,
        guestName: guest!.name,
        propertyName: property.name,
        actionType: 'human_escalation',
        policyId: 'POL-SAFE-01',
        title: `SAFETY ESCALATION · ${guest!.name} (${property.code})`,
        description: `Safety keywords detected in guest message. Autonomous replies halted under POL-SAFE-01.`,
        amountEur: 0,
        status: 'pending',
        channel: input.channel,
        guestPhone: input.senderPhone ?? guest!.phone,
        guestLanguage: lang,
        createdAt: ts,
      };
      store.data.approvals.unshift(createdApproval);
      trace.approvalActionId = createdApproval.id;
      store.broadcast('approval:created', createdApproval);

      finalReply =
        lang === 'de'
          ? `Deine Sicherheit hat oberste Priorität — bitte verlasse sofort die Wohnung, betätige keine Lichtschalter und wähle bei Gefahr den Notruf 112. Unser 24/7 Notfallteam wurde soeben alarmiert und ruft dich unmittelbar an.`
          : `Your safety comes first — please leave the apartment immediately, avoid operating light switches, and call emergency services (112) if you are in danger. Our 24/7 safety lead has been alerted and is calling you right now.`;
    } else {
      // UC5: Grounded Info answer
      conversation.activeUseCase = 'UC5_INFO';
      conversation.status = 'resolved';
      if (extracted.intent === 'info_parking') {
        finalReply =
          lang === 'de'
            ? `Für die ${property.name} parkst du hier: ${property.parkingDetails} Brauchst du sonst noch etwas für deine Ankunft?`
            : `For ${property.name}, here are your parking details: ${property.parkingDetails} Is there anything else I can help with for your stay?`;
      } else if (extracted.intent === 'info_wifi') {
        finalReply =
          lang === 'de'
            ? `Das WLAN in der ${property.name} heißt „${property.wifiNetwork}“ und das Passwort lautet „${property.wifiPassword}“. Kann ich dir sonst noch weiterhelfen?`
            : `The Wi-Fi network at ${property.name} is "${property.wifiNetwork}" and the password is "${property.wifiPassword}". Can I help you with anything else?`;
      } else {
        finalReply =
          lang === 'de'
            ? `Für die ${property.name} (${property.address}): Check-in ist ab ${property.checkInTime} Uhr, Check-out bis ${property.checkOutTime} Uhr, WLAN „${property.wifiNetwork}“ (${property.wifiPassword}). Brauchst du sonst noch Infos?`
            : `For ${property.name} (${property.address}): check-in is from ${property.checkInTime}, check-out is by ${property.checkOutTime}, and Wi-Fi is "${property.wifiNetwork}" (${property.wifiPassword}). Is there anything else you need?`;
      }
    }

    finalReply = enforceSingleQuestion(finalReply);
    trace.finalReply = finalReply;
    trace.finalReplyMediaUrl = finalReplyMediaUrl;

    // Send via Twilio REST API when inbound channel is real WhatsApp
    let twilioStatus: 'twilio_live' | 'simulator_fallback' = 'simulator_fallback';
    let twilioDetail: string | undefined;
    if (input.channel === 'whatsapp' && !skipExternal) {
      const sendRes = await sendTwilioWhatsAppMessage({
        to: input.senderPhone ?? guest!.phone,
        body: finalReply,
        mediaUrl: finalReplyMediaUrl,
      });
      twilioStatus = sendRes.mode;
      twilioDetail = sendRes.sid ? `SID ${sendRes.sid}` : sendRes.error;
    }

    const replyMsg = {
      id: store.nextId('msg'),
      conversationId: conversation.id,
      sender: 'arbio' as const,
      senderName: 'Arbio Concierge',
      channel: input.channel,
      language: lang,
      text: finalReply,
      mediaUrl: finalReplyMediaUrl,
      timestamp: new Date().toISOString(),
      traceId,
      twilioStatus,
    };
    conversation.messages.push(replyMsg);
    conversation.updatedAt = replyMsg.timestamp;
    trace.firstReplyMs = Math.max(1, Date.now() - runStartedAt);
    store.broadcast('message:added', { conversationId: conversation.id, message: replyMsg });

    return {
      summary: `Executed ${decisionActionType} · Sent grounded ${lang.toUpperCase()} reply (${trace.firstReplyMs}ms)${createdApproval ? ' · Approval card queued' : ''}`,
      data: {
        ticketId: createdTicket?.id ?? null,
        approvalActionId: createdApproval?.id ?? null,
        replyLanguage: lang,
        questionCount: (finalReply.match(/\?/g) ?? []).length,
        twilioStatus,
        twilioDetail: twilioDetail ?? null,
        replyPreview: finalReply,
      },
    };
  });

  // --------------------------------------------------------------------------
  // STAGE 8: LEARN (Organizational Memory, Provider Pattern, Anticipation Miss)
  // --------------------------------------------------------------------------
  await runStage('LEARN', async () => {
    const ts = new Date().toISOString();
    let memItem: OrganizationalMemoryItem;

    if (useCase === 'UC5_INFO') {
      const topic =
        extracted.intent === 'info_parking'
          ? 'Parking instructions'
          : extracted.intent === 'info_wifi'
            ? 'Wi-Fi credentials'
            : 'Check-in / stay logistics';
      memItem = {
        id: store.nextId('mem'),
        kind: 'anticipation_miss',
        title: `ANTICIPATION MISS · ${topic} (${property.code})`,
        detail: `Guest asked for ${topic.toLowerCase()} after arrival. This info will now be pushed 48h before arrival for all guests.`,
        propertyId: property.id,
        propertyName: property.name,
        rootCause: `Missing proactive pre-arrival delivery for ${topic.toLowerCase()}.`,
        recommendation: 'This info will now be pushed 48h before arrival for all guests.',
        cogneeSynced: false,
        cogneeStatus: 'Pending sync',
        createdAt: ts,
      };
    } else if (useCase === 'UC4_CLEANING' && cleaningRecord) {
      memItem = {
        id: store.nextId('mem'),
        kind: 'provider_pattern',
        title: `PROVIDER SLA BREACH · ${cleaningRecord.providerName} (3/30 days)`,
        detail: `3rd missed turnover in 30 days at ${property.name}. Backup cleaner ${cleaningRecord.backupCleanerName} protected €${cleaningRecord.protectedRevenueEur} booking.`,
        propertyId: 'apt204',
        propertyName: 'Berlin Apartment 204 Mitte',
        rootCause: 'Recurring scheduling failure by BerlinSparkle Cleaning GmbH (3 misses / 30 days).',
        recommendation:
          'Auto-route Berlin-Mitte turnovers to QuickClean Berlin Express and trigger vendor SLA review.',
        timeToFixMinutes: 40,
        cogneeSynced: false,
        cogneeStatus: 'Pending sync',
        createdAt: ts,
      };
    } else if (useCase === 'UC2_DOUBLE_CHARGE') {
      memItem = {
        id: store.nextId('mem'),
        kind: 'policy_execution',
        title: `POL-FIN-01 Gate · Duplicate €412.00 Charge (${targetBooking.id})`,
        detail: 'Detected 2 identical €412.00 captures within 2 minutes on card 4417; routed to human approval before refund disbursement.',
        propertyId: property.id,
        propertyName: property.name,
        rootCause: 'Payment gateway retry without idempotency key within 120 seconds.',
        recommendation: 'Enforce payment intent idempotency key per booking checkout window.',
        cogneeSynced: false,
        cogneeStatus: 'Pending sync',
        createdAt: ts,
      };
    } else if (useCase === 'UC3_LOCKOUT') {
      memItem = {
        id: store.nextId('mem'),
        kind: 'incident_learning',
        title:
          decisionActionType === 'lockout_human_call'
            ? `Lockout 3-Strike Escalation · ${property.code}`
            : `Smart Lock Backup PIN Issued · ${property.code}`,
        detail:
          decisionActionType === 'lockout_human_call'
            ? '3rd failed PIN attempt escalated directly to live human duty call with zero AI loop.'
            : '2 failed PINs in 5 min resolved via backup PIN 884291# + entrance photo guide.',
        propertyId: property.id,
        propertyName: property.name,
        rootCause: 'Keypad entry confusion / latch resistance at courtyard entrance.',
        recommendation: 'Include # key reminder and courtyard entrance photo in 2h pre-arrival WhatsApp.',
        timeToFixMinutes: 4,
        cogneeSynced: false,
        cogneeStatus: 'Pending sync',
        createdAt: ts,
      };
    } else {
      memItem = {
        id: store.nextId('mem'),
        kind: 'incident_learning',
        title: `Heating Resolution Trace · ${property.code} (Vaillant ecoTEC)`,
        detail:
          decisionActionType === 'heating_confirm_resolved'
            ? 'Guest confirmed warmth restored; recovery gesture queued for Ops approval.'
            : decisionActionType === 'heating_dispatch_tech'
              ? 'Reset did not clear fault; Jonas Becker dispatched with 35 min ETA.'
              : '3-step Vaillant ecoTEC reset sent proactively while holding technician standby.',
        propertyId: property.id,
        propertyName: property.name,
        rootCause: 'Vaillant ecoTEC boiler heating interruption in Apt 108.',
        recommendation: 'Schedule preventive winter boiler pressure inspection across Kreuzberg units.',
        timeToFixMinutes: decisionActionType === 'heating_dispatch_tech' ? 35 : 8,
        cogneeSynced: false,
        cogneeStatus: 'Pending sync',
        createdAt: ts,
      };
    }

    const syncRes = await syncToCogneeIfConfigured(memItem, skipExternal);
    memItem.cogneeSynced = syncRes.synced;
    memItem.cogneeStatus = syncRes.status;

    store.data.memory.unshift(memItem);
    trace.memoryRecordId = memItem.id;

    return {
      summary: `${memItem.title} — ${memItem.recommendation}`,
      data: {
        memoryId: memItem.id,
        kind: memItem.kind,
        recommendation: memItem.recommendation,
        cogneeSynced: memItem.cogneeSynced,
        cogneeStatus: memItem.cogneeStatus,
      },
    };
  });

  trace.completedAt = new Date().toISOString();
  trace.totalDurationMs = Math.max(1, Date.now() - runStartedAt);
  store.persist();
  store.broadcast('trace:completed', {
    trace,
    snapshot: store.getSnapshot(),
  });

  return trace;
}

export async function decideLiveApprovalAction(input: {
  actionId: string;
  decision: 'approve' | 'reject';
  actorName?: string;
  store?: LiveDemoStore;
  skipExternalCalls?: boolean;
}): Promise<{
  approval: LiveApprovalAction;
  snapshot: ReturnType<LiveDemoStore['getSnapshot']>;
}> {
  const store = input.store ?? liveDemoStore;
  const approval = store.data.approvals.find((a) => a.id === input.actionId);
  if (!approval) {
    throw new Error(`Approval action "${input.actionId}" not found.`);
  }
  if (approval.status !== 'pending') {
    throw new Error(`Approval action "${input.actionId}" is already ${approval.status}.`);
  }

  const nowIso = new Date().toISOString();
  approval.status = input.decision === 'approve' ? 'approved' : 'rejected';
  approval.decidedAt = nowIso;
  approval.decidedBy = input.actorName?.trim() || 'Ops Lead';

  const conversation = store.data.conversations.find((c) => c.id === approval.conversationId);
  const booking = store.data.bookings.find((b) => b.id === approval.bookingId);

  let confirmText = '';
  const lang = approval.guestLanguage;

  if (input.decision === 'approve') {
    if (approval.actionType === 'refund_duplicate_payment') {
      const payment = store.data.payments.find(
        (p) => p.id === (approval.paymentId ?? 'PAY-412-B')
      );
      if (payment) {
        payment.status = 'refunded';
      }
      store.data.refundsApprovedEur += approval.amountEur;
      if (booking) {
        booking.upsellsPaused = false;
        booking.upsellsPausedReason = undefined;
      }
      if (conversation) {
        conversation.status = 'resolved';
        conversation.upsellsPaused = false;
      }
      const ticket = store.data.tickets.find(
        (t) => t.bookingId === approval.bookingId && t.category === 'billing'
      );
      if (ticket) {
        ticket.status = 'resolved';
        ticket.resolvedAt = nowIso;
      }

      confirmText =
        lang === 'de'
          ? `Gute Nachrichten, ${approval.guestName.split(' ')[0]}: Unser Team hat die Erstattung von €${approval.amountEur.toFixed(2)} für die doppelte Buchung auf deiner Karte (Endung 4417) soeben freigegeben. Der Betrag erscheint innerhalb von 2–3 Werktagen wieder auf deinem Konto.`
          : `Good news, ${approval.guestName.split(' ')[0]}: our operations team has just approved and released your €${approval.amountEur.toFixed(2)} duplicate-charge refund to your card ending 4417 (booking ${approval.bookingId}). You will see it back on your statement within 2–3 business days.`;
    } else if (approval.actionType === 'recovery_gesture') {
      store.data.recoveryCostEur += approval.amountEur;
      if (conversation) {
        conversation.status = 'resolved';
      }
      confirmText =
        lang === 'de'
          ? `Bestätigt, ${approval.guestName.split(' ')[0]}: Dein kostenfreier Late Check-out bis 13:00 Uhr in der ${approval.propertyName} ist jetzt für dich eingetragen. Wir wünschen dir noch einen entspannten Aufenthalt in Berlin!`
          : `Confirmed, ${approval.guestName.split(' ')[0]}: your complimentary 13:00 late checkout at ${approval.propertyName} is now locked in. Enjoy the rest of your stay in Berlin!`;
    } else {
      if (conversation) {
        conversation.status = 'resolved';
      }
      confirmText =
        lang === 'de'
          ? `Unser 24/7 Duty Host (${approval.decidedBy}) hat deinen Fall persönlich übernommen und ist jetzt telefonisch mit dir verbunden.`
          : `Our 24/7 duty host (${approval.decidedBy}) has personally taken over your case and is connecting with you by phone now.`;
    }
  } else {
    confirmText =
      lang === 'de'
        ? `Update von unserem Team: Wir prüfen deinen Fall persönlich und melden uns in Kürze mit den nächsten Schritten.`
        : `Update from our operations team: a specialist is reviewing your request personally and will follow up shortly with next steps.`;
  }

  let twilioStatus: 'twilio_live' | 'simulator_fallback' = 'simulator_fallback';
  if (approval.channel === 'whatsapp' && !input.skipExternalCalls) {
    const res = await sendTwilioWhatsAppMessage({
      to: approval.guestPhone,
      body: confirmText,
    });
    twilioStatus = res.mode;
  }

  if (conversation) {
    const opsMsg = {
      id: store.nextId('msg'),
      conversationId: conversation.id,
      sender: 'human_ops' as const,
      senderName: `Arbio Ops (${approval.decidedBy})`,
      channel: approval.channel,
      language: lang,
      text: confirmText,
      timestamp: nowIso,
      traceId: approval.traceId,
      twilioStatus,
    };
    conversation.messages.push(opsMsg);
    conversation.updatedAt = nowIso;
    store.broadcast('message:added', { conversationId: conversation.id, message: opsMsg });
  }

  store.persist();
  const snapshot = store.getSnapshot();
  store.broadcast('approval:decided', { approval, snapshot });
  return { approval, snapshot };
}
