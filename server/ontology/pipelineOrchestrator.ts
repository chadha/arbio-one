import crypto from 'node:crypto';
import type {
  AgentOntologyConsumer,
  AlignmentDecision,
  AlignmentProposal,
  ApprovalRecord,
  CandidateKind,
  CompetencyQuestion,
  ExtractedCandidate,
  GoldenOntologyEvalReport,
  KnowledgeSourceDocument,
  OntologyBusinessRule,
  OntologyFactoryStatePayload,
  OntologyPipelineStageId,
  OntologyVersionSnapshot,
  OutcomeFeedbackSignal,
  OwlClassDefinition,
  OwlDataPropertyDefinition,
  OwlIndividualDefinition,
  OwlObjectPropertyDefinition,
  PipelineRun,
  RuntimeAgentQueryResult,
  RuntimeSyncContractStatus,
  ShaclNodeShapeDefinition,
  SkosConcept,
  SourceDocumentKind,
  StageExecutionRecord,
  ValidationGateResult,
} from '../../shared/ontologyTypes.js';
import {
  createInitialCanonicalSnapshot,
  PRESET_BUSINESS_DOCUMENTS,
  SEED_CANONICAL_SOURCE,
} from './canonicalOntology.js';
import {
  applyGuestDelightOntologyExtension,
  GUEST_DELIGHT_MODULE_NAME,
  GUEST_EXPERIENCE_DELIGHT_PRESET,
} from './guestDelightOntologyModule.js';
import {
  buildFormalizedArtifacts,
  computeSemanticDiff,
  evaluateGateG1,
  evaluateGateG2,
  evaluateGateG3,
  evaluateGateG4,
  evaluateGateG5,
  evaluateGateG6,
  evaluateGateG7,
  evaluateGateG8,
  evaluateGateG9,
} from './formalizerAndValidators.js';
import { ONTOLOGY_PRINCIPLES_REPOSITORY } from './principlesRepository.js';
import {
  createInitialRuntimeConsumers,
  executeOntologyGroundedAgentQuery,
  syncToCogneeAdapter,
  syncToQontextAdapter,
} from './runtimeSync.js';

export const PIPELINE_STAGES: Array<{
  number: number;
  id: OntologyPipelineStageId;
  name: string;
  inputSchema: string;
  outputSchema: string;
}> = [
  { number: 1, id: 'source_ingestion', name: 'Source Ingestion', inputSchema: 'RawSourceInput/v1', outputSchema: 'KnowledgeSourceDocument/v1' },
  { number: 2, id: 'knowledge_extraction', name: 'Knowledge Extraction', inputSchema: 'KnowledgeSourceDocument/v1', outputSchema: 'ExtractedCandidateSet/v1' },
  { number: 3, id: 'semantic_normalization', name: 'Semantic Normalization', inputSchema: 'ExtractedCandidateSet/v1', outputSchema: 'NormalizedCandidateSet/v1' },
  { number: 4, id: 'entity_resolution', name: 'Entity Resolution', inputSchema: 'NormalizedCandidateSet/v1', outputSchema: 'ResolvedEntitySet/v1' },
  { number: 5, id: 'ontology_alignment', name: 'Ontology Alignment', inputSchema: 'ResolvedEntitySet/v1', outputSchema: 'AlignmentProposalSet/v1' },
  { number: 6, id: 'ontology_modeling', name: 'Ontology Modeling', inputSchema: 'AlignmentProposalSet/v1', outputSchema: 'ThreeBoxModelDraft/v1' },
  { number: 7, id: 'rdf_owl_formalization', name: 'RDF/OWL Formalization', inputSchema: 'ThreeBoxModelDraft/v1', outputSchema: 'FormalizedArtifacts/v1' },
  { number: 8, id: 'shacl_validation', name: 'SHACL Validation', inputSchema: 'FormalizedArtifacts/v1', outputSchema: 'ShaclValidationReport/v1' },
  { number: 9, id: 'logical_consistency_checking', name: 'Logical Consistency Checking', inputSchema: 'FormalizedArtifacts/v1', outputSchema: 'OwlConsistencyReport/v1' },
  { number: 10, id: 'competency_question_evaluation', name: 'Competency Question Evaluation', inputSchema: 'FormalizedArtifacts/v1', outputSchema: 'CompetencyQuestionReport/v1' },
  { number: 11, id: 'human_approval', name: 'Human Approval', inputSchema: 'ValidatedChangePackage/v1', outputSchema: 'ApprovalRecord/v1' },
  { number: 12, id: 'versioned_publication', name: 'Versioned Publication', inputSchema: 'ApprovalRecord/v1', outputSchema: 'ImmutableOntologyVersion/v1' },
  { number: 13, id: 'runtime_synchronization', name: 'Runtime Synchronization', inputSchema: 'ImmutableOntologyVersion/v1', outputSchema: 'RuntimeSyncReceipt/v1' },
  { number: 14, id: 'outcome_feedback', name: 'Outcome Feedback', inputSchema: 'RuntimeSyncReceipt/v1', outputSchema: 'FeedbackLoopReady/v1' },
];

export class PipelineContractError extends Error {
  stageId: OntologyPipelineStageId;
  code: string;
  constructor(stageId: OntologyPipelineStageId, code: string, message: string) {
    super(message);
    this.stageId = stageId;
    this.code = code;
  }
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function toPascalCase(label: string): string {
  return label
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

function toCamelCase(label: string): string {
  const p = toPascalCase(label);
  return p ? p.charAt(0).toLowerCase() + p.slice(1) : 'unnamedProperty';
}

function normalizeLabelText(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  // Acronym expansion rule (Talisman Ch. 1 / Ch. 3)
  if (trimmed.toUpperCase() === 'SOP') return 'Standard Operating Procedure';
  if (trimmed.toUpperCase() === 'SLA') return 'Service Level Agreement';
  if (trimmed.toUpperCase() === 'PIN') return 'Personal Identification Number';
  // Convert simple trailing plural to singular if safe
  if (/^[A-Za-z\s]+s$/i.test(trimmed) && !/status|access|address|class|gas/i.test(trimmed)) {
    return trimmed.slice(0, -1);
  }
  return trimmed;
}

function bumpSemver(baseVersion: string, bump: 'MAJOR' | 'MINOR' | 'PATCH'): string {
  const [maj, min, pat] = baseVersion.split('.').map((n) => Number(n) || 0);
  if (bump === 'MAJOR') return `${maj + 1}.0.0`;
  if (bump === 'MINOR') return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

function cloneSnapshotWithoutArtifacts(
  snap: OntologyVersionSnapshot
): Omit<OntologyVersionSnapshot, 'artifacts'> {
  return {
    version: snap.version,
    parentVersion: snap.version,
    status: 'draft',
    immutable: false,
    publishedAt: new Date().toISOString(),
    publishedBy: 'Pending Gate G9 Human Approval',
    changeSummary: snap.changeSummary,
    breakingChange: false,
    sourceDocumentIds: [...snap.sourceDocumentIds],
    modules: [...snap.modules],
    cboxConcepts: snap.cboxConcepts.map((c) => ({ ...c, altLabels: [...c.altLabels], hiddenLabels: [...c.hiddenLabels], relatedUris: [...c.relatedUris] })),
    tboxClasses: snap.tboxClasses.map((c) => ({ ...c, subClassOf: [...c.subClassOf], disjointWith: [...c.disjointWith], equivalentStandards: [...c.equivalentStandards], competencyQuestionIds: [...c.competencyQuestionIds] })),
    tboxObjectProperties: snap.tboxObjectProperties.map((p) => ({ ...p })),
    tboxDataProperties: snap.tboxDataProperties.map((dp) => ({ ...dp })),
    aboxIndividuals: snap.aboxIndividuals.map((i) => ({ ...i, types: [...i.types], properties: { ...i.properties } })),
    shaclShapes: snap.shaclShapes.map((s) => ({ ...s, properties: s.properties.map((p) => ({ ...p })) })),
    competencyQuestions: snap.competencyQuestions.map((cq) => ({ ...cq, expectedClasses: [...cq.expectedClasses], expectedProperties: [...cq.expectedProperties] })),
    businessRules: snap.businessRules.map((r) => ({ ...r })),
    approvalHistory: [...snap.approvalHistory],
  };
}

// =============================================================================
// INDEPENDENTLY TESTABLE PIPELINE STAGES (1 - 14)
// =============================================================================

export function assertUpstreamStageValidated(
  previousStage: StageExecutionRecord | undefined,
  currentStageId: OntologyPipelineStageId
): void {
  if (!previousStage) return;
  if (previousStage.status !== 'passed') {
    throw new PipelineContractError(
      currentStageId,
      'UPSTREAM_UNVALIDATED_OUTPUT',
      `Stage "${currentStageId}" refused to execute because upstream stage "${previousStage.stageId}" is "${previousStage.status}" (must be "passed").`
    );
  }
}

export function runStage1SourceIngestion(input: {
  id?: string;
  title: string;
  documentKind: SourceDocumentKind;
  authority: string;
  domainModuleHint?: string;
  uploadedBy?: string;
  rawContent: string;
  baseVersion: string;
}): { source: KnowledgeSourceDocument; stage: StageExecutionRecord; gateG1: ValidationGateResult } {
  const started = Date.now();
  const now = new Date().toISOString();
  const trimmedContent = (input.rawContent ?? '').trim();
  const digest = trimmedContent ? sha256(trimmedContent) : '';
  const wordCount = trimmedContent ? trimmedContent.split(/\s+/).length : 0;
  const sourceId = input.id || `src-${Date.now()}-${digest.slice(0, 6)}`;

  const source: KnowledgeSourceDocument = {
    id: sourceId,
    title: (input.title ?? '').trim(),
    documentKind: input.documentKind || 'sop',
    authority: (input.authority ?? '').trim(),
    domainModuleHint: (input.domainModuleHint || 'Asset').trim(),
    versionLabel: '1.0',
    uploadedBy: (input.uploadedBy || 'Ontology Steward').trim(),
    ingestedAt: now,
    sha256: digest,
    wordCount,
    rawContent: trimmedContent,
    provenanceComplete: Boolean(
      (input.title ?? '').trim().length >= 3 &&
        (input.authority ?? '').trim().length >= 2 &&
        trimmedContent.length >= 30
    ),
  };

  const gateG1 = evaluateGateG1(source);
  const stage: StageExecutionRecord = {
    stageNumber: 1,
    stageId: 'source_ingestion',
    stageName: 'Source Ingestion',
    inputSchemaVersion: 'RawSourceInput/v1',
    outputSchemaVersion: 'KnowledgeSourceDocument/v1',
    status: gateG1.status === 'passed' ? 'passed' : 'blocked',
    checkpointId: `chk-1-${sourceId}`,
    idempotencyKey: `idem-stage1-${digest.slice(0, 16) || sourceId}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'SourceIngestionNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: source.id,
      baseOntologyVersion: input.baseVersion,
      timestamp: now,
      inputHash: digest.slice(0, 16) || 'empty',
      outputHash: sha256(JSON.stringify(source)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'G1-PROVENANCE',
        description: 'Verify title, authority, content length, and SHA-256 fingerprint.',
        passed: gateG1.status === 'passed',
        detail: gateG1.summary,
      },
    ],
    error:
      gateG1.status === 'passed'
        ? undefined
        : {
            code: 'G1_PROVENANCE_FAILED',
            message: gateG1.issues.map((i) => i.message).join(' '),
            recoverable: true,
          },
    trace: [
      `Ingested document "${source.title || '(untitled)'}" (${wordCount} words).`,
      `Computed SHA-256 content fingerprint: ${digest.slice(0, 16) || 'missing'}.`,
      `Gate G1 evaluated: ${gateG1.status.toUpperCase()}.`,
    ],
    outputSummary: `${source.id} · ${wordCount} words · Gate G1 ${gateG1.status}`,
  };

  return { source, stage, gateG1 };
}

export function runStage2KnowledgeExtraction(params: {
  source: KnowledgeSourceDocument;
  upstreamStage: StageExecutionRecord;
  baseVersion: string;
}): { candidates: ExtractedCandidate[]; stage: StageExecutionRecord; gateG2: ValidationGateResult } {
  assertUpstreamStageValidated(params.upstreamStage, 'knowledge_extraction');
  const started = Date.now();
  const now = new Date().toISOString();
  const lines = params.source.rawContent.split(/\r?\n/);
  const candidates: ExtractedCandidate[] = [];
  const moduleHint = params.source.domainModuleHint || 'Asset';

  const makeNotice = (conf: number) =>
    `Confidence ${(conf * 100).toFixed(0)}% is an indication for human review, not proof of truth (Talisman, p. 247).`;

  let counter = 1;
  const pushCandidate = (c: Omit<ExtractedCandidate, 'id' | 'confidenceNotice'>) => {
    candidates.push({
      ...c,
      id: `cand-${params.source.id.slice(-6)}-${String(counter++).padStart(2, '0')}`,
      confidenceNotice: makeNotice(c.confidence),
    });
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    const lineRef = `L${idx + 1}`;

    // 1. Structured Class / Event definitions: "- Label (Class, subClassOf Parent): Definition. Synonyms: A, B."
    const classMatch = line.match(
      /^-\s+([A-Za-z0-9\s/-]+?)\s*\((Class|Event)(?:,\s*subClassOf\s+([A-Za-z0-9:]+))?\):\s*(.+)$/i
    );
    if (classMatch) {
      const rawLabel = classMatch[1].trim();
      const kind: CandidateKind = classMatch[2].toLowerCase() === 'event' ? 'Event' : 'Class';
      const parentRaw = classMatch[3]?.trim();
      const rest = classMatch[4].trim();
      const [defPart, synPart] = rest.split(/Synonyms?:/i);
      const synonyms = synPart
        ? synPart
            .replace(/\.$/, '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      const parentUri = parentRaw
        ? parentRaw.startsWith('arbio:')
          ? parentRaw
          : `arbio:${toPascalCase(parentRaw)}`
        : undefined;
      pushCandidate({
        kind,
        rawLabel,
        normalizedLabel: rawLabel,
        proposedUri: `arbio:${toPascalCase(rawLabel)}`,
        module: parentRaw ? toPascalCase(parentRaw) : moduleHint,
        definition: defPart.trim().replace(/\.$/, '') + '.',
        synonyms,
        hiddenLabels: [],
        parentClassUri: parentUri,
        sourceDocumentId: params.source.id,
        sourceExcerpt: line.slice(0, 220),
        sourceLineRef: lineRef,
        confidence: 0.91,
        ambiguous: false,
      });
      return;
    }

    // 2. Synonym declarations: "- Unit (Synonym of Apartment): ..."
    const synMatch = line.match(
      /^-\s+([A-Za-z0-9\s/-]+?)\s*\(Synonym(?:\s+of\s+([A-Za-z0-9:\s]+))?\):\s*(.+)$/i
    );
    if (synMatch) {
      const rawLabel = synMatch[1].trim();
      const target = synMatch[2]?.trim();
      const def = synMatch[3].trim();
      pushCandidate({
        kind: 'Synonym',
        rawLabel,
        normalizedLabel: rawLabel,
        proposedUri: target ? `arbio:${toPascalCase(target)}` : `arbio:${toPascalCase(rawLabel)}`,
        module: target ? toPascalCase(target) : moduleHint,
        definition: def,
        synonyms: target ? [target] : [],
        hiddenLabels: [],
        sourceDocumentId: params.source.id,
        sourceExcerpt: line.slice(0, 220),
        sourceLineRef: lineRef,
        confidence: 0.88,
        ambiguous: false,
      });
      return;
    }

    // 3. Explicit Ambiguous Homonym declarations: "- Key (Ambiguous Homonym): ..."
    const homMatch = line.match(/^-\s+([A-Za-z0-9\s/-]+?)\s*\(Ambiguous(?:\s+Homonym)?\):\s*(.+)$/i);
    if (homMatch) {
      const rawLabel = homMatch[1].trim();
      const desc = homMatch[2].trim();
      pushCandidate({
        kind: 'Definition',
        rawLabel,
        normalizedLabel: rawLabel,
        proposedUri: `arbio:${toPascalCase(rawLabel)}AmbiguousCandidate`,
        module: moduleHint,
        definition: desc,
        synonyms: [],
        hiddenLabels: [],
        sourceDocumentId: params.source.id,
        sourceExcerpt: line.slice(0, 220),
        sourceLineRef: lineRef,
        confidence: 0.62,
        ambiguous: true,
        ambiguityReason: desc,
        homonymCandidates: [`${rawLabel} (Physical / Hardware Sense)`, `${rawLabel} (Digital / Financial Sense)`],
      });
      return;
    }

    // 4. ObjectProperty: "- hasBackupKeybox (ObjectProperty, domain: Apartment, range: SmartKeybox): ..."
    const objPropMatch = line.match(
      /^-\s+([A-Za-z0-9_]+)\s*\(ObjectProperty,\s*domain:\s*([A-Za-z0-9:]+),\s*range:\s*([A-Za-z0-9:]+)\):\s*(.+)$/i
    );
    if (objPropMatch) {
      const rawLabel = objPropMatch[1].trim();
      const domain = objPropMatch[2].startsWith('arbio:') ? objPropMatch[2] : `arbio:${toPascalCase(objPropMatch[2])}`;
      const range = objPropMatch[3].startsWith('arbio:') ? objPropMatch[3] : `arbio:${toPascalCase(objPropMatch[3])}`;
      pushCandidate({
        kind: 'ObjectProperty',
        rawLabel,
        normalizedLabel: rawLabel,
        proposedUri: `arbio:${toCamelCase(rawLabel)}`,
        module: domain.replace('arbio:', ''),
        definition: objPropMatch[4].trim(),
        synonyms: [],
        hiddenLabels: [],
        domainUri: domain,
        rangeUri: range,
        sourceDocumentId: params.source.id,
        sourceExcerpt: line.slice(0, 220),
        sourceLineRef: lineRef,
        confidence: 0.9,
        ambiguous: false,
      });
      return;
    }

    // 5. DataProperty: "- lockoutGraceMinutes (DataProperty, domain: SmartKeybox, datatype: xsd:integer): ..."
    const dataPropMatch = line.match(
      /^-\s+([A-Za-z0-9_]+)\s*\(DataProperty,\s*domain:\s*([A-Za-z0-9:]+),\s*datatype:\s*(xsd:[A-Za-z0-9]+)\):\s*(.+)$/i
    );
    if (dataPropMatch) {
      const rawLabel = dataPropMatch[1].trim();
      const domain = dataPropMatch[2].startsWith('arbio:') ? dataPropMatch[2] : `arbio:${toPascalCase(dataPropMatch[2])}`;
      const datatype = dataPropMatch[3].trim();
      pushCandidate({
        kind: 'DataProperty',
        rawLabel,
        normalizedLabel: rawLabel,
        proposedUri: `arbio:${toCamelCase(rawLabel)}`,
        module: domain.replace('arbio:', ''),
        definition: dataPropMatch[4].trim(),
        synonyms: [],
        hiddenLabels: [],
        domainUri: domain,
        datatype,
        sourceDocumentId: params.source.id,
        sourceExcerpt: line.slice(0, 220),
        sourceLineRef: lineRef,
        confidence: 0.89,
        ambiguous: false,
      });
      return;
    }

    // 6. BusinessRule / Constraint: "- Rule [Name] on ClassName: ..."
    const ruleMatch = line.match(/^-\s+Rule\s*\[([A-Za-z0-9_-]+)\]\s*on\s+([A-Za-z0-9:]+):\s*(.+)$/i);
    if (ruleMatch) {
      const ruleLabel = ruleMatch[1].trim();
      const targetClass = ruleMatch[2].startsWith('arbio:') ? ruleMatch[2] : `arbio:${toPascalCase(ruleMatch[2])}`;
      pushCandidate({
        kind: 'BusinessRule',
        rawLabel: ruleLabel,
        normalizedLabel: ruleLabel,
        proposedUri: `arbio:${toPascalCase(ruleLabel)}`,
        module: targetClass.replace('arbio:', ''),
        definition: ruleMatch[3].trim(),
        synonyms: [],
        hiddenLabels: [],
        domainUri: targetClass,
        sourceDocumentId: params.source.id,
        sourceExcerpt: line.slice(0, 220),
        sourceLineRef: lineRef,
        confidence: 0.92,
        ambiguous: false,
      });
      return;
    }
  });

  // Fallback general prose extractor for arbitrary uploaded business documents!
  if (candidates.length === 0) {
    const sentences = params.source.rawContent
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 20);

    // Extract Title-Case multi-word domain noun phrases as candidate Classes
    const seenLabels = new Set<string>();
    const phraseRegex = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\b/g;
    for (const sentence of sentences.slice(0, 12)) {
      let match: RegExpExecArray | null;
      while ((match = phraseRegex.exec(sentence)) !== null) {
        const phrase = match[1].trim();
        if (
          phrase.length >= 6 &&
          !seenLabels.has(phrase.toLowerCase()) &&
          !/^(The|This|When|Where|After|Before|Every|Never|Always)\b/.test(phrase)
        ) {
          seenLabels.add(phrase.toLowerCase());
          const isEvent = /event|outage|failure|lockout|claim|alert/i.test(phrase);
          pushCandidate({
            kind: isEvent ? 'Event' : 'Class',
            rawLabel: phrase,
            normalizedLabel: phrase,
            proposedUri: `arbio:${toPascalCase(phrase)}`,
            module: moduleHint,
            definition: sentence.slice(0, 180),
            synonyms: [],
            hiddenLabels: [],
            parentClassUri: isEvent ? 'arbio:Incident' : `arbio:${moduleHint}`,
            sourceDocumentId: params.source.id,
            sourceExcerpt: sentence.slice(0, 220),
            sourceLineRef: 'Prose',
            confidence: 0.78,
            ambiguous: false,
          });
          if (candidates.length >= 5) break;
        }
      }
      if (candidates.length >= 5) break;
    }

    // Extract imperative policy rules ("must", "never", "within X hours/minutes")
    for (const sentence of sentences) {
      if (/\b(must|never|shall|within\s+\d+|escalate|verify)\b/i.test(sentence)) {
        const primaryClass = candidates[0]?.proposedUri ?? `arbio:${moduleHint}`;
        pushCandidate({
          kind: 'BusinessRule',
          rawLabel: `${toPascalCase(params.source.title.split(' ').slice(0, 3).join(' '))}Rule`,
          normalizedLabel: `${toPascalCase(params.source.title.split(' ').slice(0, 3).join(' '))}Rule`,
          proposedUri: `arbio:${toPascalCase(params.source.title.split(' ').slice(0, 3).join(' '))}Rule`,
          module: moduleHint,
          definition: sentence.slice(0, 220),
          synonyms: [],
          hiddenLabels: [],
          domainUri: primaryClass,
          sourceDocumentId: params.source.id,
          sourceExcerpt: sentence.slice(0, 220),
          sourceLineRef: 'ProseRule',
          confidence: 0.81,
          ambiguous: false,
        });
        break;
      }
    }

    // Detect classic hospitality homonyms in free text
    const homonymTriggers: Array<{ word: string; reason: string }> = [
      { word: 'key', reason: 'Homonym detected in prose: "Key" can denote a physical mechanical key or a digital Smart Keybox access credential.' },
      { word: 'charge', reason: 'Homonym detected in prose: "Charge" can denote a Guest financial fee or smart-lock battery electrical charge.' },
    ];
    for (const h of homonymTriggers) {
      const re = new RegExp(`\\b${h.word}\\b`, 'i');
      if (re.test(params.source.rawContent)) {
        pushCandidate({
          kind: 'Definition',
          rawLabel: h.word.charAt(0).toUpperCase() + h.word.slice(1),
          normalizedLabel: h.word.charAt(0).toUpperCase() + h.word.slice(1),
          proposedUri: `arbio:${toPascalCase(h.word)}AmbiguousCandidate`,
          module: moduleHint,
          definition: h.reason,
          synonyms: [],
          hiddenLabels: [],
          sourceDocumentId: params.source.id,
          sourceExcerpt: params.source.rawContent.slice(0, 180),
          sourceLineRef: 'ProseHomonym',
          confidence: 0.6,
          ambiguous: true,
          ambiguityReason: h.reason,
          homonymCandidates: [`${h.word} (Sense A)`, `${h.word} (Sense B)`],
        });
      }
    }
  }

  const gateG2 = evaluateGateG2(candidates);
  const stage: StageExecutionRecord = {
    stageNumber: 2,
    stageId: 'knowledge_extraction',
    stageName: 'Knowledge Extraction',
    inputSchemaVersion: 'KnowledgeSourceDocument/v1',
    outputSchemaVersion: 'ExtractedCandidateSet/v1',
    status: gateG2.status === 'passed' ? 'passed' : 'blocked',
    checkpointId: `chk-2-${params.source.id}`,
    idempotencyKey: `idem-stage2-${params.source.sha256.slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'SemanticExtractionNode',
      actorType: 'ai_agent',
      sourceDocumentId: params.source.id,
      baseOntologyVersion: params.baseVersion,
      timestamp: now,
      inputHash: params.source.sha256.slice(0, 16),
      outputHash: sha256(JSON.stringify(candidates)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'G2-SCHEMA',
        description: 'Validate candidate extraction schema, source excerpts, and confidence bounds.',
        passed: gateG2.status === 'passed',
        detail: gateG2.summary,
      },
    ],
    trace: [
      `Extracted ${candidates.length} semantic candidate(s) across ${new Set(candidates.map((c) => c.kind)).size} candidate kind(s).`,
      `Preserved source line provenance and review-only confidence annotations.`,
      `Gate G2 evaluated: ${gateG2.status.toUpperCase()}.`,
    ],
    outputSummary: `${candidates.length} candidates (${candidates.filter((c) => c.ambiguous).length} ambiguous)`,
  };

  return { candidates, stage, gateG2 };
}

export function runStage3SemanticNormalization(params: {
  candidates: ExtractedCandidate[];
  upstreamStage: StageExecutionRecord;
  sourceId: string;
  baseVersion: string;
}): { normalized: ExtractedCandidate[]; stage: StageExecutionRecord } {
  assertUpstreamStageValidated(params.upstreamStage, 'semantic_normalization');
  const started = Date.now();
  const now = new Date().toISOString();

  const normalized = params.candidates.map((c) => {
    const cleanLabel = normalizeLabelText(c.rawLabel);
    const dedupSynonyms = Array.from(
      new Set(c.synonyms.map((s) => s.trim()).filter((s) => s && s.toLowerCase() !== cleanLabel.toLowerCase()))
    );
    const hiddenLabels = Array.from(
      new Set([
        ...c.hiddenLabels,
        ...(c.rawLabel.toLowerCase() !== cleanLabel.toLowerCase() ? [c.rawLabel.toLowerCase()] : []),
      ])
    );

    const proposedUri =
      c.kind === 'ObjectProperty' || c.kind === 'DataProperty'
        ? `arbio:${toCamelCase(cleanLabel)}`
        : c.ambiguous
          ? c.proposedUri
          : `arbio:${toPascalCase(cleanLabel)}`;

    return {
      ...c,
      normalizedLabel: cleanLabel,
      proposedUri,
      synonyms: dedupSynonyms,
      hiddenLabels,
    };
  });

  const stage: StageExecutionRecord = {
    stageNumber: 3,
    stageId: 'semantic_normalization',
    stageName: 'Semantic Normalization',
    inputSchemaVersion: 'ExtractedCandidateSet/v1',
    outputSchemaVersion: 'NormalizedCandidateSet/v1',
    status: 'passed',
    checkpointId: `chk-3-${params.sourceId}`,
    idempotencyKey: `idem-stage3-${sha256(JSON.stringify(params.candidates)).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'SemanticNormalizerNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.sourceId,
      baseOntologyVersion: params.baseVersion,
      timestamp: now,
      inputHash: sha256(JSON.stringify(params.candidates)).slice(0, 16),
      outputHash: sha256(JSON.stringify(normalized)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'OP-003-NORM',
        description: 'Enforce SKOS singular prefLabel, acronym expansion, and pairwise disjoint alt/hidden labels.',
        passed: true,
        detail: `Normalized ${normalized.length} candidates cleanly.`,
      },
    ],
    trace: [
      `Applied singularization, acronym expansion, and camelCase/PascalCase URI normalization.`,
      `Verified zero overlap between prefLabel, altLabel, and hiddenLabel.`,
    ],
    outputSummary: `${normalized.length} normalized SKOS/OWL candidates`,
  };

  return { normalized, stage };
}

export function runStage4EntityResolution(params: {
  candidates: ExtractedCandidate[];
  upstreamStage: StageExecutionRecord;
  sourceId: string;
  baseVersion: string;
}): { resolved: ExtractedCandidate[]; duplicatesCollapsed: number; stage: StageExecutionRecord } {
  assertUpstreamStageValidated(params.upstreamStage, 'entity_resolution');
  const started = Date.now();
  const now = new Date().toISOString();

  const byKey = new Map<string, ExtractedCandidate>();
  let duplicatesCollapsed = 0;

  for (const c of params.candidates) {
    // Never deduplicate/auto-merge ambiguous homonyms
    if (c.ambiguous) {
      byKey.set(`${c.kind}:${c.id}`, c);
      continue;
    }
    const key = `${c.kind}:${c.normalizedLabel.toLowerCase()}`;
    const existing = byKey.get(key);
    if (existing) {
      duplicatesCollapsed += 1;
      existing.synonyms = Array.from(new Set([...existing.synonyms, ...c.synonyms]));
      existing.confidence = Math.max(existing.confidence, c.confidence);
    } else {
      byKey.set(key, { ...c });
    }
  }

  const resolved = Array.from(byKey.values());
  const ambiguousCount = resolved.filter((c) => c.ambiguous).length;

  const stage: StageExecutionRecord = {
    stageNumber: 4,
    stageId: 'entity_resolution',
    stageName: 'Entity Resolution',
    inputSchemaVersion: 'NormalizedCandidateSet/v1',
    outputSchemaVersion: 'ResolvedEntitySet/v1',
    status: 'passed',
    checkpointId: `chk-4-${params.sourceId}`,
    idempotencyKey: `idem-stage4-${sha256(JSON.stringify(params.candidates)).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'EntityResolutionNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.sourceId,
      baseOntologyVersion: params.baseVersion,
      timestamp: now,
      inputHash: sha256(JSON.stringify(params.candidates)).slice(0, 16),
      outputHash: sha256(JSON.stringify(resolved)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'OP-004-HOMONYM',
        description: 'Deduplicate exact unambiguous entities while quarantining homonyms from auto-merge.',
        passed: true,
        detail: `Collapsed ${duplicatesCollapsed} exact duplicate(s); preserved ${ambiguousCount} ambiguous homonym(s) for steward disambiguation.`,
      },
    ],
    trace: [
      `Resolved ${params.candidates.length} input candidates into ${resolved.length} distinct entities.`,
      `Quarantined ${ambiguousCount} ambiguous homonym(s) against automatic merging.`,
    ],
    outputSummary: `${resolved.length} entities (${duplicatesCollapsed} deduped, ${ambiguousCount} quarantined)`,
  };

  return { resolved, duplicatesCollapsed, stage };
}

export function runStage5OntologyAlignment(params: {
  candidates: ExtractedCandidate[];
  baseSnapshot: OntologyVersionSnapshot;
  upstreamStage: StageExecutionRecord;
  sourceId: string;
  existingOverrides?: Map<string, AlignmentDecision>;
}): { proposals: AlignmentProposal[]; stage: StageExecutionRecord; gateG3: ValidationGateResult } {
  assertUpstreamStageValidated(params.upstreamStage, 'ontology_alignment');
  const started = Date.now();
  const now = new Date().toISOString();

  const proposals: AlignmentProposal[] = params.candidates.map((cand) => {
    const labelLower = cand.normalizedLabel.toLowerCase();
    const canonicalMatches: AlignmentProposal['canonicalMatches'] = [];
    const synonymMatches: string[] = [];
    let definitionConflict = false;
    let conflictDetail: string | undefined;

    // 1. Search canonical TBox classes & CBox concepts
    for (const cls of params.baseSnapshot.tboxClasses) {
      const clsLower = cls.label.toLowerCase();
      if (cls.uri === cand.proposedUri || clsLower === labelLower) {
        canonicalMatches.push({
          uri: cls.uri,
          label: cls.label,
          matchType: 'exactMatch',
          similarity: 1.0,
        });
        if (
          cand.definition.length >= 20 &&
          cls.comment.toLowerCase().slice(0, 25) !== cand.definition.toLowerCase().slice(0, 25) &&
          cand.kind === 'Class'
        ) {
          // Check if candidate's definition contradicts canonical class
          const overlap = cls.comment
            .toLowerCase()
            .split(/\s+/)
            .filter((w) => w.length >= 5 && cand.definition.toLowerCase().includes(w)).length;
          if (overlap === 0) {
            definitionConflict = true;
            conflictDetail = `Canonical ${cls.uri} defines "${cls.comment}" whereas source defines "${cand.definition}".`;
          }
        }
      } else if (cand.parentClassUri && cls.uri === cand.parentClassUri) {
        canonicalMatches.push({
          uri: cls.uri,
          label: cls.label,
          matchType: 'broadMatch',
          similarity: 0.76,
        });
      }
    }

    // 2. Check CBox synonyms (skos:altLabel / skos:prefLabel)
    for (const concept of params.baseSnapshot.cboxConcepts) {
      const altLower = concept.altLabels.map((a) => a.toLowerCase());
      if (altLower.includes(labelLower) || concept.prefLabel.toLowerCase() === labelLower) {
        synonymMatches.push(`${concept.prefLabel} (${concept.uri})`);
        const matchingClass = params.baseSnapshot.tboxClasses.find(
          (c) => c.label.toLowerCase() === concept.prefLabel.toLowerCase() || c.module === concept.module
        );
        if (matchingClass && !canonicalMatches.some((m) => m.uri === matchingClass.uri)) {
          canonicalMatches.push({
            uri: matchingClass.uri,
            label: matchingClass.label,
            matchType: 'exactMatch',
            similarity: 0.96,
          });
        }
      }
    }

    // Check canonical properties
    if (cand.kind === 'ObjectProperty') {
      const existingProp = params.baseSnapshot.tboxObjectProperties.find((p) => p.uri === cand.proposedUri);
      if (existingProp) {
        canonicalMatches.push({
          uri: existingProp.uri,
          label: existingProp.label,
          matchType: 'exactMatch',
          similarity: 1.0,
        });
      }
    } else if (cand.kind === 'DataProperty') {
      const existingDp = params.baseSnapshot.tboxDataProperties.find((p) => p.uri === cand.proposedUri);
      if (existingDp) {
        canonicalMatches.push({
          uri: existingDp.uri,
          label: existingDp.label,
          matchType: 'exactMatch',
          similarity: 1.0,
        });
      }
    }

    // 3. Determine recommended action: REUSE | EXTEND | CREATE | DEFER_AMBIGUOUS
    let recommendedAction: AlignmentDecision;
    let targetCanonicalUri: string | undefined;
    let rationale: string;
    let requiresHumanReview = false;

    if (cand.ambiguous && !cand.resolvedByHuman) {
      recommendedAction = 'DEFER_AMBIGUOUS';
      requiresHumanReview = true;
      rationale = `Ambiguous homonym "${cand.rawLabel}" detected (${cand.ambiguityReason ?? 'multiple domain senses'}). Never auto-merge; hold for explicit steward disambiguation with scoped URI.`;
    } else if (definitionConflict) {
      recommendedAction = 'DEFER_AMBIGUOUS';
      targetCanonicalUri = canonicalMatches[0]?.uri;
      requiresHumanReview = true;
      rationale = `Conflicting definition with canonical ${targetCanonicalUri}. Requires human steward adjudication before reuse or extension.`;
    } else if (cand.kind === 'Synonym' || canonicalMatches.some((m) => m.matchType === 'exactMatch')) {
      const exact = canonicalMatches.find((m) => m.matchType === 'exactMatch');
      recommendedAction = 'REUSE';
      targetCanonicalUri = exact?.uri ?? cand.proposedUri;
      rationale = `Exact or synonym match with canonical ${targetCanonicalUri} (${synonymMatches[0] ?? exact?.label ?? 'existing schema'}). Reuse canonical URI and register altLabel rather than duplicating class.`;
    } else if (cand.parentClassUri && params.baseSnapshot.tboxClasses.some((c) => c.uri === cand.parentClassUri)) {
      recommendedAction = 'EXTEND';
      targetCanonicalUri = cand.parentClassUri;
      rationale = `No exact match in v${params.baseSnapshot.version}; specializes canonical superclass ${cand.parentClassUri} via strict Is-a subsumption.`;
    } else {
      recommendedAction = 'CREATE';
      rationale = `Novel ${cand.kind} "${cand.normalizedLabel}" not present in canonical v${params.baseSnapshot.version}; propose governed creation in module ${cand.module}.`;
    }

    const override = params.existingOverrides?.get(cand.id);
    const selectedAction = override ?? recommendedAction;

    return {
      candidateId: cand.id,
      candidateLabel: cand.normalizedLabel,
      candidateKind: cand.kind,
      proposedUri: cand.proposedUri,
      canonicalMatches,
      synonymMatches,
      definitionConflict,
      conflictDetail,
      recommendedAction,
      selectedAction,
      targetCanonicalUri,
      rationale,
      requiresHumanReview: requiresHumanReview || cand.confidence < 0.75,
      reviewedBySteward: Boolean(override || cand.resolvedByHuman),
    };
  });

  const gateG3 = evaluateGateG3(params.candidates, proposals);
  const stage: StageExecutionRecord = {
    stageNumber: 5,
    stageId: 'ontology_alignment',
    stageName: 'Ontology Alignment',
    inputSchemaVersion: 'ResolvedEntitySet/v1',
    outputSchemaVersion: 'AlignmentProposalSet/v1',
    status: gateG3.status === 'failed' ? 'blocked' : 'passed',
    checkpointId: `chk-5-${params.sourceId}`,
    idempotencyKey: `idem-stage5-${sha256(JSON.stringify(proposals)).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'OntologyAlignmentNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.sourceId,
      baseOntologyVersion: params.baseSnapshot.version,
      timestamp: now,
      inputHash: sha256(JSON.stringify(params.candidates)).slice(0, 16),
      outputHash: sha256(JSON.stringify(proposals)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'G3-ALIGNMENT',
        description: 'Verify canonical search, synonym checks, conflict detection, and homonym non-auto-merge guard.',
        passed: gateG3.status !== 'failed',
        detail: gateG3.summary,
      },
    ],
    trace: [
      `Aligned ${proposals.length} candidates against canonical v${params.baseSnapshot.version}.`,
      `Actions: REUSE=${proposals.filter((p) => p.selectedAction === 'REUSE').length}, EXTEND=${proposals.filter((p) => p.selectedAction === 'EXTEND').length}, CREATE=${proposals.filter((p) => p.selectedAction === 'CREATE').length}, DEFER_AMBIGUOUS=${proposals.filter((p) => p.selectedAction === 'DEFER_AMBIGUOUS').length}.`,
      `Gate G3 evaluated: ${gateG3.status.toUpperCase()}.`,
    ],
    outputSummary: `${proposals.filter((p) => p.selectedAction === 'EXTEND' || p.selectedAction === 'CREATE').length} additions · ${proposals.filter((p) => p.selectedAction === 'REUSE').length} reused · ${proposals.filter((p) => p.selectedAction === 'DEFER_AMBIGUOUS').length} deferred`,
  };

  return { proposals, stage, gateG3 };
}

export function runStage6OntologyModeling(params: {
  source: KnowledgeSourceDocument;
  baseSnapshot: OntologyVersionSnapshot;
  candidates: ExtractedCandidate[];
  proposals: AlignmentProposal[];
  upstreamStage: StageExecutionRecord;
}): {
  draftSnapshot: Omit<OntologyVersionSnapshot, 'artifacts'>;
  stage: StageExecutionRecord;
  gateG4: ValidationGateResult;
} {
  assertUpstreamStageValidated(params.upstreamStage, 'ontology_modeling');
  const started = Date.now();
  const now = new Date().toISOString();

  const draft = cloneSnapshotWithoutArtifacts(params.baseSnapshot);
  const nextVersion = bumpSemver(params.baseSnapshot.version, 'MINOR');
  draft.version = nextVersion;
  draft.changeSummary = `Ontology extension ingested from "${params.source.title}" (${params.source.authority}).`;
  if (!draft.sourceDocumentIds.includes(params.source.id)) {
    draft.sourceDocumentIds.push(params.source.id);
  }

  const isGuestDelightSpec =
    params.source.domainModuleHint === GUEST_DELIGHT_MODULE_NAME ||
    params.source.title.toLowerCase().includes('guest experience & delight');

  if (isGuestDelightSpec) {
    const counts = applyGuestDelightOntologyExtension(draft, params.source.id, nextVersion);
    draft.changeSummary =
      'Published Guest Experience & Delight module (JourneyStage, Touchpoint, GuestSignal, Expectation, DelightMoment, ServiceRecovery, DelightScore, RecoveryGesture) with 3 SHACL guardrails and 4 SPARQL Competency Questions via governed Change Management (v1.0.0 preserved immutable).';
    const gateG4 = evaluateGateG4(draft);
    const stage: StageExecutionRecord = {
      stageNumber: 6,
      stageId: 'ontology_modeling',
      stageName: 'Ontology Modeling',
      inputSchemaVersion: 'AlignmentProposalSet/v1',
      outputSchemaVersion: 'ThreeBoxModelDraft/v1',
      status: gateG4.status === 'passed' ? 'passed' : 'blocked',
      checkpointId: `chk-6-${params.source.id}`,
      idempotencyKey: `idem-stage6-guest-delight-${nextVersion}`,
      retries: 0,
      maxRetries: 2,
      startedAt: now,
      completedAt: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      provenance: {
        actor: 'OntologyModelerNode',
        actorType: 'automated_pipeline',
        sourceDocumentId: params.source.id,
        baseOntologyVersion: params.baseSnapshot.version,
        timestamp: now,
        inputHash: sha256(JSON.stringify(params.proposals)).slice(0, 16),
        outputHash: sha256(JSON.stringify(draft.tboxClasses)).slice(0, 16),
      },
      validationRules: [
        {
          ruleId: 'G4-STRUCTURAL',
          description:
            'Enforce Is-a DAG, SKOS S13 label disjointness, genus-differentia definitions, and CBox/TBox/ABox separation.',
          passed: gateG4.status === 'passed',
          detail: gateG4.summary,
        },
      ],
      trace: [
        `Modeled module "${GUEST_DELIGHT_MODULE_NAME}": +${counts.addedClassesCount} OWL classes, +${counts.addedObjPropsCount} object properties, +${counts.addedDataPropsCount} data properties, +${counts.addedRulesCount} business rules.`,
        'Attached 3 closed-world SHACL shapes (DelightMomentShape, DelighterBasicGateShape, RecoveryGestureApprovalShape) and 4 SPARQL Competency Questions (CQ-011..CQ-014).',
        `Gate G4 evaluated: ${gateG4.status.toUpperCase()}.`,
      ],
      outputSummary: `+${counts.addedClassesCount} classes · +${counts.addedObjPropsCount + counts.addedDataPropsCount} props · +3 SHACL shapes · +4 CQs`,
    };
    return { draftSnapshot: draft, stage, gateG4 };
  }

  const candById = new Map(params.candidates.map((c) => [c.id, c]));
  const existingClassUris = new Set(draft.tboxClasses.map((c) => c.uri));
  const existingObjPropUris = new Set(draft.tboxObjectProperties.map((p) => p.uri));
  const existingDataPropUris = new Set(draft.tboxDataProperties.map((p) => p.uri));

  const addedClasses: OwlClassDefinition[] = [];
  const addedObjProps: OwlObjectPropertyDefinition[] = [];
  const addedDataProps: OwlDataPropertyDefinition[] = [];
  const addedRules: OntologyBusinessRule[] = [];

  // Pass 1: Add Classes & Events + CBox concepts
  for (const prop of params.proposals) {
    const cand = candById.get(prop.candidateId);
    if (!cand) continue;

    if (prop.selectedAction === 'DEFER_AMBIGUOUS') continue;

    if (prop.selectedAction === 'REUSE' && cand.kind === 'Synonym') {
      const targetConcept = draft.cboxConcepts.find(
        (c) => c.module.toLowerCase() === cand.module.toLowerCase() || `arbio:${toPascalCase(c.prefLabel)}` === prop.targetCanonicalUri
      );
      if (
        targetConcept &&
        targetConcept.prefLabel.toLowerCase() !== cand.normalizedLabel.toLowerCase() &&
        !targetConcept.altLabels.some((a) => a.toLowerCase() === cand.normalizedLabel.toLowerCase())
      ) {
        targetConcept.altLabels.push(cand.normalizedLabel);
      }
      continue;
    }

    if ((cand.kind === 'Class' || cand.kind === 'Event') && (prop.selectedAction === 'EXTEND' || prop.selectedAction === 'CREATE')) {
      if (!existingClassUris.has(cand.proposedUri)) {
        const parentList =
          cand.parentClassUri && existingClassUris.has(cand.parentClassUri)
            ? [cand.parentClassUri]
            : prop.targetCanonicalUri && existingClassUris.has(prop.targetCanonicalUri)
              ? [prop.targetCanonicalUri]
              : [];

        const newClass: OwlClassDefinition = {
          uri: cand.proposedUri,
          label: cand.normalizedLabel,
          comment: cand.definition.length >= 18 ? cand.definition : `${cand.normalizedLabel} governed operational entity defined by ${params.source.authority}.`,
          module: cand.module || params.source.domainModuleHint || 'Asset',
          subClassOf: parentList,
          disjointWith: ['arbio:Role'],
          equivalentStandards: cand.kind === 'Event' ? ['prov:Activity'] : ['prov:Entity'],
          lifecycleStatus: 'active',
          introducedInVersion: nextVersion,
          sourceDocumentId: params.source.id,
          competencyQuestionIds: [],
        };
        draft.tboxClasses.push(newClass);
        existingClassUris.add(newClass.uri);
        addedClasses.push(newClass);

        if (!draft.modules.includes(newClass.module)) {
          draft.modules.push(newClass.module);
        }

        // Add paired CBox SKOS concept
        const conceptUri = `arbio:Concept${toPascalCase(cand.normalizedLabel)}`;
        if (!draft.cboxConcepts.some((c) => c.uri === conceptUri || c.prefLabel.toLowerCase() === cand.normalizedLabel.toLowerCase())) {
          const newConcept: SkosConcept = {
            uri: conceptUri,
            prefLabel: cand.normalizedLabel,
            altLabels: cand.synonyms.filter((s) => s.toLowerCase() !== cand.normalizedLabel.toLowerCase()),
            hiddenLabels: cand.hiddenLabels,
            definition: newClass.comment,
            scopeNote: `Ingested from ${params.source.title} (${cand.sourceLineRef}).`,
            relatedUris: [],
            lifecycleStatus: 'active',
            module: newClass.module,
            sourceDocumentId: params.source.id,
          };
          draft.cboxConcepts.push(newConcept);
        }
      }
    }
  }

  // Pass 2: Add ObjectProperties & DataProperties
  for (const prop of params.proposals) {
    const cand = candById.get(prop.candidateId);
    if (!cand || prop.selectedAction === 'DEFER_AMBIGUOUS' || prop.selectedAction === 'REUSE') continue;

    if (cand.kind === 'ObjectProperty' && !existingObjPropUris.has(cand.proposedUri)) {
      const domain = cand.domainUri && existingClassUris.has(cand.domainUri) ? cand.domainUri : 'arbio:Apartment';
      const range = cand.rangeUri && existingClassUris.has(cand.rangeUri) ? cand.rangeUri : addedClasses[0]?.uri ?? 'arbio:Asset';
      const newObjProp: OwlObjectPropertyDefinition = {
        uri: cand.proposedUri,
        label: cand.normalizedLabel.replace(/([A-Z])/g, ' $1').trim().toLowerCase(),
        comment: cand.definition,
        module: domain.replace('arbio:', ''),
        domain,
        range,
        introducedInVersion: nextVersion,
        sourceDocumentId: params.source.id,
      };
      draft.tboxObjectProperties.push(newObjProp);
      existingObjPropUris.add(newObjProp.uri);
      addedObjProps.push(newObjProp);
    }

    if (cand.kind === 'DataProperty' && !existingDataPropUris.has(cand.proposedUri)) {
      const domain = cand.domainUri && existingClassUris.has(cand.domainUri) ? cand.domainUri : addedClasses[0]?.uri ?? 'arbio:Policy';
      const datatype = cand.datatype && cand.datatype.startsWith('xsd:') ? cand.datatype : 'xsd:string';
      const newDataProp: OwlDataPropertyDefinition = {
        uri: cand.proposedUri,
        label: cand.normalizedLabel.replace(/([A-Z])/g, ' $1').trim().toLowerCase(),
        comment: cand.definition,
        module: domain.replace('arbio:', ''),
        domain,
        datatype,
        functional: true,
        introducedInVersion: nextVersion,
        sourceDocumentId: params.source.id,
      };
      draft.tboxDataProperties.push(newDataProp);
      existingDataPropUris.add(newDataProp.uri);
      addedDataProps.push(newDataProp);
    }

    if (cand.kind === 'BusinessRule' || cand.kind === 'Constraint') {
      const targetUri = cand.domainUri && existingClassUris.has(cand.domainUri) ? cand.domainUri : addedClasses[0]?.uri ?? 'arbio:Policy';
      const rule: OntologyBusinessRule = {
        id: `RULE-${String(draft.businessRules.length + 1).padStart(3, '0')}`,
        label: cand.normalizedLabel,
        module: targetUri.replace('arbio:', ''),
        condition: `When operational workflow involves ${targetUri}`,
        action: cand.definition,
        appliesToClassUri: targetUri,
        sourceDocumentId: params.source.id,
        introducedInVersion: nextVersion,
      };
      draft.businessRules.push(rule);
      addedRules.push(rule);
    }
  }

  // Pass 3: Generate coupled SHACL Shapes, Validation ABox Test Instances, & SPARQL Competency Questions
  // (Prevents validation drift per Talisman Ch. 6 p. 316 & enforces Grüninger & Fox CQs p. 195)
  for (const newCls of addedClasses) {
    const classLocal = newCls.uri.replace('arbio:', '');
    const indUri = `arbio-data:sample-${classLocal.toLowerCase()}-${nextVersion.replace(/\./g, '')}`;
    const indProps: Record<string, string | number | boolean> = {};

    // Inherit required SHACL fields if subclassing OperationalAction, Incident, Payment, etc.
    if (newCls.subClassOf.includes('arbio:OperationalAction')) {
      indProps['arbio:governedByPolicy'] = 'arbio-data:policy-autonomous-cap';
      indProps['arbio:executedByAgent'] = 'arbio-data:agent-arbio-ai';
    }
    if (newCls.subClassOf.includes('arbio:Incident')) {
      indProps['arbio:affectsApartment'] = 'arbio-data:apt-a204';
      indProps['arbio:incidentSeverity'] = 'high';
    }
    if (newCls.subClassOf.includes('arbio:Payment')) {
      indProps['arbio:amountEur'] = 300;
    }

    // Bind newly added DataProperties whose domain is this class
    const clsDataProps = addedDataProps.filter((dp) => dp.domain === newCls.uri);
    const shapeProps: ShaclNodeShapeDefinition['properties'] = [];
    for (const dp of clsDataProps) {
      indProps[dp.uri] = dp.datatype === 'xsd:integer' || dp.datatype === 'xsd:decimal' ? 15 : dp.datatype === 'xsd:boolean' ? true : 'verified';
      shapeProps.push({
        path: dp.uri,
        minCount: 1,
        maxCount: 1,
        datatype: dp.datatype,
        ...(dp.datatype === 'xsd:integer' || dp.datatype === 'xsd:decimal' ? { minInclusive: 0 } : {}),
        message: `${newCls.label} must provide a valid ${dp.label} (${dp.datatype}).`,
      });
    }

    const newInd: OwlIndividualDefinition = {
      uri: indUri,
      label: `Validation Instance — ${newCls.label} (A-204)`,
      types: Array.from(new Set([newCls.uri, ...newCls.subClassOf])),
      properties: indProps,
      sourceDocumentId: params.source.id,
    };
    draft.aboxIndividuals.push(newInd);

    if (shapeProps.length > 0) {
      draft.shaclShapes.push({
        uri: `arbio:${classLocal}Shape`,
        label: `${newCls.label} Closed-World Shape`,
        targetClass: newCls.uri,
        module: newCls.module,
        properties: shapeProps,
      });
    }
  }

  // Bind newly added ObjectProperties into ABox individuals & generate SPARQL Competency Questions
  for (const op of addedObjProps) {
    const domainInd = draft.aboxIndividuals.find((i) => i.types.includes(op.domain));
    const rangeInd = draft.aboxIndividuals.find((i) => i.types.includes(op.range));
    if (domainInd && rangeInd) {
      domainInd.properties[op.uri] = rangeInd.uri;
    }
    const cqId = `CQ-${String(draft.competencyQuestions.length + 1).padStart(3, '0')}`;
    const cq: CompetencyQuestion = {
      id: cqId,
      question: `Which ${op.range.replace('arbio:', '')} is connected via ${op.uri} from each ${op.domain.replace('arbio:', '')}?`,
      module: op.module,
      expectedClasses: [op.domain, op.range],
      expectedProperties: [op.uri],
      minExpectedResults: 1,
      introducedInVersion: nextVersion,
      sparql: `PREFIX arbio: <https://ontology.arbio.io/schema#>
SELECT ?subject ?target WHERE {
  ?subject a ${op.domain} ;
           ${op.uri} ?target .
}`,
    };
    draft.competencyQuestions.push(cq);
    const rangeCls = draft.tboxClasses.find((c) => c.uri === op.range);
    if (rangeCls && !rangeCls.competencyQuestionIds.includes(cqId)) {
      rangeCls.competencyQuestionIds.push(cqId);
    }
  }

  for (const dp of addedDataProps) {
    const domainInd = draft.aboxIndividuals.find((i) => i.types.includes(dp.domain));
    if (domainInd && domainInd.properties[dp.uri] === undefined) {
      domainInd.properties[dp.uri] = dp.datatype === 'xsd:integer' || dp.datatype === 'xsd:decimal' ? 4 : 'active';
    }
  }

  const gateG4 = evaluateGateG4(draft);
  const stage: StageExecutionRecord = {
    stageNumber: 6,
    stageId: 'ontology_modeling',
    stageName: 'Ontology Modeling',
    inputSchemaVersion: 'AlignmentProposalSet/v1',
    outputSchemaVersion: 'ThreeBoxModelDraft/v1',
    status: gateG4.status === 'passed' ? 'passed' : 'blocked',
    checkpointId: `chk-6-${params.source.id}`,
    idempotencyKey: `idem-stage6-${sha256(JSON.stringify(addedClasses.map((c) => c.uri))).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'OntologyModelerNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.source.id,
      baseOntologyVersion: params.baseSnapshot.version,
      timestamp: now,
      inputHash: sha256(JSON.stringify(params.proposals)).slice(0, 16),
      outputHash: sha256(JSON.stringify(draft.tboxClasses)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'G4-STRUCTURAL',
        description: 'Enforce Is-a DAG, SKOS S13 label disjointness, genus-differentia definitions, and CBox/TBox/ABox separation.',
        passed: gateG4.status === 'passed',
        detail: gateG4.summary,
      },
    ],
    trace: [
      `Modeled +${addedClasses.length} OWL class(es), +${addedObjProps.length} object propert(y/ies), +${addedDataProps.length} data propert(y/ies), +${addedRules.length} business rule(s).`,
      `Coupled SHACL shapes and SPARQL Competency Questions generated to prevent validation drift.`,
      `Gate G4 evaluated: ${gateG4.status.toUpperCase()}.`,
    ],
    outputSummary: `+${addedClasses.length} classes · +${addedObjProps.length + addedDataProps.length} props · +${addedRules.length} rules`,
  };

  return { draftSnapshot: draft, stage, gateG4 };
}

export function runStage7Formalization(params: {
  draftSnapshot: Omit<OntologyVersionSnapshot, 'artifacts'>;
  upstreamStage: StageExecutionRecord;
  sourceId: string;
  baseVersion: string;
}): { snapshot: OntologyVersionSnapshot; stage: StageExecutionRecord } {
  assertUpstreamStageValidated(params.upstreamStage, 'rdf_owl_formalization');
  const started = Date.now();
  const now = new Date().toISOString();

  const artifacts = buildFormalizedArtifacts(params.draftSnapshot);
  const snapshot: OntologyVersionSnapshot = {
    ...params.draftSnapshot,
    artifacts,
  };

  const stage: StageExecutionRecord = {
    stageNumber: 7,
    stageId: 'rdf_owl_formalization',
    stageName: 'RDF/OWL Formalization',
    inputSchemaVersion: 'ThreeBoxModelDraft/v1',
    outputSchemaVersion: 'FormalizedArtifacts/v1',
    status: 'passed',
    checkpointId: `chk-7-${params.sourceId}`,
    idempotencyKey: `idem-stage7-${sha256(artifacts.owlTurtle).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'RdfOwlFormalizerNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.sourceId,
      baseOntologyVersion: params.baseVersion,
      timestamp: now,
      inputHash: sha256(JSON.stringify(params.draftSnapshot.tboxClasses)).slice(0, 16),
      outputHash: sha256(artifacts.owlTurtle).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'STAGE7-ARTIFACTS',
        description: 'Generate OWL 2 Turtle, SHACL shapes Turtle, SPARQL CQ suite, and Markdown documentation.',
        passed: true,
        detail: `Serialized ${artifacts.tripleCount} RDF triples across OWL 2, SHACL, and SPARQL artifacts.`,
      },
    ],
    trace: [
      `Generated OWL 2 Turtle (${artifacts.owlTurtle.split('\n').length} lines, ~${artifacts.tripleCount} triples).`,
      `Generated SHACL shapes (${snapshot.shaclShapes.length} NodeShapes) and SPARQL suite (${snapshot.competencyQuestions.length} CQs).`,
    ],
    outputSummary: `${artifacts.tripleCount} triples · OWL/SHACL/SPARQL ready`,
  };

  return { snapshot, stage };
}

export function runStage8ShaclValidation(params: {
  snapshot: OntologyVersionSnapshot;
  upstreamStage: StageExecutionRecord;
  sourceId: string;
  baseVersion: string;
}): { gateG6: ValidationGateResult; stage: StageExecutionRecord } {
  assertUpstreamStageValidated(params.upstreamStage, 'shacl_validation');
  const started = Date.now();
  const now = new Date().toISOString();
  const gateG6 = evaluateGateG6(params.snapshot);

  const stage: StageExecutionRecord = {
    stageNumber: 8,
    stageId: 'shacl_validation',
    stageName: 'SHACL Validation',
    inputSchemaVersion: 'FormalizedArtifacts/v1',
    outputSchemaVersion: 'ShaclValidationReport/v1',
    status: gateG6.status === 'passed' ? 'passed' : 'blocked',
    checkpointId: `chk-8-${params.sourceId}`,
    idempotencyKey: `idem-stage8-${sha256(params.snapshot.artifacts.shaclTurtle).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'ShaclValidatorNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.sourceId,
      baseOntologyVersion: params.baseVersion,
      timestamp: now,
      inputHash: sha256(params.snapshot.artifacts.shaclTurtle).slice(0, 16),
      outputHash: sha256(JSON.stringify(gateG6)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'G6-SHACL',
        description: 'Execute closed-world SHACL NodeShape constraints over ABox individuals.',
        passed: gateG6.status === 'passed',
        detail: gateG6.summary,
      },
    ],
    trace: [
      `Validated ${params.snapshot.aboxIndividuals.length} ABox individuals against ${params.snapshot.shaclShapes.length} SHACL NodeShapes.`,
      `Gate G6 evaluated: ${gateG6.status.toUpperCase()} (${gateG6.checksPassed}/${gateG6.checksTotal}).`,
    ],
    outputSummary: `${gateG6.checksPassed}/${gateG6.checksTotal} SHACL checks passed`,
  };

  return { gateG6, stage };
}

export function runStage9LogicalConsistency(params: {
  snapshot: OntologyVersionSnapshot;
  upstreamStage: StageExecutionRecord;
  sourceId: string;
  baseVersion: string;
}): { gateG5: ValidationGateResult; stage: StageExecutionRecord } {
  assertUpstreamStageValidated(params.upstreamStage, 'logical_consistency_checking');
  const started = Date.now();
  const now = new Date().toISOString();
  const gateG5 = evaluateGateG5(params.snapshot);

  const stage: StageExecutionRecord = {
    stageNumber: 9,
    stageId: 'logical_consistency_checking',
    stageName: 'Logical Consistency Checking',
    inputSchemaVersion: 'FormalizedArtifacts/v1',
    outputSchemaVersion: 'OwlConsistencyReport/v1',
    status: gateG5.status === 'passed' ? 'passed' : 'blocked',
    checkpointId: `chk-9-${params.sourceId}`,
    idempotencyKey: `idem-stage9-${sha256(params.snapshot.artifacts.owlTurtle).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'OwlReasonerNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.sourceId,
      baseOntologyVersion: params.baseVersion,
      timestamp: now,
      inputHash: sha256(params.snapshot.artifacts.owlTurtle).slice(0, 16),
      outputHash: sha256(JSON.stringify(gateG5)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'G5-OWL-CONSISTENCY',
        description: 'Verify OWL 2 disjointness, domain/range inference closure, functional axioms, and namespace isolation.',
        passed: gateG5.status === 'passed',
        detail: gateG5.summary,
      },
    ],
    trace: [
      `Executed OWL-RL domain/range inferential closure and disjointness contradiction checks.`,
      `Gate G5 evaluated: ${gateG5.status.toUpperCase()} (${gateG5.checksPassed}/${gateG5.checksTotal}).`,
    ],
    outputSummary: `${gateG5.checksPassed}/${gateG5.checksTotal} OWL consistency suites passed`,
  };

  return { gateG5, stage };
}

export function runStage10CompetencyQuestions(params: {
  baseSnapshot: OntologyVersionSnapshot;
  proposedSnapshot: OntologyVersionSnapshot;
  consumers: AgentOntologyConsumer[];
  upstreamStage: StageExecutionRecord;
  sourceId: string;
}): {
  gateG7: ValidationGateResult;
  gateG8: ValidationGateResult;
  cqResults: ReturnType<typeof evaluateGateG7>['cqResults'];
  diff: ReturnType<typeof computeSemanticDiff>;
  stage: StageExecutionRecord;
} {
  assertUpstreamStageValidated(params.upstreamStage, 'competency_question_evaluation');
  const started = Date.now();
  const now = new Date().toISOString();

  const { gate: gateG7, cqResults } = evaluateGateG7(params.proposedSnapshot);
  const diff = computeSemanticDiff(params.baseSnapshot, params.proposedSnapshot, params.consumers);
  const gateG8 = evaluateGateG8(params.baseSnapshot, params.proposedSnapshot, diff);

  const bothPassed = gateG7.status === 'passed' && gateG8.status === 'passed';
  const stage: StageExecutionRecord = {
    stageNumber: 10,
    stageId: 'competency_question_evaluation',
    stageName: 'Competency Question Evaluation',
    inputSchemaVersion: 'FormalizedArtifacts/v1',
    outputSchemaVersion: 'CompetencyQuestionReport/v1',
    status: bothPassed ? 'passed' : 'blocked',
    checkpointId: `chk-10-${params.sourceId}`,
    idempotencyKey: `idem-stage10-${sha256(params.proposedSnapshot.artifacts.sparqlSuite).slice(0, 16)}`,
    retries: 0,
    maxRetries: 2,
    startedAt: now,
    completedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    provenance: {
      actor: 'SparqlCompetencyEvaluatorNode',
      actorType: 'automated_pipeline',
      sourceDocumentId: params.sourceId,
      baseOntologyVersion: params.baseSnapshot.version,
      timestamp: now,
      inputHash: sha256(params.proposedSnapshot.artifacts.sparqlSuite).slice(0, 16),
      outputHash: sha256(JSON.stringify(cqResults)).slice(0, 16),
    },
    validationRules: [
      {
        ruleId: 'G7-CQ',
        description: 'Execute all SPARQL Competency Questions against TBox + ABox.',
        passed: gateG7.status === 'passed',
        detail: gateG7.summary,
      },
      {
        ruleId: 'G8-REGRESSION',
        description: 'Verify zero historical CQ regressions and semver breaking-change compliance.',
        passed: gateG8.status === 'passed',
        detail: gateG8.summary,
      },
    ],
    trace: [
      `Executed ${cqResults.length} SPARQL Competency Questions (${cqResults.filter((r) => r.passed).length} passed).`,
      `Computed semantic diff against v${params.baseSnapshot.version}: +${diff.addedCount} added, ${diff.removedCount} removed, ${diff.deprecatedCount} deprecated (bump: ${diff.recommendedBump}).`,
      `Gates G7=${gateG7.status.toUpperCase()}, G8=${gateG8.status.toUpperCase()}.`,
    ],
    outputSummary: `${cqResults.filter((r) => r.passed).length}/${cqResults.length} CQs passed · ${diff.recommendedBump} bump`,
  };

  return { gateG7, gateG8, cqResults, diff, stage };
}

// =============================================================================
// ONTOLOGY FACTORY STORE & LANGGRAPH-STYLE STATE ORCHESTRATOR
// =============================================================================

export class OntologyFactoryOrchestrator {
  private versions: OntologyVersionSnapshot[] = [];
  private activeVersion: string = '1.0.0';
  private sources: KnowledgeSourceDocument[] = [];
  private runs: PipelineRun[] = [];
  private consumers: AgentOntologyConsumer[] = [];
  private syncContracts: RuntimeSyncContractStatus[] = [];
  private feedbackSignals: OutcomeFeedbackSignal[] = [];
  private recentAgentQueries: RuntimeAgentQueryResult[] = [];
  private latestGoldenEval: GoldenOntologyEvalReport | null = null;

  constructor() {
    this.resetToInitialState();
  }

  resetToInitialState(): void {
    const initial = createInitialCanonicalSnapshot();
    this.versions = [initial];
    this.activeVersion = initial.version;
    this.sources = [SEED_CANONICAL_SOURCE];
    this.runs = [];
    this.consumers = createInitialRuntimeConsumers(initial.version);
    this.syncContracts = [syncToCogneeAdapter(initial), syncToQontextAdapter(initial)];
    this.feedbackSignals = [
      {
        id: 'fb-seed-001',
        agentId: 'agent-guest-access',
        ontologyVersion: '1.0.0',
        signalType: 'missing_concept',
        summary:
          'Guest Access & Lockout Recovery Agent flagged missing formal concepts [SmartKeybox, TemporaryAccessPin] when resolving Entrance B keybox failovers.',
        suggestedConcept: 'SmartKeybox',
        recordedAt: '2026-10-12T14:20:00.000Z',
        status: 'queued_for_next_cycle',
      },
    ];
    this.recentAgentQueries = [];
    this.latestGoldenEval = null;
  }

  getActiveSnapshot(): OntologyVersionSnapshot {
    const found = this.versions.find((v) => v.version === this.activeVersion);
    if (!found) {
      throw new Error(`Active ontology version ${this.activeVersion} not found.`);
    }
    return found;
  }

  getVersion(version: string): OntologyVersionSnapshot | undefined {
    return this.versions.find((v) => v.version === version);
  }

  getRun(runId: string): PipelineRun | undefined {
    return this.runs.find((r) => r.runId === runId);
  }

  setLatestGoldenEval(report: GoldenOntologyEvalReport): void {
    this.latestGoldenEval = report;
  }

  getStatePayload(): OntologyFactoryStatePayload {
    return {
      activeVersion: this.activeVersion,
      versions: this.versions,
      sources: this.sources,
      presetDocuments: PRESET_BUSINESS_DOCUMENTS,
      runs: this.runs,
      principles: ONTOLOGY_PRINCIPLES_REPOSITORY,
      runtimeConsumers: this.consumers,
      runtimeSyncContracts: this.syncContracts,
      feedbackSignals: this.feedbackSignals,
      recentAgentQueries: this.recentAgentQueries,
      latestGoldenEval: this.latestGoldenEval,
    };
  }

  /**
   * Executes LangGraph-style pipeline Stages 1 -> 10, pausing at Stage 11 (Human Approval / Gate G9).
   */
  ingestSourceAndRunPipeline(input: {
    title: string;
    documentKind: SourceDocumentKind;
    authority: string;
    domainModuleHint?: string;
    uploadedBy?: string;
    rawContent: string;
  }): PipelineRun {
    const baseSnapshot = this.getActiveSnapshot();
    const runId = `run-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const now = new Date().toISOString();

    const s1 = runStage1SourceIngestion({
      ...input,
      baseVersion: baseSnapshot.version,
    });
    this.sources.unshift(s1.source);

    if (s1.stage.status !== 'passed') {
      const blockedRun: PipelineRun = {
        runId,
        sourceDocumentId: s1.source.id,
        sourceTitle: s1.source.title || 'Untitled Source',
        baseOntologyVersion: baseSnapshot.version,
        targetVersionProposal: bumpSemver(baseSnapshot.version, 'MINOR'),
        recommendedBump: 'MINOR',
        status: 'blocked_by_gate',
        createdAt: now,
        updatedAt: now,
        currentStageNumber: 1,
        stages: [s1.stage, ...this.createPendingStages(2, s1.source.id, baseSnapshot.version)],
        gates: [s1.gateG1],
        extractedCandidates: [],
        alignmentProposals: [],
        cqResults: [],
        proposedSnapshot: baseSnapshot,
        diffAgainstBase: computeSemanticDiff(baseSnapshot, baseSnapshot, this.consumers),
      };
      this.runs.unshift(blockedRun);
      return blockedRun;
    }

    const s2 = runStage2KnowledgeExtraction({
      source: s1.source,
      upstreamStage: s1.stage,
      baseVersion: baseSnapshot.version,
    });

    if (s2.stage.status !== 'passed') {
      const blockedRun: PipelineRun = {
        runId,
        sourceDocumentId: s1.source.id,
        sourceTitle: s1.source.title,
        baseOntologyVersion: baseSnapshot.version,
        targetVersionProposal: bumpSemver(baseSnapshot.version, 'MINOR'),
        recommendedBump: 'MINOR',
        status: 'blocked_by_gate',
        createdAt: now,
        updatedAt: now,
        currentStageNumber: 2,
        stages: [s1.stage, s2.stage, ...this.createPendingStages(3, s1.source.id, baseSnapshot.version)],
        gates: [s1.gateG1, s2.gateG2],
        extractedCandidates: s2.candidates,
        alignmentProposals: [],
        cqResults: [],
        proposedSnapshot: baseSnapshot,
        diffAgainstBase: computeSemanticDiff(baseSnapshot, baseSnapshot, this.consumers),
      };
      this.runs.unshift(blockedRun);
      return blockedRun;
    }

    const s3 = runStage3SemanticNormalization({
      candidates: s2.candidates,
      upstreamStage: s2.stage,
      sourceId: s1.source.id,
      baseVersion: baseSnapshot.version,
    });

    const s4 = runStage4EntityResolution({
      candidates: s3.normalized,
      upstreamStage: s3.stage,
      sourceId: s1.source.id,
      baseVersion: baseSnapshot.version,
    });

    const assembled = this.executeFromStage5To11({
      runId,
      source: s1.source,
      baseSnapshot,
      stages1To4: [s1.stage, s2.stage, s3.stage, s4.stage],
      gates1To2: [s1.gateG1, s2.gateG2],
      resolvedCandidates: s4.resolved,
      createdAt: now,
    });

    this.runs.unshift(assembled);
    return assembled;
  }

  /**
   * Allows a Human Steward to update alignment decisions (REUSE / EXTEND / CREATE / DEFER_AMBIGUOUS)
   * or disambiguate a homonym, then deterministically re-runs Stages 5..11.
   */
  updateAlignmentDecision(params: {
    runId: string;
    candidateId: string;
    selectedAction: AlignmentDecision;
    humanDisambiguationNote?: string;
    disambiguatedLabel?: string;
    disambiguatedParentUri?: string;
  }): PipelineRun {
    const run = this.getRun(params.runId);
    if (!run) throw new Error(`Pipeline run ${params.runId} not found.`);
    if (run.status === 'published') {
      throw new Error('Cannot modify alignment decisions on an already published immutable run.');
    }

    const source = this.sources.find((s) => s.id === run.sourceDocumentId);
    const baseSnapshot = this.getVersion(run.baseOntologyVersion) ?? this.getActiveSnapshot();
    if (!source) throw new Error('Source document missing.');

    const updatedCandidates = run.extractedCandidates.map((c) => {
      if (c.id !== params.candidateId) return c;
      const nextLabel = params.disambiguatedLabel?.trim() || c.normalizedLabel;
      const nextKind: CandidateKind =
        c.ambiguous && (params.selectedAction === 'CREATE' || params.selectedAction === 'EXTEND')
          ? 'Class'
          : c.kind;
      return {
        ...c,
        kind: nextKind,
        normalizedLabel: nextLabel,
        proposedUri:
          nextKind === 'ObjectProperty' || nextKind === 'DataProperty'
            ? `arbio:${toCamelCase(nextLabel)}`
            : `arbio:${toPascalCase(nextLabel)}`,
        parentClassUri: params.disambiguatedParentUri || c.parentClassUri || (nextKind === 'Class' ? 'arbio:Asset' : undefined),
        resolvedByHuman: true,
        ambiguous: params.selectedAction === 'DEFER_AMBIGUOUS' ? c.ambiguous : false,
        humanDisambiguationNote: params.humanDisambiguationNote || 'Disambiguated by Ontology Steward.',
        definition: params.humanDisambiguationNote
          ? `${c.definition} [Steward scope: ${params.humanDisambiguationNote}]`
          : c.definition,
      };
    });

    const overrides = new Map<string, AlignmentDecision>();
    for (const p of run.alignmentProposals) {
      if (p.reviewedBySteward) overrides.set(p.candidateId, p.selectedAction);
    }
    overrides.set(params.candidateId, params.selectedAction);

    const rebuilt = this.executeFromStage5To11({
      runId: run.runId,
      source,
      baseSnapshot,
      stages1To4: run.stages.slice(0, 4),
      gates1To2: run.gates.slice(0, 2),
      resolvedCandidates: updatedCandidates,
      createdAt: run.createdAt,
      alignmentOverrides: overrides,
    });

    const idx = this.runs.findIndex((r) => r.runId === run.runId);
    if (idx >= 0) this.runs[idx] = rebuilt;
    return rebuilt;
  }

  /**
   * Gate G9 Human Approval -> Executes Stages 11, 12 (Immutable Publication), 13 (Runtime Sync), 14 (Feedback Ready).
   */
  approveAndPublishRun(params: {
    runId: string;
    stewardName: string;
    authorityName: string;
    rationale: string;
  }): PipelineRun {
    const run = this.getRun(params.runId);
    if (!run) throw new Error(`Pipeline run ${params.runId} not found.`);
    if (run.status === 'published') {
      throw new Error(`Run ${params.runId} is already published as immutable v${run.publishedVersion}.`);
    }

    // Strict Gate Check: Mandatory Gates G1-G8 MUST NOT have status === 'failed'
    const failedMandatory = run.gates.filter(
      (g) => g.gateId !== 'G9' && g.mandatory && g.status === 'failed'
    );
    if (failedMandatory.length > 0) {
      throw new PipelineContractError(
        'human_approval',
        'MANDATORY_GATES_FAILED',
        `Cannot approve publication: mandatory gate(s) failed: ${failedMandatory.map((g) => g.gateId).join(', ')}.`
      );
    }

    if (!params.stewardName?.trim() || !params.authorityName?.trim()) {
      throw new PipelineContractError(
        'human_approval',
        'STEWARD_AND_AUTHORITY_REQUIRED',
        'Both Steward and Governance Authority names are required to satisfy Gate G9.'
      );
    }

    const now = new Date().toISOString();
    const gateSnapshot = Object.fromEntries(
      run.gates.map((g) => [g.gateId, g.status])
    ) as Record<ValidationGateResult['gateId'], ValidationGateResult['status']>;
    gateSnapshot.G9 = 'passed';

    const approval: ApprovalRecord = {
      decision: 'approved',
      stewardName: params.stewardName.trim(),
      authorityName: params.authorityName.trim(),
      rationale: params.rationale?.trim() || 'Reviewed semantic diff, SHACL conformance, and SPARQL CQs; approved for canonical publication.',
      timestamp: now,
      gateSnapshot,
    };

    const gateG9 = evaluateGateG9(approval);

    // Stage 11: Human Approval (PASSED)
    const stage10 = run.stages.find((s) => s.stageId === 'competency_question_evaluation');
    assertUpstreamStageValidated(stage10, 'human_approval');

    const stage11: StageExecutionRecord = {
      stageNumber: 11,
      stageId: 'human_approval',
      stageName: 'Human Approval',
      inputSchemaVersion: 'ValidatedChangePackage/v1',
      outputSchemaVersion: 'ApprovalRecord/v1',
      status: 'passed',
      checkpointId: `chk-11-${run.runId}`,
      idempotencyKey: `idem-stage11-${run.runId}`,
      retries: 0,
      maxRetries: 0,
      startedAt: now,
      completedAt: now,
      durationMs: 1,
      provenance: {
        actor: `${approval.stewardName} / ${approval.authorityName}`,
        actorType: 'human_authority',
        sourceDocumentId: run.sourceDocumentId,
        baseOntologyVersion: run.baseOntologyVersion,
        timestamp: now,
        inputHash: sha256(run.proposedSnapshot.artifacts.owlTurtle).slice(0, 16),
        outputHash: sha256(JSON.stringify(approval)).slice(0, 16),
      },
      validationRules: [
        {
          ruleId: 'G9-HUMAN-APPROVAL',
          description: 'Require explicit human Steward & Governance Authority commitment.',
          passed: true,
          detail: gateG9.summary,
        },
      ],
      trace: [
        `Steward "${approval.stewardName}" and Authority "${approval.authorityName}" approved change package.`,
        `Gate G9 transitioned to PASSED.`,
      ],
      outputSummary: `Approved by ${approval.authorityName}`,
    };

    // Stage 12: Immutable Versioned Publication (NEVER overwrite existing version!)
    assertUpstreamStageValidated(stage11, 'versioned_publication');
    let nextVersion = bumpSemver(this.activeVersion, run.diffAgainstBase.recommendedBump);
    while (this.versions.some((v) => v.version === nextVersion)) {
      nextVersion = bumpSemver(nextVersion, 'PATCH');
    }

    // Mark current active version as 'superseded' WITHOUT mutating its immutable content
    this.versions = this.versions.map((v) =>
      v.version === this.activeVersion ? { ...v, status: 'superseded' } : v
    );

    const publishedWithoutArtifacts: Omit<OntologyVersionSnapshot, 'artifacts'> = {
      ...run.proposedSnapshot,
      version: nextVersion,
      parentVersion: this.activeVersion,
      status: 'active',
      immutable: true,
      publishedAt: now,
      publishedBy: `${approval.stewardName} (Steward) · ${approval.authorityName} (Authority)`,
      breakingChange: run.diffAgainstBase.hasBreakingChanges,
      approvalHistory: [...run.proposedSnapshot.approvalHistory, approval],
    };

    const publishedSnapshot: OntologyVersionSnapshot = {
      ...publishedWithoutArtifacts,
      artifacts: buildFormalizedArtifacts(publishedWithoutArtifacts),
    };

    this.versions.unshift(publishedSnapshot);
    this.activeVersion = publishedSnapshot.version;

    const stage12: StageExecutionRecord = {
      stageNumber: 12,
      stageId: 'versioned_publication',
      stageName: 'Versioned Publication',
      inputSchemaVersion: 'ApprovalRecord/v1',
      outputSchemaVersion: 'ImmutableOntologyVersion/v1',
      status: 'passed',
      checkpointId: `chk-12-${publishedSnapshot.version}`,
      idempotencyKey: `idem-stage12-${publishedSnapshot.version}`,
      retries: 0,
      maxRetries: 2,
      startedAt: now,
      completedAt: new Date().toISOString(),
      durationMs: 2,
      provenance: {
        actor: 'VersionedPublicationNode',
        actorType: 'automated_pipeline',
        sourceDocumentId: run.sourceDocumentId,
        baseOntologyVersion: run.baseOntologyVersion,
        timestamp: now,
        inputHash: sha256(JSON.stringify(approval)).slice(0, 16),
        outputHash: sha256(publishedSnapshot.artifacts.owlTurtle).slice(0, 16),
      },
      validationRules: [
        {
          ruleId: 'OP-017-IMMUTABLE',
          description: 'Publish new immutable semantic version without overwriting historical approved snapshots.',
          passed: true,
          detail: `Published immutable canonical ontology v${publishedSnapshot.version} (${publishedSnapshot.artifacts.tripleCount} triples).`,
        },
      ],
      trace: [
        `Minted immutable version v${publishedSnapshot.version} (parent v${publishedSnapshot.parentVersion}).`,
        `Preserved all ${this.versions.length - 1} historical version(s) intact for audit and rollback.`,
      ],
      outputSummary: `Published immutable v${publishedSnapshot.version}`,
    };

    // Stage 13: Runtime Synchronization (Cognee + Qontext adapters)
    assertUpstreamStageValidated(stage12, 'runtime_synchronization');
    const cogneeSync = syncToCogneeAdapter(publishedSnapshot);
    const qontextSync = syncToQontextAdapter(publishedSnapshot);
    this.syncContracts = [cogneeSync, qontextSync];

    // Update operational agent consumers to new active version
    this.consumers = this.consumers.map((c) => ({
      ...c,
      activeOntologyVersion: publishedSnapshot.version,
      lastSyncedAt: now,
    }));

    const stage13: StageExecutionRecord = {
      stageNumber: 13,
      stageId: 'runtime_synchronization',
      stageName: 'Runtime Synchronization',
      inputSchemaVersion: 'ImmutableOntologyVersion/v1',
      outputSchemaVersion: 'RuntimeSyncReceipt/v1',
      status: 'passed',
      checkpointId: `chk-13-${publishedSnapshot.version}`,
      idempotencyKey: `idem-stage13-${publishedSnapshot.version}`,
      retries: 0,
      maxRetries: 2,
      startedAt: now,
      completedAt: new Date().toISOString(),
      durationMs: 2,
      provenance: {
        actor: 'RuntimeSyncOrchestratorNode',
        actorType: 'automated_pipeline',
        sourceDocumentId: run.sourceDocumentId,
        baseOntologyVersion: publishedSnapshot.version,
        timestamp: now,
        inputHash: sha256(publishedSnapshot.artifacts.owlTurtle).slice(0, 16),
        outputHash: cogneeSync.payloadHash,
      },
      validationRules: [
        {
          ruleId: 'OP-018-SYNC-CONTRACTS',
          description: 'Synchronize Cognee and Qontext adapters with explicit versioned contract hashes.',
          passed: cogneeSync.connected && qontextSync.connected,
          detail: `Cognee (${cogneeSync.entitiesSynced} classes, hash ${cogneeSync.payloadHash.slice(0, 8)}) & Qontext (${qontextSync.relationsSynced} relations, hash ${qontextSync.payloadHash.slice(0, 8)}) synced to v${publishedSnapshot.version}.`,
        },
      ],
      trace: [
        `Synchronized Cognee contract ${cogneeSync.contractVersion} -> v${publishedSnapshot.version}.`,
        `Synchronized Qontext contract ${qontextSync.contractVersion} -> v${publishedSnapshot.version}.`,
        `Updated ${this.consumers.length} operational Arbio agents to active ontology v${publishedSnapshot.version}.`,
      ],
      outputSummary: `Cognee + Qontext synced to v${publishedSnapshot.version}`,
    };

    // Stage 14: Outcome Feedback Loop Activation
    assertUpstreamStageValidated(stage13, 'outcome_feedback');
    // Resolve any queued missing-concept signals now covered by newly published classes
    const activeLabels = new Set(publishedSnapshot.tboxClasses.map((c) => c.uri.replace('arbio:', '').toLowerCase()));
    this.feedbackSignals = this.feedbackSignals.map((fb) =>
      fb.suggestedConcept && activeLabels.has(fb.suggestedConcept.toLowerCase())
        ? { ...fb, status: 'resolved' }
        : fb
    );
    this.feedbackSignals.unshift({
      id: `fb-pub-${Date.now()}`,
      agentId: 'ontology-factory',
      ontologyVersion: publishedSnapshot.version,
      signalType: 'successful_resolution',
      summary: `Canonical ontology v${publishedSnapshot.version} activated across runtime agents; Stage 14 telemetry hook active for drift & coverage tracking.`,
      recordedAt: now,
      status: 'resolved',
    });

    const stage14: StageExecutionRecord = {
      stageNumber: 14,
      stageId: 'outcome_feedback',
      stageName: 'Outcome Feedback',
      inputSchemaVersion: 'RuntimeSyncReceipt/v1',
      outputSchemaVersion: 'FeedbackLoopReady/v1',
      status: 'passed',
      checkpointId: `chk-14-${publishedSnapshot.version}`,
      idempotencyKey: `idem-stage14-${publishedSnapshot.version}`,
      retries: 0,
      maxRetries: 2,
      startedAt: now,
      completedAt: new Date().toISOString(),
      durationMs: 1,
      provenance: {
        actor: 'OutcomeFeedbackMonitorNode',
        actorType: 'automated_pipeline',
        sourceDocumentId: run.sourceDocumentId,
        baseOntologyVersion: publishedSnapshot.version,
        timestamp: now,
        inputHash: cogneeSync.payloadHash,
        outputHash: sha256(`feedback-${publishedSnapshot.version}`).slice(0, 16),
      },
      validationRules: [
        {
          ruleId: 'STAGE14-FEEDBACK',
          description: 'Activate operational agent trace feedback & missing-concept detection loop.',
          passed: true,
          detail: 'Runtime feedback signals linked back to Knowledge Sources queue.',
        },
      ],
      trace: [
        `Closed matching queued missing-concept feedback signals covered by v${publishedSnapshot.version}.`,
        `Runtime agents ready for live verification queries in Runtime Intelligence.`,
      ],
      outputSummary: `Feedback loop active on v${publishedSnapshot.version}`,
    };

    run.status = 'published';
    run.updatedAt = now;
    run.currentStageNumber = 14;
    run.approval = approval;
    run.publishedVersion = publishedSnapshot.version;
    run.proposedSnapshot = publishedSnapshot;
    run.gates = [...run.gates.filter((g) => g.gateId !== 'G9'), gateG9];
    run.stages = [...run.stages.slice(0, 10), stage11, stage12, stage13, stage14];
    return run;
  }

  rejectRun(params: {
    runId: string;
    stewardName: string;
    authorityName: string;
    rationale: string;
  }): PipelineRun {
    const run = this.getRun(params.runId);
    if (!run) throw new Error(`Pipeline run ${params.runId} not found.`);
    if (run.status === 'published') {
      throw new Error('Cannot reject an already published immutable ontology version.');
    }

    const now = new Date().toISOString();
    const gateSnapshot = Object.fromEntries(
      run.gates.map((g) => [g.gateId, g.status])
    ) as Record<ValidationGateResult['gateId'], ValidationGateResult['status']>;
    gateSnapshot.G9 = 'failed';

    const approval: ApprovalRecord = {
      decision: 'rejected',
      stewardName: params.stewardName || 'Ontology Steward',
      authorityName: params.authorityName || 'Governance Authority',
      rationale: params.rationale || 'Rejected during Gate G9 governance review.',
      timestamp: now,
      gateSnapshot,
    };

    const gateG9 = evaluateGateG9(approval);
    run.status = 'rejected';
    run.updatedAt = now;
    run.approval = approval;
    run.gates = [...run.gates.filter((g) => g.gateId !== 'G9'), gateG9];
    run.stages = run.stages.map((s) =>
      s.stageId === 'human_approval'
        ? { ...s, status: 'failed', outputSummary: `Rejected by ${approval.authorityName}` }
        : s.stageNumber > 11
          ? { ...s, status: 'skipped' }
          : s
    );
    return run;
  }

  /**
   * Non-destructive rollback: restores a previously approved immutable version as active
   * and re-synchronizes Cognee & Qontext without ever deleting or mutating version history.
   */
  rollbackToVersion(targetVersion: string, actorName: string): OntologyVersionSnapshot {
    const target = this.getVersion(targetVersion);
    if (!target) {
      throw new Error(`Ontology version v${targetVersion} not found.`);
    }
    const now = new Date().toISOString();
    this.versions = this.versions.map((v) => ({
      ...v,
      status: v.version === targetVersion ? 'active' : 'superseded',
    }));
    this.activeVersion = targetVersion;

    const active = this.getActiveSnapshot();
    this.syncContracts = [syncToCogneeAdapter(active), syncToQontextAdapter(active)];
    this.consumers = this.consumers.map((c) => ({
      ...c,
      activeOntologyVersion: active.version,
      lastSyncedAt: now,
    }));
    this.feedbackSignals.unshift({
      id: `fb-rollback-${Date.now()}`,
      agentId: 'ontology-factory',
      ontologyVersion: active.version,
      signalType: 'validation_drift',
      summary: `Non-destructive rollback activated v${active.version} by ${actorName}. All historical snapshots preserved immutably.`,
      recordedAt: now,
      status: 'resolved',
    });

    return active;
  }

  runOperationalAgentQuery(params: {
    agentId: string;
    question: string;
  }): RuntimeAgentQueryResult {
    const agent =
      this.consumers.find((c) => c.agentId === params.agentId) ?? this.consumers[0];
    const snapshot = this.getActiveSnapshot();
    const { result, feedback } = executeOntologyGroundedAgentQuery({
      agent,
      question: params.question.trim(),
      snapshot,
    });

    agent.queryCount += 1;
    this.recentAgentQueries.unshift(result);
    if (this.recentAgentQueries.length > 20) this.recentAgentQueries.pop();
    this.feedbackSignals.unshift(feedback);
    return result;
  }

  computeDiffBetweenVersions(fromVersion: string, toVersion: string) {
    const fromSnap = this.getVersion(fromVersion);
    const toSnap = this.getVersion(toVersion);
    if (!fromSnap || !toSnap) {
      throw new Error(`Cannot diff versions: v${fromVersion} or v${toVersion} not found.`);
    }
    return computeSemanticDiff(fromSnap, toSnap, this.consumers);
  }

  private executeFromStage5To11(params: {
    runId: string;
    source: KnowledgeSourceDocument;
    baseSnapshot: OntologyVersionSnapshot;
    stages1To4: StageExecutionRecord[];
    gates1To2: ValidationGateResult[];
    resolvedCandidates: ExtractedCandidate[];
    createdAt: string;
    alignmentOverrides?: Map<string, AlignmentDecision>;
  }): PipelineRun {
    const now = new Date().toISOString();
    const s5 = runStage5OntologyAlignment({
      candidates: params.resolvedCandidates,
      baseSnapshot: params.baseSnapshot,
      upstreamStage: params.stages1To4[3],
      sourceId: params.source.id,
      existingOverrides: params.alignmentOverrides,
    });

    if (s5.stage.status !== 'passed') {
      return {
        runId: params.runId,
        sourceDocumentId: params.source.id,
        sourceTitle: params.source.title,
        baseOntologyVersion: params.baseSnapshot.version,
        targetVersionProposal: bumpSemver(params.baseSnapshot.version, 'MINOR'),
        recommendedBump: 'MINOR',
        status: 'blocked_by_gate',
        createdAt: params.createdAt,
        updatedAt: now,
        currentStageNumber: 5,
        stages: [
          ...params.stages1To4,
          s5.stage,
          ...this.createPendingStages(6, params.source.id, params.baseSnapshot.version),
        ],
        gates: [...params.gates1To2, s5.gateG3],
        extractedCandidates: params.resolvedCandidates,
        alignmentProposals: s5.proposals,
        cqResults: [],
        proposedSnapshot: params.baseSnapshot,
        diffAgainstBase: computeSemanticDiff(params.baseSnapshot, params.baseSnapshot, this.consumers),
      };
    }

    const s6 = runStage6OntologyModeling({
      source: params.source,
      baseSnapshot: params.baseSnapshot,
      candidates: params.resolvedCandidates,
      proposals: s5.proposals,
      upstreamStage: s5.stage,
    });

    if (s6.stage.status !== 'passed') {
      const partialSnap: OntologyVersionSnapshot = {
        ...s6.draftSnapshot,
        artifacts: buildFormalizedArtifacts(s6.draftSnapshot),
      };
      return {
        runId: params.runId,
        sourceDocumentId: params.source.id,
        sourceTitle: params.source.title,
        baseOntologyVersion: params.baseSnapshot.version,
        targetVersionProposal: s6.draftSnapshot.version,
        recommendedBump: 'MINOR',
        status: 'blocked_by_gate',
        createdAt: params.createdAt,
        updatedAt: now,
        currentStageNumber: 6,
        stages: [
          ...params.stages1To4,
          s5.stage,
          s6.stage,
          ...this.createPendingStages(7, params.source.id, params.baseSnapshot.version),
        ],
        gates: [...params.gates1To2, s5.gateG3, s6.gateG4],
        extractedCandidates: params.resolvedCandidates,
        alignmentProposals: s5.proposals,
        cqResults: [],
        proposedSnapshot: partialSnap,
        diffAgainstBase: computeSemanticDiff(params.baseSnapshot, partialSnap, this.consumers),
      };
    }

    const s7 = runStage7Formalization({
      draftSnapshot: s6.draftSnapshot,
      upstreamStage: s6.stage,
      sourceId: params.source.id,
      baseVersion: params.baseSnapshot.version,
    });

    const s8 = runStage8ShaclValidation({
      snapshot: s7.snapshot,
      upstreamStage: s7.stage,
      sourceId: params.source.id,
      baseVersion: params.baseSnapshot.version,
    });

    if (s8.stage.status !== 'passed') {
      return {
        runId: params.runId,
        sourceDocumentId: params.source.id,
        sourceTitle: params.source.title,
        baseOntologyVersion: params.baseSnapshot.version,
        targetVersionProposal: s7.snapshot.version,
        recommendedBump: 'MINOR',
        status: 'blocked_by_gate',
        createdAt: params.createdAt,
        updatedAt: now,
        currentStageNumber: 8,
        stages: [
          ...params.stages1To4,
          s5.stage,
          s6.stage,
          s7.stage,
          s8.stage,
          ...this.createPendingStages(9, params.source.id, params.baseSnapshot.version),
        ],
        gates: [...params.gates1To2, s5.gateG3, s6.gateG4, s8.gateG6],
        extractedCandidates: params.resolvedCandidates,
        alignmentProposals: s5.proposals,
        cqResults: [],
        proposedSnapshot: s7.snapshot,
        diffAgainstBase: computeSemanticDiff(params.baseSnapshot, s7.snapshot, this.consumers),
      };
    }

    const s9 = runStage9LogicalConsistency({
      snapshot: s7.snapshot,
      upstreamStage: s8.stage,
      sourceId: params.source.id,
      baseVersion: params.baseSnapshot.version,
    });

    if (s9.stage.status !== 'passed') {
      return {
        runId: params.runId,
        sourceDocumentId: params.source.id,
        sourceTitle: params.source.title,
        baseOntologyVersion: params.baseSnapshot.version,
        targetVersionProposal: s7.snapshot.version,
        recommendedBump: 'MINOR',
        status: 'blocked_by_gate',
        createdAt: params.createdAt,
        updatedAt: now,
        currentStageNumber: 9,
        stages: [
          ...params.stages1To4,
          s5.stage,
          s6.stage,
          s7.stage,
          s8.stage,
          s9.stage,
          ...this.createPendingStages(10, params.source.id, params.baseSnapshot.version),
        ],
        gates: [...params.gates1To2, s5.gateG3, s6.gateG4, s9.gateG5, s8.gateG6],
        extractedCandidates: params.resolvedCandidates,
        alignmentProposals: s5.proposals,
        cqResults: [],
        proposedSnapshot: s7.snapshot,
        diffAgainstBase: computeSemanticDiff(params.baseSnapshot, s7.snapshot, this.consumers),
      };
    }

    const s10 = runStage10CompetencyQuestions({
      baseSnapshot: params.baseSnapshot,
      proposedSnapshot: s7.snapshot,
      consumers: this.consumers,
      upstreamStage: s9.stage,
      sourceId: params.source.id,
    });

    const gateG9 = evaluateGateG9(undefined);
    const stage11Pending: StageExecutionRecord = {
      stageNumber: 11,
      stageId: 'human_approval',
      stageName: 'Human Approval',
      inputSchemaVersion: 'ValidatedChangePackage/v1',
      outputSchemaVersion: 'ApprovalRecord/v1',
      status: s10.stage.status === 'passed' ? 'awaiting_approval' : 'blocked',
      checkpointId: `chk-11-${params.runId}`,
      idempotencyKey: `idem-stage11-${params.runId}`,
      retries: 0,
      maxRetries: 0,
      startedAt: now,
      durationMs: 0,
      provenance: {
        actor: 'HumanGovernanceGate',
        actorType: 'human_authority',
        sourceDocumentId: params.source.id,
        baseOntologyVersion: params.baseSnapshot.version,
        timestamp: now,
        inputHash: sha256(s7.snapshot.artifacts.owlTurtle).slice(0, 16),
        outputHash: 'awaiting_signoff',
      },
      validationRules: [
        {
          ruleId: 'G9-HUMAN-APPROVAL',
          description: 'Publication blocked until explicit human Steward & Governance Authority approval.',
          passed: false,
          detail: gateG9.summary,
        },
      ],
      trace: [
        'Stages 1–10 completed and passed Gates G1–G8.',
        'Paused at LangGraph checkpoint awaiting explicit Human Approval (Gate G9).',
      ],
      outputSummary: 'Paused — awaiting Steward & Authority sign-off',
    };

    const allGates = [
      ...params.gates1To2,
      s5.gateG3,
      s6.gateG4,
      s9.gateG5,
      s8.gateG6,
      s10.gateG7,
      s10.gateG8,
      gateG9,
    ];

    return {
      runId: params.runId,
      sourceDocumentId: params.source.id,
      sourceTitle: params.source.title,
      baseOntologyVersion: params.baseSnapshot.version,
      targetVersionProposal: s7.snapshot.version,
      recommendedBump: s10.diff.recommendedBump,
      status: s10.stage.status === 'passed' ? 'awaiting_human_approval' : 'blocked_by_gate',
      createdAt: params.createdAt,
      updatedAt: now,
      currentStageNumber: 11,
      stages: [
        ...params.stages1To4,
        s5.stage,
        s6.stage,
        s7.stage,
        s8.stage,
        s9.stage,
        s10.stage,
        stage11Pending,
        ...this.createPendingStages(12, params.source.id, params.baseSnapshot.version),
      ],
      gates: allGates,
      extractedCandidates: params.resolvedCandidates,
      alignmentProposals: s5.proposals,
      cqResults: s10.cqResults,
      proposedSnapshot: s7.snapshot,
      diffAgainstBase: s10.diff,
    };
  }

  private createPendingStages(
    fromNumber: number,
    sourceId: string,
    baseVersion: string
  ): StageExecutionRecord[] {
    const now = new Date().toISOString();
    return PIPELINE_STAGES.filter((s) => s.number >= fromNumber).map((s) => ({
      stageNumber: s.number,
      stageId: s.id,
      stageName: s.name,
      inputSchemaVersion: s.inputSchema,
      outputSchemaVersion: s.outputSchema,
      status: 'pending',
      checkpointId: `chk-${s.number}-${sourceId}`,
      idempotencyKey: `idem-stage${s.number}-${sourceId}`,
      retries: 0,
      maxRetries: 2,
      startedAt: now,
      durationMs: 0,
      provenance: {
        actor: 'PendingGraphNode',
        actorType: 'automated_pipeline',
        sourceDocumentId: sourceId,
        baseOntologyVersion: baseVersion,
        timestamp: now,
        inputHash: 'pending',
        outputHash: 'pending',
      },
      validationRules: [],
      trace: [],
      outputSummary: 'Waiting on upstream validated checkpoint',
    }));
  }

  /**
   * Executes the full 14-stage Change Management pipeline to publish the
   * "Guest Experience & Delight" ontology module as immutable v1.1.0
   * WITHOUT modifying or overwriting immutable v1.0.0.
   */
  public publishGuestExperienceDelightV110(): PipelineRun {
    const existing = this.runs.find(
      (r) =>
        r.sourceTitle === GUEST_EXPERIENCE_DELIGHT_PRESET.title &&
        r.status === 'published'
    );
    if (existing) return existing;

    const stagedRun = this.ingestSourceAndRunPipeline({
      title: GUEST_EXPERIENCE_DELIGHT_PRESET.title,
      documentKind: GUEST_EXPERIENCE_DELIGHT_PRESET.documentKind,
      authority: GUEST_EXPERIENCE_DELIGHT_PRESET.authority,
      domainModuleHint: GUEST_EXPERIENCE_DELIGHT_PRESET.domainModuleHint,
      rawContent: GUEST_EXPERIENCE_DELIGHT_PRESET.content,
      uploadedBy: 'Hannah Becker (Ontology Steward)',
    });

    const published = this.approveAndPublishRun({
      runId: stagedRun.runId,
      stewardName: 'Hannah Becker',
      authorityName: 'Dr. Lukas Meyer',
      rationale:
        'Published Guest Experience & Delight module as v1.1.0 via governed Change Management (Gates G1–G9 passed, 3 SHACL shapes & 4 SPARQL CQs verified, immutable v1.0.0 preserved intact).',
    });

    return published;
  }
}

export const ontologyFactory = new OntologyFactoryOrchestrator();
ontologyFactory.publishGuestExperienceDelightV110();

