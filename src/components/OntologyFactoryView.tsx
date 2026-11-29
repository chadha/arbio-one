import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
 AlertTriangle,
 BookOpen,
 CheckCircle2,
 ChevronDown,
 ChevronRight,
 ClipboardCopy,
 Clock,
 Database,
 FileText,
 GitBranch,
 GitCompare,
 Layers,
 Play,
 RotateCcw,
 Search,
 ShieldCheck,
 Upload,
 XCircle,
} from 'lucide-react';
import type {
 AlignmentDecision,
 CandidateKind,
 OntologyFactoryStatePayload,
 PipelineRun,
 PrincipleCategory,
 RuntimeAgentQueryResult,
 SourceDocumentKind,
 ValidationGateStatus,
} from '../../shared/ontologyTypes';
import { OntologyGraphCanvas } from './OntologyGraphCanvas';

type FactoryTab =
 | 'sources'
 | 'extraction'
 | 'validation'
 | 'explorer'
 | 'changes'
 | 'principles'
 | 'runtime';

interface NavTabSpec {
 id: FactoryTab;
 label: string;
 group: 'core' | 'governance';
 description: string;
}

const FACTORY_TABS: NavTabSpec[] = [
 {
 id: 'sources',
 label: 'Knowledge Sources',
 group: 'core',
 description: 'Document ingestion, SHA-256 provenance & 14-stage trace',
 },
 {
 id: 'extraction',
 label: 'Extraction Workspace',
 group: 'core',
 description: 'Candidate review, alignment & homonym disambiguation',
 },
 {
 id: 'validation',
 label: 'Validation Center',
 group: 'core',
 description: 'G1–G9 gates, SHACL shapes, SPARQL CQs & Golden Eval',
 },
 {
 id: 'explorer',
 label: 'Ontology Explorer',
 group: 'governance',
 description: 'Interactive graph, class inspector & RDF/OWL artifacts',
 },
 {
 id: 'changes',
 label: 'Change Management',
 group: 'governance',
 description: 'Semantic diff, Gate G9 sign-off & immutable rollback',
 },
 {
 id: 'principles',
 label: 'Engineering Principles',
 group: 'governance',
 description: 'Book principles repository & automated validation rules',
 },
 {
 id: 'runtime',
 label: 'Runtime Intelligence',
 group: 'governance',
 description: 'Cognee & Qontext sync contracts and live agent proof',
 },
];

const AGENT_QUERY_PRESETS = [
 {
 label: 'Lockout / Smart Keybox Failover',
 agentId: 'agent-guest-access',
 question:
 'Verified guest is locked out of Apartment A-204 at Entrance A. Check if Apartment hasBackupKeybox Smart Keybox at Entrance B and whether we can issue a Temporary Access Pin.',
 },
 {
 label: 'Winter Heating Outage & Voucher',
 agentId: 'agent-heating-dispatch',
 question:
 'Apartment A-204 has a Thermal Outage Event below 18C for 6 hours. Check maxColdHoursThreshold and Guest Compensation Voucher eligibility.',
 },
 {
 label: 'Security Deposit Damage Claim',
 agentId: 'agent-deposit-claims',
 question:
 'Operations wants to capture funds from a Security Deposit Hold after checkout. Verify Damage Evidence Bundle and disputeWindowHours policy rules.',
 },
];

const CANDIDATE_KIND_FILTERS: Array<{ value: 'ALL' | CandidateKind; label: string }> = [
 { value: 'ALL', label: 'All' },
 { value: 'Class', label: 'Classes' },
 { value: 'ObjectProperty', label: 'Object Props' },
 { value: 'DataProperty', label: 'Data Props' },
 { value: 'BusinessRule', label: 'Rules' },
 { value: 'Constraint', label: 'Constraints' },
];

function GateStatusLabel({ status }: { status: ValidationGateStatus }) {
 if (status === 'passed') {
 return (
 <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-sage whitespace-nowrap">
 <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
 <span>Passed</span>
 </span>
 );
 }
 if (status === 'failed') {
 return (
 <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-terracotta whitespace-nowrap">
 <XCircle className="w-3.5 h-3.5 shrink-0" />
 <span>Failed</span>
 </span>
 );
 }
 if (status === 'warning') {
 return (
 <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ochre whitespace-nowrap">
 <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
 <span>Warning</span>
 </span>
 );
 }
 return (
 <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ochre whitespace-nowrap">
 <Clock className="w-3.5 h-3.5 shrink-0" />
 <span>Pending</span>
 </span>
 );
}

export function OntologyFactoryView() {
 const [state, setState] = useState<OntologyFactoryStatePayload | null>(null);
 const [activeTab, setActiveTab] = useState<FactoryTab>('sources');
 const [isLoading, setIsLoading] = useState<boolean>(true);
 const [isBusy, setIsBusy] = useState<boolean>(false);
 const [error, setError] = useState<string | null>(null);
 const [notice, setNotice] = useState<string | null>(null);

 // Selected run & version
 const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
 const [explorerVersion, setExplorerVersion] = useState<string>('');
 const [selectedClassUri, setSelectedClassUri] = useState<string | null>('arbio:Apartment');
 const [explorerSearch, setExplorerSearch] = useState<string>('');
 const [explorerModuleFilter, setExplorerModuleFilter] = useState<string>('ALL');
 const [artifactTab, setArtifactTab] = useState<'owl' | 'shacl' | 'sparql' | 'docs'>('owl');
 const [copiedArtifact, setCopiedArtifact] = useState<boolean>(false);

 // Knowledge Sources state
 const [docTitle, setDocTitle] = useState<string>('');
 const [docAuthority, setDocAuthority] = useState<string>('Arbio Operations Standards Board');
 const [docKind, setDocKind] = useState<SourceDocumentKind>('sop');
 const [docModuleHint, setDocModuleHint] = useState<string>('Asset');
 const [docContent, setDocContent] = useState<string>('');
 const [sourceSearch, setSourceSearch] = useState<string>('');
 const [sourceKindFilter, setSourceKindFilter] = useState<'ALL' | SourceDocumentKind>('ALL');
 const [expandedStageId, setExpandedStageId] = useState<string | null>(null);

 // Extraction Workspace state
 const [candidateKindFilter, setCandidateKindFilter] = useState<'ALL' | CandidateKind>('ALL');
 const [candidateSearch, setCandidateSearch] = useState<string>('');
 const [ambiguousOnly, setAmbiguousOnly] = useState<boolean>(false);
 const [disambiguateDrafts, setDisambiguateDrafts] = useState<
 Record<string, { label: string; note: string }>
 >({});

 // Validation Center state
 const [gateFilter, setGateFilter] = useState<'ALL' | 'passed' | 'attention' | 'failed'>('ALL');
 const [cqSearch, setCqSearch] = useState<string>('');
 const [expandedCqId, setExpandedCqId] = useState<string | null>(null);

 // Approval form (Gate G9)
 const [stewardName, setStewardName] = useState<string>('Hannah Becker');
 const [authorityName, setAuthorityName] = useState<string>('Dr. Lukas Meyer');
 const [approvalRationale, setApprovalRationale] = useState<string>(
 'Verified Gates G1–G8, semantic diff, SHACL shapes, and SPARQL competency questions. Approved for canonical publication and Cognee/Qontext synchronization.'
 );

 // Principles filters
 const [principleCategoryFilter, setPrincipleCategoryFilter] = useState<'ALL' | PrincipleCategory>('ALL');
 const [principleSearch, setPrincipleSearch] = useState<string>('');

 // Runtime agent query runner
 const [queryAgentId, setQueryAgentId] = useState<string>('agent-guest-access');
 const [agentQuestion, setAgentQuestion] = useState<string>(AGENT_QUERY_PRESETS[0].question);
 const [latestQueryResult, setLatestQueryResult] = useState<RuntimeAgentQueryResult | null>(null);

 const loadState = useCallback(async () => {
 setIsLoading(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/ontology/state');
 if (!res.ok) throw new Error(`Failed to load Ontology Factory (${res.status})`);
 const data = (await res.json()) as OntologyFactoryStatePayload;
 setState(data);
 setExplorerVersion((prev) =>
 data.versions.some((v) => v.version === prev) ? prev : data.activeVersion
 );
 if (data.runs.length > 0) {
 setSelectedRunId((prev) => prev ?? data.runs[0].runId);
 }
 if (data.presetDocuments.length > 0 && !docTitle && !docContent) {
 const first = data.presetDocuments[0];
 setDocTitle(first.title);
 setDocAuthority(first.authority);
 setDocKind(first.documentKind);
 setDocModuleHint(first.domainModuleHint);
 setDocContent(first.content);
 }
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to reach Ontology Factory API.');
 } finally {
 setIsLoading(false);
 }
 }, [docContent, docTitle]);

 useEffect(() => {
 void loadState();
 }, [loadState]);

 const activeRun: PipelineRun | null = useMemo(() => {
 if (!state || state.runs.length === 0) return null;
 return state.runs.find((r) => r.runId === selectedRunId) ?? state.runs[0];
 }, [state, selectedRunId]);

 const inspectedSnapshot = useMemo(() => {
 if (!state) return null;
 return (
 state.versions.find((v) => v.version === explorerVersion) ??
 state.versions.find((v) => v.version === state.activeVersion) ??
 state.versions[0]
 );
 }, [state, explorerVersion]);

 const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
 const file = e.target.files?.[0];
 if (!file) return;
 const reader = new FileReader();
 reader.onload = () => {
 const text = typeof reader.result === 'string' ? reader.result : '';
 setDocTitle(file.name.replace(/\.[^.]+$/, ''));
 setDocContent(text);
 setNotice(`Loaded "${file.name}" (${text.length} chars) into ingestion form.`);
 };
 reader.readAsText(file);
 };

 const handleIngestDocument = async () => {
 if (!docTitle.trim() || !docContent.trim()) {
 setError('Provide a document title and business document content before running the pipeline.');
 return;
 }
 setIsBusy(true);
 setError(null);
 setNotice(null);
 try {
 const res = await fetch('/api/v1/ontology/sources', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 title: docTitle.trim(),
 documentKind: docKind,
 authority: docAuthority.trim(),
 domainModuleHint: docModuleHint.trim(),
 uploadedBy: stewardName.trim() || 'Ontology Steward',
 rawContent: docContent,
 }),
 });
 const json = (await res.json()) as {
 run?: PipelineRun;
 state?: OntologyFactoryStatePayload;
 message?: string;
 };
 if (!res.ok || !json.run || !json.state) {
 throw new Error(json.message || 'Pipeline ingestion failed.');
 }
 setState(json.state);
 setSelectedRunId(json.run.runId);
 setNotice(
 json.run.status === 'awaiting_human_approval'
 ? `Stages 1–10 passed Gates G1–G8. Run ${json.run.runId} paused at Gate G9 awaiting Human Approval.`
 : `Pipeline halted at Stage ${json.run.currentStageNumber} due to validation gate failure.`
 );
 setActiveTab('extraction');
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Source ingestion failed.');
 } finally {
 setIsBusy(false);
 }
 };

 const handleUpdateAlignment = async (
 candidateId: string,
 selectedAction: AlignmentDecision,
 override?: { label?: string; note?: string }
 ) => {
 if (!activeRun) return;
 setIsBusy(true);
 setError(null);
 try {
 const res = await fetch(`/api/v1/ontology/runs/${activeRun.runId}/alignment`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 candidateId,
 selectedAction,
 disambiguatedLabel: override?.label,
 humanDisambiguationNote: override?.note,
 }),
 });
 const json = (await res.json()) as {
 run?: PipelineRun;
 state?: OntologyFactoryStatePayload;
 message?: string;
 };
 if (!res.ok || !json.state || !json.run) {
 throw new Error(json.message || 'Alignment update failed.');
 }
 setState(json.state);
 setSelectedRunId(json.run.runId);
 setNotice('Updated alignment for candidate and re-validated Stages 5–10.');
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Unable to update alignment.');
 } finally {
 setIsBusy(false);
 }
 };

 const handleApproveAndPublish = async () => {
 if (!activeRun) return;
 setIsBusy(true);
 setError(null);
 setNotice(null);
 try {
 const res = await fetch(`/api/v1/ontology/runs/${activeRun.runId}/approve`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 stewardName,
 authorityName,
 rationale: approvalRationale,
 }),
 });
 const json = (await res.json()) as {
 run?: PipelineRun;
 publishedVersion?: string;
 state?: OntologyFactoryStatePayload;
 message?: string;
 };
 if (!res.ok || !json.state || !json.publishedVersion) {
 throw new Error(json.message || 'Publication failed.');
 }
 setState(json.state);
 setExplorerVersion(json.publishedVersion);
 setNotice(
 `Published immutable canonical ontology v${json.publishedVersion} and synchronized Cognee & Qontext contracts.`
 );
 setActiveTab('runtime');
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Approval & publication failed.');
 } finally {
 setIsBusy(false);
 }
 };

 const handleRejectRun = async () => {
 if (!activeRun) return;
 setIsBusy(true);
 setError(null);
 try {
 const res = await fetch(`/api/v1/ontology/runs/${activeRun.runId}/reject`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({
 stewardName,
 authorityName,
 rationale: 'Rejected during Governance Authority review.',
 }),
 });
 const json = (await res.json()) as { state?: OntologyFactoryStatePayload; message?: string };
 if (!res.ok || !json.state) throw new Error(json.message || 'Rejection failed.');
 setState(json.state);
 setNotice(`Change request ${activeRun.runId} rejected.`);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Rejection failed.');
 } finally {
 setIsBusy(false);
 }
 };

 const handleRollbackVersion = async (version: string) => {
 setIsBusy(true);
 setError(null);
 try {
 const res = await fetch(`/api/v1/ontology/versions/${version}/rollback`, {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ actorName: authorityName || 'Governance Authority' }),
 });
 const json = (await res.json()) as { state?: OntologyFactoryStatePayload; message?: string };
 if (!res.ok || !json.state) throw new Error(json.message || 'Rollback failed.');
 setState(json.state);
 setExplorerVersion(version);
 setNotice(
 `Non-destructive rollback activated canonical v${version}. All historical versions preserved immutably.`
 );
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Rollback failed.');
 } finally {
 setIsBusy(false);
 }
 };

 const handleRunAgentQuery = async (customQuestion?: string, customAgentId?: string) => {
 const q = (customQuestion ?? agentQuestion).trim();
 const aid = customAgentId ?? queryAgentId;
 if (!q) return;
 setIsBusy(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/ontology/runtime/agent-query', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ agentId: aid, question: q }),
 });
 const json = (await res.json()) as {
 queryResult?: RuntimeAgentQueryResult;
 state?: OntologyFactoryStatePayload;
 message?: string;
 };
 if (!res.ok || !json.queryResult || !json.state) {
 throw new Error(json.message || 'Runtime agent query failed.');
 }
 setState(json.state);
 setLatestQueryResult(json.queryResult);
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Agent query failed.');
 } finally {
 setIsBusy(false);
 }
 };

 const handleRunGoldenEval = async () => {
 setIsBusy(true);
 setError(null);
 try {
 const res = await fetch('/api/v1/ontology/evaluate', { method: 'POST' });
 const json = (await res.json()) as { state?: OntologyFactoryStatePayload; message?: string };
 if (!res.ok || !json.state) throw new Error(json.message || 'Golden evaluation failed.');
 setState(json.state);
 setNotice('Executed Golden Ontology Evaluation Suite across all 9 adversarial & quality categories.');
 } catch (err) {
 setError(err instanceof Error ? err.message : 'Golden evaluation failed.');
 } finally {
 setIsBusy(false);
 }
 };

 const handleResetFactory = async () => {
 setIsBusy(true);
 setError(null);
 setNotice(null);
 try {
 const res = await fetch('/api/v1/ontology/reset', { method: 'POST' });
 const json = (await res.json()) as { state?: OntologyFactoryStatePayload };
 if (res.ok && json.state) {
 setState(json.state);
 setSelectedRunId(null);
 setExplorerVersion(json.state.activeVersion);
 setLatestQueryResult(null);
 setNotice('Reset Ontology Factory to canonical v1.0.0 baseline.');
 }
 } finally {
 setIsBusy(false);
 }
 };

 const handleCopyArtifact = async (text: string) => {
 try {
 await navigator.clipboard.writeText(text);
 setCopiedArtifact(true);
 setTimeout(() => setCopiedArtifact(false), 1800);
 } catch {
 // Clipboard fallback ignored
 }
 };

 // Filtered Knowledge Sources
 const filteredSources = useMemo(() => {
 if (!state) return [];
 const q = sourceSearch.trim().toLowerCase();
 return state.sources.filter((src) => {
 if (sourceKindFilter !== 'ALL' && src.documentKind !== sourceKindFilter) return false;
 if (!q) return true;
 return (
 src.title.toLowerCase().includes(q) ||
 src.authority.toLowerCase().includes(q) ||
 src.domainModuleHint.toLowerCase().includes(q) ||
 src.sha256.toLowerCase().includes(q)
 );
 });
 }, [state, sourceSearch, sourceKindFilter]);

 // Extraction Workspace filtered candidates & summary metrics
 const extractionMetrics = useMemo(() => {
 if (!activeRun) {
 return { total: 0, reuse: 0, extend: 0, create: 0, defer: 0, ambiguous: 0, avgConfidence: 0 };
 }
 const candidates = activeRun.extractedCandidates;
 const proposals = activeRun.alignmentProposals;
 const total = candidates.length;
 const reuse = proposals.filter((p) => p.selectedAction === 'REUSE').length;
 const extend = proposals.filter((p) => p.selectedAction === 'EXTEND').length;
 const create = proposals.filter((p) => p.selectedAction === 'CREATE').length;
 const defer = proposals.filter((p) => p.selectedAction === 'DEFER_AMBIGUOUS').length;
 const ambiguous = candidates.filter((c) => c.ambiguous).length;
 const avgConfidence =
 total > 0
 ? Math.round((candidates.reduce((sum, c) => sum + c.confidence, 0) / total) * 100)
 : 0;
 return { total, reuse, extend, create, defer, ambiguous, avgConfidence };
 }, [activeRun]);

 const filteredCandidates = useMemo(() => {
 if (!activeRun) return [];
 const q = candidateSearch.trim().toLowerCase();
 return activeRun.extractedCandidates.filter((cand) => {
 if (candidateKindFilter !== 'ALL' && cand.kind !== candidateKindFilter) return false;
 if (ambiguousOnly) {
 const prop = activeRun.alignmentProposals.find((p) => p.candidateId === cand.id);
 if (!cand.ambiguous && !prop?.definitionConflict) return false;
 }
 if (!q) return true;
 return (
 cand.normalizedLabel.toLowerCase().includes(q) ||
 cand.proposedUri.toLowerCase().includes(q) ||
 cand.definition.toLowerCase().includes(q) ||
 cand.sourceExcerpt.toLowerCase().includes(q) ||
 cand.synonyms.some((s) => s.toLowerCase().includes(q))
 );
 });
 }, [activeRun, candidateKindFilter, candidateSearch, ambiguousOnly]);

 // Validation Center filtered gates & CQs
 const filteredGates = useMemo(() => {
 if (!activeRun) return [];
 return activeRun.gates.filter((gate) => {
 if (gateFilter === 'ALL') return true;
 if (gateFilter === 'passed') return gate.status === 'passed';
 if (gateFilter === 'failed') return gate.status === 'failed';
 return gate.status === 'pending' || gate.status === 'warning';
 });
 }, [activeRun, gateFilter]);

 const filteredCqs = useMemo(() => {
 if (!activeRun) return [];
 const q = cqSearch.trim().toLowerCase();
 if (!q) return activeRun.cqResults;
 return activeRun.cqResults.filter(
 (cq) =>
 cq.cqId.toLowerCase().includes(q) ||
 cq.question.toLowerCase().includes(q) ||
 cq.sparql.toLowerCase().includes(q)
 );
 }, [activeRun, cqSearch]);

 const filteredPrinciples = useMemo(() => {
 if (!state) return [];
 const q = principleSearch.trim().toLowerCase();
 return state.principles.filter((p) => {
 if (principleCategoryFilter !== 'ALL' && p.principle_category !== principleCategoryFilter) {
 return false;
 }
 if (!q) return true;
 return (
 p.principle_id.toLowerCase().includes(q) ||
 p.title.toLowerCase().includes(q) ||
 p.description.toLowerCase().includes(q) ||
 p.chapter.toLowerCase().includes(q)
 );
 });
 }, [state, principleCategoryFilter, principleSearch]);

 // Loading Skeleton matching workspace layout geometry
 if (isLoading || !state || !inspectedSnapshot) {
 return (
 <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
 <div className="lg:col-span-3 bg-linen border border-ink/8 rounded-lg p-4 space-y-3 h-96">
 <div className="h-4 w-32 bg-[#EFEAE2] rounded" />
 <div className="space-y-2 pt-2">
 {Array.from({ length: 7 }).map((_, idx) => (
 <div key={idx} className="h-9 bg-stone rounded" />
 ))}
 </div>
 </div>
 <div className="lg:col-span-9 space-y-5">
 <div className="h-14 bg-linen border border-ink/8 rounded-lg" />
 <div className="h-72 bg-linen border border-ink/8 rounded-lg" />
 </div>
 </div>
 );
 }

 const activeSnap =
 state.versions.find((v) => v.version === state.activeVersion) ?? state.versions[0];
 const selectedClass =
 inspectedSnapshot.tboxClasses.find((c) => c.uri === selectedClassUri) ??
 inspectedSnapshot.tboxClasses[0];

 const filteredExplorerClasses = inspectedSnapshot.tboxClasses.filter((c) => {
 if (explorerModuleFilter !== 'ALL' && c.module !== explorerModuleFilter) return false;
 if (!explorerSearch.trim()) return true;
 const q = explorerSearch.toLowerCase();
 return (
 c.label.toLowerCase().includes(q) ||
 c.uri.toLowerCase().includes(q) ||
 c.comment.toLowerCase().includes(q)
 );
 });

 const artifactContent =
 artifactTab === 'owl'
 ? inspectedSnapshot.artifacts.owlTurtle
 : artifactTab === 'shacl'
 ? inspectedSnapshot.artifacts.shaclTurtle
 : artifactTab === 'sparql'
 ? inspectedSnapshot.artifacts.sparqlSuite
 : inspectedSnapshot.artifacts.markdownDocs;

 const activeTabMeta = FACTORY_TABS.find((t) => t.id === activeTab) ?? FACTORY_TABS[0];
 const gatesPassedCount = activeRun
 ? activeRun.gates.filter((g) => g.status === 'passed').length
 : 9;
 const gatesTotalCount = activeRun ? activeRun.gates.length : 9;

 const getTabCounter = (tabId: FactoryTab): string => {
 switch (tabId) {
 case 'sources':
 return String(state.sources.length);
 case 'extraction':
 return activeRun ? String(activeRun.extractedCandidates.length) : '0';
 case 'validation':
 return `${gatesPassedCount}/${gatesTotalCount}`;
 case 'explorer':
 return String(activeSnap.tboxClasses.length);
 case 'changes':
 return `v${activeSnap.version}`;
 case 'principles':
 return String(state.principles.length);
 case 'runtime':
 return String(state.runtimeSyncContracts.length);
 }
 };

 return (
 <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row gap-6 items-start">
 {/* =================================================================== */}
 {/* LEFT WORKSPACE SIDEBAR (256px desktop, horizontal strip on mobile) */}
 {/* =================================================================== */}
 <aside
 aria-label="Ontology Factory Workspace Navigation"
 className="w-full lg:w-64 shrink-0 bg-linen border border-ink/8 rounded-lg p-4 space-y-5"
 >
 <div>
 <p className="text-xs font-medium text-sage">Arbio Ontology Factory</p>
 <h1 className="mt-1 font-display text-base font-bold tracking-tight text-ink">
 Semantic Engineering Workspace
 </h1>
 <p className="mt-1 text-xs text-ink/60 leading-relaxed">
 Governed 14-stage pipeline turning domain documents into validated OWL 2, SHACL, and
 SPARQL intelligence.
 </p>
 </div>

 <nav className="space-y-4">
 <div className="space-y-1">
 <div className="px-2 text-[11px] font-medium text-ink/60">Core Factory Pipeline</div>
 <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
 {FACTORY_TABS.filter((t) => t.group === 'core').map((tab) => {
 const isActive = activeTab === tab.id;
 return (
 <button
 key={tab.id}
 type="button"
 onClick={() => setActiveTab(tab.id)}
 className={`w-auto lg:w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
 isActive
 ? 'bg-ink text-ivory'
 : 'text-ink/85 hover:bg-ivory hover:text-ink'
 }`}
 >
 <span>{tab.label}</span>
 <span
 className={`font-mono text-[11px] tabular-nums ${
 isActive ? 'text-ink/45' : 'text-ink/60'
 }`}
 >
 {getTabCounter(tab.id)}
 </span>
 </button>
 );
 })}
 </div>
 </div>

 <div className="pt-3 border-t border-ink/8 space-y-1">
 <div className="px-2 text-[11px] font-medium text-ink/60">
 Governance &amp; Runtime
 </div>
 <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
 {FACTORY_TABS.filter((t) => t.group === 'governance').map((tab) => {
 const isActive = activeTab === tab.id;
 return (
 <button
 key={tab.id}
 type="button"
 onClick={() => setActiveTab(tab.id)}
 className={`w-auto lg:w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
 isActive
 ? 'bg-ink text-ivory'
 : 'text-ink/85 hover:bg-ivory hover:text-ink'
 }`}
 >
 <span>{tab.label}</span>
 <span
 className={`font-mono text-[11px] tabular-nums ${
 isActive ? 'text-ink/45' : 'text-ink/60'
 }`}
 >
 {getTabCounter(tab.id)}
 </span>
 </button>
 );
 })}
 </div>
 </div>
 </nav>

 {/* Canonical Baseline Summary (Unboxed Tabular Metrics) */}
 <div className="pt-4 border-t border-ink/8 space-y-2 text-xs">
 <div className="font-medium text-ink">Canonical Baseline</div>
 <dl className="space-y-1.5 text-[11.5px]">
 <div className="flex items-center justify-between gap-2">
 <dt className="text-ink/60">Active Version</dt>
 <dd className="font-mono font-semibold tabular-nums text-ink">
 v{activeSnap.version}
 </dd>
 </div>
 <div className="flex items-center justify-between gap-2">
 <dt className="text-ink/60">OWL Classes / Props</dt>
 <dd className="font-mono tabular-nums text-ink">
 {activeSnap.tboxClasses.length} /{' '}
 {activeSnap.tboxObjectProperties.length + activeSnap.tboxDataProperties.length}
 </dd>
 </div>
 <div className="flex items-center justify-between gap-2">
 <dt className="text-ink/60">SHACL Shapes / CQs</dt>
 <dd className="font-mono tabular-nums text-ink">
 {activeSnap.shaclShapes.length} / {activeSnap.competencyQuestions.length}
 </dd>
 </div>
 <div className="flex items-center justify-between gap-2">
 <dt className="text-ink/60">Published Releases</dt>
 <dd className="font-mono tabular-nums text-sage">
 {state.versions.length} immutable
 </dd>
 </div>
 </dl>
 </div>
 </aside>

 {/* =================================================================== */}
 {/* MAIN WORKSPACE VIEWPORT */}
 {/* =================================================================== */}
 <div className="flex-1 min-w-0 w-full space-y-5">
 {/* Top Breadcrumb & Single Primary Action Bar */}
 <header className="bg-linen border border-ink/8 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
 <div className="min-w-0">
 <div className="flex items-center gap-1.5 text-xs text-ink/60">
 <span>Ontology Factory</span>
 <span aria-hidden="true">/</span>
 <span className="font-semibold text-ink">{activeTabMeta.label}</span>
 {activeRun && (
 <>
 <span aria-hidden="true">·</span>
 <span className="font-mono text-ink/72 truncate max-w-[220px]">
 {activeRun.runId}
 </span>
 </>
 )}
 </div>
 <p className="text-xs text-ink/60 mt-0.5">{activeTabMeta.description}</p>
 </div>

 <div className="flex items-center gap-2 shrink-0">
 {state.runs.length > 1 && (
 <select
 aria-label="Select pipeline run"
 value={activeRun?.runId ?? ''}
 onChange={(e) => setSelectedRunId(e.target.value)}
 className="px-2.5 py-2 rounded-md border border-ink/8 bg-linen text-xs text-ink max-w-[210px] truncate"
 >
 {state.runs.map((r) => (
 <option key={r.runId} value={r.runId}>
 {r.sourceTitle} ({r.status})
 </option>
 ))}
 </select>
 )}
 <button
 type="button"
 disabled={isBusy}
 onClick={handleResetFactory}
 className="px-3 py-2 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-xs font-medium text-ink/85 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
 >
 <RotateCcw className="w-3.5 h-3.5" />
 <span>Reset v1.0.0</span>
 </button>
 </div>
 </header>

 {/* Feedback Banners */}
 {error && (
 <div className="bg-terracotta/10 border border-terracotta/30 rounded-lg px-4 py-3 text-xs text-terracotta flex items-center justify-between gap-3">
 <div className="flex items-center gap-2">
 <XCircle className="w-4 h-4 shrink-0" />
 <span>{error}</span>
 </div>
 <button
 type="button"
 onClick={() => setError(null)}
 className="underline font-medium cursor-pointer shrink-0"
 >
 Dismiss
 </button>
 </div>
 )}

 {notice && (
 <div className="bg-sage/12 border border-sage/35 rounded-lg px-4 py-3 text-xs text-sage flex items-center justify-between gap-3">
 <div className="flex items-center gap-2">
 <CheckCircle2 className="w-4 h-4 shrink-0" />
 <span>{notice}</span>
 </div>
 <button
 type="button"
 onClick={() => setNotice(null)}
 className="underline font-medium cursor-pointer shrink-0"
 >
 Dismiss
 </button>
 </div>
 )}

 {/* ================================================================= */}
 {/* 1. KNOWLEDGE SOURCES & 14-STAGE PIPELINE STEPPER */}
 {/* ================================================================= */}
 {activeTab === 'sources' && (
 <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
 <div className="xl:col-span-7 bg-linen border border-ink/8 rounded-lg p-6 space-y-5">
 <div className="flex flex-wrap items-center justify-between gap-3">
 <div>
 <h2 className="font-display text-base font-semibold text-ink">
 Ingest Business Document
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Upload a policy or SOP file, load a curated Arbio preset, or paste domain prose
 to execute Stages 1–10 with strict upstream validation.
 </p>
 </div>
 <label className="px-3 py-2 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-xs font-medium text-ink/85 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
 <Upload className="w-3.5 h-3.5" />
 <span>Upload .md / .txt</span>
 <input
 type="file"
 accept=".txt,.md,.markdown,.csv,.json"
 onChange={handleFileUpload}
 className="hidden"
 />
 </label>
 </div>

 {/* Curated Arbio SOP & Policy Presets */}
 <div className="space-y-2">
 <div className="text-xs font-medium text-ink/85">
 Curated Arbio SOP &amp; Policy Presets
 </div>
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
 {state.presetDocuments.map((preset) => (
 <button
 key={preset.id}
 type="button"
 onClick={() => {
 setDocTitle(preset.title);
 setDocAuthority(preset.authority);
 setDocKind(preset.documentKind);
 setDocModuleHint(preset.domainModuleHint);
 setDocContent(preset.content);
 }}
 className={`text-left p-3 rounded-md border transition-colors cursor-pointer ${
 docTitle === preset.title
 ? 'border-[#7A9A82] bg-sage/12'
 : 'border-ink/8 bg-ivory hover:bg-linen'
 }`}
 >
 <div className="text-xs font-semibold text-ink line-clamp-1">
 {preset.title}
 </div>
 <div className="mt-1 text-[11px] text-ink/60 line-clamp-2">
 {preset.summary}
 </div>
 </button>
 ))}
 </div>
 </div>

 {/* Document Metadata Inputs */}
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
 <label className="space-y-1">
 <span className="font-medium text-ink/85">Document Title</span>
 <input
 type="text"
 value={docTitle}
 onChange={(e) => setDocTitle(e.target.value)}
 placeholder="e.g., Smart Keybox & Lockout Recovery SOP"
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 />
 </label>
 <label className="space-y-1">
 <span className="font-medium text-ink/85">Issuing Authority (Gate G1)</span>
 <input
 type="text"
 value={docAuthority}
 onChange={(e) => setDocAuthority(e.target.value)}
 placeholder="e.g., Arbio Guest Access Operations"
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 />
 </label>
 <label className="space-y-1">
 <span className="font-medium text-ink/85">Document Kind</span>
 <select
 value={docKind}
 onChange={(e) => setDocKind(e.target.value as SourceDocumentKind)}
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 >
 <option value="sop">Standard Operating Procedure (SOP)</option>
 <option value="policy">Governance Policy</option>
 <option value="operational_guide">Operational Guide</option>
 <option value="incident_postmortem">Incident Postmortem</option>
 <option value="schema_spec">Schema Specification</option>
 </select>
 </label>
 <label className="space-y-1">
 <span className="font-medium text-ink/85">Primary Domain Module</span>
 <select
 value={docModuleHint}
 onChange={(e) => setDocModuleHint(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 >
 {activeSnap.modules.map((m) => (
 <option key={m} value={m}>
 {m}
 </option>
 ))}
 </select>
 </label>
 </div>

 <label className="block space-y-1 text-xs">
 <div className="flex items-center justify-between">
 <span className="font-medium text-ink/85">Document Content</span>
 <span className="font-mono text-[11px] tabular-nums text-ink/60">
 {docContent.trim() ? docContent.trim().split(/\s+/).length : 0} words
 </span>
 </div>
 <textarea
 rows={10}
 value={docContent}
 onChange={(e) => setDocContent(e.target.value)}
 placeholder="Paste business policy, SOP, or domain definitions..."
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-ivory font-mono text-xs text-ink"
 />
 </label>

 <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
 <span className="text-[11px] text-ink/60">
 Executes Stages 1–10 and pauses at Gate G9 Human Approval before publication.
 </span>
 <button
 type="button"
 disabled={isBusy}
 onClick={handleIngestDocument}
 className="px-4 py-2 rounded-md bg-ink hover:bg-ink text-ivory text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
 >
 <Play className="w-3.5 h-3.5" />
 <span>{isBusy ? 'Running Pipeline...' : 'Run 14-Stage Pipeline'}</span>
 </button>
 </div>
 </div>

 {/* Right Column: Filterable Provenance Registry + Expandable 14-Stage Trace */}
 <div className="xl:col-span-5 space-y-6">
 <div className="bg-linen border border-ink/8 rounded-lg p-5 space-y-4">
 <div>
 <h3 className="font-display text-sm font-semibold text-ink">
 Ingested Knowledge Sources ({filteredSources.length}/{state.sources.length})
 </h3>
 <p className="text-xs text-ink/60 mt-0.5">
 Every extracted term traces back to an immutable SHA-256 fingerprint (Gate G1).
 </p>
 </div>

 {/* Live Search & Kind Filter */}
 <div className="flex items-center gap-2">
 <div className="relative flex-1">
 <Search className="w-3.5 h-3.5 text-ink/45 absolute left-2.5 top-1/2 -translate-y-1/2" />
 <input
 type="text"
 value={sourceSearch}
 onChange={(e) => setSourceSearch(e.target.value)}
 placeholder="Filter sources or SHA-256..."
 className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-ink/8 bg-ivory text-xs text-ink"
 />
 </div>
 <select
 aria-label="Filter by document kind"
 value={sourceKindFilter}
 onChange={(e) => setSourceKindFilter(e.target.value as 'ALL' | SourceDocumentKind)}
 className="px-2.5 py-1.5 rounded-md border border-ink/8 bg-linen text-xs text-ink"
 >
 <option value="ALL">All kinds</option>
 <option value="sop">SOP</option>
 <option value="policy">Policy</option>
 <option value="operational_guide">Guide</option>
 <option value="incident_postmortem">Postmortem</option>
 <option value="schema_spec">Schema</option>
 </select>
 </div>

 <div className="divide-y divide-ink/8">
 {filteredSources.length === 0 ? (
 <div className="py-6 text-center text-xs text-ink/60">
 No knowledge sources match the current filter.
 </div>
 ) : (
 filteredSources.map((src) => (
 <div key={src.id} className="py-3 first:pt-0 last:pb-0">
 <div className="flex items-center justify-between gap-2">
 <span className="text-xs font-semibold text-ink truncate">
 {src.title}
 </span>
 <span className="font-mono text-[11px] text-ink/60 tabular-nums shrink-0">
 {src.wordCount} words
 </span>
 </div>
 <div className="mt-1 text-[11px] text-ink/60 flex flex-wrap items-center gap-1.5">
 <span>{src.authority}</span>
 <span aria-hidden="true">·</span>
 <span>{src.domainModuleHint}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono">sha256:{src.sha256.slice(0, 10)}</span>
 <span aria-hidden="true">·</span>
 <span
 className={`inline-flex items-center gap-1 font-medium ${
 src.provenanceComplete ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {src.provenanceComplete ? (
 <>
 <CheckCircle2 className="w-3 h-3" />
 <span>G1 Verified</span>
 </>
 ) : (
 <>
 <XCircle className="w-3 h-3" />
 <span>Incomplete</span>
 </>
 )}
 </span>
 </div>
 </div>
 ))
 )}
 </div>
 </div>

 {/* 14-Stage LangGraph Checkpoint Trace */}
 <div className="bg-linen border border-ink/8 rounded-lg p-5">
 <div className="flex items-center justify-between gap-2">
 <h3 className="font-display text-sm font-semibold text-ink">
 14-Stage LangGraph Checkpoint Trace
 </h3>
 {activeRun && (
 <span className="font-mono text-[11px] text-ink/72">{activeRun.runId}</span>
 )}
 </div>
 {activeRun ? (
 <>
 <p className="text-xs text-ink/60 mt-0.5">
 {activeRun.sourceTitle} · v{activeRun.baseOntologyVersion} → Proposal v
 {activeRun.targetVersionProposal}
 </p>

 <div className="mt-3 divide-y divide-ink/8">
 {activeRun.stages.map((st) => {
 const isExpanded = expandedStageId === st.stageId;
 return (
 <div key={st.stageId} className="py-2 text-xs">
 <button
 type="button"
 onClick={() =>
 setExpandedStageId(isExpanded ? null : st.stageId)
 }
 className="w-full text-left flex items-start justify-between gap-3 cursor-pointer"
 >
 <div className="min-w-0 flex items-start gap-1.5">
 {isExpanded ? (
 <ChevronDown className="w-3.5 h-3.5 text-ink/60 mt-0.5 shrink-0" />
 ) : (
 <ChevronRight className="w-3.5 h-3.5 text-ink/45 mt-0.5 shrink-0" />
 )}
 <div className="min-w-0">
 <div className="font-medium text-ink">
 <span className="font-mono text-ink/60 mr-1.5 tabular-nums">
 {String(st.stageNumber).padStart(2, '0')}.
 </span>
 {st.stageName}
 </div>
 <div className="text-[11px] text-ink/60 truncate">
 {st.outputSummary}
 </div>
 </div>
 </div>
 <span
 className={`font-mono text-[11px] whitespace-nowrap shrink-0 ${
 st.status === 'passed'
 ? 'text-sage'
 : st.status === 'awaiting_approval'
 ? 'text-ochre'
 : st.status === 'blocked' || st.status === 'failed'
 ? 'text-terracotta'
 : 'text-ink/45'
 }`}
 >
 {st.status}
 </span>
 </button>

 {isExpanded && (
 <div className="mt-2 ml-5 pt-2 border-t border-ink/8 space-y-1.5 text-[11px] text-ink/72">
 <div className="font-mono text-ink/60 tabular-nums">
 Checkpoint: {st.checkpointId} · {st.durationMs}ms · Retries:{' '}
 {st.retries}/{st.maxRetries}
 </div>
 <div className="font-mono text-ink/60">
 Hash: {st.provenance.inputHash.slice(0, 8)} →{' '}
 {st.provenance.outputHash.slice(0, 8)} · Actor: {st.provenance.actor}
 </div>
 {st.validationRules.length > 0 && (
 <div className="space-y-0.5">
 {st.validationRules.map((vr) => (
 <div key={vr.ruleId} className="flex items-center gap-1.5">
 {vr.passed ? (
 <CheckCircle2 className="w-3 h-3 text-sage shrink-0" />
 ) : (
 <XCircle className="w-3 h-3 text-terracotta shrink-0" />
 )}
 <span>
 <span className="font-mono">{vr.ruleId}</span>: {vr.detail}
 </span>
 </div>
 ))}
 </div>
 )}
 </div>
 )}
 </div>
 );
 })}
 </div>
 </>
 ) : (
 <p className="mt-2 text-xs text-ink/60">
 Run the pipeline on any Arbio SOP preset to inspect live stage contracts,
 idempotency keys, and checkpoint validation rules.
 </p>
 )}
 </div>
 </div>
 </div>
 )}

 {/* ================================================================= */}
 {/* 2. EXTRACTION WORKSPACE */}
 {/* ================================================================= */}
 {activeTab === 'extraction' && (
 <div className="space-y-5">
 {!activeRun ? (
 <div className="bg-linen border border-ink/8 rounded-lg p-10 text-center">
 <FileText className="w-8 h-8 text-ink/45 mx-auto" />
 <h2 className="mt-3 font-display text-base font-semibold text-ink">
 No Active Extraction Run Yet
 </h2>
 <p className="mt-1 text-xs text-ink/60 max-w-md mx-auto">
 Ingest a business document or SOP in Knowledge Sources to inspect extracted
 candidate classes, object/data properties, business rules, synonyms, and REUSE /
 EXTEND / CREATE alignment proposals.
 </p>
 <button
 type="button"
 onClick={() => setActiveTab('sources')}
 className="mt-4 px-4 py-2 rounded-md bg-ink hover:bg-ink/88 text-ivory text-xs font-medium cursor-pointer"
 >
 Open Knowledge Sources
 </button>
 </div>
 ) : (
 <>
 {/* Run Context Header & Unboxed Extraction KPI Strip */}
 <div className="bg-linen border border-ink/8 rounded-lg p-5 space-y-4">
 <div className="flex flex-wrap items-start justify-between gap-4">
 <div>
 <div className="text-xs text-ink/60">
 Run <span className="font-mono">{activeRun.runId}</span> · Base v
 {activeRun.baseOntologyVersion} → Proposal v{activeRun.targetVersionProposal}
 </div>
 <h2 className="mt-0.5 font-display text-base font-semibold text-ink">
 {activeRun.sourceTitle}
 </h2>
 <p className="mt-1 text-xs text-ink/72">
 Confidence scores guide review priority only; ambiguous homonyms are never
 auto-merged.
 </p>
 </div>

 <div className="flex items-center gap-2 shrink-0">
 <button
 type="button"
 onClick={() => setActiveTab('validation')}
 className="px-3.5 py-2 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-xs font-medium text-ink cursor-pointer whitespace-nowrap"
 >
 Inspect Validation Center
 </button>
 <button
 type="button"
 onClick={() => setActiveTab('changes')}
 className="px-3.5 py-2 rounded-md bg-ink hover:bg-ink text-ivory text-xs font-semibold cursor-pointer whitespace-nowrap"
 >
 Review Diff &amp; Approve
 </button>
 </div>
 </div>

 {/* Clean Tabular Summary Strip */}
 <div className="pt-3 border-t border-ink/8 grid grid-cols-2 sm:grid-cols-6 gap-4 text-xs">
 <div>
 <div className="text-ink/60">Candidates</div>
 <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
 {extractionMetrics.total}
 </div>
 </div>
 <div>
 <div className="text-ink/60">REUSE</div>
 <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-sage">
 {extractionMetrics.reuse}
 </div>
 </div>
 <div>
 <div className="text-ink/60">EXTEND</div>
 <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
 {extractionMetrics.extend}
 </div>
 </div>
 <div>
 <div className="text-ink/60">CREATE</div>
 <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
 {extractionMetrics.create}
 </div>
 </div>
 <div>
 <div className="text-ink/60">Ambiguous / Deferred</div>
 <div
 className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
 extractionMetrics.ambiguous > 0 || extractionMetrics.defer > 0
 ? 'text-ochre'
 : 'text-ink/60'
 }`}
 >
 {extractionMetrics.ambiguous} / {extractionMetrics.defer}
 </div>
 </div>
 <div>
 <div className="text-ink/60">Avg Review Confidence</div>
 <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-ink">
 {extractionMetrics.avgConfidence}%
 </div>
 </div>
 </div>
 </div>

 {/* Live Filter & Search Toolbar */}
 <div className="bg-linen border border-ink/8 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
 <div className="flex flex-wrap items-center gap-2">
 <div className="inline-flex items-center p-0.5 bg-stone rounded-md overflow-x-auto">
 {CANDIDATE_KIND_FILTERS.map((f) => (
 <button
 key={f.value}
 type="button"
 onClick={() => setCandidateKindFilter(f.value)}
 className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
 candidateKindFilter === f.value
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {f.label}
 </button>
 ))}
 </div>

 <button
 type="button"
 onClick={() => setAmbiguousOnly((prev) => !prev)}
 className={`px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
 ambiguousOnly
 ? 'border-[#C99A4B] bg-ochre/12 text-ochre'
 : 'border-ink/8 bg-linen text-ink/72 hover:text-ink'
 }`}
 >
 <AlertTriangle className="w-3.5 h-3.5" />
 <span>Ambiguous Only</span>
 </button>
 </div>

 <div className="relative w-full sm:w-64">
 <Search className="w-3.5 h-3.5 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" />
 <input
 type="text"
 value={candidateSearch}
 onChange={(e) => setCandidateSearch(e.target.value)}
 placeholder="Search label, URI, synonym..."
 className="w-full pl-8 pr-3 py-1.5 rounded-md border border-ink/8 bg-ivory text-xs text-ink"
 />
 </div>
 </div>

 {/* Extracted Candidate Review List */}
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 {filteredCandidates.length === 0 ? (
 <div className="p-8 text-center text-xs text-ink/60">
 No extracted candidates match the active filter criteria.
 </div>
 ) : (
 <div className="divide-y divide-ink/8">
 {filteredCandidates.map((cand) => {
 const proposal = activeRun.alignmentProposals.find(
 (p) => p.candidateId === cand.id
 );
 const draft = disambiguateDrafts[cand.id] ?? {
 label: `${cand.normalizedLabel} Physical`,
 note: 'Distinct physical hardware sense separated from digital access credentials.',
 };

 return (
 <div key={cand.id} className="p-5 space-y-3">
 <div className="flex flex-wrap items-start justify-between gap-4">
 <div className="space-y-1 max-w-3xl">
 <div className="flex flex-wrap items-center gap-2 text-xs text-ink/60">
 <span className="font-mono font-medium text-ink">
 {cand.kind}
 </span>
 <span aria-hidden="true">·</span>
 <span className="font-mono">{cand.proposedUri}</span>
 <span aria-hidden="true">·</span>
 <span>Module: {cand.module}</span>
 <span aria-hidden="true">·</span>
 <span className="font-mono tabular-nums">
 Review confidence: {Math.round(cand.confidence * 100)}%
 </span>
 <span aria-hidden="true">·</span>
 <span className="font-mono">{cand.sourceLineRef}</span>
 </div>

 <h3 className="text-sm font-semibold text-ink">
 {cand.normalizedLabel}
 {cand.parentClassUri && (
 <span className="ml-2 font-mono text-xs font-normal text-ink/60">
 subClassOf {cand.parentClassUri}
 </span>
 )}
 {cand.domainUri && cand.rangeUri && (
 <span className="ml-2 font-mono text-xs font-normal text-ink/60">
 ({cand.domainUri} → {cand.rangeUri})
 </span>
 )}
 {cand.domainUri && cand.datatype && (
 <span className="ml-2 font-mono text-xs font-normal text-ink/60">
 ({cand.domainUri} → {cand.datatype})
 </span>
 )}
 </h3>

 <p className="text-xs text-ink/85 leading-relaxed">
 {cand.definition}
 </p>

 <div className="text-[11px] text-ink/60">
 Evidence quote: &ldquo;{cand.sourceExcerpt}&rdquo;
 </div>

 {cand.synonyms.length > 0 && (
 <div className="text-[11px] text-ink/72">
 Synonyms (skos:altLabel): {cand.synonyms.join(', ')}
 </div>
 )}
 </div>

 {/* Alignment Decision Selector */}
 {proposal && (
 <div className="shrink-0 space-y-2 text-right">
 <div className="text-[11px] text-ink/60">
 Alignment (Recommended:{' '}
 <span className="font-mono font-semibold text-ink">
 {proposal.recommendedAction}
 </span>
 )
 </div>
 <div className="inline-flex items-center p-0.5 bg-stone rounded-md">
 {(
 [
 'REUSE',
 'EXTEND',
 'CREATE',
 'DEFER_AMBIGUOUS',
 ] as AlignmentDecision[]
 ).map((action) => (
 <button
 key={action}
 type="button"
 disabled={isBusy || activeRun.status === 'published'}
 onClick={() => handleUpdateAlignment(cand.id, action)}
 className={`px-2 py-1 rounded text-[11px] font-mono font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
 proposal.selectedAction === action
 ? action === 'DEFER_AMBIGUOUS'
 ? 'bg-ochre text-ivory'
 : 'bg-ink text-ivory'
 : 'text-ink/72 hover:text-ink'
 }`}
 >
 {action === 'DEFER_AMBIGUOUS' ? 'DEFER' : action}
 </button>
 ))}
 </div>
 </div>
 )}
 </div>

 {proposal && (
 <div className="pt-2 border-t border-ink/8 text-xs text-ink/72 space-y-1">
 <div>
 <span className="font-medium text-ink">
 Alignment Rationale:
 </span>{' '}
 {proposal.rationale}
 </div>
 {proposal.canonicalMatches.length > 0 && (
 <div className="text-[11px] text-ink/60">
 Canonical Matches:{' '}
 {proposal.canonicalMatches
 .map(
 (m) =>
 `${m.uri} (${m.matchType}, ${Math.round(m.similarity * 100)}%)`
 )
 .join(' · ')}
 </div>
 )}
 </div>
 )}

 {/* Ambiguity / Homonym Disambiguation Guard */}
 {(cand.ambiguous || proposal?.definitionConflict) &&
 activeRun.status !== 'published' && (
 <div className="bg-ochre/12 border border-ochre/40 rounded-md p-3 space-y-2">
 <div className="flex items-center gap-2 text-xs font-semibold text-ochre">
 <AlertTriangle className="w-4 h-4 shrink-0" />
 <span>
 Ambiguous Homonym / Conflict Guard — Manual Disambiguation
 Required
 </span>
 </div>
 <p className="text-xs text-ochre">
 {cand.ambiguityReason || proposal?.conflictDetail}
 </p>
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
 <input
 type="text"
 value={draft.label}
 onChange={(e) =>
 setDisambiguateDrafts((prev) => ({
 ...prev,
 [cand.id]: { ...draft, label: e.target.value },
 }))
 }
 placeholder="Scoped concept label (e.g., Physical Brass Key)"
 className="px-2.5 py-1.5 rounded border border-ochre/45 bg-linen text-xs text-ink"
 />
 <input
 type="text"
 value={draft.note}
 onChange={(e) =>
 setDisambiguateDrafts((prev) => ({
 ...prev,
 [cand.id]: { ...draft, note: e.target.value },
 }))
 }
 placeholder="Explicit skos:scopeNote"
 className="px-2.5 py-1.5 rounded border border-ochre/45 bg-linen text-xs text-ink"
 />
 <button
 type="button"
 disabled={isBusy}
 onClick={() =>
 handleUpdateAlignment(cand.id, 'EXTEND', {
 label: draft.label,
 note: draft.note,
 })
 }
 className="px-3 py-1.5 rounded bg-ink hover:bg-ink/88 text-ivory text-xs font-medium cursor-pointer whitespace-nowrap"
 >
 Mint Scoped Concept
 </button>
 </div>
 </div>
 )}
 </div>
 );
 })}
 </div>
 )}
 </div>
 </>
 )}
 </div>
 )}

 {/* ================================================================= */}
 {/* 3. VALIDATION CENTER (G1-G9 + SHACL + SPARQL CQs + GOLDEN EVAL) */}
 {/* ================================================================= */}
 {activeTab === 'validation' && (
 <div className="space-y-6">
 {/* G1-G9 Validation Gate Matrix */}
 <div className="bg-linen border border-ink/8 rounded-lg p-6 space-y-4">
 <div className="flex flex-wrap items-start justify-between gap-3">
 <div>
 <h2 className="font-display text-base font-semibold text-ink">
 Validation Gates G1–G9{' '}
 {activeRun
 ? `(${activeRun.sourceTitle})`
 : `(Canonical v${activeSnap.version})`}
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Downstream stages reject unvalidated upstream artifacts; Gate G9 blocks
 publication until Steward &amp; Governance Authority sign-off.
 </p>
 </div>
 <div className="flex items-center gap-2 shrink-0">
 <button
 type="button"
 disabled={isBusy}
 onClick={handleRunGoldenEval}
 className="px-3.5 py-2 rounded-md bg-ink hover:bg-ink/88 text-ivory text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <ShieldCheck className="w-3.5 h-3.5" />
 <span>{isBusy ? 'Evaluating...' : 'Run Golden Ontology Eval'}</span>
 </button>
 </div>
 </div>

 {activeRun ? (
 <>
 <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-ink/8">
 <div className="inline-flex items-center p-0.5 bg-stone rounded-md text-xs">
 {(
 [
 ['ALL', `All (${activeRun.gates.length})`],
 [
 'passed',
 `Passed (${activeRun.gates.filter((g) => g.status === 'passed').length})`,
 ],
 [
 'attention',
 `Pending / Warning (${activeRun.gates.filter((g) => g.status === 'pending' || g.status === 'warning').length})`,
 ],
 [
 'failed',
 `Failed (${activeRun.gates.filter((g) => g.status === 'failed').length})`,
 ],
 ] as const
 ).map(([val, label]) => (
 <button
 key={val}
 type="button"
 onClick={() => setGateFilter(val)}
 className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
 gateFilter === val
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {label}
 </button>
 ))}
 </div>

 {activeRun.status === 'awaiting_human_approval' && (
 <button
 type="button"
 onClick={() => setActiveTab('changes')}
 className="text-xs font-semibold text-sage hover:underline cursor-pointer"
 >
 Proceed to Gate G9 Approval →
 </button>
 )}
 </div>

 <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
 {filteredGates.map((gate) => (
 <div
 key={gate.gateId}
 className="p-4 rounded-md border border-ink/8 bg-ivory space-y-2"
 >
 <div className="flex items-center justify-between gap-2">
 <span className="font-mono text-xs font-semibold text-ink">
 {gate.gateId} · {gate.name}
 </span>
 <GateStatusLabel status={gate.status} />
 </div>
 <p className="text-xs text-ink/72 leading-relaxed">{gate.summary}</p>
 <div className="text-[11px] font-mono tabular-nums text-ink/60">
 Checks passed: {gate.checksPassed}/{gate.checksTotal}
 </div>
 {gate.issues.length > 0 && (
 <div className="pt-2 border-t border-ink/8 space-y-1.5">
 {gate.issues.map((iss) => (
 <div key={iss.id} className="text-[11px] text-ochre space-y-0.5">
 <div>
 <span className="font-mono font-semibold">{iss.ruleId}</span>:{' '}
 {iss.message}
 </div>
 {iss.remediation && (
 <div className="text-ink/60">
 Remediation: {iss.remediation}
 </div>
 )}
 </div>
 ))}
 </div>
 )}
 </div>
 ))}
 </div>
 </>
 ) : (
 <div className="p-4 rounded-md border border-ink/8 bg-ivory flex flex-wrap items-center justify-between gap-3 text-xs text-ink/72">
 <div>
 Canonical baseline{' '}
 <span className="font-mono font-semibold text-ink">
 v{activeSnap.version}
 </span>{' '}
 passed all 9 validation gates (G1–G9). Ingest a document to run live gate
 checks on proposed changes.
 </div>
 <button
 type="button"
 onClick={() => setActiveTab('sources')}
 className="px-3 py-1.5 rounded-md border border-ink/8 bg-linen hover:bg-ivory text-ink font-medium cursor-pointer whitespace-nowrap"
 >
 Ingest Source Document
 </button>
 </div>
 )}
 </div>

 {/* SHACL Constraints Registry (Closed-World Integrity Shapes) */}
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8 flex flex-wrap items-center justify-between gap-2">
 <div>
 <h3 className="font-display text-sm font-semibold text-ink">
 Active SHACL Validation Shapes (v{activeSnap.version})
 </h3>
 <p className="text-xs text-ink/60">
 Closed-world cardinality, datatype, and regex shapes enforced at Stage 8 / Gate
 G6.
 </p>
 </div>
 <span className="font-mono text-xs tabular-nums text-ink/72">
 {activeSnap.shaclShapes.length} NodeShapes
 </span>
 </div>
 <div className="overflow-x-auto">
 <table className="w-full text-left text-xs">
 <thead className="bg-ivory text-ink/60 border-b border-ink/8">
 <tr>
 <th className="py-2.5 px-4 font-medium">Shape URI</th>
 <th className="py-2.5 px-4 font-medium">Target Class</th>
 <th className="py-2.5 px-4 font-medium">Module</th>
 <th className="py-2.5 px-4 font-medium">Enforced Property Constraints</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {activeSnap.shaclShapes.map((shape) => (
 <tr key={shape.uri} className="hover:bg-ivory">
 <td className="py-2.5 px-4 font-mono text-ink whitespace-nowrap">
 {shape.uri}
 </td>
 <td className="py-2.5 px-4 font-mono text-sage whitespace-nowrap">
 {shape.targetClass}
 </td>
 <td className="py-2.5 px-4 text-ink/72 whitespace-nowrap">
 {shape.module}
 </td>
 <td className="py-2.5 px-4 text-ink/85">
 {shape.properties
 .map(
 (p) =>
 `${p.path} (${[
 p.minCount !== undefined ? `min:${p.minCount}` : '',
 p.maxCount !== undefined ? `max:${p.maxCount}` : '',
 p.datatype ? p.datatype : '',
 p.targetClass ? `class:${p.targetClass}` : '',
 p.pattern ? `regex` : '',
 ]
 .filter(Boolean)
 .join(', ')})`
 )
 .join(' · ')}
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>

 {/* SPARQL Competency Question Execution Results */}
 {activeRun && activeRun.cqResults.length > 0 && (
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <div>
 <h3 className="font-display text-sm font-semibold text-ink">
 SPARQL Competency Question Execution (
 {activeRun.cqResults.filter((c) => c.passed).length}/
 {activeRun.cqResults.length} Passed)
 </h3>
 <p className="text-xs text-ink/60">
 Click any competency question row to inspect its SPARQL 1.1 query and matched
 bindings.
 </p>
 </div>
 <div className="relative w-full sm:w-60">
 <Search className="w-3.5 h-3.5 text-ink/45 absolute left-2.5 top-1/2 -translate-y-1/2" />
 <input
 type="text"
 value={cqSearch}
 onChange={(e) => setCqSearch(e.target.value)}
 placeholder="Filter CQ or SPARQL..."
 className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-ink/8 bg-ivory text-xs text-ink"
 />
 </div>
 </div>
 <div className="overflow-x-auto">
 <table className="w-full text-left text-xs">
 <thead className="bg-ivory text-ink/60 border-b border-ink/8">
 <tr>
 <th className="py-2.5 px-4 font-medium">CQ ID</th>
 <th className="py-2.5 px-4 font-medium">Competency Question</th>
 <th className="py-2.5 px-4 font-medium text-right">Bindings</th>
 <th className="py-2.5 px-4 font-medium">Status</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {filteredCqs.map((cq) => {
 const isOpen = expandedCqId === cq.cqId;
 return (
 <tr
 key={cq.cqId}
 onClick={() => setExpandedCqId(isOpen ? null : cq.cqId)}
 className="hover:bg-ivory cursor-pointer align-top"
 >
 <td className="py-2.5 px-4 font-mono text-ink whitespace-nowrap">
 <span className="inline-flex items-center gap-1">
 {isOpen ? (
 <ChevronDown className="w-3.5 h-3.5 text-ink/60" />
 ) : (
 <ChevronRight className="w-3.5 h-3.5 text-ink/45" />
 )}
 <span>{cq.cqId}</span>
 </span>
 </td>
 <td className="py-2.5 px-4 text-ink/85">
 <div>{cq.question}</div>
 {isOpen && (
 <pre className="mt-2 p-2.5 rounded border border-ink/8 bg-ivory font-mono text-[11px] text-ink overflow-x-auto">
 {cq.sparql}
 </pre>
 )}
 </td>
 <td className="py-2.5 px-4 font-mono tabular-nums text-right text-ink">
 {cq.matchedCount}
 </td>
 <td className="py-2.5 px-4 whitespace-nowrap">
 <span
 className={`inline-flex items-center gap-1 font-mono font-medium ${
 cq.passed ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {cq.passed ? (
 <>
 <CheckCircle2 className="w-3.5 h-3.5" />
 <span>PASS</span>
 </>
 ) : (
 <>
 <XCircle className="w-3.5 h-3.5" />
 <span>FAIL</span>
 </>
 )}
 </span>
 </td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
 </div>
 )}

 {/* Golden Ontology Evaluation Report */}
 {state.latestGoldenEval && (
 <div className="bg-linen border border-ink/8 rounded-lg p-6 space-y-5">
 <div className="flex flex-wrap items-center justify-between gap-3">
 <div>
 <h3 className="font-display text-base font-semibold text-ink">
 Golden Ontology Evaluation Suite (v{state.latestGoldenEval.ontologyVersion})
 </h3>
 <p className="text-xs text-ink/60">
 9 adversarial &amp; quality categories: valid concepts, duplicates, homonyms,
 conflicting definitions, missing relations, invalid domain/range, unsupported
 inferences, deprecations, incomplete provenance.
 </p>
 </div>
 <span className="font-mono text-sm font-semibold tabular-nums text-sage">
 {state.latestGoldenEval.passedCases}/{state.latestGoldenEval.totalCases} Passed
 </span>
 </div>

 <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-ink/8 text-xs">
 <div>
 <div className="text-ink/60">Extraction Precision / Recall</div>
 <div className="mt-1 font-mono font-semibold tabular-nums text-ink">
 {state.latestGoldenEval.metrics.extractionPrecision}% /{' '}
 {state.latestGoldenEval.metrics.extractionRecall}%
 </div>
 </div>
 <div>
 <div className="text-ink/60">Entity Resolution / Dedup</div>
 <div className="mt-1 font-mono font-semibold tabular-nums text-ink">
 {state.latestGoldenEval.metrics.entityResolutionAccuracy}% /{' '}
 {state.latestGoldenEval.metrics.duplicateDetectionAccuracy}%
 </div>
 </div>
 <div>
 <div className="text-ink/60">OWL Consistency / SHACL</div>
 <div className="mt-1 font-mono font-semibold tabular-nums text-ink">
 {state.latestGoldenEval.metrics.ontologyConsistencyRate}% /{' '}
 {state.latestGoldenEval.metrics.shaclConformanceRate}%
 </div>
 </div>
 <div>
 <div className="text-ink/60">CQ Coverage / Regression</div>
 <div className="mt-1 font-mono font-semibold tabular-nums text-ink">
 {state.latestGoldenEval.metrics.competencyQuestionCoverage}% /{' '}
 {state.latestGoldenEval.metrics.regressionPassRate}%
 </div>
 </div>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-left text-xs">
 <thead className="bg-ivory text-ink/60 border-b border-ink/8">
 <tr>
 <th className="py-2.5 px-3 font-medium">Case</th>
 <th className="py-2.5 px-3 font-medium">Category</th>
 <th className="py-2.5 px-3 font-medium">Observed Result</th>
 <th className="py-2.5 px-3 font-medium">Gate</th>
 <th className="py-2.5 px-3 font-medium">Status</th>
 </tr>
 </thead>
 <tbody className="divide-y divide-ink/8">
 {state.latestGoldenEval.cases.map((c) => (
 <tr key={c.caseId}>
 <td className="py-2.5 px-3 font-mono text-ink whitespace-nowrap">
 {c.caseId}
 </td>
 <td className="py-2.5 px-3 text-ink font-medium">{c.title}</td>
 <td className="py-2.5 px-3 text-ink/72">{c.actualOutcome}</td>
 <td className="py-2.5 px-3 font-mono text-ink/60">
 {c.gateTriggered ?? '—'}
 </td>
 <td className="py-2.5 px-3 whitespace-nowrap">
 <span
 className={`inline-flex items-center gap-1 font-mono font-semibold ${
 c.passed ? 'text-sage' : 'text-terracotta'
 }`}
 >
 {c.passed ? (
 <>
 <CheckCircle2 className="w-3.5 h-3.5" />
 <span>PASS</span>
 </>
 ) : (
 <>
 <XCircle className="w-3.5 h-3.5" />
 <span>FAIL</span>
 </>
 )}
 </span>
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 )}
 </div>
 )}

 {/* ================================================================= */}
 {/* 4. ONTOLOGY EXPLORER (GRAPH + INSPECTOR + OWL/SHACL/SPARQL) */}
 {/* ================================================================= */}
 {activeTab === 'explorer' && (
 <div className="space-y-6">
 <div className="bg-linen border border-ink/8 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
 <div className="flex flex-wrap items-center gap-3">
 <label className="inline-flex items-center gap-2 text-xs">
 <span className="font-medium text-ink/72">Version</span>
 <select
 value={inspectedSnapshot.version}
 onChange={(e) => setExplorerVersion(e.target.value)}
 className="px-2.5 py-1.5 rounded-md border border-ink/8 bg-linen font-mono text-xs text-ink"
 >
 {state.versions.map((v) => (
 <option key={v.version} value={v.version}>
 v{v.version} ({v.status})
 </option>
 ))}
 </select>
 </label>

 <label className="inline-flex items-center gap-2 text-xs">
 <span className="font-medium text-ink/72">Module</span>
 <select
 value={explorerModuleFilter}
 onChange={(e) => setExplorerModuleFilter(e.target.value)}
 className="px-2.5 py-1.5 rounded-md border border-ink/8 bg-linen text-xs text-ink"
 >
 <option value="ALL">All Modules ({inspectedSnapshot.modules.length})</option>
 {inspectedSnapshot.modules.map((m) => (
 <option key={m} value={m}>
 {m}
 </option>
 ))}
 </select>
 </label>
 </div>

 <div className="relative w-full sm:w-64">
 <Search className="w-3.5 h-3.5 text-ink/45 absolute left-3 top-1/2 -translate-y-1/2" />
 <input
 type="text"
 value={explorerSearch}
 onChange={(e) => setExplorerSearch(e.target.value)}
 placeholder="Search class, URI, or module..."
 className="w-full pl-8 pr-3 py-1.5 rounded-md border border-ink/8 bg-ivory text-xs text-ink"
 />
 </div>
 </div>

 <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
 <div className="xl:col-span-8">
 <OntologyGraphCanvas
 classes={filteredExplorerClasses}
 objectProperties={inspectedSnapshot.tboxObjectProperties}
 selectedClassUri={selectedClass?.uri ?? null}
 onSelectClass={setSelectedClassUri}
 searchQuery={explorerSearch}
 />
 </div>

 <div className="xl:col-span-4 bg-linen border border-ink/8 rounded-lg p-5 space-y-4">
 {selectedClass ? (
 <>
 <div>
 <div className="text-[11px] font-mono text-sage">
 {selectedClass.uri} · v{selectedClass.introducedInVersion}
 </div>
 <h3 className="mt-0.5 font-display text-base font-semibold text-ink">
 {selectedClass.label}
 </h3>
 <p className="mt-1.5 text-xs text-ink/72 leading-relaxed">
 {selectedClass.comment}
 </p>
 </div>

 <div className="pt-3 border-t border-ink/8 space-y-2 text-xs">
 <div className="flex justify-between gap-2">
 <span className="text-ink/60">Module</span>
 <span className="font-medium text-ink">{selectedClass.module}</span>
 </div>
 <div className="flex justify-between gap-2">
 <span className="text-ink/60">rdfs:subClassOf</span>
 <span className="font-mono text-ink">
 {selectedClass.subClassOf.join(', ') || 'owl:Thing'}
 </span>
 </div>
 <div className="flex justify-between gap-2">
 <span className="text-ink/60">owl:disjointWith</span>
 <span className="font-mono text-ink text-right">
 {selectedClass.disjointWith.join(', ') || 'None'}
 </span>
 </div>
 <div className="flex justify-between gap-2">
 <span className="text-ink/60">W3C Alignment</span>
 <span className="font-mono text-ink">
 {selectedClass.equivalentStandards.join(', ') || 'Internal'}
 </span>
 </div>
 </div>

 <div className="pt-3 border-t border-ink/8 space-y-2">
 <div className="text-xs font-semibold text-ink">
 Connected Properties &amp; Rules
 </div>
 <div className="space-y-1.5 text-[11px]">
 {inspectedSnapshot.tboxObjectProperties
 .filter(
 (p) => p.domain === selectedClass.uri || p.range === selectedClass.uri
 )
 .map((p) => (
 <div key={p.uri} className="font-mono text-ink/85">
 {p.domain.replace('arbio:', '')} —{' '}
 <span className="text-sage font-semibold">
 {p.uri.replace('arbio:', '')}
 </span>{' '}
 → {p.range.replace('arbio:', '')}
 </div>
 ))}
 {inspectedSnapshot.tboxDataProperties
 .filter((dp) => dp.domain === selectedClass.uri)
 .map((dp) => (
 <div key={dp.uri} className="font-mono text-ink/72">
 {dp.uri} : {dp.datatype}
 </div>
 ))}
 {inspectedSnapshot.businessRules
 .filter((r) => r.appliesToClassUri === selectedClass.uri)
 .map((r) => (
 <div
 key={r.id}
 className="p-2 rounded bg-ivory border border-ink/8 text-ink/85"
 >
 <span className="font-semibold text-ink">{r.label}:</span>{' '}
 {r.action}
 </div>
 ))}
 </div>
 </div>
 </>
 ) : (
 <div className="text-xs text-ink/60">Select a class node to inspect details.</div>
 )}
 </div>
 </div>

 {/* Live Formalized Artifacts Viewer */}
 <div className="bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-4 py-3 border-b border-ink/8 flex flex-wrap items-center justify-between gap-3">
 <div className="flex items-center gap-1 p-0.5 bg-stone rounded-md">
 {(
 [
 ['owl', 'OWL 2 / RDF Turtle (.ttl)'],
 ['shacl', 'SHACL Shapes (.ttl)'],
 ['sparql', 'SPARQL Competency Questions'],
 ['docs', 'Ontology Docs (.md)'],
 ] as const
 ).map(([id, label]) => (
 <button
 key={id}
 type="button"
 onClick={() => setArtifactTab(id)}
 className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
 artifactTab === id
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {label}
 </button>
 ))}
 </div>

 <div className="flex items-center gap-3 text-xs text-ink/60">
 <span className="font-mono tabular-nums">
 {inspectedSnapshot.artifacts.tripleCount} RDF triples
 </span>
 <button
 type="button"
 onClick={() => handleCopyArtifact(artifactContent)}
 className="px-2.5 py-1.5 rounded border border-ink/8 bg-linen hover:bg-ivory text-ink/85 inline-flex items-center gap-1.5 cursor-pointer"
 >
 <ClipboardCopy className="w-3.5 h-3.5" />
 <span>{copiedArtifact ? 'Copied' : 'Copy'}</span>
 </button>
 </div>
 </div>

 <pre className="p-4 text-[11.5px] font-mono text-ink bg-ivory overflow-auto max-h-96 leading-relaxed">
 {artifactContent}
 </pre>
 </div>
 </div>
 )}

 {/* ================================================================= */}
 {/* 5. CHANGE MANAGEMENT (DIFF, IMPACT, GATE G9 APPROVAL, ROLLBACK) */}
 {/* ================================================================= */}
 {activeTab === 'changes' && (
 <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
 <div className="xl:col-span-7 space-y-6">
 {activeRun ? (
 <>
 <div className="bg-linen border border-ink/8 rounded-lg p-6 space-y-4">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <div>
 <h2 className="font-display text-base font-semibold text-ink">
 Semantic Diff: v{activeRun.diffAgainstBase.fromVersion} → v
 {activeRun.diffAgainstBase.toVersion}
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Recommended semver bump:{' '}
 <span className="font-mono font-semibold text-ink">
 {activeRun.diffAgainstBase.recommendedBump}
 </span>{' '}
 · Breaking changes:{' '}
 <span
 className={
 activeRun.diffAgainstBase.hasBreakingChanges
 ? 'text-terracotta font-semibold'
 : 'text-sage font-semibold'
 }
 >
 {activeRun.diffAgainstBase.hasBreakingChanges ? 'YES' : 'NONE'}
 </span>
 </p>
 </div>
 <div className="text-xs font-mono tabular-nums text-ink/72">
 +{activeRun.diffAgainstBase.addedCount} added ·{' '}
 {activeRun.diffAgainstBase.modifiedCount} modified ·{' '}
 {activeRun.diffAgainstBase.deprecatedCount} deprecated ·{' '}
 {activeRun.diffAgainstBase.removedCount} removed
 </div>
 </div>

 <div className="divide-y divide-ink/8 border-t border-ink/8">
 {activeRun.diffAgainstBase.items.length === 0 ? (
 <div className="py-4 text-xs text-ink/60">
 No structural TBox/SHACL additions in this run (all matched concepts
 reused).
 </div>
 ) : (
 activeRun.diffAgainstBase.items.map((item) => (
 <div
 key={`${item.entityType}-${item.uri}-${item.changeType}`}
 className="py-3 flex items-start justify-between gap-3 text-xs"
 >
 <div>
 <div className="font-mono font-medium text-ink">
 {item.entityType} · {item.uri}
 </div>
 <div className="text-ink/72 mt-0.5">{item.detail}</div>
 </div>
 <span
 className={`font-mono text-[11px] uppercase whitespace-nowrap ${
 item.changeType === 'added'
 ? 'text-sage'
 : item.changeType === 'removed'
 ? 'text-terracotta'
 : 'text-ochre'
 }`}
 >
 {item.changeType}
 </span>
 </div>
 ))
 )}
 </div>
 </div>

 <div className="bg-linen border border-ink/8 rounded-lg p-6 space-y-3">
 <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
 <GitCompare className="w-4 h-4 text-ink/72" />
 <span>Operational Agent Dependency Impact Analysis</span>
 </h3>
 <div className="divide-y divide-ink/8">
 {activeRun.diffAgainstBase.dependencyImpacts.map((imp) => (
 <div
 key={imp.consumerId}
 className="py-3 flex items-start justify-between gap-3 text-xs"
 >
 <div>
 <div className="font-semibold text-ink">{imp.consumerName}</div>
 <div className="text-ink/72 mt-0.5">{imp.summary}</div>
 </div>
 <span
 className={`font-mono text-[11px] whitespace-nowrap ${
 imp.severity === 'breaking'
 ? 'text-terracotta'
 : imp.severity === 'additive'
 ? 'text-sage'
 : 'text-ink/60'
 }`}
 >
 {imp.severity}
 </span>
 </div>
 ))}
 </div>
 </div>
 </>
 ) : (
 <div className="bg-linen border border-ink/8 rounded-lg p-8 text-center text-xs text-ink/60">
 Ingest a document in Knowledge Sources to inspect a live semantic diff and execute
 Gate G9 publication.
 </div>
 )}
 </div>

 <div className="xl:col-span-5 space-y-6">
 {activeRun && (
 <div className="bg-linen border border-ink/8 rounded-lg p-6 space-y-4">
 <div>
 <div className="text-xs font-mono text-ochre">
 Gate G9 · Stage 11 Human Ontological Commitment
 </div>
 <h3 className="mt-0.5 font-display text-base font-semibold text-ink">
 Steward &amp; Authority Approval
 </h3>
 <p className="mt-1 text-xs text-ink/60">
 &ldquo;Language models generate candidates; humans make commitments.&rdquo;
 Approving mints an immutable semantic version and syncs Cognee &amp; Qontext.
 </p>
 </div>

 {activeRun.status === 'published' ? (
 <div className="p-3 rounded-md bg-sage/12 border border-sage/35 text-xs text-sage">
 Published as immutable{' '}
 <span className="font-mono font-semibold">v{activeRun.publishedVersion}</span>{' '}
 by {activeRun.approval?.stewardName} &amp; {activeRun.approval?.authorityName}.
 </div>
 ) : (
 <div className="space-y-3 text-xs">
 <label className="block space-y-1">
 <span className="font-medium text-ink/85">
 Technical Ontology Steward
 </span>
 <input
 type="text"
 value={stewardName}
 onChange={(e) => setStewardName(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 />
 </label>
 <label className="block space-y-1">
 <span className="font-medium text-ink/85">Governance Authority</span>
 <input
 type="text"
 value={authorityName}
 onChange={(e) => setAuthorityName(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 />
 </label>
 <label className="block space-y-1">
 <span className="font-medium text-ink/85">Approval Rationale</span>
 <textarea
 rows={3}
 value={approvalRationale}
 onChange={(e) => setApprovalRationale(e.target.value)}
 className="w-full px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 />
 </label>

 <div className="flex items-center gap-2 pt-1">
 <button
 type="button"
 disabled={isBusy || activeRun.status === 'blocked_by_gate'}
 onClick={handleApproveAndPublish}
 className="flex-1 px-4 py-2 rounded-md bg-ink hover:bg-ink text-ivory text-xs font-semibold cursor-pointer disabled:opacity-50"
 >
 Approve &amp; Publish v{activeRun.targetVersionProposal}
 </button>
 <button
 type="button"
 disabled={isBusy}
 onClick={handleRejectRun}
 className="px-3.5 py-2 rounded-md border border-terracotta/30 bg-linen hover:bg-terracotta/10 text-terracotta text-xs font-medium cursor-pointer"
 >
 Reject
 </button>
 </div>
 </div>
 )}
 </div>
 )}

 <div className="bg-linen border border-ink/8 rounded-lg p-6 space-y-3">
 <h3 className="font-display text-sm font-semibold text-ink flex items-center gap-2">
 <GitBranch className="w-4 h-4 text-ink/72" />
 <span>Immutable Version Registry &amp; Rollback</span>
 </h3>
 <p className="text-xs text-ink/60">
 Approved ontology versions are never overwritten. Rollback non-destructively
 restores a historical snapshot and re-syncs runtime adapters.
 </p>

 <div className="divide-y divide-ink/8">
 {state.versions.map((ver) => {
 const isActive = ver.version === state.activeVersion;
 return (
 <div key={ver.version} className="py-3 space-y-1.5 text-xs">
 <div className="flex items-center justify-between gap-2">
 <div className="font-mono font-semibold text-ink">
 v{ver.version}{' '}
 <span
 className={`ml-1.5 font-sans font-medium ${
 isActive ? 'text-sage' : 'text-ink/60'
 }`}
 >
 {isActive ? '· Active' : `· ${ver.status}`}
 </span>
 </div>
 {!isActive && (
 <button
 type="button"
 disabled={isBusy}
 onClick={() => handleRollbackVersion(ver.version)}
 className="px-2.5 py-1 rounded border border-ink/8 bg-linen hover:bg-ivory text-ink/85 text-[11px] font-medium cursor-pointer"
 >
 Rollback to v{ver.version}
 </button>
 )}
 </div>
 <div className="text-ink/72">{ver.changeSummary}</div>
 <div className="text-[11px] text-ink/60 font-mono tabular-nums">
 {ver.tboxClasses.length} classes · {ver.shaclShapes.length} SHACL shapes ·{' '}
 {ver.competencyQuestions.length} CQs · {ver.publishedBy}
 </div>
 </div>
 );
 })}
 </div>
 </div>
 </div>
 </div>
 )}

 {/* ================================================================= */}
 {/* 6. ENGINEERING PRINCIPLES (BOOK KNOWLEDGE BASE) */}
 {/* ================================================================= */}
 {activeTab === 'principles' && (
 <div className="space-y-5">
 <div className="bg-linen border border-ink/8 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
 <div>
 <h2 className="font-display text-base font-semibold text-ink flex items-center gap-2">
 <BookOpen className="w-4 h-4 text-sage" />
 <span>Ontology Engineering Principles Knowledge Base</span>
 </h2>
 <p className="text-xs text-ink/60 mt-0.5">
 Distinguishes academic principles, W3C formal standards, and Arbio design
 decisions mapped directly to automated pipeline validation gates.
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 <div className="inline-flex items-center p-0.5 bg-stone rounded-md text-xs">
 {(
 [
 ['ALL', 'All'],
 ['academic_principle', 'Academic'],
 ['formal_standard', 'Formal Standard'],
 ['arbio_design_decision', 'Arbio Decision'],
 ] as const
 ).map(([val, label]) => (
 <button
 key={val}
 type="button"
 onClick={() => setPrincipleCategoryFilter(val)}
 className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
 principleCategoryFilter === val
 ? 'bg-linen text-ink shadow-xs'
 : 'text-ink/60 hover:text-ink'
 }`}
 >
 {label}
 </button>
 ))}
 </div>
 <input
 type="text"
 value={principleSearch}
 onChange={(e) => setPrincipleSearch(e.target.value)}
 placeholder="Filter principles..."
 className="px-3 py-1.5 rounded-md border border-ink/8 bg-ivory text-xs text-ink"
 />
 </div>
 </div>

 <div className="bg-linen border border-ink/8 rounded-lg divide-y divide-ink/8">
 {filteredPrinciples.map((p) => (
 <div key={p.principle_id} className="p-5 space-y-2">
 <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
 <div className="flex flex-wrap items-center gap-2 text-ink/60">
 <span className="font-mono font-semibold text-ink">{p.principle_id}</span>
 <span aria-hidden="true">·</span>
 <span>
 {p.chapter} ({p.page})
 </span>
 <span aria-hidden="true">·</span>
 <span className="text-sage font-medium">
 {p.principle_category.replace(/_/g, ' ')}
 </span>
 </div>
 <div className="font-mono text-[11px] text-ink/72">
 {p.linked_gate ? `Gate ${p.linked_gate} · ` : ''}
 Tests: {p.associated_test_cases.join(', ')}
 </div>
 </div>

 <h3 className="text-sm font-semibold text-ink">{p.title}</h3>
 <p className="text-xs text-ink/85 leading-relaxed">{p.description}</p>

 <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-[11.5px] text-ink/72">
 <div>
 <span className="font-semibold text-ink">Implementation Rule: </span>
 {p.implementation_rule}
 </div>
 <div>
 <span className="font-semibold text-ink">Automated Validation: </span>
 {p.automated_validation_rule}
 </div>
 <div>
 <span className="font-semibold text-ink">Acceptance Criteria: </span>
 {p.acceptance_criteria}
 </div>
 </div>
 </div>
 ))}
 </div>
 </div>
 )}

 {/* ================================================================= */}
 {/* 7. RUNTIME INTELLIGENCE (COGNEE / QONTEXT + LIVE AGENT PROOF) */}
 {/* ================================================================= */}
 {activeTab === 'runtime' && (
 <div className="space-y-6">
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 {state.runtimeSyncContracts.map((sync) => (
 <div
 key={sync.target}
 className="bg-linen border border-ink/8 rounded-lg p-5 space-y-2.5"
 >
 <div className="flex items-center justify-between gap-2">
 <div className="flex items-center gap-2">
 <Database className="w-4 h-4 text-sage" />
 <h3 className="font-display text-sm font-semibold text-ink">
 {sync.displayName}
 </h3>
 </div>
 <span className="font-mono text-xs font-semibold text-sage">
 Synced v{sync.syncedOntologyVersion}
 </span>
 </div>
 <div className="text-xs text-ink/72">{sync.notes}</div>
 <div className="pt-2 border-t border-ink/8 flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-ink/60">
 <span>Contract: {sync.contractVersion}</span>
 <span aria-hidden="true">·</span>
 <span>{sync.entitiesSynced} classes</span>
 <span aria-hidden="true">·</span>
 <span>{sync.relationsSynced} relations</span>
 <span aria-hidden="true">·</span>
 <span>{sync.rulesSynced} rules</span>
 <span aria-hidden="true">·</span>
 <span>hash:{sync.payloadHash.slice(0, 10)}</span>
 </div>
 </div>
 ))}
 </div>

 <div className="bg-linen border border-ink/8 rounded-lg p-6 space-y-4">
 <div>
 <div className="text-xs font-medium text-sage">
 Live Operational Proof · Active Canonical Ontology v{state.activeVersion}
 </div>
 <h2 className="mt-0.5 font-display text-base font-semibold text-ink">
 Test Operational Agent Against Published Ontology
 </h2>
 <p className="mt-1 text-xs text-ink/60">
 Compare how an operational agent handles a Smart Keybox lockout or winter heating
 SLA query before vs. after approving and publishing a new ontology version.
 </p>
 </div>

 <div className="flex flex-wrap items-center gap-2">
 {AGENT_QUERY_PRESETS.map((preset) => (
 <button
 key={preset.label}
 type="button"
 onClick={() => {
 setQueryAgentId(preset.agentId);
 setAgentQuestion(preset.question);
 void handleRunAgentQuery(preset.question, preset.agentId);
 }}
 className="px-3 py-1.5 rounded-md border border-ink/8 bg-ivory hover:bg-linen text-xs font-medium text-ink/85 cursor-pointer whitespace-nowrap"
 >
 Test: {preset.label}
 </button>
 ))}
 </div>

 <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
 <select
 value={queryAgentId}
 onChange={(e) => setQueryAgentId(e.target.value)}
 className="px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 >
 {state.runtimeConsumers.map((c) => (
 <option key={c.agentId} value={c.agentId}>
 {c.agentName}
 </option>
 ))}
 </select>
 <input
 type="text"
 value={agentQuestion}
 onChange={(e) => setAgentQuestion(e.target.value)}
 placeholder="Ask an operational scenario question..."
 className="md:col-span-2 px-3 py-2 rounded-md border border-ink/8 bg-linen text-ink"
 />
 <button
 type="button"
 disabled={isBusy}
 onClick={() => void handleRunAgentQuery()}
 className="px-4 py-2 rounded-md bg-ink hover:bg-ink/88 text-ivory text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
 >
 <Play className="w-3.5 h-3.5" />
 <span>Run Grounded Query</span>
 </button>
 </div>

 {latestQueryResult && (
 <div
 className={`p-4 rounded-md border space-y-3 text-xs ${
 latestQueryResult.grounded
 ? 'bg-sage/12 border-sage/35'
 : 'bg-ochre/12 border-ochre/40'
 }`}
 >
 <div className="flex flex-wrap items-center justify-between gap-2">
 <div className="font-semibold text-ink">
 {latestQueryResult.agentName} · Ontology v
 {latestQueryResult.ontologyVersionUsed}
 </div>
 <span
 className={`font-mono font-semibold ${
 latestQueryResult.grounded ? 'text-sage' : 'text-ochre'
 }`}
 >
 {latestQueryResult.usesNewlyPublishedKnowledge
 ? 'USES NEWLY PUBLISHED ONTOLOGY KNOWLEDGE'
 : latestQueryResult.grounded
 ? 'GROUNDED IN CANONICAL ONTOLOGY'
 : 'ESCALATED — MISSING CONCEPT'}
 </span>
 </div>

 <p className="text-ink leading-relaxed">
 {latestQueryResult.resolutionDecision}
 </p>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-ink/10">
 <div className="space-y-1.5">
 <div className="font-semibold text-ink">Matched Ontology Concepts</div>
 <div className="font-mono text-[11px] text-ink/85">
 {latestQueryResult.matchedConcepts.length > 0
 ? latestQueryResult.matchedConcepts
 .map((c) => `${c.uri} (v${c.introducedInVersion})`)
 .join(', ')
 : 'None'}
 </div>
 {latestQueryResult.appliedBusinessRules.length > 0 && (
 <div className="pt-1">
 <div className="font-semibold text-ink">Applied Business Rules</div>
 {latestQueryResult.appliedBusinessRules.map((r) => (
 <div key={r.id} className="text-[11px] text-ink/85 mt-0.5">
 {r.label}: {r.action}
 </div>
 ))}
 </div>
 )}
 </div>

 <div>
 <div className="font-semibold text-ink mb-1">SPARQL Retrieval Trace</div>
 <pre className="p-2.5 rounded bg-linen/80 border border-ink/10 font-mono text-[11px] text-ink overflow-auto">
 {latestQueryResult.sparqlTrace}
 </pre>
 </div>
 </div>
 </div>
 )}
 </div>

 <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
 <div className="xl:col-span-7 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8 flex items-center gap-2">
 <Layers className="w-4 h-4 text-ink/72" />
 <h3 className="font-display text-sm font-semibold text-ink">
 Operational Agents Consuming Canonical Ontology
 </h3>
 </div>
 <div className="divide-y divide-ink/8">
 {state.runtimeConsumers.map((agent) => (
 <div key={agent.agentId} className="p-4 space-y-1 text-xs">
 <div className="flex items-center justify-between gap-2">
 <span className="font-semibold text-ink">{agent.agentName}</span>
 <span className="font-mono text-sage tabular-nums">
 v{agent.activeOntologyVersion} · {agent.queryCount} queries
 </span>
 </div>
 <div className="text-ink/60">{agent.role}</div>
 <div className="text-[11px] font-mono text-ink/72">
 Modules: {agent.consumedModules.join(', ')}
 </div>
 </div>
 ))}
 </div>
 </div>

 <div className="xl:col-span-5 bg-linen border border-ink/8 rounded-lg overflow-hidden">
 <div className="px-5 py-3.5 border-b border-ink/8">
 <h3 className="font-display text-sm font-semibold text-ink">
 Stage 14 Outcome Feedback Queue
 </h3>
 </div>
 <div className="divide-y divide-ink/8">
 {state.feedbackSignals.slice(0, 8).map((fb) => (
 <div key={fb.id} className="p-4 space-y-1 text-xs">
 <div className="flex items-center justify-between gap-2 text-[11px]">
 <span className="font-mono font-medium text-ink">{fb.signalType}</span>
 <span
 className={`font-mono ${
 fb.status === 'resolved' ? 'text-sage' : 'text-ochre'
 }`}
 >
 {fb.status} · v{fb.ontologyVersion}
 </span>
 </div>
 <p className="text-ink/72">{fb.summary}</p>
 </div>
 ))}
 </div>
 </div>
 </div>
 </div>
 )}
 </div>
 </div>
 );
}
