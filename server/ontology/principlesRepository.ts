import type { OntologyPrinciple } from '../../shared/ontologyTypes.js';

const BOOK_SOURCE =
  'Jessica Talisman, Ontology Pipeline®: A Framework for Knowledge Engineering (Technics Publications, 2026)';

export const ONTOLOGY_PRINCIPLES_REPOSITORY: OntologyPrinciple[] = [
  {
    principle_id: 'OP-001',
    title: 'Source Provenance Before Reconciliation',
    description:
      'Every extracted concept, label, and definition must carry explicit source provenance (document ID, authority, ingestion timestamp, SHA-256 content hash, and excerpt) before normalization or merging.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 1: Controlled Vocabularies',
    page: 'p. 28',
    principle_category: 'academic_principle',
    applicable_pipeline_stage: ['source_ingestion', 'knowledge_extraction'],
    implementation_rule:
      'Reject or halt any ingestion payload missing authority, title, or raw content hash; bind sourceDocumentId and excerpt to every ExtractedCandidate.',
    automated_validation_rule:
      'Gate G1 checks source.provenanceComplete === true, non-empty authority, and valid sha256 digest.',
    acceptance_criteria:
      '100% of published concepts trace back to an immutable ingested KnowledgeSourceDocument.',
    associated_test_cases: ['EVAL-ONT-009', 'TEST-G1-PROVENANCE'],
    linked_gate: 'G1',
  },
  {
    principle_id: 'OP-002',
    title: 'Confidence Is a Review Signal, Not Proof of Truth',
    description:
      'Probabilistic extraction scores guide steward prioritization and triage; they never bypass schema validation, alignment checks, or human ontological commitment.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Governance & Neurosymbolic AI)',
    page: 'p. 247',
    principle_category: 'arbio_design_decision',
    applicable_pipeline_stage: ['knowledge_extraction', 'human_approval'],
    implementation_rule:
      'Annotate every ExtractedCandidate with confidence in [0,1] plus explicit notice that confidence indicates review priority only; require Gate G9 approval regardless of confidence score.',
    automated_validation_rule:
      'Gate G2 validates schema completeness and confidence bounds; Gate G9 blocks publication until steward & authority sign-off.',
    acceptance_criteria:
      'Even 0.99-confidence candidates cannot auto-publish to the canonical ontology without explicit human approval.',
    associated_test_cases: ['EVAL-ONT-001', 'TEST-G9-HUMAN-GATE'],
    linked_gate: 'G2',
  },
  {
    principle_id: 'OP-003',
    title: 'One Preferred Label, Explicit Synonyms, Stable URI',
    description:
      'Each SKOS concept has at most one preferred label (skos:prefLabel) per language, disambiguated synonyms in skos:altLabel, misspellings/legacy codes in skos:hiddenLabel, and an immutable URI decoupled from surface strings.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 1: Controlled Vocabularies & Chapter 3: Taxonomy',
    page: 'pp. 20, 37, 136–139',
    principle_category: 'formal_standard',
    applicable_pipeline_stage: ['semantic_normalization', 'ontology_modeling'],
    implementation_rule:
      'Normalize labels to singular sentence/title form, expand acronyms into prefLabel with acronym in altLabel, and enforce pairwise disjointness across prefLabel, altLabel, and hiddenLabel.',
    automated_validation_rule:
      'Gate G4 qSKOS check verifies unique prefLabel across ConceptScheme and zero overlap between prefLabel, altLabel, and hiddenLabel.',
    acceptance_criteria:
      'Zero duplicate preferred labels and zero label collisions across SKOS lexical properties.',
    associated_test_cases: ['EVAL-ONT-002', 'TEST-G4-SKOS-DISJOINT'],
    linked_gate: 'G4',
  },
  {
    principle_id: 'OP-004',
    title: 'Never Force-Reconcile Homonyms or Ambiguous Concepts',
    description:
      'Identical surface terms with distinct domain meanings (e.g., physical apartment Key vs digital Keybox Access Code; financial Charge vs smart-lock battery Charge) must retain distinct URIs and explicit scope notes rather than being auto-merged.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 1: Controlled Vocabularies',
    page: 'pp. 29, 40–41',
    principle_category: 'academic_principle',
    applicable_pipeline_stage: ['entity_resolution', 'ontology_alignment'],
    implementation_rule:
      'Detect homonym collisions during Stage 4 & Stage 5, mark candidate.ambiguous = true, set recommendedAction = DEFER_AMBIGUOUS, and block automated merge until steward disambiguates.',
    automated_validation_rule:
      'Gate G3 fails if any unresolved ambiguous candidate is marked for silent auto-merge.',
    acceptance_criteria:
      '100% of homonym terms trigger human disambiguation with explicit scopeNote before formalization.',
    associated_test_cases: ['EVAL-ONT-003', 'TEST-G3-HOMONYM-GUARD'],
    linked_gate: 'G3',
  },
  {
    principle_id: 'OP-005',
    title: 'Genus-Differentia Non-Circular Definitions',
    description:
      'Every concept definition must specify its parent genus and distinguishing differentia without defining a term using itself or circular synonym loops.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 1: Controlled Vocabularies & Chapter 3: Taxonomy',
    page: 'pp. 30, 33–34, 107',
    principle_category: 'academic_principle',
    applicable_pipeline_stage: ['semantic_normalization', 'ontology_modeling'],
    implementation_rule:
      'Reject empty definitions, definitions shorter than 18 characters, or definitions that trivially repeat the concept label without explanatory differentia.',
    automated_validation_rule:
      'Gate G4 verifies every concept and class has a non-empty, non-circular rdfs:comment / skos:definition.',
    acceptance_criteria:
      'All active classes and SKOS concepts pass non-circularity and minimum definition quality checks.',
    associated_test_cases: ['EVAL-ONT-004', 'TEST-G4-DEFINITIONS'],
    linked_gate: 'G4',
  },
  {
    principle_id: 'OP-006',
    title: 'Three-Pass Term Reconciliation & Alignment Before Creation',
    description:
      'Before creating a new class or concept: (1) check exact canonical matches, (2) cluster/check close synonyms and definitions, and (3) propose REUSE, EXTEND, or CREATE with explicit rationale.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 3: Taxonomy (Term Reconciliation)',
    page: 'p. 98',
    principle_category: 'academic_principle',
    applicable_pipeline_stage: ['entity_resolution', 'ontology_alignment'],
    implementation_rule:
      'Run canonical lookup across URI, prefLabel, altLabel, and token similarity; detect conflicting definitions before emitting REUSE, EXTEND, or CREATE proposals.',
    automated_validation_rule:
      'Stage 5 contract requires an AlignmentProposal with rationale for every ExtractedCandidate.',
    acceptance_criteria:
      'Duplicate terms map to REUSE with zero redundant classes introduced into the TBox.',
    associated_test_cases: ['EVAL-ONT-002', 'EVAL-ONT-004', 'TEST-STAGE5-ALIGNMENT'],
    linked_gate: 'G3',
  },
  {
    principle_id: 'OP-007',
    title: 'The Is-a Test & Acyclic Class Hierarchy',
    description:
      'Taxonomic rdfs:subClassOf and skos:broader edges must represent strict subsumption (is-a), never meronymy (part-of), and must form a strict directed acyclic graph.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 3: Taxonomy',
    page: 'pp. 105, 124, 138',
    principle_category: 'academic_principle',
    applicable_pipeline_stage: ['ontology_modeling', 'logical_consistency_checking'],
    implementation_rule:
      'Model structural composition (e.g., Apartment part-of Property, Asset locatedIn Apartment) as owl:ObjectProperty relations rather than rdfs:subClassOf; run cycle detection across all subclass graphs.',
    automated_validation_rule:
      'Gate G4 detects cycles in rdfs:subClassOf/skos:broader and flags known meronymy misclassifications.',
    acceptance_criteria:
      'Zero subclass cycles and zero part-of relations encoded as rdfs:subClassOf.',
    associated_test_cases: ['EVAL-ONT-005', 'TEST-G4-ISA-CYCLES'],
    linked_gate: 'G4',
  },
  {
    principle_id: 'OP-008',
    title: 'Thesaurus Associative Relations Never Link Siblings',
    description:
      'SKOS associative relations (skos:related) must be symmetric and connect concepts across branches; never link direct siblings sharing the same broader parent.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 4: Thesaurus',
    page: 'pp. 144, 163, 167–168',
    principle_category: 'formal_standard',
    applicable_pipeline_stage: ['ontology_modeling'],
    implementation_rule:
      'Validate skos:related links for symmetry and cross-branch non-sibling discipline per qSKOS quality rules.',
    automated_validation_rule:
      'Gate G4 checks that no two concepts with identical broaderUri are connected by skos:related.',
    acceptance_criteria:
      '0 sibling skos:related violations in the CBox concept scheme.',
    associated_test_cases: ['TEST-G4-SKOS-RELATED'],
    linked_gate: 'G4',
  },
  {
    principle_id: 'OP-009',
    title: 'Heuristic 1 — Reuse W3C Standards Before Inventing',
    description:
      'Align core provenance, agent, catalog, metadata, and hospitality concepts to established vocabularies (PROV-O, FOAF, SKOS, Dublin Core dcterms, DCAT, Schema.org) before minting Arbio-specific classes.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Six Design Heuristics)',
    page: 'pp. 196, 205–210',
    principle_category: 'formal_standard',
    applicable_pipeline_stage: ['ontology_alignment', 'ontology_modeling', 'rdf_owl_formalization'],
    implementation_rule:
      'Bind Arbio classes to equivalentStandards (e.g., prov:Activity, foaf:Person, schema:Apartment, dcterms:Policy) and declare standard prefixes in generated Turtle artifacts.',
    automated_validation_rule:
      'Formalizer emits standard W3C namespace prefixes and owl:equivalentClass / skos:exactMatch links.',
    acceptance_criteria:
      'Core Arbio modules explicitly document W3C alignment in both JSON model and OWL Turtle output.',
    associated_test_cases: ['TEST-STAGE7-TURTLE'],
    linked_gate: 'G5',
  },
  {
    principle_id: 'OP-010',
    title: 'Heuristic 2 — Separate Roles from Agents',
    description:
      'Model durable actor types (HumanAgent, AIAgent, AutomatedPipeline) separately from contextual operational roles (Guest, Owner, FieldTechnician, OntologySteward) so one person can hold multiple roles without disjointness contradictions.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Six Design Heuristics)',
    page: 'pp. 197, 222–223',
    principle_category: 'academic_principle',
    applicable_pipeline_stage: ['ontology_modeling', 'logical_consistency_checking'],
    implementation_rule:
      'Define arbio:Agent (subclasses HumanAgent, AIAgent, AutomatedPipeline) disjoint from arbio:Role; connect via arbio:holdsRole.',
    automated_validation_rule:
      'Gate G5 verifies Agent and Role classes remain owl:disjointWith and no individual is typed as both.',
    acceptance_criteria:
      'Role-Agent separation is present in canonical v1.0.0 and enforced across all updates.',
    associated_test_cases: ['EVAL-ONT-007', 'TEST-G5-DISJOINT'],
    linked_gate: 'G5',
  },
  {
    principle_id: 'OP-011',
    title: 'Heuristic 3 — Three-Box Separation (CBox, TBox, ABox)',
    description:
      'Separate conceptual classification in SKOS (CBox), formal OWL 2 classes/properties/axioms (TBox), and instance data (ABox), using distinct schema (arbio:) and instance (arbio-data:) namespaces.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Three-Box Architecture)',
    page: 'pp. 197–198, 201, 211–216, 227–228',
    principle_category: 'formal_standard',
    applicable_pipeline_stage: ['ontology_modeling', 'rdf_owl_formalization'],
    implementation_rule:
      'Store CBox concepts, TBox classes/properties, and ABox individuals in separate typed structures; mint TBox URIs under arbio: and ABox URIs under arbio-data:.',
    automated_validation_rule:
      'Gate G5 verifies namespace separation (arbio: for schema, arbio-data: for individuals).',
    acceptance_criteria:
      'Generated OWL Turtle strictly separates CBox, TBox, and ABox sections with clean URI prefixes.',
    associated_test_cases: ['TEST-STAGE7-THREE-BOX'],
    linked_gate: 'G5',
  },
  {
    principle_id: 'OP-012',
    title: 'Heuristic 4 — Domain and Range Are Inferential, Not Restrictive',
    description:
      'In OWL/RDFS open-world semantics, rdfs:domain and rdfs:range infer class membership rather than rejecting bad data. Misaligned assertions silently infer contradictory types unless tested against disjointness axioms and SHACL shapes.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Six Design Heuristics)',
    page: 'pp. 198–199, 226, 233',
    principle_category: 'formal_standard',
    applicable_pipeline_stage: ['logical_consistency_checking', 'shacl_validation'],
    implementation_rule:
      'Simulate RDFS/OWL-RL domain/range inference over ABox individuals and flag any inferred class that is owl:disjointWith the individual’s asserted class, plus verify declared domain/range classes exist in TBox.',
    automated_validation_rule:
      'Gate G5 runs domain/range existence + inferential disjointness contradiction detection.',
    acceptance_criteria:
      'Invalid domain/range assignments or cross-disjoint property assertions fail Gate G5 deterministically.',
    associated_test_cases: ['EVAL-ONT-006', 'EVAL-ONT-007', 'TEST-G5-DOMAIN-INFERENCE'],
    linked_gate: 'G5',
  },
  {
    principle_id: 'OP-013',
    title: 'Heuristic 5 & 6 — Open-World Axioms & Document Before Axioms',
    description:
      'Model OWL 2 object/data properties with explicit inverse, functional, and disjointness axioms for open-world reasoning, and require human-readable rdfs:label and rdfs:comment on every class and property.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Six Design Heuristics)',
    page: 'pp. 199–200',
    principle_category: 'formal_standard',
    applicable_pipeline_stage: ['ontology_modeling', 'rdf_owl_formalization', 'logical_consistency_checking'],
    implementation_rule:
      'Every TBox class and property must carry non-empty label & comment; functional properties cannot hold multiple distinct values on a single ABox individual.',
    automated_validation_rule:
      'Gate G5 checks functional property uniqueness and documentation completeness.',
    acceptance_criteria:
      '100% of TBox elements have documentation and pass functional axiom validation.',
    associated_test_cases: ['TEST-G5-FUNCTIONAL'],
    linked_gate: 'G5',
  },
  {
    principle_id: 'OP-014',
    title: 'SHACL Closed-World Structural Validation & Zero Validation Drift',
    description:
      'Pair open-world OWL reasoning with closed-world SHACL shapes (sh:NodeShape, sh:minCount, sh:datatype, sh:class) and update SHACL shapes alongside TBox changes to prevent validation drift.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 6: Knowledge Graph',
    page: 'pp. 267–268, 282, 316',
    principle_category: 'formal_standard',
    applicable_pipeline_stage: ['rdf_owl_formalization', 'shacl_validation'],
    implementation_rule:
      'Auto-generate SHACL shapes for every new class/property introduced by a pipeline run and validate all ABox individuals against their targetClass shapes.',
    automated_validation_rule:
      'Gate G6 executes closed-world SHACL cardinality, datatype, and class checks and fails on any violation.',
    acceptance_criteria:
      '100% SHACL conformance on approved ontology snapshots with coupled shape evolution.',
    associated_test_cases: ['EVAL-ONT-006', 'TEST-G6-SHACL'],
    linked_gate: 'G6',
  },
  {
    principle_id: 'OP-015',
    title: 'Competency Questions as Scope Contract & Acceptance Criteria',
    description:
      'Following Grüninger & Fox (1995), formal SPARQL Competency Questions define ontology scope, validate whether TBox + ABox answer business questions, and serve as regression tests across versions.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Competency Questions)',
    page: 'pp. 194–196, 203, 232–233, 242',
    principle_category: 'academic_principle',
    applicable_pipeline_stage: ['competency_question_evaluation', 'versioned_publication'],
    implementation_rule:
      'Bind every module and new class to at least one executable SPARQL Competency Question; run both new and historical CQs during validation.',
    automated_validation_rule:
      'Gate G7 executes all SPARQL CQs against TBox+ABox; Gate G8 verifies zero regressions against prior approved CQs.',
    acceptance_criteria:
      'All competency questions execute with non-empty verified bindings and zero prior-version regressions.',
    associated_test_cases: ['EVAL-ONT-005', 'TEST-G7-CQ', 'TEST-G8-REGRESSION'],
    linked_gate: 'G7',
  },
  {
    principle_id: 'OP-016',
    title: 'Stewardship vs Authority Separation & Human Ontological Commitment',
    description:
      'Language models generate candidates; humans make ontological commitments. Separate technical Stewardship (modeling review) from Governance Authority (publication sign-off).',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 5: Ontology (Governance)',
    page: 'pp. 238, 247',
    principle_category: 'arbio_design_decision',
    applicable_pipeline_stage: ['human_approval', 'versioned_publication'],
    implementation_rule:
      'Pause pipeline at Stage 11 (awaiting_human_approval); require Steward & Authority names plus explicit approval rationale before Stage 12 executes.',
    automated_validation_rule:
      'Gate G9 blocks publication whenever stewardName, authorityName, or explicit approved decision is absent.',
    acceptance_criteria:
      'No ontology version can transition to published without a recorded Gate G9 ApprovalRecord.',
    associated_test_cases: ['TEST-G9-HUMAN-GATE'],
    linked_gate: 'G9',
  },
  {
    principle_id: 'OP-017',
    title: 'Immutable Semantic Versioning & Deprecation Over Deletion',
    description:
      'Publish immutable MAJOR.MINOR.PATCH snapshots (owl:versionInfo). Never overwrite an approved version; deprecate retired concepts with replacement links instead of hard-deleting them.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 1 & Chapter 5: Ontology Governance',
    page: 'pp. 51, 137, 239',
    principle_category: 'arbio_design_decision',
    applicable_pipeline_stage: ['versioned_publication'],
    implementation_rule:
      'Freeze published snapshots as immutable records, compute semantic diff & breaking-change bump (MAJOR for breaking, MINOR for additive, PATCH for docs), and support non-destructive rollback.',
    automated_validation_rule:
      'Gate G8 detects breaking changes (removed classes/properties or incompatible domain/range) and enforces MAJOR bump.',
    acceptance_criteria:
      'Historical versions remain byte-identical after subsequent publications or rollbacks.',
    associated_test_cases: ['EVAL-ONT-008', 'TEST-IMMUTABLE-VERSIONING'],
    linked_gate: 'G8',
  },
  {
    principle_id: 'OP-018',
    title: 'Canonical Ontology Independence & Runtime Sync Contracts (Cognee / Qontext)',
    description:
      'The canonical OWL/SHACL ontology is the semantic source of truth; runtime memory and agent context engines (Cognee, Qontext) synchronize via explicit versioned adapters without coupling schema semantics to a single agent runtime.',
    source_document: BOOK_SOURCE,
    chapter: 'Chapter 2 (MAP Crosswalks) & Chapter 6 (Knowledge Graph Architecture)',
    page: 'pp. 73–78, 264, 316–317',
    principle_category: 'arbio_design_decision',
    applicable_pipeline_stage: ['runtime_synchronization', 'outcome_feedback'],
    implementation_rule:
      'Publish versioned sync payloads with SHA-256 contract hashes to CogneeSyncAdapter and QontextSyncAdapter at Stage 13; capture missing-concept and resolution feedback traces at Stage 14.',
    automated_validation_rule:
      'Stage 13 verifies contract hash generation for both Cognee and Qontext adapters; Stage 14 records structured OutcomeFeedbackSignals.',
    acceptance_criteria:
      'Operational agents query the newly published ontology version immediately after Stage 13 sync and log traceable resolution evidence.',
    associated_test_cases: ['TEST-STAGE13-SYNC', 'TEST-E2E-AGENT-PROOF'],
  },
];
