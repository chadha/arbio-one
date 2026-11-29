import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  Asset,
  EvidenceItem,
  ExecutiveQueryResponse,
  GeminiDiagnosis,
  HistoricalIncidentRecord,
  Incident,
  OnboardingGapScanResult,
  OwnerCopilotResponse,
  PmsPlatform,
  Property,
  PropertyCommercialMetrics,
  RecurrenceCluster,
  Reservation,
  TribalMemoryCard,
} from '../../shared/types.ts';

const DEFAULT_MODEL = 'gemini-4-hydrogen';

export function getGeminiModelName(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_MODEL;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PRESET_IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

function loadImagePart(imageUrl?: string, imageDataUrl?: string) {
  if (imageDataUrl) {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      imageDataUrl
    );
    if (!match) {
      throw new Error('Unsupported uploaded image format. Use JPEG, PNG, or WebP.');
    }
    const [, mimeType, data] = match;
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      throw new Error('Unsupported image MIME type.');
    }
    return {
      inlineData: {
        mimeType,
        data,
      },
    };
  }

  if (imageUrl && imageUrl.startsWith('/src/assets/images/')) {
    const filename = path.basename(imageUrl);
    const resolvedPath = path.resolve(PRESET_IMAGES_DIR, filename);
    if (!resolvedPath.startsWith(PRESET_IMAGES_DIR + path.sep)) {
      throw new Error('Invalid preset image path.');
    }
    if (fs.existsSync(resolvedPath)) {
      const buffer = fs.readFileSync(resolvedPath);
      const ext = path.extname(resolvedPath).toLowerCase();
      const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return {
        inlineData: {
          mimeType,
          data: buffer.toString('base64'),
        },
      };
    }
  }

  return null;
}

export async function diagnoseIncidentWithGemini(params: {
  guestMessage: string;
  property: Property;
  reservation: Reservation;
  evidence: EvidenceItem[];
  imageUrl?: string;
  imageDataUrl?: string;
}): Promise<GeminiDiagnosis> {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const imagePart = loadImagePart(params.imageUrl, params.imageDataUrl);

  const systemInstruction = `You are Arbio Resolve, the operational reasoning engine for Arbio (Berlin AI-native short-term rental property manager).
Analyze the guest's report (and photo if provided) together with the property's asset inventory, acquired-portfolio quirks, Cognee tribal memory playbooks, and Tavily troubleshooting evidence.

CRITICAL OPERATIONAL RULES:
1. If a photo is attached, explicitly read any visible brand, model number, LED status, or LCD error code (e.g., Vaillant F.28, FRITZ!Box red DSL LED, jammed smart lock red ring).
2. Classify safetyClass accurately:
   - "safe_self_fix": Wi-Fi power cycle, thermostat adjustment, pulling swollen wooden door while typing PIN.
   - "supervised_reset": Single external reset button press on a boiler or circuit check with strict stop condition.
   - "specialist_only": Gas smell, repeated boiler fault, exposed wiring, broken lock clutch.
3. Never invent property facts or lockbox codes unless present in the provided evidence.
4. Write guestReply in Arbio's calm, warm, reassuring hospitality voice (concise, 2-4 sentences, crystal clear numbered steps when self-fix is safe, empathetic to the guest's stated urgency).
5. Return strictly valid JSON matching the requested schema.`;

  const contextBlock = JSON.stringify(
    {
      property: {
        code: params.property.code,
        name: params.property.name,
        district: params.property.district,
        acquiredPortfolio: params.property.acquiredPortfolio,
        wifiSsid: params.property.wifiSsid,
        accessType: params.property.accessType,
        assets: params.property.assets,
      },
      reservation: {
        guestName: params.reservation.guestName,
        guestTier: params.reservation.guestTier,
        purpose: params.reservation.purpose,
        bookingValueEur: params.reservation.bookingValueEur,
        language: params.reservation.guestLanguage,
      },
      retrievedEvidence: params.evidence.map((e) => ({
        source: e.source,
        title: e.title,
        snippet: e.snippet,
      })),
      guestMessage: params.guestMessage,
    },
    null,
    2
  );

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (imagePart) {
    parts.push(imagePart);
  }
  parts.push({
    text: `Analyze this Arbio guest incident and produce a structured operational triage diagnosis.\n\nContext:\n${contextBlock}`,
  });

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING, description: 'One-sentence operational summary.' },
          detectedDevice: {
            type: Type.STRING,
            description: 'Exact hardware device/appliance identified from photo or property record.',
          },
          detectedErrorCode: {
            type: Type.STRING,
            description: 'Visible error code, LED state, or symptom code (e.g. F.28, RED_DSL_LED, JAMMED_BOLT).',
          },
          rootCause: {
            type: Type.STRING,
            description: 'Most likely technical root cause combining visual evidence and property history.',
          },
          severity: {
            type: Type.STRING,
            description: 'One of: low, medium, high, critical',
          },
          safetyClass: {
            type: Type.STRING,
            description: 'One of: safe_self_fix, supervised_reset, specialist_only',
          },
          canSelfFixSafely: {
            type: Type.BOOLEAN,
            description: 'Whether a safe guest troubleshooting step can be attempted first.',
          },
          confidenceScore: {
            type: Type.NUMBER,
            description: 'Confidence from 0.0 to 1.0.',
          },
          estimatedDispatchCostEur: {
            type: Type.NUMBER,
            description: 'Estimated call-out cost in EUR if technician dispatch is required (e.g. 95 to 220).',
          },
          recommendedLayer: {
            type: Type.STRING,
            description: 'One of: autonomous, copilot, orchestration',
          },
          guestReply: {
            type: Type.STRING,
            description: 'Warm, calm, Arbio-branded response to send directly to the guest.',
          },
          selfFixSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Ordered safe self-service steps for the guest (empty array if specialist_only).',
          },
          internalOpsNote: {
            type: Type.STRING,
            description: 'Brief internal note for Arbio Ops team / field technician.',
          },
          recommendedTechRole: {
            type: Type.STRING,
            description: 'One of: maintenance, locksmith, heating_hvac, cleaning_ops, network_tech',
          },
        },
        required: [
          'summary',
          'detectedDevice',
          'detectedErrorCode',
          'rootCause',
          'severity',
          'safetyClass',
          'canSelfFixSafely',
          'confidenceScore',
          'estimatedDispatchCostEur',
          'recommendedLayer',
          'guestReply',
          'selfFixSteps',
          'internalOpsNote',
          'recommendedTechRole',
        ],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty triage response.');
  }

  const parsed = JSON.parse(rawText) as Omit<GeminiDiagnosis, 'modelUsed'>;

  const validSeverities = new Set(['low', 'medium', 'high', 'critical']);
  const validSafety = new Set(['safe_self_fix', 'supervised_reset', 'specialist_only']);
  const validLayers = new Set(['autonomous', 'copilot', 'orchestration']);
  const validRoles = new Set([
    'maintenance',
    'locksmith',
    'heating_hvac',
    'cleaning_ops',
    'network_tech',
  ]);

  return {
    ...parsed,
    severity: validSeverities.has(parsed.severity) ? parsed.severity : 'high',
    safetyClass: validSafety.has(parsed.safetyClass) ? parsed.safetyClass : 'supervised_reset',
    recommendedLayer: validLayers.has(parsed.recommendedLayer)
      ? parsed.recommendedLayer
      : 'copilot',
    recommendedTechRole: validRoles.has(parsed.recommendedTechRole)
      ? parsed.recommendedTechRole
      : 'maintenance',
    confidenceScore: Math.min(1, Math.max(0.1, Number(parsed.confidenceScore) || 0.88)),
    estimatedDispatchCostEur: Math.max(60, Number(parsed.estimatedDispatchCostEur) || 120),
    selfFixSteps: Array.isArray(parsed.selfFixSteps) ? parsed.selfFixSteps : [],
    modelUsed: model,
  };
}

export interface FollowUpEvaluation {
  outcome: 'resolved_by_guest' | 'escalate_to_technician' | 'continue_troubleshooting';
  guestReply: string;
  escalationReason: string;
  internalOpsNote: string;
}

export async function evaluateGuestFollowUpWithGemini(params: {
  incident: Incident;
  property: Property;
  reservation: Reservation;
  latestGuestMessage: string;
}): Promise<FollowUpEvaluation> {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const history = params.incident.messages
    .map((m) => `[${m.sender}]: ${m.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: `Evaluate the guest's follow-up reply for Arbio incident ${params.incident.id} at ${params.property.code} (${params.property.district}).

Initial diagnosis: ${JSON.stringify(params.incident.diagnosis ?? {})}
Conversation so far:
${history}

Latest guest message:
"${params.latestGuestMessage}"

Decide whether:
- "resolved_by_guest": guest explicitly confirms the issue is fixed.
- "escalate_to_technician": self-fix failed, error returned, safety threshold triggered, or guest is still stuck/blocked.
- "continue_troubleshooting": guest asked a clarifying question and one more safe step makes sense.

Respond in calm, empathetic Arbio voice (2-3 sentences). If escalating, reassure the guest that Arbio is immediately dispatching a local Berlin specialist and keeping them updated.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          outcome: {
            type: Type.STRING,
            description:
              'One of: resolved_by_guest, escalate_to_technician, continue_troubleshooting',
          },
          guestReply: { type: Type.STRING },
          escalationReason: { type: Type.STRING },
          internalOpsNote: { type: Type.STRING },
        },
        required: ['outcome', 'guestReply', 'escalationReason', 'internalOpsNote'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty follow-up evaluation.');
  }

  const parsed = JSON.parse(rawText) as FollowUpEvaluation;
  const validOutcomes = new Set([
    'resolved_by_guest',
    'escalate_to_technician',
    'continue_troubleshooting',
  ]);
  return {
    ...parsed,
    outcome: validOutcomes.has(parsed.outcome) ? parsed.outcome : 'escalate_to_technician',
  };
}

export async function draftTribalMemoryWithGemini(params: {
  incident: Incident;
  property: Property;
}): Promise<Omit<TribalMemoryCard, 'id' | 'createdAt' | 'syncedToCognee'>> {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const transcript = params.incident.messages
    .map((m) => `${m.sender}: ${m.text}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model,
    contents: `Extract a reusable Arbio Tribal Knowledge Card from this resolved/handled incident so future ops staff and autonomous agents resolve it in seconds without relying on tribal memory in someone's head.

Property: ${params.property.code} (${params.property.name}, ${params.property.district}, ${params.property.acquiredPortfolio})
Diagnosis: ${JSON.stringify(params.incident.diagnosis ?? {})}
Ticket / Handoffs: ${JSON.stringify(params.incident.ticket ?? {})}
Transcript:
${transcript}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            description: 'One of: heating, network, access, appliance, electrical',
          },
          title: {
            type: Type.STRING,
            description: 'Short, searchable operational playbook title including unit code and device.',
          },
          symptom: { type: Type.STRING },
          rootCause: { type: Type.STRING },
          verifiedResolution: {
            type: Type.STRING,
            description: 'Step-by-step verified resolution for next occurrence.',
          },
          safetyNote: {
            type: Type.STRING,
            description: 'Hard guardrail or escalation boundary.',
          },
        },
        required: ['category', 'title', 'symptom', 'rootCause', 'verifiedResolution', 'safetyNote'],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty tribal memory draft.');
  }

  const parsed = JSON.parse(rawText) as {
    category: TribalMemoryCard['category'];
    title: string;
    symptom: string;
    rootCause: string;
    verifiedResolution: string;
    safetyNote: string;
  };

  const validCategories = new Set(['heating', 'network', 'access', 'appliance', 'electrical']);

  return {
    propertyId: params.property.id,
    propertyCode: params.property.code,
    district: params.property.district,
    category: validCategories.has(parsed.category) ? parsed.category : 'appliance',
    title: parsed.title,
    symptom: parsed.symptom,
    rootCause: parsed.rootCause,
    verifiedResolution: parsed.verifiedResolution,
    safetyNote: parsed.safetyNote,
    source: 'learned_from_incident',
  };
}

export async function answerExecutivePortfolioQuestion(params: {
  question: string;
  clusters: RecurrenceCluster[];
  historicalIncidents: HistoricalIncidentRecord[];
  liveIncidents: Incident[];
  properties: Property[];
}): Promise<ExecutiveQueryResponse> {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const graphSummary = {
    totalProperties: params.properties.length,
    historicalIncidentsCount: params.historicalIncidents.length,
    liveIncidentsCount: params.liveIncidents.length,
    recurrenceClusters: params.clusters.map((c) => ({
      clusterId: c.id,
      equipmentModel: c.equipmentModel,
      category: c.category,
      supplier: c.supplierName,
      batch: c.batchTag,
      totalPropertiesSharingModel: c.totalPropertiesSharingModel,
      failedProperties: c.propertiesWithVerifiedFailures,
      atRiskUnaffectedProperties: c.atRiskUnaffectedProperties,
      historicalTotalSpendEur: c.historicalTotalSpendEur,
      avgCostPerIncidentEur: c.avgCostPerIncidentEur,
      estimatedPreventiveCostEur: c.estimatedPreventiveCostEur,
      estimatedAvoidedCostEur: c.estimatedAvoidedCostEur,
      dominantRootCause: c.dominantRootCause,
      campaignStatus: c.campaignStatus,
    })),
  };

  const response = await ai.models.generateContent({
    model,
    contents: `You are Arbio Intelligence, an enterprise operational intelligence engine reasoning over Arbio's Berlin Operational Resolution Graph (ORG).

Answer the executive question strictly from the provided graph snapshot. Never invent properties, suppliers, or euros outside the data.
Clearly separate:
- observedFacts (verified incidents & spend from the dataset)
- graphCorrelations (cross-property shared equipment / supplier links)
- hypotheses (preventive risk hypotheses for unaffected units, with calibrated confidencePct 50-95)
- recommendedIntervention (concrete portfolio action instead of piecemeal reactive dispatch)

Executive Question:
"${params.question}"

Operational Resolution Graph Snapshot:
${JSON.stringify(graphSummary, null, 2)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveAnswer: {
            type: Type.STRING,
            description: 'Concise 2-3 sentence executive synthesis.',
          },
          observedFacts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          graphCorrelations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          hypotheses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                statement: { type: Type.STRING },
                confidencePct: { type: Type.INTEGER },
              },
              required: ['statement', 'confidencePct'],
            },
          },
          recommendedIntervention: { type: Type.STRING },
          linkedClusterId: {
            type: Type.STRING,
            description: 'Most relevant clusterId from recurrenceClusters, or empty string.',
          },
          estimatedAvoidedCostEur: { type: Type.NUMBER },
        },
        required: [
          'executiveAnswer',
          'observedFacts',
          'graphCorrelations',
          'hypotheses',
          'recommendedIntervention',
          'linkedClusterId',
          'estimatedAvoidedCostEur',
        ],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty portfolio intelligence response.');
  }

  const parsed = JSON.parse(rawText) as Omit<
    ExecutiveQueryResponse,
    'question' | 'modelUsed' | 'generatedAt'
  >;

  return {
    question: params.question,
    executiveAnswer: parsed.executiveAnswer,
    observedFacts: Array.isArray(parsed.observedFacts) ? parsed.observedFacts : [],
    graphCorrelations: Array.isArray(parsed.graphCorrelations) ? parsed.graphCorrelations : [],
    hypotheses: Array.isArray(parsed.hypotheses) ? parsed.hypotheses : [],
    recommendedIntervention: parsed.recommendedIntervention,
    linkedClusterId: parsed.linkedClusterId || params.clusters[0]?.id,
    estimatedAvoidedCostEur: Math.max(0, Number(parsed.estimatedAvoidedCostEur) || 0),
    modelUsed: model,
    generatedAt: new Date().toISOString(),
  };
}

export async function scanAcquiredPropertyGapsWithGemini(params: {
  rawNotes: string;
  pmsPlatform: PmsPlatform;
  imageUrl?: string;
  imageDataUrl?: string;
}): Promise<OnboardingGapScanResult> {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const prompt = `You are Arbio's Onboarding & Operational Intelligence Engine for newly acquired Berlin short-term rental apartments migrated from legacy PMS platforms (Smoobu, Apaleo, Hostaway, Mews).

Analyze the raw handover notes, WhatsApp chat export, owner email, and/or attached apartment/equipment photo below.

Source PMS: ${params.pmsPlatform}
Raw Multi-Format Handover Input:
"""
${params.rawNotes.slice(0, 4500)}
"""

Your task:
1. Extract structured property metadata (code like BER-KB-6D, name, Berlin district, street address, nightlyRateEur estimate, wifiSsid or "MISSING", accessType).
2. Extract every physical asset/appliance mentioned or visible in the photo (heating boiler, router, smart lock, dishwasher, breaker box) along with its exact location and any acquired building quirk.
3. Perform ruthless Operational Gap Detection: identify every missing detail that would cause a midnight guest lockout, heating failure, Wi-Fi ticket, or angry owner call (e.g., missing boiler service date / gas shutoff valve location, missing backup physical key box code, missing router power location, missing German emergency vendor, missing dynamic pricing floor). Assign realistic monthly EUR revenue risk per gap.
4. Draft a crisp, warm, high-agency follow-up email (subject + body, 120-180 words) to the outgoing property manager / owner requesting ONLY the missing items in a clean numbered list so Arbio can launch this unit cleanly with zero guest friction. No corporate fluff.`;

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: prompt }];

  const imagePart = loadImagePart(params.imageUrl, params.imageDataUrl);
  if (imagePart) {
    parts.push(imagePart);
  }

  const response = await ai.models.generateContent({
    model,
    contents: [{ role: 'user', parts }],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          propertyCode: { type: Type.STRING },
          propertyName: { type: Type.STRING },
          district: { type: Type.STRING },
          address: { type: Type.STRING },
          nightlyRateEur: { type: Type.NUMBER },
          wifiSsid: { type: Type.STRING },
          accessType: { type: Type.STRING },
          extractedAssets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  description: 'One of: heating, network, access, appliance, electrical',
                },
                model: { type: Type.STRING },
                locationInUnit: { type: Type.STRING },
                knownQuirk: { type: Type.STRING },
              },
              required: ['name', 'category', 'model', 'locationInUnit', 'knownQuirk'],
            },
          },
          detectedGaps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                field: { type: Type.STRING },
                severity: {
                  type: Type.STRING,
                  description: 'One of: high, medium, low',
                },
                whyItMatters: { type: Type.STRING },
                estimatedMonthlyRiskEur: { type: Type.NUMBER },
              },
              required: ['field', 'severity', 'whyItMatters', 'estimatedMonthlyRiskEur'],
            },
          },
          readinessScorePct: { type: Type.INTEGER },
          followUpEmailSubject: { type: Type.STRING },
          followUpEmailBody: { type: Type.STRING },
        },
        required: [
          'propertyCode',
          'propertyName',
          'district',
          'address',
          'nightlyRateEur',
          'wifiSsid',
          'accessType',
          'extractedAssets',
          'detectedGaps',
          'readinessScorePct',
          'followUpEmailSubject',
          'followUpEmailBody',
        ],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty onboarding gap scan.');
  }

  const parsed = JSON.parse(rawText) as Omit<
    OnboardingGapScanResult,
    'pmsPlatform' | 'estimatedMonthlyRevenueRiskEur' | 'modelUsed' | 'scannedAt'
  >;

  const validCats = new Set<Asset['category']>([
    'heating',
    'network',
    'access',
    'appliance',
    'electrical',
  ]);

  const normalizedAssets = (Array.isArray(parsed.extractedAssets) ? parsed.extractedAssets : []).map(
    (a) => ({
      name: a.name || 'Apartment Asset',
      category: validCats.has(a.category as Asset['category'])
        ? (a.category as Asset['category'])
        : 'appliance',
      model: a.model || 'Unspecified model',
      locationInUnit: a.locationInUnit || 'Location unverified',
      knownQuirk: a.knownQuirk || '',
    })
  );

  const normalizedGaps = (Array.isArray(parsed.detectedGaps) ? parsed.detectedGaps : []).map(
    (g, idx) => ({
      id: `gap-${idx + 1}`,
      field: g.field,
      severity:
        g.severity === 'high' || g.severity === 'medium' || g.severity === 'low'
          ? g.severity
          : ('medium' as const),
      whyItMatters: g.whyItMatters,
      estimatedMonthlyRiskEur: Math.max(40, Math.round(Number(g.estimatedMonthlyRiskEur) || 120)),
    })
  );

  const totalMonthlyRisk = normalizedGaps.reduce((sum, g) => sum + g.estimatedMonthlyRiskEur, 0);

  return {
    propertyCode: parsed.propertyCode || `BER-ACQ-${Math.floor(10 + Math.random() * 89)}`,
    propertyName: parsed.propertyName || 'Acquired Berlin Apartment',
    district: parsed.district || 'Kreuzberg',
    address: parsed.address || 'Berlin, Germany',
    pmsPlatform: params.pmsPlatform,
    nightlyRateEur: Math.max(95, Math.round(Number(parsed.nightlyRateEur) || 210)),
    wifiSsid: parsed.wifiSsid || 'MISSING — verify before go-live',
    accessType: parsed.accessType || 'Unverified lock hardware',
    extractedAssets: normalizedAssets,
    detectedGaps: normalizedGaps,
    readinessScorePct: Math.min(100, Math.max(15, Math.round(Number(parsed.readinessScorePct) || 58))),
    estimatedMonthlyRevenueRiskEur: totalMonthlyRisk,
    followUpEmailSubject: parsed.followUpEmailSubject,
    followUpEmailBody: parsed.followUpEmailBody,
    modelUsed: model,
    scannedAt: new Date().toISOString(),
  };
}

export async function answerOwnerCommercialQuestionWithGemini(params: {
  question: string;
  property: Property;
  metrics: PropertyCommercialMetrics;
  historicalIncidents: HistoricalIncidentRecord[];
  matchedCluster?: RecurrenceCluster;
}): Promise<OwnerCopilotResponse> {
  const ai = getGeminiClient();
  const model = getGeminiModelName();

  const unitHistory = params.historicalIncidents
    .filter((h) => h.propertyId === params.property.id)
    .map((h) => ({
      date: h.occurredAt.slice(0, 10),
      asset: h.assetModel,
      symptom: h.symptom,
      costEur: h.costEur,
      outcome: h.outcomeStatus,
    }));

  const response = await ai.models.generateContent({
    model,
    contents: `You are Arbio's Owner & Commercial Intelligence Copilot — combining operational engineering telemetry with hospitality revenue management (ADR, Occupancy, RevPAR, booking lead time, cancellations, and maintenance cost leakage).

Answer the property owner's question clearly, honestly, and with traceable evidence. NEVER include any guest names or personal guest details (strict PII isolation).

Owner Question: "${params.question}"

Property Commercial & Operational Context:
${JSON.stringify(
  {
    propertyCode: params.property.code,
    propertyName: params.property.name,
    district: params.property.district,
    pmsPlatform: params.metrics.pmsPlatform,
    ownerGroup: params.metrics.ownerGroup,
    adrEur: params.metrics.adrEur,
    occupancyPct: params.metrics.occupancyPct,
    revparEur: params.metrics.revparEur,
    districtPeerRevparEur: params.metrics.districtPeerRevparEur,
    revparDeltaPct: params.metrics.revparDeltaPct,
    bookingLeadTimeDays: params.metrics.bookingLeadTimeDays,
    cancellationRatePct: params.metrics.cancellationRatePct,
    guestRating: params.metrics.guestRating,
    maintenanceCostLeakageEur: params.metrics.maintenanceCostLeakageEur,
    estimatedRevenueUpsideMonthlyEur: params.metrics.estimatedRevenueUpsideMonthlyEur,
    unitIncidentHistory90d: unitHistory,
    portfolioEquipmentCluster: params.matchedCluster
      ? {
          equipmentModel: params.matchedCluster.equipmentModel,
          batchTag: params.matchedCluster.batchTag,
          verifiedFailedUnits: params.matchedCluster.propertiesWithVerifiedFailures.length,
          preventiveInspectionCostEur: params.matchedCluster.estimatedPreventiveCostEur,
          estimatedAvoidedCostEur: params.matchedCluster.estimatedAvoidedCostEur,
        }
      : null,
  },
  null,
  2
)}

Requirements:
1. Connect operational root causes (recurring equipment outages, maintenance leakage, review impact) directly to commercial outcomes (RevPAR gap vs district peers, occupancy drag, cancellations).
2. Provide an explicit evidence chain distinguishing observed/dataset_derived facts from commercial hypotheses.
3. Recommend BOTH a concrete PMS dynamic pricing/channel action AND a concrete operational action.
4. Draft concise, warm, high-trust owner-facing summary messages in BOTH German (ownerMessageDraftDe) and English (ownerMessageDraftEn), with zero robotic jargon and zero guest PII.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveSummary: { type: Type.STRING },
          evidenceChain: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                fact: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  description: 'One of: operations, revenue, guest_experience',
                },
                epistemicStatus: {
                  type: Type.STRING,
                  description: 'One of: observed, dataset_derived, hypothesis, verified',
                },
              },
              required: ['fact', 'category', 'epistemicStatus'],
            },
          },
          commercialRecommendation: { type: Type.STRING },
          pricingAction: { type: Type.STRING },
          operationalAction: { type: Type.STRING },
          estimatedMonthlyRevparLiftEur: { type: Type.NUMBER },
          ownerMessageDraftDe: { type: Type.STRING },
          ownerMessageDraftEn: { type: Type.STRING },
        },
        required: [
          'executiveSummary',
          'evidenceChain',
          'commercialRecommendation',
          'pricingAction',
          'operationalAction',
          'estimatedMonthlyRevparLiftEur',
          'ownerMessageDraftDe',
          'ownerMessageDraftEn',
        ],
      },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty owner intelligence response.');
  }

  const parsed = JSON.parse(rawText) as Omit<
    OwnerCopilotResponse,
    'propertyCode' | 'question' | 'modelUsed' | 'generatedAt'
  >;

  return {
    propertyCode: params.property.code,
    question: params.question,
    executiveSummary: parsed.executiveSummary,
    evidenceChain: Array.isArray(parsed.evidenceChain) ? parsed.evidenceChain : [],
    commercialRecommendation: parsed.commercialRecommendation,
    pricingAction: parsed.pricingAction,
    operationalAction: parsed.operationalAction,
    estimatedMonthlyRevparLiftEur: Math.max(
      0,
      Math.round(Number(parsed.estimatedMonthlyRevparLiftEur) || params.metrics.estimatedRevenueUpsideMonthlyEur)
    ),
    ownerMessageDraftDe: parsed.ownerMessageDraftDe,
    ownerMessageDraftEn: parsed.ownerMessageDraftEn,
    modelUsed: model,
    generatedAt: new Date().toISOString(),
  };
}



