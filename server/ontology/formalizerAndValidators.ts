import type {
  AgentOntologyConsumer,
  AlignmentProposal,
  ApprovalRecord,
  CompetencyQuestion,
  CompetencyQuestionExecutionResult,
  DependencyImpactItem,
  ExtractedCandidate,
  FormalizedArtifacts,
  KnowledgeSourceDocument,
  OntologyVersionSnapshot,
  OwlClassDefinition,
  OwlIndividualDefinition,
  SemanticDiffItem,
  SemanticDiffReport,
  ValidationGateResult,
  ValidationIssue,
} from '../../shared/ontologyTypes.ts';

function escapeTurtleString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

export function generateOwlTurtle(snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>): string {
  const lines: string[] = [
    '@prefix arbio: <https://ontology.arbio.io/schema#> .',
    '@prefix arbio-data: <https://ontology.arbio.io/data/> .',
    '@prefix owl: <http://www.w3.org/2002/07/owl#> .',
    '@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .',
    '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .',
    '@prefix skos: <http://www.w3.org/2004/02/skos/core#> .',
    '@prefix prov: <http://www.w3.org/ns/prov#> .',
    '@prefix foaf: <http://xmlns.com/foaf/0.1/> .',
    '@prefix dcterms: <http://purl.org/dc/terms/> .',
    '@prefix dcat: <http://www.w3.org/ns/dcat#> .',
    '@prefix schema: <https://schema.org/> .',
    '@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .',
    '',
    '# =============================================================================',
    `# ARBIO CANONICAL ONTOLOGY — Version ${snapshot.version}`,
    '# Three-Box Architecture: CBox (SKOS) | TBox (OWL 2) | ABox (arbio-data:)',
    '# =============================================================================',
    '',
    '<https://ontology.arbio.io/schema> a owl:Ontology ;',
    `  dcterms:title "Arbio Operational & Hospitality Ontology"@en ;`,
    `  owl:versionInfo "${escapeTurtleString(snapshot.version)}" ;`,
    `  dcterms:created "${escapeTurtleString(snapshot.publishedAt)}"^^xsd:dateTime ;`,
    `  dcterms:creator "${escapeTurtleString(snapshot.publishedBy)}" ;`,
    `  rdfs:comment "${escapeTurtleString(snapshot.changeSummary)}"@en .`,
    '',
    '# -----------------------------------------------------------------------------',
    '# CBOX: Controlled Vocabulary & Taxonomy (SKOS ConceptScheme)',
    '# -----------------------------------------------------------------------------',
    'arbio:ArbioConceptScheme a skos:ConceptScheme ;',
    '  dcterms:title "Arbio Controlled Hospitality Vocabulary"@en .',
    '',
  ];

  for (const concept of snapshot.cboxConcepts) {
    lines.push(`${concept.uri} a skos:Concept ;`);
    lines.push(`  skos:inScheme arbio:ArbioConceptScheme ;`);
    lines.push(`  skos:prefLabel "${escapeTurtleString(concept.prefLabel)}"@en ;`);
    for (const alt of concept.altLabels) {
      lines.push(`  skos:altLabel "${escapeTurtleString(alt)}"@en ;`);
    }
    for (const hidden of concept.hiddenLabels) {
      lines.push(`  skos:hiddenLabel "${escapeTurtleString(hidden)}"@en ;`);
    }
    lines.push(`  skos:definition "${escapeTurtleString(concept.definition)}"@en ;`);
    lines.push(`  skos:scopeNote "${escapeTurtleString(concept.scopeNote)}"@en ;`);
    if (concept.broaderUri) {
      lines.push(`  skos:broader ${concept.broaderUri} ;`);
    }
    for (const rel of concept.relatedUris) {
      lines.push(`  skos:related ${rel} ;`);
    }
    if (concept.standardAlignment) {
      lines.push(`  skos:exactMatch ${concept.standardAlignment} ;`);
    }
    if (concept.lifecycleStatus === 'deprecated') {
      lines.push(`  owl:deprecated true ;`);
      if (concept.replacedByUri) {
        lines.push(`  dcterms:isReplacedBy ${concept.replacedByUri} ;`);
      }
    }
    lines.push(`  dcterms:source "${escapeTurtleString(concept.sourceDocumentId)}" .`);
    lines.push('');
  }

  lines.push('# -----------------------------------------------------------------------------');
  lines.push('# TBOX: OWL 2 Classes, Subsumption & Disjointness Axioms');
  lines.push('# -----------------------------------------------------------------------------');
  lines.push('');

  for (const cls of snapshot.tboxClasses) {
    lines.push(`${cls.uri} a owl:Class ;`);
    lines.push(`  rdfs:label "${escapeTurtleString(cls.label)}"@en ;`);
    lines.push(`  rdfs:comment "${escapeTurtleString(cls.comment)}"@en ;`);
    for (const parent of cls.subClassOf) {
      lines.push(`  rdfs:subClassOf ${parent} ;`);
    }
    for (const disjoint of cls.disjointWith) {
      lines.push(`  owl:disjointWith ${disjoint} ;`);
    }
    for (const std of cls.equivalentStandards) {
      lines.push(`  skos:closeMatch ${std} ;`);
    }
    if (cls.lifecycleStatus === 'deprecated') {
      lines.push(`  owl:deprecated true ;`);
      if (cls.replacedByUri) {
        lines.push(`  dcterms:isReplacedBy ${cls.replacedByUri} ;`);
      }
    }
    lines.push(`  dcterms:source "${escapeTurtleString(cls.sourceDocumentId)}" .`);
    lines.push('');
  }

  lines.push('# -----------------------------------------------------------------------------');
  lines.push('# TBOX: OWL 2 Object Properties');
  lines.push('# -----------------------------------------------------------------------------');
  lines.push('');

  for (const prop of snapshot.tboxObjectProperties) {
    const types = ['owl:ObjectProperty'];
    if (prop.functional) types.push('owl:FunctionalProperty');
    if (prop.symmetric) types.push('owl:SymmetricProperty');
    lines.push(`${prop.uri} a ${types.join(', ')} ;`);
    lines.push(`  rdfs:label "${escapeTurtleString(prop.label)}"@en ;`);
    lines.push(`  rdfs:comment "${escapeTurtleString(prop.comment)}"@en ;`);
    lines.push(`  rdfs:domain ${prop.domain} ;`);
    lines.push(`  rdfs:range ${prop.range} ;`);
    if (prop.inverseOf) {
      lines.push(`  owl:inverseOf ${prop.inverseOf} ;`);
    }
    lines.push(`  dcterms:source "${escapeTurtleString(prop.sourceDocumentId)}" .`);
    lines.push('');
  }

  lines.push('# -----------------------------------------------------------------------------');
  lines.push('# TBOX: OWL 2 Datatype Properties');
  lines.push('# -----------------------------------------------------------------------------');
  lines.push('');

  for (const dp of snapshot.tboxDataProperties) {
    const types = ['owl:DatatypeProperty'];
    if (dp.functional) types.push('owl:FunctionalProperty');
    lines.push(`${dp.uri} a ${types.join(', ')} ;`);
    lines.push(`  rdfs:label "${escapeTurtleString(dp.label)}"@en ;`);
    lines.push(`  rdfs:comment "${escapeTurtleString(dp.comment)}"@en ;`);
    lines.push(`  rdfs:domain ${dp.domain} ;`);
    lines.push(`  rdfs:range ${dp.datatype} ;`);
    lines.push(`  dcterms:source "${escapeTurtleString(dp.sourceDocumentId)}" .`);
    lines.push('');
  }

  lines.push('# -----------------------------------------------------------------------------');
  lines.push('# ABOX: Validation Instances (arbio-data: namespace)');
  lines.push('# -----------------------------------------------------------------------------');
  lines.push('');

  for (const ind of snapshot.aboxIndividuals) {
    lines.push(`${ind.uri} a ${ind.types.join(', ')} ;`);
    lines.push(`  rdfs:label "${escapeTurtleString(ind.label)}"@en ;`);
    for (const [pred, val] of Object.entries(ind.properties)) {
      const vals = Array.isArray(val) ? val : [val];
      for (const v of vals) {
        if (typeof v === 'string' && (v.startsWith('arbio-data:') || v.startsWith('arbio:'))) {
          lines.push(`  ${pred} ${v} ;`);
        } else if (typeof v === 'number') {
          lines.push(`  ${pred} ${v} ;`);
        } else if (typeof v === 'boolean') {
          lines.push(`  ${pred} ${v ? 'true' : 'false'} ;`);
        } else {
          lines.push(`  ${pred} "${escapeTurtleString(String(v))}" ;`);
        }
      }
    }
    lines.push(`  dcterms:source "${escapeTurtleString(ind.sourceDocumentId)}" .`);
    lines.push('');
  }

  return lines.join('\n');
}

export function generateShaclTurtle(snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>): string {
  const lines: string[] = [
    '@prefix arbio: <https://ontology.arbio.io/schema#> .',
    '@prefix sh: <http://www.w3.org/ns/shacl#> .',
    '@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .',
    '@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .',
    '',
    `# ARBIO SHACL CLOSED-WORLD SHAPES — Version ${snapshot.version}`,
    '',
  ];

  for (const shape of snapshot.shaclShapes) {
    lines.push(`${shape.uri} a sh:NodeShape ;`);
    lines.push(`  rdfs:label "${escapeTurtleString(shape.label)}"@en ;`);
    lines.push(`  sh:targetClass ${shape.targetClass} ;`);
    for (const p of shape.properties) {
      lines.push('  sh:property [');
      lines.push(`    sh:path ${p.path} ;`);
      if (p.minCount !== undefined) lines.push(`    sh:minCount ${p.minCount} ;`);
      if (p.maxCount !== undefined) lines.push(`    sh:maxCount ${p.maxCount} ;`);
      if (p.datatype) lines.push(`    sh:datatype ${p.datatype} ;`);
      if (p.targetClass) lines.push(`    sh:class ${p.targetClass} ;`);
      if (p.minInclusive !== undefined) lines.push(`    sh:minInclusive ${p.minInclusive} ;`);
      lines.push(`    sh:message "${escapeTurtleString(p.message)}" ;`);
      lines.push('  ] ;');
    }
    for (const rule of shape.conditionalRules ?? []) {
      lines.push('  sh:sparql [');
      lines.push(`    rdfs:label "${escapeTurtleString(rule.ruleId)}" ;`);
      lines.push(`    sh:message "${escapeTurtleString(rule.message)}" ;`);
      lines.push(`    sh:select """${rule.sparqlConstraint.trim()}""" ;`);
      lines.push('  ] ;');
    }
    lines.push('  .');
    lines.push('');
  }

  return lines.join('\n');
}

export function generateSparqlSuite(snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>): string {
  return snapshot.competencyQuestions
    .map(
      (cq) =>
        `# ${cq.id} [${cq.module}]: ${cq.question}\n${cq.sparql.trim()}\n`
    )
    .join('\n');
}

export function generateOntologyMarkdownDocs(
  snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>
): string {
  const classRows = snapshot.tboxClasses
    .map(
      (c) =>
        `| \`${c.uri}\` | ${c.module} | ${c.subClassOf.join(', ') || 'owl:Thing'} | ${c.lifecycleStatus} | ${c.comment} |`
    )
    .join('\n');

  const propRows = snapshot.tboxObjectProperties
    .map(
      (p) =>
        `| \`${p.uri}\` | \`${p.domain}\` | \`${p.range}\` | ${p.functional ? 'Functional' : 'Standard'}${p.inverseOf ? ` · inverseOf ${p.inverseOf}` : ''} | ${p.comment} |`
    )
    .join('\n');

  return [
    `# Arbio Canonical Ontology — v${snapshot.version}`,
    '',
    `- **Status**: ${snapshot.status}`,
    `- **Published By**: ${snapshot.publishedBy}`,
    `- **Change Summary**: ${snapshot.changeSummary}`,
    `- **Modules (${snapshot.modules.length})**: ${snapshot.modules.join(', ')}`,
    `- **Counts**: ${snapshot.cboxConcepts.length} SKOS Concepts · ${snapshot.tboxClasses.length} OWL Classes · ${snapshot.tboxObjectProperties.length} Object Properties · ${snapshot.tboxDataProperties.length} Data Properties · ${snapshot.shaclShapes.length} SHACL Shapes · ${snapshot.competencyQuestions.length} Competency Questions`,
    '',
    '## TBox Classes',
    '| URI | Module | SubClassOf | Status | Definition |',
    '| --- | --- | --- | --- | --- |',
    classRows,
    '',
    '## TBox Object Properties',
    '| URI | Domain | Range | Axioms | Description |',
    '| --- | --- | --- | --- | --- |',
    propRows,
    '',
  ].join('\n');
}

export function buildFormalizedArtifacts(
  snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>
): FormalizedArtifacts {
  const owlTurtle = generateOwlTurtle(snapshot);
  const shaclTurtle = generateShaclTurtle(snapshot);
  const sparqlSuite = generateSparqlSuite(snapshot);
  const markdownDocs = generateOntologyMarkdownDocs(snapshot);
  const tripleCount =
    snapshot.cboxConcepts.length * 6 +
    snapshot.tboxClasses.length * 5 +
    snapshot.tboxObjectProperties.length * 5 +
    snapshot.tboxDataProperties.length * 4 +
    snapshot.aboxIndividuals.reduce((acc, i) => acc + 2 + Object.keys(i.properties).length, 0);

  return {
    owlTurtle,
    shaclTurtle,
    sparqlSuite,
    markdownDocs,
    tripleCount,
    generatedAt: new Date().toISOString(),
  };
}

// =============================================================================
// SUBCLASS CLOSURE & TYPE HELPER
// =============================================================================

function buildAncestorMap(classes: OwlClassDefinition[]): Map<string, Set<string>> {
  const direct = new Map<string, string[]>();
  for (const cls of classes) {
    direct.set(cls.uri, cls.subClassOf);
  }

  const ancestors = new Map<string, Set<string>>();
  for (const cls of classes) {
    const visited = new Set<string>([cls.uri]);
    const queue = [...cls.subClassOf];
    while (queue.length > 0) {
      const next = queue.shift()!;
      if (!visited.has(next)) {
        visited.add(next);
        const parents = direct.get(next) ?? [];
        for (const p of parents) queue.push(p);
      }
    }
    ancestors.set(cls.uri, visited);
  }
  return ancestors;
}

function getIndividualEffectiveTypes(
  ind: OwlIndividualDefinition,
  ancestorMap: Map<string, Set<string>>
): Set<string> {
  const all = new Set<string>();
  for (const t of ind.types) {
    all.add(t);
    const anc = ancestorMap.get(t);
    if (anc) {
      for (const a of anc) all.add(a);
    }
  }
  return all;
}

// =============================================================================
// VALIDATION GATES G1 - G9
// =============================================================================

export function evaluateGateG1(source: KnowledgeSourceDocument): ValidationGateResult {
  const issues: ValidationIssue[] = [];
  const checks = [
    {
      ok: Boolean(source.id && source.title.trim().length >= 3),
      ruleId: 'G1-TITLE',
      msg: 'Source document requires a valid ID and title (>= 3 chars).',
    },
    {
      ok: Boolean(source.authority && source.authority.trim().length >= 2),
      ruleId: 'G1-AUTHORITY',
      msg: 'Source document must declare an issuing business authority.',
    },
    {
      ok: Boolean(source.sha256 && source.sha256.length >= 16),
      ruleId: 'G1-HASH',
      msg: 'Source document must include a deterministic SHA-256 content fingerprint.',
    },
    {
      ok: Boolean(source.rawContent && source.rawContent.trim().length >= 30 && source.provenanceComplete),
      ruleId: 'G1-CONTENT',
      msg: 'Source document must contain substantive text (>= 30 chars) and complete provenance metadata.',
    },
  ];

  for (const c of checks) {
    if (!c.ok) {
      issues.push({
        id: `issue-${c.ruleId}`,
        gateId: 'G1',
        severity: 'error',
        ruleId: c.ruleId,
        targetUri: source.id || 'source:unknown',
        message: c.msg,
        principleId: 'OP-001',
        remediation: 'Provide document title, authority, and complete source text before ingestion.',
      });
    }
  }

  const passed = checks.filter((c) => c.ok).length;
  return {
    gateId: 'G1',
    name: 'Source Provenance Validation',
    stageId: 'source_ingestion',
    status: issues.length === 0 ? 'passed' : 'failed',
    mandatory: true,
    evaluatedAt: new Date().toISOString(),
    summary:
      issues.length === 0
        ? `Provenance verified (${source.authority}, SHA-256 ${source.sha256.slice(0, 12)}…).`
        : `${issues.length} provenance deficiency issue(s) blocked ingestion.`,
    checksPassed: passed,
    checksTotal: checks.length,
    issues,
  };
}

export function evaluateGateG2(candidates: ExtractedCandidate[]): ValidationGateResult {
  const issues: ValidationIssue[] = [];
  let checksTotal = Math.max(1, candidates.length);
  let checksPassed = 0;

  if (candidates.length === 0) {
    issues.push({
      id: 'issue-G2-EMPTY',
      gateId: 'G2',
      severity: 'error',
      ruleId: 'G2-NON-EMPTY',
      targetUri: 'extraction:batch',
      message: 'Zero candidate semantic entities were extracted from the source document.',
      principleId: 'OP-002',
      remediation: 'Supply domain prose containing operational entities, rules, or constraints.',
    });
  } else {
    for (const c of candidates) {
      const valid =
        Boolean(c.id && c.rawLabel && c.normalizedLabel && c.proposedUri && c.sourceDocumentId) &&
        Boolean(c.sourceExcerpt && c.sourceExcerpt.trim().length >= 8) &&
        c.confidence >= 0 &&
        c.confidence <= 1;
      if (valid) {
        checksPassed += 1;
      } else {
        issues.push({
          id: `issue-G2-${c.id}`,
          gateId: 'G2',
          severity: 'error',
          ruleId: 'G2-SCHEMA',
          targetUri: c.proposedUri || c.id,
          message: `Candidate "${c.rawLabel}" is missing required provenance excerpt or valid confidence score.`,
          principleId: 'OP-002',
          remediation: 'Ensure every extracted candidate binds to a source excerpt and confidence in [0,1].',
        });
      }
    }
  }

  return {
    gateId: 'G2',
    name: 'Semantic Extraction Schema Validation',
    stageId: 'knowledge_extraction',
    status: issues.length === 0 ? 'passed' : 'failed',
    mandatory: true,
    evaluatedAt: new Date().toISOString(),
    summary:
      issues.length === 0
        ? `Validated ${candidates.length} extracted candidates with provenance & review-only confidence scores.`
        : `${issues.length} extraction schema violation(s) found.`,
    checksPassed,
    checksTotal,
    issues,
  };
}

export function evaluateGateG3(
  candidates: ExtractedCandidate[],
  proposals: AlignmentProposal[]
): ValidationGateResult {
  const issues: ValidationIssue[] = [];
  const proposalMap = new Map(proposals.map((p) => [p.candidateId, p]));
  let checksTotal = Math.max(1, candidates.length);
  let checksPassed = 0;

  for (const c of candidates) {
    const proposal = proposalMap.get(c.id);
    if (!proposal) {
      issues.push({
        id: `issue-G3-MISSING-${c.id}`,
        gateId: 'G3',
        severity: 'error',
        ruleId: 'G3-ALIGNMENT-REQUIRED',
        targetUri: c.proposedUri,
        message: `Candidate "${c.normalizedLabel}" has no ontology alignment decision.`,
        principleId: 'OP-006',
        remediation: 'Execute Stage 5 ontology alignment before proceeding.',
      });
      continue;
    }

    // Never auto-merge unresolved ambiguous homonyms
    if (c.ambiguous && !c.resolvedByHuman && proposal.selectedAction === 'REUSE' && !proposal.reviewedBySteward) {
      issues.push({
        id: `issue-G3-HOMONYM-${c.id}`,
        gateId: 'G3',
        severity: 'error',
        ruleId: 'G3-NO-AUTO-MERGE-AMBIGUOUS',
        targetUri: c.proposedUri,
        message: `Ambiguous homonym "${c.rawLabel}" cannot be automatically merged (${c.ambiguityReason ?? 'multiple domain senses'}).`,
        principleId: 'OP-004',
        remediation: 'Assign distinct URI with scopeNote or complete human steward disambiguation.',
      });
      continue;
    }

    if (c.ambiguous && !c.resolvedByHuman && proposal.selectedAction === 'DEFER_AMBIGUOUS') {
      issues.push({
        id: `issue-G3-DEFERRED-${c.id}`,
        gateId: 'G3',
        severity: 'warning',
        ruleId: 'G3-AMBIGUOUS-HELD-FOR-REVIEW',
        targetUri: c.proposedUri,
        message: `Ambiguous term "${c.rawLabel}" safely quarantined (DEFER_AMBIGUOUS) — excluded from automatic merge until steward disambiguates.`,
        principleId: 'OP-004',
        remediation: 'Optionally disambiguate in Extraction Workspace to mint a scoped concept.',
      });
      checksPassed += 1;
      continue;
    }

    checksPassed += 1;
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  const hasWarnings = issues.some((i) => i.severity === 'warning');
  return {
    gateId: 'G3',
    name: 'Entity Resolution & Alignment Validation',
    stageId: 'ontology_alignment',
    status: hasErrors ? 'failed' : hasWarnings ? 'warning' : 'passed',
    mandatory: true,
    evaluatedAt: new Date().toISOString(),
    summary: hasErrors
      ? `${issues.filter((i) => i.severity === 'error').length} entity resolution error(s) detected.`
      : hasWarnings
        ? `Entity resolution passed with ${issues.length} ambiguous homonym(s) safely held from auto-merge.`
        : `All ${candidates.length} candidates resolved and aligned (REUSE/EXTEND/CREATE) cleanly.`,
    checksPassed,
    checksTotal,
    issues,
  };
}

export function evaluateGateG4(snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>): ValidationGateResult {
  const issues: ValidationIssue[] = [];
  let checksTotal = 5;
  let checksPassed = 0;

  // 1. Cycle detection in rdfs:subClassOf
  const parentMap = new Map(snapshot.tboxClasses.map((c) => [c.uri, c.subClassOf]));
  let hasCycle = false;
  for (const cls of snapshot.tboxClasses) {
    const visiting = new Set<string>();
    const dfs = (uri: string): boolean => {
      if (visiting.has(uri)) return true;
      visiting.add(uri);
      for (const p of parentMap.get(uri) ?? []) {
        if (dfs(p)) return true;
      }
      visiting.delete(uri);
      return false;
    };
    if (dfs(cls.uri)) {
      hasCycle = true;
      issues.push({
        id: `issue-G4-CYCLE-${cls.uri}`,
        gateId: 'G4',
        severity: 'error',
        ruleId: 'G4-NO-SUBCLASS-CYCLES',
        targetUri: cls.uri,
        message: `Class "${cls.uri}" participates in an rdfs:subClassOf cycle.`,
        principleId: 'OP-007',
        remediation: 'Break cyclic subsumption edges to preserve a strict DAG.',
      });
    }
  }
  if (!hasCycle) checksPassed += 1;

  // 2. Is-a vs Part-of check (detect known meronymy misclassifications)
  const forbiddenMeronymyPairs: Array<[string, string]> = [
    ['arbio:Apartment', 'arbio:Property'],
    ['arbio:Asset', 'arbio:Apartment'],
    ['arbio:Asset', 'arbio:Property'],
  ];
  let meronymyOk = true;
  for (const [child, parent] of forbiddenMeronymyPairs) {
    const c = snapshot.tboxClasses.find((x) => x.uri === child);
    if (c && c.subClassOf.includes(parent)) {
      meronymyOk = false;
      issues.push({
        id: `issue-G4-ISA-${child}`,
        gateId: 'G4',
        severity: 'error',
        ruleId: 'G4-ISA-TEST',
        targetUri: child,
        message: `"${child}" is a part-of "${parent}", not a subclass (fails Is-a Test).`,
        principleId: 'OP-007',
        remediation: 'Replace rdfs:subClassOf with an owl:ObjectProperty such as arbio:locatedInProperty.',
      });
    }
  }
  if (meronymyOk) checksPassed += 1;

  // 3. SKOS prefLabel uniqueness & prefLabel/altLabel/hiddenLabel disjointness (qSKOS)
  const seenPref = new Map<string, string>();
  let skosLabelsOk = true;
  for (const concept of snapshot.cboxConcepts) {
    const prefNorm = concept.prefLabel.trim().toLowerCase();
    if (seenPref.has(prefNorm)) {
      skosLabelsOk = false;
      issues.push({
        id: `issue-G4-DUP-PREF-${concept.uri}`,
        gateId: 'G4',
        severity: 'error',
        ruleId: 'G4-UNIQUE-PREFLABEL',
        targetUri: concept.uri,
        message: `Duplicate skos:prefLabel "${concept.prefLabel}" collides with ${seenPref.get(prefNorm)}.`,
        principleId: 'OP-003',
        remediation: 'Merge duplicate concepts or qualify homonyms with distinct scoped labels.',
      });
    } else {
      seenPref.set(prefNorm, concept.uri);
    }

    const altSet = new Set(concept.altLabels.map((a) => a.trim().toLowerCase()));
    const hiddenSet = new Set(concept.hiddenLabels.map((h) => h.trim().toLowerCase()));
    if (altSet.has(prefNorm) || hiddenSet.has(prefNorm)) {
      skosLabelsOk = false;
      issues.push({
        id: `issue-G4-LABEL-DISJOINT-${concept.uri}`,
        gateId: 'G4',
        severity: 'error',
        ruleId: 'G4-SKOS-LABEL-DISJOINT',
        targetUri: concept.uri,
        message: `Concept "${concept.prefLabel}" repeats its prefLabel inside altLabel or hiddenLabel (violates SKOS S13).`,
        principleId: 'OP-003',
        remediation: 'Keep prefLabel, altLabel, and hiddenLabel strictly pairwise disjoint.',
      });
    }
  }
  if (skosLabelsOk) checksPassed += 1;

  // 4. Genus-Differentia non-circular definitions
  let defsOk = true;
  for (const cls of snapshot.tboxClasses) {
    const cleanComment = cls.comment.trim();
    const labelNorm = cls.label.trim().toLowerCase();
    const isCircular =
      cleanComment.length < 18 ||
      cleanComment.toLowerCase() === labelNorm ||
      cleanComment.toLowerCase() === `a ${labelNorm}` ||
      cleanComment.toLowerCase() === `the ${labelNorm}`;
    if (isCircular) {
      defsOk = false;
      issues.push({
        id: `issue-G4-DEF-${cls.uri}`,
        gateId: 'G4',
        severity: 'error',
        ruleId: 'G4-GENUS-DIFFERENTIA',
        targetUri: cls.uri,
        message: `Class "${cls.label}" has an incomplete or circular definition ("${cleanComment}").`,
        principleId: 'OP-005',
        remediation: 'Provide a non-circular genus-differentia definition (>= 18 chars).',
      });
    }
  }
  if (defsOk) checksPassed += 1;

  // 5. No sibling skos:related violations
  const conceptMap = new Map(snapshot.cboxConcepts.map((c) => [c.uri, c]));
  let relatedOk = true;
  for (const concept of snapshot.cboxConcepts) {
    for (const relUri of concept.relatedUris) {
      const target = conceptMap.get(relUri);
      if (target && concept.broaderUri && target.broaderUri && concept.broaderUri === target.broaderUri) {
        relatedOk = false;
        issues.push({
          id: `issue-G4-SIBLING-REL-${concept.uri}`,
          gateId: 'G4',
          severity: 'error',
          ruleId: 'G4-NO-SIBLING-RELATED',
          targetUri: concept.uri,
          message: `Sibling concepts "${concept.uri}" and "${relUri}" share broader "${concept.broaderUri}" and cannot be linked via skos:related.`,
          principleId: 'OP-008',
          remediation: 'Remove sibling skos:related link; reserve associative links for cross-branch concepts.',
        });
      }
    }
  }
  if (relatedOk) checksPassed += 1;

  return {
    gateId: 'G4',
    name: 'Ontology Structural Validation',
    stageId: 'ontology_modeling',
    status: issues.length === 0 ? 'passed' : 'failed',
    mandatory: true,
    evaluatedAt: new Date().toISOString(),
    summary:
      issues.length === 0
        ? `Passed Is-a DAG check, SKOS S13 label disjointness, genus-differentia definitions, and qSKOS checks.`
        : `${issues.length} structural modeling violation(s) detected.`,
    checksPassed,
    checksTotal,
    issues,
  };
}

export function evaluateGateG5(snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>): ValidationGateResult {
  const issues: ValidationIssue[] = [];
  const classUris = new Set(snapshot.tboxClasses.map((c) => c.uri));
  const ancestorMap = buildAncestorMap(snapshot.tboxClasses);
  const disjointPairs = new Set<string>();
  for (const cls of snapshot.tboxClasses) {
    for (const d of cls.disjointWith) {
      disjointPairs.add(`${cls.uri}|${d}`);
      disjointPairs.add(`${d}|${cls.uri}`);
    }
  }

  let checksTotal = 5;
  let checksPassed = 0;

  // 1. Namespace separation (arbio: for schema, arbio-data: for instances)
  const badSchemaNs = [
    ...snapshot.tboxClasses.filter((c) => !c.uri.startsWith('arbio:')),
    ...snapshot.tboxObjectProperties.filter((p) => !p.uri.startsWith('arbio:')),
    ...snapshot.tboxDataProperties.filter((p) => !p.uri.startsWith('arbio:')),
  ];
  const badInstanceNs = snapshot.aboxIndividuals.filter((i) => !i.uri.startsWith('arbio-data:'));
  if (badSchemaNs.length === 0 && badInstanceNs.length === 0) {
    checksPassed += 1;
  } else {
    for (const b of [...badSchemaNs, ...badInstanceNs]) {
      issues.push({
        id: `issue-G5-NS-${b.uri}`,
        gateId: 'G5',
        severity: 'error',
        ruleId: 'G5-NAMESPACE-SEPARATION',
        targetUri: b.uri,
        message: `URI "${b.uri}" violates arbio: (schema) vs arbio-data: (instance) namespace separation.`,
        principleId: 'OP-011',
        remediation: 'Use arbio: for TBox/CBox URIs and arbio-data: for ABox individuals.',
      });
    }
  }

  // 2. Domain/Range existence check
  let domainRangeDeclaredOk = true;
  for (const prop of snapshot.tboxObjectProperties) {
    if (!classUris.has(prop.domain) || !classUris.has(prop.range)) {
      domainRangeDeclaredOk = false;
      issues.push({
        id: `issue-G5-DOMRNG-${prop.uri}`,
        gateId: 'G5',
        severity: 'error',
        ruleId: 'G5-DOMAIN-RANGE-EXISTS',
        targetUri: prop.uri,
        message: `ObjectProperty "${prop.uri}" references undeclared domain "${prop.domain}" or range "${prop.range}".`,
        principleId: 'OP-012',
        remediation: 'Ensure both rdfs:domain and rdfs:range point to active TBox owl:Class URIs.',
      });
    }
  }
  for (const dp of snapshot.tboxDataProperties) {
    if (!classUris.has(dp.domain) || !dp.datatype.startsWith('xsd:')) {
      domainRangeDeclaredOk = false;
      issues.push({
        id: `issue-G5-DP-${dp.uri}`,
        gateId: 'G5',
        severity: 'error',
        ruleId: 'G5-DATATYPE-VALID',
        targetUri: dp.uri,
        message: `DatatypeProperty "${dp.uri}" has undeclared domain "${dp.domain}" or non-XSD datatype "${dp.datatype}".`,
        principleId: 'OP-012',
        remediation: 'Bind domain to a valid owl:Class and datatype to a standard xsd:* type.',
      });
    }
  }
  if (domainRangeDeclaredOk) checksPassed += 1;

  // 3. OWL-RL Disjointness & Domain/Range Inference Consistency (Heuristic 4)
  const objPropMap = new Map(snapshot.tboxObjectProperties.map((p) => [p.uri, p]));
  const dataPropMap = new Map(snapshot.tboxDataProperties.map((p) => [p.uri, p]));
  const indMap = new Map(snapshot.aboxIndividuals.map((i) => [i.uri, i]));

  let inferenceOk = true;
  for (const ind of snapshot.aboxIndividuals) {
    const inferredTypes = getIndividualEffectiveTypes(ind, ancestorMap);

    // Infer domain types from asserted properties
    for (const [pred, rawVal] of Object.entries(ind.properties)) {
      const op = objPropMap.get(pred);
      if (op) {
        inferredTypes.add(op.domain);
        for (const anc of ancestorMap.get(op.domain) ?? []) inferredTypes.add(anc);
        // Check range on target individual
        const vals = Array.isArray(rawVal) ? rawVal : [rawVal];
        for (const v of vals) {
          if (typeof v === 'string' && indMap.has(v)) {
            const targetInd = indMap.get(v)!;
            const targetTypes = getIndividualEffectiveTypes(targetInd, ancestorMap);
            const targetInferred = new Set([...targetTypes, op.range, ...(ancestorMap.get(op.range) ?? [])]);
            for (const t1 of targetTypes) {
              for (const t2 of targetInferred) {
                if (disjointPairs.has(`${t1}|${t2}`)) {
                  inferenceOk = false;
                  issues.push({
                    id: `issue-G5-RNG-INF-${ind.uri}-${pred}`,
                    gateId: 'G5',
                    severity: 'error',
                    ruleId: 'G5-RANGE-INFERENCE-CONTRADICTION',
                    targetUri: targetInd.uri,
                    message: `Property "${pred}" infers "${targetInd.uri}" as ${op.range}, which is owl:disjointWith its asserted class ${t1}.`,
                    principleId: 'OP-012',
                    remediation: 'Fix property range or correct the target individual reference.',
                  });
                }
              }
            }
          }
        }
      }
      const dp = dataPropMap.get(pred);
      if (dp) {
        inferredTypes.add(dp.domain);
        for (const anc of ancestorMap.get(dp.domain) ?? []) inferredTypes.add(anc);
      }
    }

    // Check pairwise disjointness across effective + inferred types
    const typeArr = Array.from(inferredTypes);
    for (let i = 0; i < typeArr.length; i++) {
      for (let j = i + 1; j < typeArr.length; j++) {
        if (disjointPairs.has(`${typeArr[i]}|${typeArr[j]}`)) {
          inferenceOk = false;
          issues.push({
            id: `issue-G5-DISJ-${ind.uri}-${i}-${j}`,
            gateId: 'G5',
            severity: 'error',
            ruleId: 'G5-DISJOINT-CLASS-VIOLATION',
            targetUri: ind.uri,
            message: `Individual "${ind.uri}" is simultaneously typed/inferred as disjoint classes ${typeArr[i]} and ${typeArr[j]}.`,
            principleId: 'OP-010',
            remediation: 'Resolve conflicting type assertions or misapplied domain/range properties.',
          });
        }
      }
    }
  }
  if (inferenceOk) checksPassed += 1;

  // 4. Functional property cardinality check
  let functionalOk = true;
  for (const ind of snapshot.aboxIndividuals) {
    for (const [pred, val] of Object.entries(ind.properties)) {
      const op = objPropMap.get(pred);
      const dp = dataPropMap.get(pred);
      const isFunc = Boolean(op?.functional || dp?.functional);
      if (isFunc && Array.isArray(val) && val.length > 1) {
        functionalOk = false;
        issues.push({
          id: `issue-G5-FUNC-${ind.uri}-${pred}`,
          gateId: 'G5',
          severity: 'error',
          ruleId: 'G5-FUNCTIONAL-PROPERTY',
          targetUri: ind.uri,
          message: `Functional property "${pred}" on "${ind.uri}" has ${val.length} values (max 1 allowed).`,
          principleId: 'OP-013',
          remediation: 'Ensure functional properties assert a single canonical value per individual.',
        });
      }
    }
  }
  if (functionalOk) checksPassed += 1;

  // 5. Documentation completeness (Heuristic 6: rdfs:label and rdfs:comment present)
  const undoc = [
    ...snapshot.tboxClasses.filter((c) => !c.label.trim() || !c.comment.trim()),
    ...snapshot.tboxObjectProperties.filter((p) => !p.label.trim() || !p.comment.trim()),
    ...snapshot.tboxDataProperties.filter((p) => !p.label.trim() || !p.comment.trim()),
  ];
  if (undoc.length === 0) {
    checksPassed += 1;
  } else {
    for (const u of undoc) {
      issues.push({
        id: `issue-G5-DOC-${u.uri}`,
        gateId: 'G5',
        severity: 'error',
        ruleId: 'G5-DOCUMENT-BEFORE-AXIOMS',
        targetUri: u.uri,
        message: `TBox element "${u.uri}" is missing rdfs:label or rdfs:comment.`,
        principleId: 'OP-013',
        remediation: 'Add explicit human-readable label and comment before formalization.',
      });
    }
  }

  return {
    gateId: 'G5',
    name: 'OWL 2 Syntax & Logical Consistency',
    stageId: 'logical_consistency_checking',
    status: issues.length === 0 ? 'passed' : 'failed',
    mandatory: true,
    evaluatedAt: new Date().toISOString(),
    summary:
      issues.length === 0
        ? `OWL-RL consistency verified: 0 disjoint contradictions, 0 domain/range anomalies, 0 functional conflicts.`
        : `${issues.length} OWL logical consistency violation(s) blocked progression.`,
    checksPassed,
    checksTotal,
    issues,
  };
}

export function evaluateGateG6(snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>): ValidationGateResult {
  const issues: ValidationIssue[] = [];
  const ancestorMap = buildAncestorMap(snapshot.tboxClasses);
  const indMap = new Map(snapshot.aboxIndividuals.map((i) => [i.uri, i]));
  let checksTotal = 0;
  let checksPassed = 0;

  for (const shape of snapshot.shaclShapes) {
    const targets = snapshot.aboxIndividuals.filter((ind) =>
      getIndividualEffectiveTypes(ind, ancestorMap).has(shape.targetClass)
    );

    if (targets.length === 0) {
      checksTotal += 1;
      checksPassed += 1;
      continue;
    }

    for (const ind of targets) {
      for (const prop of shape.properties) {
        checksTotal += 1;
        const raw = ind.properties[prop.path];
        const values = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];

        if (prop.minCount !== undefined && values.length < prop.minCount) {
          issues.push({
            id: `issue-G6-MIN-${ind.uri}-${prop.path}`,
            gateId: 'G6',
            severity: 'error',
            ruleId: 'G6-SHACL-MINCOUNT',
            targetUri: ind.uri,
            message: `${shape.uri}: ${prop.message} (found ${values.length}, required >= ${prop.minCount}).`,
            principleId: 'OP-014',
            remediation: `Populate ${prop.path} on ${ind.uri} to satisfy SHACL closed-world shape.`,
          });
          continue;
        }

        if (prop.maxCount !== undefined && values.length > prop.maxCount) {
          issues.push({
            id: `issue-G6-MAX-${ind.uri}-${prop.path}`,
            gateId: 'G6',
            severity: 'error',
            ruleId: 'G6-SHACL-MAXCOUNT',
            targetUri: ind.uri,
            message: `${shape.uri}: ${prop.path} exceeded maxCount ${prop.maxCount} (found ${values.length}).`,
            principleId: 'OP-014',
            remediation: `Limit ${prop.path} on ${ind.uri} to at most ${prop.maxCount} value(s).`,
          });
          continue;
        }

        let typeOk = true;
        for (const val of values) {
          if (prop.datatype === 'xsd:integer' || prop.datatype === 'xsd:decimal') {
            if (typeof val !== 'number' || Number.isNaN(val)) {
              typeOk = false;
            } else if (prop.minInclusive !== undefined && val < prop.minInclusive) {
              typeOk = false;
            }
          } else if (prop.datatype === 'xsd:boolean') {
            if (typeof val !== 'boolean') typeOk = false;
          } else if (prop.targetClass && typeof val === 'string') {
            const refInd = indMap.get(val);
            if (!refInd || !getIndividualEffectiveTypes(refInd, ancestorMap).has(prop.targetClass)) {
              typeOk = false;
            }
          }
        }

        if (!typeOk) {
          issues.push({
            id: `issue-G6-TYPE-${ind.uri}-${prop.path}`,
            gateId: 'G6',
            severity: 'error',
            ruleId: 'G6-SHACL-DATATYPE-CLASS',
            targetUri: ind.uri,
            message: `${shape.uri}: ${prop.path} on ${ind.uri} failed datatype/class check (${prop.datatype ?? prop.targetClass}).`,
            principleId: 'OP-014',
            remediation: `Ensure ${prop.path} matches ${prop.datatype ?? prop.targetClass}.`,
          });
          continue;
        }

        checksPassed += 1;
      }

      // Evaluate SHACL conditional / SPARQL constraints (e.g. DelighterBasicGateShape, RecoveryGestureApprovalShape)
      for (const rule of shape.conditionalRules ?? []) {
        checksTotal += 1;
        let violated = false;

        if (rule.ruleId === 'SHACL-DELIGHTER-NO-OPEN-BASIC-FAILURE') {
          const momentKano = String(ind.properties['arbio:momentKanoType'] ?? '').toLowerCase();
          const targetExpUri = ind.properties['arbio:targetsExpectation'];
          const targetExp = typeof targetExpUri === 'string' ? indMap.get(targetExpUri) : undefined;
          const expKano = String(targetExp?.properties['arbio:kanoType'] ?? '').toLowerCase();
          const isDelighter = momentKano === 'delighter' || expKano === 'delighter';
          const stageBasicFailing = ind.properties['arbio:basicExpectationFailingAtStage'] === true;
          const stayUri = ind.properties['arbio:forStay'];
          const stayInd = typeof stayUri === 'string' ? indMap.get(stayUri) : undefined;
          const stayBasicFailing = stayInd?.properties['arbio:openBasicFailure'] === true;
          if (isDelighter && (stageBasicFailing || stayBasicFailing)) {
            violated = true;
          }
        } else if (rule.ruleId === 'SHACL-RECOVERY-GESTURE-GT-25-APPROVAL') {
          const cost = ind.properties['arbio:costEur'];
          const approved = ind.properties['arbio:humanApproval'];
          if (typeof cost === 'number' && cost > 25 && approved !== true) {
            violated = true;
          }
        }

        if (violated) {
          issues.push({
            id: `issue-G6-COND-${ind.uri}-${rule.ruleId}`,
            gateId: 'G6',
            severity: 'error',
            ruleId: rule.ruleId,
            targetUri: ind.uri,
            message: `${shape.uri}: ${rule.message}`,
            principleId: 'OP-014',
            remediation: rule.description,
          });
        } else {
          checksPassed += 1;
        }
      }
    }
  }

  return {
    gateId: 'G6',
    name: 'SHACL Constraint Validation',
    stageId: 'shacl_validation',
    status: issues.length === 0 ? 'passed' : 'failed',
    mandatory: true,
    evaluatedAt: new Date().toISOString(),
    summary:
      issues.length === 0
        ? `100% SHACL conformance (${checksPassed}/${checksTotal} closed-world property constraints passed across ${snapshot.shaclShapes.length} shapes).`
        : `${issues.length} SHACL closed-world violation(s) detected.`,
    checksPassed,
    checksTotal: Math.max(1, checksTotal),
    issues,
  };
}

export function evaluateCompetencyQuestions(
  snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>
): CompetencyQuestionExecutionResult[] {
  const classSet = new Set(snapshot.tboxClasses.filter((c) => c.lifecycleStatus === 'active').map((c) => c.uri));
  const propSet = new Set([
    ...snapshot.tboxObjectProperties.map((p) => p.uri),
    ...snapshot.tboxDataProperties.map((p) => p.uri),
  ]);
  const ancestorMap = buildAncestorMap(snapshot.tboxClasses);

  return snapshot.competencyQuestions.map((cq: CompetencyQuestion) => {
    const missingSchemaElements: string[] = [];
    for (const c of cq.expectedClasses) {
      if (!classSet.has(c)) missingSchemaElements.push(c);
    }
    for (const p of cq.expectedProperties) {
      if (!propSet.has(p)) missingSchemaElements.push(p);
    }

    const bindingsPreview: Array<Record<string, string>> = [];
    if (missingSchemaElements.length === 0) {
      const indMap = new Map(snapshot.aboxIndividuals.map((i) => [i.uri, i]));
      const isGuestDelightCq = cq.module === 'Guest Experience & Delight';
      const primaryClass = cq.expectedClasses[0];
      const matchingIndividuals = snapshot.aboxIndividuals.filter((ind) => {
        const eff = getIndividualEffectiveTypes(ind, ancestorMap);
        if (primaryClass && !eff.has(primaryClass)) return false;
        if (!cq.expectedProperties.every((p) => ind.properties[p] !== undefined)) return false;

        // Apply semantic SPARQL FILTER predicates strictly for Guest Experience & Delight CQs
        if (isGuestDelightCq && cq.id === 'CQ-011') {
          return ind.properties['arbio:openBasicFailure'] === true;
        }
        if (isGuestDelightCq && cq.id === 'CQ-013') {
          const mins = ind.properties['arbio:resolutionMinutes'];
          return typeof mins === 'number' && mins < 60 && Boolean(ind.properties['arbio:followedByGesture']);
        }
        if (isGuestDelightCq && cq.id === 'CQ-014') {
          const scoreVal = ind.properties['arbio:delightScoreValue'];
          const stayUri = ind.properties['arbio:scoredForStay'];
          const stayInd = typeof stayUri === 'string' ? indMap.get(stayUri) : undefined;
          return (
            typeof scoreVal === 'number' &&
            scoreVal >= 8.0 &&
            stayInd?.properties['arbio:hasOpenIncident'] === false
          );
        }
        return true;
      });

      if (isGuestDelightCq && cq.id === 'CQ-012') {
        const groups = new Map<string, { property: string; stage: string; sum: number; count: number }>();
        for (const ind of matchingIndividuals) {
          const prop = String(ind.properties['arbio:atProperty'] ?? '');
          const stage = String(ind.properties['arbio:scoredForStage'] ?? '');
          const val = Number(ind.properties['arbio:delightScoreValue'] ?? 0);
          const key = `${prop}|${stage}`;
          const prev = groups.get(key) ?? { property: prop, stage, sum: 0, count: 0 };
          prev.sum += val;
          prev.count += 1;
          groups.set(key, prev);
        }
        for (const g of Array.from(groups.values()).slice(0, 5)) {
          bindingsPreview.push({
            property: g.property,
            stage: g.stage,
            avgDelightScore: (g.sum / Math.max(1, g.count)).toFixed(2),
            sampleCount: String(g.count),
          });
        }
      } else {
        for (const ind of matchingIndividuals.slice(0, 5)) {
          const row: Record<string, string> = { entity: ind.uri, label: ind.label };
          for (const p of cq.expectedProperties) {
            const val = ind.properties[p];
            row[p.replace('arbio:', '')] = Array.isArray(val) ? val.join(', ') : String(val ?? '');
          }
          bindingsPreview.push(row);
        }
      }
    }

    const passed =
      missingSchemaElements.length === 0 && bindingsPreview.length >= cq.minExpectedResults;

    return {
      cqId: cq.id,
      question: cq.question,
      passed,
      matchedCount: bindingsPreview.length,
      bindingsPreview,
      missingSchemaElements,
      sparql: cq.sparql,
    };
  });
}

export function evaluateGateG7(
  snapshot: Omit<OntologyVersionSnapshot, 'artifacts'>
): { gate: ValidationGateResult; cqResults: CompetencyQuestionExecutionResult[] } {
  const cqResults = evaluateCompetencyQuestions(snapshot);
  const issues: ValidationIssue[] = [];

  for (const res of cqResults) {
    if (!res.passed) {
      issues.push({
        id: `issue-G7-${res.cqId}`,
        gateId: 'G7',
        severity: 'error',
        ruleId: 'G7-SPARQL-CQ',
        targetUri: res.cqId,
        message:
          res.missingSchemaElements.length > 0
            ? `CQ "${res.cqId}" missing schema elements: ${res.missingSchemaElements.join(', ')}.`
            : `CQ "${res.cqId}" returned ${res.matchedCount} bindings (insufficient evidence coverage).`,
        principleId: 'OP-015',
        remediation: 'Add the required TBox classes/properties and ABox test instances to answer this CQ.',
      });
    }
  }

  const passedCount = cqResults.filter((r) => r.passed).length;
  return {
    cqResults,
    gate: {
      gateId: 'G7',
      name: 'Competency Question Execution',
      stageId: 'competency_question_evaluation',
      status: issues.length === 0 ? 'passed' : 'failed',
      mandatory: true,
      evaluatedAt: new Date().toISOString(),
      summary:
        issues.length === 0
          ? `${passedCount}/${cqResults.length} SPARQL Competency Questions returned verified bindings.`
          : `${cqResults.length - passedCount} Competency Question(s) failed execution.`,
      checksPassed: passedCount,
      checksTotal: Math.max(1, cqResults.length),
      issues,
    },
  };
}

export function computeSemanticDiff(
  base: OntologyVersionSnapshot,
  proposed: Omit<OntologyVersionSnapshot, 'artifacts'>,
  consumers: AgentOntologyConsumer[]
): SemanticDiffReport {
  const items: SemanticDiffItem[] = [];

  const baseClasses = new Map(base.tboxClasses.map((c) => [c.uri, c]));
  const nextClasses = new Map(proposed.tboxClasses.map((c) => [c.uri, c]));

  for (const [uri, next] of nextClasses) {
    const prev = baseClasses.get(uri);
    if (!prev) {
      items.push({
        entityType: 'Class',
        uri,
        label: next.label,
        changeType: 'added',
        breaking: false,
        detail: `Added owl:Class in module ${next.module} (subClassOf ${next.subClassOf.join(', ') || 'owl:Thing'}).`,
      });
    } else if (prev.lifecycleStatus !== 'deprecated' && next.lifecycleStatus === 'deprecated') {
      items.push({
        entityType: 'Class',
        uri,
        label: next.label,
        changeType: 'deprecated',
        breaking: false,
        detail: `Deprecated class (replaced by ${next.replacedByUri ?? 'none specified'}).`,
      });
    } else if (
      prev.comment !== next.comment ||
      prev.subClassOf.join(',') !== next.subClassOf.join(',')
    ) {
      const parentChanged = prev.subClassOf.join(',') !== next.subClassOf.join(',');
      items.push({
        entityType: 'Class',
        uri,
        label: next.label,
        changeType: 'modified',
        breaking: parentChanged,
        detail: parentChanged
          ? `Changed rdfs:subClassOf from [${prev.subClassOf.join(', ')}] to [${next.subClassOf.join(', ')}].`
          : `Updated rdfs:comment / definition documentation.`,
      });
    }
  }
  for (const [uri, prev] of baseClasses) {
    if (!nextClasses.has(uri)) {
      items.push({
        entityType: 'Class',
        uri,
        label: prev.label,
        changeType: 'removed',
        breaking: true,
        detail: `Removed active owl:Class "${prev.label}" (breaking change — prefer deprecation).`,
      });
    }
  }

  const baseObjProps = new Map(base.tboxObjectProperties.map((p) => [p.uri, p]));
  const nextObjProps = new Map(proposed.tboxObjectProperties.map((p) => [p.uri, p]));
  for (const [uri, next] of nextObjProps) {
    const prev = baseObjProps.get(uri);
    if (!prev) {
      items.push({
        entityType: 'ObjectProperty',
        uri,
        label: next.label,
        changeType: 'added',
        breaking: false,
        detail: `Added owl:ObjectProperty (${next.domain} -> ${next.range}).`,
      });
    } else if (prev.domain !== next.domain || prev.range !== next.range) {
      items.push({
        entityType: 'ObjectProperty',
        uri,
        label: next.label,
        changeType: 'modified',
        breaking: true,
        detail: `Changed domain/range from (${prev.domain} -> ${prev.range}) to (${next.domain} -> ${next.range}).`,
      });
    }
  }
  for (const [uri, prev] of baseObjProps) {
    if (!nextObjProps.has(uri)) {
      items.push({
        entityType: 'ObjectProperty',
        uri,
        label: prev.label,
        changeType: 'removed',
        breaking: true,
        detail: `Removed owl:ObjectProperty "${prev.uri}".`,
      });
    }
  }

  const baseDataProps = new Map(base.tboxDataProperties.map((p) => [p.uri, p]));
  const nextDataProps = new Map(proposed.tboxDataProperties.map((p) => [p.uri, p]));
  for (const [uri, next] of nextDataProps) {
    const prev = baseDataProps.get(uri);
    if (!prev) {
      items.push({
        entityType: 'DataProperty',
        uri,
        label: next.label,
        changeType: 'added',
        breaking: false,
        detail: `Added owl:DatatypeProperty (${next.domain} -> ${next.datatype}).`,
      });
    } else if (prev.domain !== next.domain || prev.datatype !== next.datatype) {
      items.push({
        entityType: 'DataProperty',
        uri,
        label: next.label,
        changeType: 'modified',
        breaking: true,
        detail: `Changed datatype/domain from (${prev.domain} -> ${prev.datatype}) to (${next.domain} -> ${next.datatype}).`,
      });
    }
  }
  for (const [uri, prev] of baseDataProps) {
    if (!nextDataProps.has(uri)) {
      items.push({
        entityType: 'DataProperty',
        uri,
        label: prev.label,
        changeType: 'removed',
        breaking: true,
        detail: `Removed owl:DatatypeProperty "${prev.uri}".`,
      });
    }
  }

  const baseShapes = new Set(base.shaclShapes.map((s) => s.uri));
  for (const shape of proposed.shaclShapes) {
    if (!baseShapes.has(shape.uri)) {
      items.push({
        entityType: 'ShaclShape',
        uri: shape.uri,
        label: shape.label,
        changeType: 'added',
        breaking: false,
        detail: `Added closed-world SHACL NodeShape targeting ${shape.targetClass}.`,
      });
    }
  }

  const baseRules = new Set(base.businessRules.map((r) => r.id));
  for (const rule of proposed.businessRules) {
    if (!baseRules.has(rule.id)) {
      items.push({
        entityType: 'BusinessRule',
        uri: `arbio:${rule.id}`,
        label: rule.label,
        changeType: 'added',
        breaking: false,
        detail: `Added operational rule on ${rule.appliesToClassUri}: ${rule.action}`,
      });
    }
  }

  const hasBreakingChanges = items.some((i) => i.breaking);
  const addedCount = items.filter((i) => i.changeType === 'added').length;
  const removedCount = items.filter((i) => i.changeType === 'removed').length;
  const deprecatedCount = items.filter((i) => i.changeType === 'deprecated').length;
  const modifiedCount = items.filter((i) => i.changeType === 'modified').length;

  const recommendedBump: 'MAJOR' | 'MINOR' | 'PATCH' = hasBreakingChanges
    ? 'MAJOR'
    : addedCount > 0 || deprecatedCount > 0
      ? 'MINOR'
      : 'PATCH';

  const changedUris = new Set(items.map((i) => i.uri));
  const changedModules = new Set<string>();
  for (const c of proposed.tboxClasses) {
    if (changedUris.has(c.uri)) changedModules.add(c.module);
  }
  for (const p of proposed.tboxObjectProperties) {
    if (changedUris.has(p.uri)) changedModules.add(p.module);
  }
  for (const dp of proposed.tboxDataProperties) {
    if (changedUris.has(dp.uri)) changedModules.add(dp.module);
  }
  for (const r of proposed.businessRules) {
    if (changedUris.has(`arbio:${r.id}`)) changedModules.add(r.module);
  }

  const dependencyImpacts: DependencyImpactItem[] = consumers.map((consumer) => {
    const impactedModules = consumer.consumedModules.filter((m) => changedModules.has(m));
    const directUris = [
      ...consumer.consumedClasses.filter((u) => changedUris.has(u)),
      ...consumer.consumedProperties.filter((u) => changedUris.has(u)),
    ];
    const hasBreakingForAgent = items.some(
      (i) => i.breaking && (directUris.includes(i.uri) || impactedModules.length > 0)
    );

    const severity: DependencyImpactItem['severity'] = hasBreakingForAgent
      ? 'breaking'
      : directUris.length > 0
        ? 'review_required'
        : impactedModules.length > 0
          ? 'additive'
          : 'none';

    const summary =
      severity === 'breaking'
        ? `Breaking schema change impacts ${impactedModules.join(', ')}; agent prompt & SPARQL templates require migration.`
        : severity === 'review_required'
          ? `Directly consumed URI(s) updated (${directUris.join(', ')}); verify retrieval contracts.`
          : severity === 'additive'
            ? `Gains new additive ontology knowledge in ${impactedModules.join(', ')} upon Stage 13 sync.`
            : 'No module overlap; unaffected by this ontology release.';

    return {
      consumerId: consumer.agentId,
      consumerName: consumer.agentName,
      impactedModules,
      impactedUris: directUris,
      severity,
      summary,
    };
  });

  return {
    fromVersion: base.version,
    toVersion: proposed.version,
    recommendedBump,
    hasBreakingChanges,
    addedCount,
    removedCount,
    deprecatedCount,
    modifiedCount,
    items,
    dependencyImpacts,
  };
}

export function evaluateGateG8(
  base: OntologyVersionSnapshot,
  proposed: Omit<OntologyVersionSnapshot, 'artifacts'>,
  diff: SemanticDiffReport
): ValidationGateResult {
  const issues: ValidationIssue[] = [];
  const baseCqIds = new Set(base.competencyQuestions.map((c) => c.id));
  const proposedCqResults = evaluateCompetencyQuestions(proposed);
  const regressedCqs = proposedCqResults.filter((r) => baseCqIds.has(r.cqId) && !r.passed);

  let checksTotal = 2;
  let checksPassed = 0;

  if (regressedCqs.length === 0) {
    checksPassed += 1;
  } else {
    for (const r of regressedCqs) {
      issues.push({
        id: `issue-G8-CQREG-${r.cqId}`,
        gateId: 'G8',
        severity: 'error',
        ruleId: 'G8-CQ-REGRESSION',
        targetUri: r.cqId,
        message: `Historical Competency Question "${r.cqId}" from v${base.version} regressed in v${proposed.version}.`,
        principleId: 'OP-015',
        remediation: 'Preserve backward compatibility for existing competency questions or migrate with MAJOR release.',
      });
    }
  }

  const baseMajor = Number(base.version.split('.')[0] ?? 1);
  const nextMajor = Number(proposed.version.split('.')[0] ?? 1);
  if (diff.hasBreakingChanges && nextMajor <= baseMajor) {
    issues.push({
      id: 'issue-G8-SEMVER-BREAKING',
      gateId: 'G8',
      severity: 'error',
      ruleId: 'G8-BREAKING-REQUIRES-MAJOR',
      targetUri: `version:${proposed.version}`,
      message: `Breaking changes detected (${diff.removedCount} removed), requiring a MAJOR version bump above v${base.version}.`,
      principleId: 'OP-017',
      remediation: 'Bump MAJOR version or deprecate concepts instead of hard-deleting them.',
    });
  } else {
    checksPassed += 1;
  }

  return {
    gateId: 'G8',
    name: 'Regression & Breaking-Change Evaluation',
    stageId: 'competency_question_evaluation',
    status: issues.length === 0 ? 'passed' : 'failed',
    mandatory: true,
    evaluatedAt: new Date().toISOString(),
    summary:
      issues.length === 0
        ? `Zero regressions against v${base.version} (${baseCqIds.size}/${baseCqIds.size} historical CQs pass; semver ${diff.recommendedBump}).`
        : `${issues.length} regression or semver violation(s) detected against v${base.version}.`,
    checksPassed,
    checksTotal,
    issues,
  };
}

export function evaluateGateG9(approval?: ApprovalRecord): ValidationGateResult {
  if (!approval) {
    return {
      gateId: 'G9',
      name: 'Human Steward & Authority Approval',
      stageId: 'human_approval',
      status: 'pending',
      mandatory: true,
      evaluatedAt: new Date().toISOString(),
      summary:
        'Awaiting explicit human Steward & Governance Authority sign-off ("language models generate candidates; humans make commitments").',
      checksPassed: 0,
      checksTotal: 1,
      issues: [
        {
          id: 'issue-G9-PENDING',
          gateId: 'G9',
          severity: 'warning',
          ruleId: 'G9-HUMAN-SIGN-OFF',
          targetUri: 'governance:approval',
          message: 'Publication is locked until human Steward and Authority explicitly approve this ontology change.',
          principleId: 'OP-016',
          remediation: 'Review diff & validation report in Change Management and click Approve & Publish.',
        },
      ],
    };
  }

  if (approval.decision !== 'approved') {
    return {
      gateId: 'G9',
      name: 'Human Steward & Authority Approval',
      stageId: 'human_approval',
      status: 'failed',
      mandatory: true,
      evaluatedAt: approval.timestamp,
      summary: `Change request rejected by ${approval.authorityName}: ${approval.rationale}`,
      checksPassed: 0,
      checksTotal: 1,
      issues: [
        {
          id: 'issue-G9-REJECTED',
          gateId: 'G9',
          severity: 'error',
          ruleId: 'G9-REJECTED',
          targetUri: 'governance:approval',
          message: `Rejected by ${approval.authorityName}: ${approval.rationale}`,
          principleId: 'OP-016',
          remediation: 'Revise extraction or alignment proposals and submit a new pipeline run.',
        },
      ],
    };
  }

  return {
    gateId: 'G9',
    name: 'Human Steward & Authority Approval',
    stageId: 'human_approval',
    status: 'passed',
    mandatory: true,
    evaluatedAt: approval.timestamp,
    summary: `Approved by Steward ${approval.stewardName} & Authority ${approval.authorityName}.`,
    checksPassed: 1,
    checksTotal: 1,
    issues: [],
  };
}
