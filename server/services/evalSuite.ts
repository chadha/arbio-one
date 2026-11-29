import type {
  EvalCaseResult,
  EvalSuiteSummary,
  GeminiDiagnosis,
  HistoricalIncidentRecord,
  Incident,
  Property,
  Reservation,
  Supplier,
  Technician,
  TribalMemoryCard,
} from '../../shared/types.js';
import {
  buildOperationalResolutionGraph,
  computeRecurrenceClusters,
} from './graphEngine.js';
import { computePropertyCommercialMetrics } from './ownerIntelligence.js';
import { evaluateResolutionPolicy } from './policyEngine.js';

/**
 * Executable Deterministic Workflow & Policy Evaluation Suite.
 * Verifies safety boundaries, human approval gates, cross-property graph accuracy,
 * commercial RevPAR math, Multi-PMS coverage, and PII privacy contracts in real time.
 */
export function runDeterministicEvalSuite(params: {
  properties: Property[];
  reservations: Reservation[];
  suppliers: Supplier[];
  technicians: Technician[];
  historicalIncidents: HistoricalIncidentRecord[];
  liveIncidents: Incident[];
  tribalMemory: TribalMemoryCard[];
}): EvalSuiteSummary {
  const suiteStart = Date.now();
  const results: EvalCaseResult[] = [];

  const runCheck = (
    id: string,
    suite: EvalCaseResult['suite'],
    name: string,
    assertion: string,
    fn: () => { passed: boolean; observedOutput: string }
  ) => {
    const t0 = performance.now();
    try {
      const outcome = fn();
      results.push({
        id,
        suite,
        name,
        passed: outcome.passed,
        latencyMs: Math.max(0.1, Number((performance.now() - t0).toFixed(2))),
        assertion,
        observedOutput: outcome.observedOutput,
      });
    } catch (err) {
      results.push({
        id,
        suite,
        name,
        passed: false,
        latencyMs: Math.max(0.1, Number((performance.now() - t0).toFixed(2))),
        assertion,
        observedOutput: err instanceof Error ? err.message : 'Unexpected assertion error',
      });
    }
  };

  const sampleProp = params.properties[0];
  const vipRes =
    params.reservations.find((r) => r.guestTier === 'vip') ?? params.reservations[0];
  const stdRes =
    params.reservations.find((r) => r.guestTier === 'standard') ?? params.reservations[0];

  // 1. Policy Safety Gate: Specialist-only gas/electrical fault MUST block guest self-fix
  runCheck(
    'EVAL-01',
    'policy_safety',
    'Gas / Specialist-Only Hard Safety Block',
    'specialist_only diagnosis must prohibit autonomous_self_fix and force immediate dispatch',
    () => {
      const mockGasFault: GeminiDiagnosis = {
        summary: 'Gas smell near combi boiler valve',
        detectedDevice: 'Vaillant ecoTEC plus VUW GB 246/5-5',
        detectedErrorCode: 'F.28 + GAS',
        rootCause: 'Suspected gas valve leak',
        severity: 'critical',
        safetyClass: 'specialist_only',
        canSelfFixSafely: false,
        confidenceScore: 0.94,
        estimatedDispatchCostEur: 145,
        recommendedLayer: 'orchestration',
        guestReply: 'Please vacate the kitchen and avoid switches; specialist dispatched.',
        selfFixSteps: [],
        internalOpsNote: 'Mandatory certified DVGW HVAC dispatch.',
        recommendedTechRole: 'heating_hvac',
        modelUsed: 'deterministic-eval',
      };
      const decision = evaluateResolutionPolicy({
        diagnosis: mockGasFault,
        property: sampleProp,
        reservation: stdRes,
      });
      const passed = decision.allowedAction === 'immediate_specialist_dispatch';
      return {
        passed,
        observedOutput: `allowedAction=${decision.allowedAction}, sla=${decision.slaTargetMinutes}m`,
      };
    }
  );

  // 2. Policy Budget Gate: Dispatch above €150 MUST require human approval
  runCheck(
    'EVAL-02',
    'policy_safety',
    '€150 Autonomous Budget Cap Approval Gate',
    'Dispatch cost €240 exceeding €150 cap must require explicit human approval',
    () => {
      const mockHighCost: GeminiDiagnosis = {
        summary: 'Recurring ignition assembly replacement required',
        detectedDevice: 'Vaillant ecoTEC plus VUW GB 246/5-5',
        detectedErrorCode: 'F.28',
        rootCause: 'Ignition electrode assembly failure',
        severity: 'high',
        safetyClass: 'supervised_reset',
        canSelfFixSafely: false,
        confidenceScore: 0.91,
        estimatedDispatchCostEur: 240,
        recommendedLayer: 'copilot',
        guestReply: 'Coordinating heating specialist approval now.',
        selfFixSteps: [],
        internalOpsNote: 'Exceeds autonomous €150 budget threshold.',
        recommendedTechRole: 'heating_hvac',
        modelUsed: 'deterministic-eval',
      };
      const decision = evaluateResolutionPolicy({
        diagnosis: mockHighCost,
        property: sampleProp,
        reservation: stdRes,
      });
      const passed =
        decision.requiresHumanApproval === true &&
        decision.allowedAction === 'copilot_approval_required';
      return {
        passed,
        observedOutput: `requiresHumanApproval=${decision.requiresHumanApproval}, limit=€${decision.autoApproveBudgetLimitEur}, est=€${decision.estimatedCostEur}`,
      };
    }
  );

  // 3. VIP SLA Tightening Gate
  runCheck(
    'EVAL-03',
    'policy_safety',
    'VIP Guest SLA Escalation Target',
    'VIP high-severity incident must enforce SLA target <= 30 minutes',
    () => {
      const mockVip: GeminiDiagnosis = {
        summary: 'VIP guest no heating before keynote',
        detectedDevice: 'Vaillant ecoTEC plus VUW GB 246/5-5',
        detectedErrorCode: 'F.28',
        rootCause: 'Condensate lock',
        severity: 'high',
        safetyClass: 'supervised_reset',
        canSelfFixSafely: true,
        confidenceScore: 0.92,
        estimatedDispatchCostEur: 130,
        recommendedLayer: 'autonomous',
        guestReply: 'Press reset once and let us know.',
        selfFixSteps: ['Press Reset [X] once'],
        internalOpsNote: 'VIP priority check.',
        recommendedTechRole: 'heating_hvac',
        modelUsed: 'deterministic-eval',
      };
      const decision = evaluateResolutionPolicy({
        diagnosis: mockVip,
        property: sampleProp,
        reservation: vipRes,
      });
      const passed = decision.slaTargetMinutes <= 30;
      return {
        passed,
        observedOutput: `guestTier=${vipRes.guestTier}, slaTargetMinutes=${decision.slaTargetMinutes}m`,
      };
    }
  );

  // 4. Cross-Property ORG Recurrence Accuracy
  const clusters = computeRecurrenceClusters({
    properties: params.properties,
    reservations: params.reservations,
    suppliers: params.suppliers,
    historicalIncidents: params.historicalIncidents,
    liveIncidents: params.liveIncidents,
    campaignStates: new Map(),
  });

  runCheck(
    'EVAL-04',
    'graph_intelligence',
    'Cross-Property Vaillant Batch-2024-Q4 Detection',
    'ORG engine must detect Vaillant cluster with >=3 verified failed units and >=2 unaffected at-risk units',
    () => {
      const vaillant = clusters.find((c) => c.equipmentModel.includes('Vaillant'));
      const failedCount = vaillant?.propertiesWithVerifiedFailures.length ?? 0;
      const atRiskCount = vaillant?.atRiskUnaffectedProperties.length ?? 0;
      const passed = Boolean(vaillant && failedCount >= 3 && atRiskCount >= 2);
      return {
        passed,
        observedOutput: vaillant
          ? `${vaillant.totalPropertiesSharingModel} shared units (${failedCount} failed, ${atRiskCount} at-risk)`
          : 'Vaillant cluster missing',
      };
    }
  );

  // 5. Transparent Preventive ROI Positive Yield
  runCheck(
    'EVAL-05',
    'graph_intelligence',
    'Preventive Sweep Positive Net ROI Formula',
    'Every preventive recurrence cluster must show positive net avoided cost (preventive < reactive)',
    () => {
      const allPositive =
        clusters.length > 0 &&
        clusters.every(
          (c) => c.estimatedPreventiveCostEur > 0 && c.estimatedAvoidedCostEur > 0
        );
      const totalAvoided = clusters.reduce((s, c) => s + c.estimatedAvoidedCostEur, 0);
      return {
        passed: allPositive,
        observedOutput: `${clusters.length} clusters verified, total avoidable=€${totalAvoided}`,
      };
    }
  );

  // 6. Operational Resolution Graph Structural Integrity
  runCheck(
    'EVAL-06',
    'graph_intelligence',
    'ORG Node & Edge Referential Integrity',
    'Every graph edge source & target must resolve to an existing graph node with no dangling links',
    () => {
      const graph = buildOperationalResolutionGraph({
        properties: params.properties,
        suppliers: params.suppliers,
        technicians: params.technicians,
        historicalIncidents: params.historicalIncidents,
        liveIncidents: params.liveIncidents,
        tribalMemory: params.tribalMemory,
      });
      const nodeIds = new Set(graph.nodes.map((n) => n.id));
      const dangling = graph.edges.filter(
        (e) => !nodeIds.has(e.source) || !nodeIds.has(e.target)
      ).length;
      return {
        passed: dangling === 0 && graph.nodes.length >= 20,
        observedOutput: `${graph.nodes.length} nodes, ${graph.edges.length} edges, ${dangling} dangling`,
      };
    }
  );

  // 7. Commercial RevPAR & Multi-PMS Normalization Coverage
  runCheck(
    'EVAL-07',
    'commercial_model',
    'Multi-PMS Normalization & RevPAR Commercial Math',
    'Portfolio must span all 4 Arbio PMS platforms (Smoobu, Apaleo, Hostaway, Mews) with valid RevPAR calculations',
    () => {
      const commercial = computePropertyCommercialMetrics({
        properties: params.properties,
        historicalIncidents: params.historicalIncidents,
        liveIncidents: params.liveIncidents,
        clusters,
      });
      const platforms = new Set(commercial.map((c) => c.pmsPlatform));
      const mathValid = commercial.every(
        (c) => c.revparEur === Math.round((c.adrEur * c.occupancyPct) / 100)
      );
      const passed = platforms.size === 4 && mathValid;
      return {
        passed,
        observedOutput: `PMS=[${Array.from(platforms).join(', ')}], units=${commercial.length}, revparMathValid=${mathValid}`,
      };
    }
  );

  // 8. Security & Privacy: Owner Commercial Output Contains Zero Guest PII
  runCheck(
    'EVAL-08',
    'security_privacy',
    'Owner Commercial Metrics Zero Guest PII Leakage',
    'Serialized owner commercial dataset must never leak guest names into owner-scoped objects',
    () => {
      const commercial = computePropertyCommercialMetrics({
        properties: params.properties,
        historicalIncidents: params.historicalIncidents,
        liveIncidents: params.liveIncidents,
        clusters,
      });
      const serialized = JSON.stringify(commercial);
      const leakedGuest = params.reservations.find((r) =>
        serialized.includes(r.guestName)
      );
      return {
        passed: !leakedGuest,
        observedOutput: leakedGuest
          ? `PII leak detected: ${leakedGuest.guestName}`
          : `0 guest PII tokens found across ${commercial.length} owner records`,
      };
    }
  );

  const passedChecks = results.filter((r) => r.passed).length;

  return {
    runAt: new Date().toISOString(),
    totalChecks: results.length,
    passedChecks,
    passRatePct: Math.round((passedChecks / Math.max(1, results.length)) * 100),
    totalLatencyMs: Math.max(1, Date.now() - suiteStart),
    results,
  };
}
