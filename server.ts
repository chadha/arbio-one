import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import type {
  Incident,
  OnboardingGapScanResult,
  PmsPlatform,
  Property,
  TribalMemoryCard,
} from './shared/types.ts';
import {
  answerExecutivePortfolioQuestion,
  answerOwnerCommercialQuestionWithGemini,
  diagnoseIncidentWithGemini,
  draftTribalMemoryWithGemini,
  evaluateGuestFollowUpWithGemini,
  scanAcquiredPropertyGapsWithGemini,
} from './server/services/gemini.ts';
import { runDeterministicEvalSuite } from './server/services/evalSuite.ts';
import { memoryService } from './services/MemoryService.ts';
import { computePropertyCommercialMetrics } from './server/services/ownerIntelligence.ts';
import {
  getProviderStatuses,
  markProviderCallError,
  markProviderCallSuccess,
  searchTavilyTroubleshooting,
  synthesizeGradiumVoice,
} from './server/services/partners.ts';
import { evaluateResolutionPolicy } from './server/services/policyEngine.ts';
import { opsStore } from './server/store.ts';
import { v1Router } from './server/routes/v1Router.ts';
import { whatsappRouter } from './server/liveDemo/whatsappRouter.ts';
import { conflictRealtimeHub } from './server/conflict/realtimeHub.ts';
import { conflictStore } from './server/conflict/conflictStore.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(
    express.json({
      limit: '12mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf-8');
      },
    })
  );
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(distDir, 'index.html')));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'arbio-one',
      mode: isProd ? 'production' : 'development',
      timestamp: new Date().toISOString(),
    });
  });
  app.use('/api/whatsapp', whatsappRouter);
  app.use('/api/v1', v1Router);
  const diagramsDir = path.resolve(process.cwd(), 'docs', 'diagrams');
  app.use('/diagrams', express.static(diagramsDir));
  app.use('/docs/diagrams', express.static(diagramsDir));

  const getCognitiveMemoryStatus = (
    graph = opsStore.getOperationalGraph()
  ) =>
    memoryService.getStatus({
      tribalMemory: opsStore.tribalMemory,
      incidents: opsStore.incidents,
      graph,
    });

  // 1. Bootstrap full Arbio Intelligence workspace state
  app.get('/api/bootstrap', (_req, res) => {
    const clusters = opsStore.getRecurrenceClusters();
    const graph = opsStore.getOperationalGraph();
    const commercialMetrics = computePropertyCommercialMetrics({
      properties: opsStore.properties,
      historicalIncidents: opsStore.historicalIncidents,
      liveIncidents: opsStore.incidents,
      clusters,
    });
    const evalSummary = runDeterministicEvalSuite({
      properties: opsStore.properties,
      reservations: opsStore.reservations,
      suppliers: opsStore.suppliers,
      technicians: opsStore.technicians,
      historicalIncidents: opsStore.historicalIncidents,
      liveIncidents: opsStore.incidents,
      tribalMemory: opsStore.tribalMemory,
    });

    res.json({
      providers: getProviderStatuses(),
      cognitiveMemory: getCognitiveMemoryStatus(graph),
      buildings: opsStore.buildings,
      teams: opsStore.teams,
      properties: opsStore.properties,
      reservations: opsStore.reservations,
      suppliers: opsStore.suppliers,
      technicians: opsStore.technicians,
      historicalIncidents: opsStore.historicalIncidents,
      tribalMemory: opsStore.tribalMemory,
      incidents: opsStore.incidents,
      workOrders: opsStore.workOrders,
      knowledgeRecords: opsStore.knowledgeRecords,
      preventiveRecommendations: opsStore.preventiveRecommendations,
      auditEvents: opsStore.auditEvents.slice(0, 60),
      preventiveTickets: opsStore.preventiveTickets,
      scenarios: opsStore.getDemoScenarios(),
      graph,
      clusters,
      commercialMetrics,
      evalSummary,
      analytics: opsStore.getAnalyticsSummary(),
      resolutionAnalytics: opsStore.getResolutionAnalytics(),
    });
  });

  // 1a. Live Cognitive Memory Status (Cognee Cloud + ORG)
  app.get('/api/memory/status', (_req, res) => {
    res.json({
      cognitiveMemory: getCognitiveMemoryStatus(),
      providers: getProviderStatuses(),
    });
  });

  // 1a-ii. Fetch Organizational Playbook via MemoryService (Cognee Cloud + ORG)
  app.get('/api/memory/playbook', async (req, res) => {
    try {
      const propertyId = typeof req.query.propertyId === 'string' ? req.query.propertyId.trim() : '';
      const query = typeof req.query.query === 'string' ? req.query.query.trim() : '';
      const property =
        (propertyId ? opsStore.getProperty(propertyId) : undefined) ?? opsStore.properties[0];
      if (!property) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const playbookResult = await memoryService.fetchOrganizationalPlaybook({
        query: query || `${property.code} troubleshooting playbook`,
        property,
        localPlaybooks: opsStore.tribalMemory,
      });

      res.json({
        propertyCode: property.code,
        ...playbookResult,
        cognitiveMemory: getCognitiveMemoryStatus(),
        providers: getProviderStatuses(),
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Failed to fetch organizational playbook.';
      res.status(500).json({ error: msg });
    }
  });

  // 1b. Owner Commercial Intelligence Copilot (The Second Conversation: Operations -> RevPAR & Owner Retention)
  app.post('/api/owner/query', async (req, res) => {
    const startMs = Date.now();
    try {
      const propertyId = typeof req.body?.propertyId === 'string' ? req.body.propertyId.trim() : '';
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!propertyId || !question || question.length > 500) {
        res.status(400).json({ error: 'propertyId and a concise owner question (1-500 chars) are required.' });
        return;
      }

      const property = opsStore.getProperty(propertyId);
      if (!property) {
        res.status(404).json({ error: 'Property not found in portfolio.' });
        return;
      }

      const clusters = opsStore.getRecurrenceClusters();
      const allCommercial = computePropertyCommercialMetrics({
        properties: opsStore.properties,
        historicalIncidents: opsStore.historicalIncidents,
        liveIncidents: opsStore.incidents,
        clusters,
      });
      const metrics = allCommercial.find((m) => m.propertyId === property.id);
      if (!metrics) {
        res.status(404).json({ error: 'Commercial metrics unavailable for property.' });
        return;
      }

      const matchedCluster = clusters.find((c) =>
        property.assets.some((a) => a.model === c.equipmentModel)
      );

      const response = await answerOwnerCommercialQuestionWithGemini({
        question,
        property,
        metrics,
        historicalIncidents: opsStore.historicalIncidents,
        matchedCluster,
      });

      markProviderCallSuccess('Google Gemini');

      await opsStore.recordEvent({
        incidentId: `OWN-${property.code}`,
        propertyCode: property.code,
        district: property.district,
        eventType: 'pattern_detected',
        actor: `Owner Copilot (${response.modelUsed})`,
        latencyMs: Date.now() - startMs,
        detail: `Owner commercial query answered for ${property.code} (RevPAR €${metrics.revparEur} vs €${metrics.districtPeerRevparEur} peer)`,
      });

      res.json({
        ownerAnswer: response,
        commercialMetrics: allCommercial,
        providers: getProviderStatuses(),
        analytics: opsStore.getAnalyticsSummary(),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to answer owner commercial query.';
      markProviderCallError('Google Gemini', msg);
      console.error('[POST /api/owner/query]', error);
      res.status(500).json({ error: msg });
    }
  });

  // 1c. Live Executable Deterministic Workflow & Policy Evaluation Suite
  app.post('/api/evals/run', (_req, res) => {
    const evalSummary = runDeterministicEvalSuite({
      properties: opsStore.properties,
      reservations: opsStore.reservations,
      suppliers: opsStore.suppliers,
      technicians: opsStore.technicians,
      historicalIncidents: opsStore.historicalIncidents,
      liveIncidents: opsStore.incidents,
      tribalMemory: opsStore.tribalMemory,
    });
    res.json({ evalSummary });
  });

  // 2. Executive Business Intelligence Query (Gemini reasoning over the Operational Resolution Graph)
  app.post('/api/intelligence/query', async (req, res) => {
    const startMs = Date.now();
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!question || question.length > 500) {
        res.status(400).json({ error: 'Provide a concise executive question (1-500 characters).' });
        return;
      }

      const clusters = opsStore.getRecurrenceClusters();
      const answer = await answerExecutivePortfolioQuestion({
        question,
        clusters,
        historicalIncidents: opsStore.historicalIncidents,
        liveIncidents: opsStore.incidents,
        properties: opsStore.properties,
      });

      markProviderCallSuccess('Google Gemini');

      await opsStore.recordEvent({
        incidentId: 'PORTFOLIO-ORG',
        propertyCode: 'BER-ALL',
        district: 'Berlin Portfolio',
        eventType: 'pattern_detected',
        actor: `Gemini (${answer.modelUsed})`,
        latencyMs: Date.now() - startMs,
        detail: `Executive ORG query answered: "${question.slice(0, 75)}"`,
      });

      res.json({
        answer,
        providers: getProviderStatuses(),
        analytics: opsStore.getAnalyticsSummary(),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to execute portfolio query.';
      markProviderCallError('Google Gemini', message);
      console.error('[POST /api/intelligence/query]', error);
      res.status(500).json({ error: message });
    }
  });

  // 3. Approve or Reject a Portfolio Preventive Maintenance Campaign
  app.post('/api/predictive/:clusterId/action', async (req, res) => {
    try {
      const decision = req.body?.decision;
      if (decision !== 'approve' && decision !== 'reject') {
        res.status(400).json({ error: 'decision must be "approve" or "reject".' });
        return;
      }

      const result = await opsStore.executePreventiveCampaignAction(
        req.params.clusterId,
        decision
      );

      res.json({
        cluster: result.cluster,
        ticket: result.ticket,
        clusters: opsStore.getRecurrenceClusters(),
        preventiveTickets: opsStore.preventiveTickets,
        graph: opsStore.getOperationalGraph(),
        analytics: opsStore.getAnalyticsSummary(),
        providers: getProviderStatuses(),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to update preventive campaign.';
      res.status(400).json({ error: msg });
    }
  });

  // 4. Create & Triage a new guest incident (Gemini Multimodal + Cognee ORG + Tavily + Policy + ClickHouse)
  app.post('/api/incidents/triage', async (req, res) => {
    const startMs = Date.now();
    try {
      const { propertyId, reservationId, guestMessage, imageUrl, imageDataUrl, channel } =
        req.body as {
          propertyId?: string;
          reservationId?: string;
          guestMessage?: string;
          imageUrl?: string;
          imageDataUrl?: string;
          channel?: 'chat' | 'voice' | 'photo';
        };

      if (!propertyId || !guestMessage || typeof guestMessage !== 'string' || !guestMessage.trim()) {
        res.status(400).json({ error: 'propertyId and a non-empty guestMessage are required.' });
        return;
      }

      const property = opsStore.getProperty(propertyId);
      if (!property) {
        res.status(404).json({ error: 'Property not found in Arbio portfolio.' });
        return;
      }

      const reservation =
        (reservationId ? opsStore.getReservation(reservationId) : undefined) ??
        opsStore.reservations.find((r) => r.propertyId === property.id) ??
        opsStore.reservations[0];

      const incidentId = opsStore.nextIncidentId();
      const nowIso = new Date().toISOString();

      await opsStore.recordEvent({
        incidentId,
        propertyCode: property.code,
        district: property.district,
        eventType: 'incident_created',
        actor: `Guest (${reservation.guestName})`,
        latencyMs: 35,
        detail: `New ${channel ?? 'chat'} report at ${property.code}: "${guestMessage.slice(0, 90)}"`,
      });

      // Parallel retrieval: MemoryService.fetchOrganizationalPlaybook (Cognee Cloud + ORG) & Tavily
      const [playbookLookup, tavilyEvidence] = await Promise.all([
        memoryService.fetchOrganizationalPlaybook({
          query: guestMessage,
          property,
          localPlaybooks: opsStore.tribalMemory,
        }),
        searchTavilyTroubleshooting(guestMessage, property),
      ]);
      const memoryEvidence = playbookLookup.evidence;

      const clusters = opsStore.getRecurrenceClusters();
      const propertyModels = new Set(property.assets.map((a) => a.model));
      const matchedCluster = clusters.find((c) => propertyModels.has(c.equipmentModel));

      const graphEvidence = matchedCluster
        ? [
            {
              id: `org-cluster-${matchedCluster.id}`,
              source: 'ResolutionGraph' as const,
              title: `ORG Cross-Property Pattern · ${matchedCluster.equipmentModel}`,
              snippet: `${matchedCluster.totalPropertiesSharingModel} Berlin units share this equipment (${matchedCluster.batchTag}); ${matchedCluster.propertiesWithVerifiedFailures.length} have verified historical incidents (€${matchedCluster.historicalTotalSpendEur} total spend). Dominant root cause: ${matchedCluster.dominantRootCause}`,
              confidence: matchedCluster.confidenceScore,
              liveApi: false,
              epistemicStatus: 'dataset_derived' as const,
            },
          ]
        : [];

      const combinedEvidence = [...memoryEvidence, ...graphEvidence, ...tavilyEvidence];

      const diagnosis = await diagnoseIncidentWithGemini({
        guestMessage: guestMessage.trim(),
        property,
        reservation,
        evidence: combinedEvidence,
        imageUrl,
        imageDataUrl,
      });

      markProviderCallSuccess('Google Gemini');
      const triageLatencyMs = Date.now() - startMs;

      await opsStore.recordEvent({
        incidentId,
        propertyCode: property.code,
        district: property.district,
        eventType: 'ai_triaged',
        actor: `Gemini (${diagnosis.modelUsed})`,
        latencyMs: triageLatencyMs,
        detail: `Detected ${diagnosis.detectedDevice} (${diagnosis.detectedErrorCode}) · ${diagnosis.safetyClass}`,
      });

      const policy = evaluateResolutionPolicy({ diagnosis, property, reservation });

      await opsStore.recordEvent({
        incidentId,
        propertyCode: property.code,
        district: property.district,
        eventType: 'policy_gated',
        actor: 'Resolution Policy Engine',
        latencyMs: 12,
        detail: `Decision: ${policy.allowedAction} (Cap €${policy.autoApproveBudgetLimitEur}, SLA ${policy.slaTargetMinutes}m)`,
      });

      const initialStatus =
        policy.allowedAction === 'autonomous_self_fix'
          ? 'self_fix_guided'
          : policy.requiresHumanApproval
            ? 'awaiting_approval'
            : 'escalated';

      const initialLifecycleState =
        policy.allowedAction === 'autonomous_self_fix'
          ? ('AwaitingVerification' as const)
          : policy.requiresHumanApproval
            ? ('HumanEscalation' as const)
            : ('InProgress' as const);

      const incident: Incident = {
        id: incidentId,
        title: `${diagnosis.detectedDevice} — ${diagnosis.detectedErrorCode}`,
        propertyId: property.id,
        buildingId: property.buildingId,
        reservationId: reservation.id,
        status: initialStatus,
        lifecycleState: initialLifecycleState,
        lifecycleHistory: [
          {
            from: null,
            to: 'Delegated',
            actor: `Guest (${reservation.guestName})`,
            reason: `Delegated via ${channel ?? 'chat'}.`,
            timestamp: nowIso,
          },
          {
            from: 'Delegated',
            to: 'Understood',
            actor: 'CustomerUnderstandingAgent',
            reason: `Understood ${diagnosis.detectedDevice} (${diagnosis.detectedErrorCode}).`,
            timestamp: nowIso,
          },
          {
            from: 'Understood',
            to: 'Investigating',
            actor: 'ContextIntelligenceAgent',
            reason: `Retrieved ${combinedEvidence.length} context & memory sources for ${property.code}.`,
            timestamp: nowIso,
          },
          {
            from: 'Investigating',
            to: initialLifecycleState === 'HumanEscalation' ? 'HumanEscalation' : 'Coordinating',
            actor: 'ResolutionCoordinatorAgent',
            reason: policy.rationale,
            timestamp: new Date().toISOString(),
          },
          ...(initialLifecycleState !== 'HumanEscalation'
            ? [
                {
                  from: 'Coordinating' as const,
                  to: initialLifecycleState,
                  actor: 'ResolutionCoordinatorAgent',
                  reason:
                    initialLifecycleState === 'InProgress'
                      ? 'Dispatched field specialist work order.'
                      : 'Guided safe self-service instructions delivered; awaiting customer confirmation.',
                  timestamp: new Date().toISOString(),
                },
              ]
            : []),
        ],
        severity: diagnosis.severity,
        createdAt: nowIso,
        updatedAt: new Date().toISOString(),
        deflectedAutonomously: false,
        customerConfirmed: false,
        reopenCount: 0,
        firstResponseSeconds: Math.max(1, Math.round(triageLatencyMs / 1000)),
        messages: [
          {
            id: `msg-${Date.now()}-guest`,
            sender: 'guest',
            text: guestMessage.trim(),
            timestamp: nowIso,
            imageUrl: imageDataUrl || imageUrl,
            channel: channel ?? (imageDataUrl || imageUrl ? 'photo' : 'chat'),
          },
          {
            id: `msg-${Date.now() + 1}-ai`,
            sender: 'arbio_ai',
            text: diagnosis.guestReply,
            timestamp: new Date().toISOString(),
            channel: 'chat',
            audioReady: true,
          },
        ],
        evidence: combinedEvidence,
        diagnosis,
        policy,
      };

      opsStore.incidents.unshift(incident);
      opsStore.appendAuditEvent({
        incidentId,
        propertyId: property.id,
        action: `lifecycle_${initialLifecycleState.toLowerCase()}`,
        actor: 'ResolutionCoordinatorAgent',
        actorRole: 'system',
        fromState: 'Delegated',
        toState: initialLifecycleState,
        detail: `${diagnosis.detectedDevice} (${diagnosis.detectedErrorCode}) — ${policy.rationale}`,
      });

      // Compute cross-property portfolio correlation AFTER inserting incident so counts stay live
      const correlation = opsStore.correlateIncidentAcrossPortfolio(incident, property);
      if (correlation) {
        incident.portfolioCorrelation = correlation;
        await opsStore.recordEvent({
          incidentId,
          propertyCode: property.code,
          district: property.district,
          eventType: 'pattern_detected',
          actor: 'Operational Resolution Graph',
          latencyMs: 15,
          detail: correlation.headline,
        });
      }

      if (policy.allowedAction === 'immediate_specialist_dispatch') {
        const ticket = opsStore.createOrUpdateTicketForIncident(
          incident,
          property,
          'Safety policy blocked guest self-fix; specialist dispatched automatically.'
        );
        await opsStore.recordEvent({
          incidentId,
          propertyCode: property.code,
          district: property.district,
          eventType: 'ticket_escalated',
          actor: 'Ticket Orchestrator',
          latencyMs: 28,
          detail: `Dispatched ${ticket.ownerName} (${ticket.ownerCompany}), ETA ${ticket.etaMinutes}m.`,
        });
      } else if (policy.allowedAction === 'autonomous_self_fix') {
        await opsStore.recordEvent({
          incidentId,
          propertyCode: property.code,
          district: property.district,
          eventType: 'self_fix_sent',
          actor: 'Arbio Autonomous Guide',
          latencyMs: 18,
          detail: `Sent ${diagnosis.selfFixSteps.length} verified safe self-fix steps to guest.`,
        });
      }

      opsStore.persist();
      const graph = opsStore.getOperationalGraph();
      res.json({
        incident,
        workOrders: opsStore.workOrders,
        auditEvents: opsStore.auditEvents.slice(0, 60),
        graph,
        clusters: opsStore.getRecurrenceClusters(),
        analytics: opsStore.getAnalyticsSummary(),
        resolutionAnalytics: opsStore.getResolutionAnalytics(),
        providers: getProviderStatuses(),
        cognitiveMemory: getCognitiveMemoryStatus(graph),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to triage guest incident.';
      markProviderCallError('Google Gemini', message);
      console.error('[POST /api/incidents/triage]', error);
      res.status(500).json({ error: message });
    }
  });

  // 5. Guest follow-up reply
  app.post('/api/incidents/:id/reply', async (req, res) => {
    const startMs = Date.now();
    try {
      const incident = opsStore.getIncident(req.params.id);
      if (!incident) {
        res.status(404).json({ error: 'Incident not found.' });
        return;
      }

      const { message, channel } = req.body as { message?: string; channel?: 'chat' | 'voice' };
      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'A non-empty message is required.' });
        return;
      }

      const property = opsStore.getProperty(incident.propertyId);
      const reservation = opsStore.getReservation(incident.reservationId);
      if (!property || !reservation) {
        res.status(404).json({ error: 'Associated property or reservation missing.' });
        return;
      }

      incident.messages.push({
        id: `msg-${Date.now()}-guest`,
        sender: 'guest',
        text: message.trim(),
        timestamp: new Date().toISOString(),
        channel: channel ?? 'chat',
      });

      const evaluation = await evaluateGuestFollowUpWithGemini({
        incident,
        property,
        reservation,
        latestGuestMessage: message.trim(),
      });
      markProviderCallSuccess('Google Gemini');

      incident.messages.push({
        id: `msg-${Date.now() + 1}-ai`,
        sender: 'arbio_ai',
        text: evaluation.guestReply,
        timestamp: new Date().toISOString(),
        channel: 'chat',
        audioReady: true,
      });

      if (evaluation.outcome === 'resolved_by_guest') {
        const nowIso = new Date().toISOString();
        incident.status = 'resolved';
        incident.resolvedAt = nowIso;
        incident.updatedAt = nowIso;
        incident.resolutionMinutes = Math.max(
          2,
          Math.round((Date.now() - new Date(incident.createdAt).getTime()) / 60000)
        );
        incident.deflectedAutonomously = !incident.ticket;
        if (incident.ticket) {
          incident.ticket.status = 'completed';
          incident.ticket.updatedAt = nowIso;
        }

        const savingsEur = !incident.ticket
          ? incident.diagnosis?.estimatedDispatchCostEur ?? 120
          : 0;

        const outcomeSync = await memoryService.mapResolutionToMemory({
          incident,
          property,
          verificationNote: incident.deflectedAutonomously
            ? `Guest confirmed autonomous self-fix resolution. Avoided €${savingsEur} dispatch.`
            : 'Guest confirmed technician repair resolved the issue.',
          savingsEur,
        });

        await opsStore.recordEvent({
          incidentId: incident.id,
          propertyCode: property.code,
          district: property.district,
          eventType: 'resolved',
          actor: incident.deflectedAutonomously
            ? 'Autonomous Resolution Engine'
            : 'Arbio Field Ops + Copilot',
          latencyMs: Date.now() - startMs,
          estimatedSavingsEur: savingsEur,
          detail: `${
            incident.deflectedAutonomously
              ? `Guest confirmed fix autonomously. Avoided €${savingsEur} technician dispatch.`
              : 'Guest verified physical technician repair completed.'
          } ${outcomeSync.message}`,
        });
      } else if (evaluation.outcome === 'escalate_to_technician') {
        const requiresBudgetApproval =
          (incident.policy?.estimatedCostEur ?? 0) >
          (incident.policy?.autoApproveBudgetLimitEur ?? 150);

        if (requiresBudgetApproval && !incident.ticket) {
          incident.status = 'awaiting_approval';
          incident.updatedAt = new Date().toISOString();
          incident.messages.push({
            id: `msg-${Date.now() + 2}-sys`,
            sender: 'system',
            text: `Escalation paused at Policy Gate: Estimated specialist fee (€${incident.policy?.estimatedCostEur}) exceeds €${incident.policy?.autoApproveBudgetLimitEur} auto-approval ceiling. Awaiting Ops Copilot approval.`,
            timestamp: new Date().toISOString(),
          });
          await opsStore.recordEvent({
            incidentId: incident.id,
            propertyCode: property.code,
            district: property.district,
            eventType: 'policy_gated',
            actor: 'Resolution Policy Engine',
            latencyMs: Date.now() - startMs,
            detail: `Self-fix unsuccessful (${evaluation.escalationReason}). Held for Human Ops budget approval.`,
          });
        } else {
          const ticket = opsStore.createOrUpdateTicketForIncident(
            incident,
            property,
            evaluation.escalationReason || 'Guest self-fix failed; escalated to field ops.'
          );
          incident.messages.push({
            id: `msg-${Date.now() + 2}-sys`,
            sender: 'system',
            text: `Ticket ${ticket.id} created & assigned to ${ticket.ownerName} (${ticket.ownerCompany}) · ETA ${ticket.etaMinutes} min.`,
            timestamp: new Date().toISOString(),
          });
          await opsStore.recordEvent({
            incidentId: incident.id,
            propertyCode: property.code,
            district: property.district,
            eventType: 'ticket_escalated',
            actor: 'Ticket Orchestrator',
            latencyMs: Date.now() - startMs,
            detail: `Created ${ticket.id} -> ${ticket.ownerName} (${ticket.ownerCompany}).`,
          });
        }
      }

      const graph = opsStore.getOperationalGraph();
      res.json({
        incident,
        graph,
        clusters: opsStore.getRecurrenceClusters(),
        analytics: opsStore.getAnalyticsSummary(),
        providers: getProviderStatuses(),
        cognitiveMemory: getCognitiveMemoryStatus(graph),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to process guest reply.';
      console.error('[POST /api/incidents/:id/reply]', error);
      res.status(500).json({ error: msg });
    }
  });

  // 6. Approve Dispatch
  app.post('/api/incidents/:id/approve-dispatch', async (req, res) => {
    const incident = opsStore.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    const property = opsStore.getProperty(incident.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Approved by Human Ops Copilot after policy review.';

    const ticket = opsStore.createOrUpdateTicketForIncident(incident, property, reason);
    incident.messages.push({
      id: `msg-${Date.now()}-ops`,
      sender: 'ops_copilot',
      text: `Dispatch approved: ${ticket.ownerName} (${ticket.ownerCompany}) is en route to ${property.code} with an estimated arrival of ${ticket.etaMinutes} minutes.`,
      timestamp: new Date().toISOString(),
      audioReady: true,
    });

    await opsStore.recordEvent({
      incidentId: incident.id,
      propertyCode: property.code,
      district: property.district,
      eventType: 'human_approved',
      actor: 'Human Ops Copilot',
      latencyMs: 22,
      detail: `Approved dispatch ${ticket.id} to ${ticket.ownerName} (€${ticket.estimatedCostEur}).`,
    });

    incident.humanDecisionLog = [
      ...(incident.humanDecisionLog ?? []),
      {
        action: 'approved',
        actor: 'Human Ops Copilot',
        reason,
        timestamp: new Date().toISOString(),
      },
    ];

    if (
      incident.lifecycleState === 'HumanEscalation' ||
      incident.lifecycleState === 'Coordinating'
    ) {
      opsStore.transitionIncidentState({
        incident,
        toState: 'InProgress',
        actor: 'Human Ops Copilot',
        actorRole: 'ops_agent',
        reason,
      });
    }
    opsStore.persist();

    res.json({
      incident,
      workOrders: opsStore.workOrders,
      auditEvents: opsStore.auditEvents.slice(0, 60),
      graph: opsStore.getOperationalGraph(),
      analytics: opsStore.getAnalyticsSummary(),
      resolutionAnalytics: opsStore.getResolutionAnalytics(),
      providers: getProviderStatuses(),
    });
  });

  // 6b. Secure by Design: Human Ops Copilot Rejects / Overrides AI Dispatch Recommendation
  app.post('/api/incidents/:id/reject-dispatch', async (req, res) => {
    const incident = opsStore.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    const property = opsStore.getProperty(incident.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Ops Copilot overrode AI dispatch proposal; holding for remote guest verification first.';

    const nowIso = new Date().toISOString();
    incident.status = 'self_fix_guided';
    incident.updatedAt = nowIso;
    incident.humanDecisionLog = [
      ...(incident.humanDecisionLog ?? []),
      {
        action: 'rejected',
        actor: 'Human Ops Copilot',
        reason,
        timestamp: nowIso,
      },
    ];
    incident.messages.push({
      id: `msg-${Date.now()}-sys`,
      sender: 'system',
      text: `Human Override logged: Dispatch rejected by Ops Copilot (${reason}).`,
      timestamp: nowIso,
    });

    await opsStore.recordEvent({
      incidentId: incident.id,
      propertyCode: property.code,
      district: property.district,
      eventType: 'human_rejected',
      actor: 'Human Ops Copilot',
      latencyMs: 16,
      detail: reason,
    });

    res.json({
      incident,
      analytics: opsStore.getAnalyticsSummary(),
      providers: getProviderStatuses(),
    });
  });

  // 6c. Adopted by Design: Capture Operator / Technician Usefulness Feedback
  app.post('/api/incidents/:id/feedback', async (req, res) => {
    const incident = opsStore.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    const property = opsStore.getProperty(incident.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const rating = req.body?.rating;
    const role = req.body?.role === 'technician' ? 'technician' : 'ops_copilot';
    if (rating !== 'helpful' && rating !== 'needs_adjustment') {
      res.status(400).json({ error: 'rating must be "helpful" or "needs_adjustment".' });
      return;
    }

    const nowIso = new Date().toISOString();
    incident.adoptionFeedback = {
      rating,
      role,
      timestamp: nowIso,
    };

    await opsStore.recordEvent({
      incidentId: incident.id,
      propertyCode: property.code,
      district: property.district,
      eventType: 'adoption_feedback',
      actor: role === 'technician' ? 'Field Technician' : 'Human Ops Copilot',
      latencyMs: 14,
      detail: `Work-order & AI recommendation rated "${rating.replace('_', ' ')}".`,
    });

    res.json({
      incident,
      analytics: opsStore.getAnalyticsSummary(),
      providers: getProviderStatuses(),
    });
  });

  // 7. Dynamic Ticket Handoff
  app.post('/api/incidents/:id/reassign', async (req, res) => {
    const incident = opsStore.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    const property = opsStore.getProperty(incident.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Primary technician missed 5-min SLA ACK window; dynamically re-routed to backup partner.';

    const ticket = opsStore.reassignTicketOwner(incident, property, reason);

    incident.messages.push({
      id: `msg-${Date.now()}-sys`,
      sender: 'system',
      text: `Dynamic Handoff executed on ${ticket.id}: Re-assigned to ${ticket.ownerName} (${ticket.ownerCompany}) · New ETA ${ticket.etaMinutes} min.`,
      timestamp: new Date().toISOString(),
    });
    incident.messages.push({
      id: `msg-${Date.now() + 1}-ai`,
      sender: 'arbio_ai',
      text: `Quick update: To make sure you aren't waiting, we've routed ${ticket.ownerName} from ${ticket.ownerCompany} directly to ${property.name}. They confirmed arrival in approximately ${ticket.etaMinutes} minutes.`,
      timestamp: new Date().toISOString(),
      audioReady: true,
    });

    await opsStore.recordEvent({
      incidentId: incident.id,
      propertyCode: property.code,
      district: property.district,
      eventType: 'owner_reassigned',
      actor: 'Ticket Orchestrator',
      latencyMs: 31,
      detail: `${ticket.id} dynamically reassigned -> ${ticket.ownerName} (${reason}).`,
    });

    res.json({
      incident,
      graph: opsStore.getOperationalGraph(),
      analytics: opsStore.getAnalyticsSummary(),
      providers: getProviderStatuses(),
    });
  });

  // 8. Verify & Mark Fixed
  app.post('/api/incidents/:id/resolve', async (req, res) => {
    const incident = opsStore.getIncident(req.params.id);
    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    const property = opsStore.getProperty(incident.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    incident.status = 'resolved';
    incident.resolvedAt = nowIso;
    incident.updatedAt = nowIso;
    incident.resolutionMinutes = Math.max(
      3,
      Math.round((Date.now() - new Date(incident.createdAt).getTime()) / 60000)
    );
    incident.deflectedAutonomously = !incident.ticket;

    if (incident.ticket) {
      incident.ticket.status = 'completed';
      incident.ticket.updatedAt = nowIso;
    }

    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim()
        : 'Guest confirmed issue is fully resolved.';

    incident.messages.push({
      id: `msg-${Date.now()}-sys`,
      sender: 'system',
      text: `Incident verified fixed: ${note}`,
      timestamp: nowIso,
    });

    const savingsEur = incident.deflectedAutonomously
      ? incident.diagnosis?.estimatedDispatchCostEur ?? 115
      : 45;

    const outcomeSync = await memoryService.mapResolutionToMemory({
      incident,
      property,
      verificationNote: note,
      savingsEur,
    });

    await opsStore.recordEvent({
      incidentId: incident.id,
      propertyCode: property.code,
      district: property.district,
      eventType: 'resolved',
      actor: incident.deflectedAutonomously ? 'Autonomous Resolution Engine' : 'Arbio Ops Team',
      latencyMs: 24,
      estimatedSavingsEur: savingsEur,
      detail: `${note} · Value protected (€${savingsEur} direct opex savings). ${outcomeSync.message}`,
    });

    const graph = opsStore.getOperationalGraph();
    res.json({
      incident,
      graph,
      clusters: opsStore.getRecurrenceClusters(),
      analytics: opsStore.getAnalyticsSummary(),
      providers: getProviderStatuses(),
      cognitiveMemory: getCognitiveMemoryStatus(graph),
    });
  });

  // 9. Draft Tribal Knowledge Card via Gemini
  app.post('/api/incidents/:id/draft-memory', async (req, res) => {
    try {
      const incident = opsStore.getIncident(req.params.id);
      if (!incident) {
        res.status(404).json({ error: 'Incident not found.' });
        return;
      }
      const property = opsStore.getProperty(incident.propertyId);
      if (!property) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const draft = await draftTribalMemoryWithGemini({ incident, property });
      markProviderCallSuccess('Google Gemini');
      incident.draftMemoryCard = draft;
      res.json({ incident, draft, providers: getProviderStatuses() });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to draft tribal memory card.';
      console.error('[POST /api/incidents/:id/draft-memory]', error);
      res.status(500).json({ error: msg });
    }
  });

  // 10. Commit Tribal Knowledge Card to Cognee Cloud + ORG Graph
  app.post('/api/incidents/:id/commit-memory', async (req, res) => {
    try {
      const incident = opsStore.getIncident(req.params.id);
      if (!incident) {
        res.status(404).json({ error: 'Incident not found.' });
        return;
      }
      const property = opsStore.getProperty(incident.propertyId);
      if (!property) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const draft = (req.body?.card ?? incident.draftMemoryCard) as
        | Omit<TribalMemoryCard, 'id' | 'createdAt' | 'syncedToCognee'>
        | undefined;

      if (!draft || !draft.title || !draft.verifiedResolution) {
        res.status(400).json({ error: 'Draft a tribal memory card before committing.' });
        return;
      }

      const card: TribalMemoryCard = {
        ...draft,
        id: `mem-${Date.now()}`,
        propertyId: property.id,
        propertyCode: property.code,
        district: property.district,
        source: 'learned_from_incident',
        syncedToCognee: false,
        createdAt: new Date().toISOString(),
      };

      const verificationNote =
        typeof req.body?.verificationNote === 'string' && req.body.verificationNote.trim()
          ? req.body.verificationNote.trim()
          : undefined;
      const savingsEur =
        typeof req.body?.savingsEur === 'number' && Number.isFinite(req.body.savingsEur)
          ? req.body.savingsEur
          : undefined;

      const cogneeSync = await memoryService.mapResolutionToMemory({
        property,
        incident,
        playbookCard: card,
        verificationNote,
        savingsEur,
      });

      opsStore.tribalMemory.unshift(card);
      incident.memoryCommittedId = card.id;

      await opsStore.recordEvent({
        incidentId: incident.id,
        propertyCode: property.code,
        district: property.district,
        eventType: 'memory_committed',
        actor: cogneeSync.synced ? 'Cognee Cognitive Memory' : 'Arbio ORG Memory',
        latencyMs: 180,
        detail: `Captured playbook "${card.title}" (${cogneeSync.message})`,
      });

      const graph = opsStore.getOperationalGraph();
      res.json({
        card,
        synced: cogneeSync.synced,
        datasetName: cogneeSync.datasetName,
        mappedEntities: cogneeSync.mappedEntities,
        graphRelations: cogneeSync.graphRelations,
        syncMessage: cogneeSync.message,
        incident,
        tribalMemory: opsStore.tribalMemory,
        graph,
        analytics: opsStore.getAnalyticsSummary(),
        providers: getProviderStatuses(),
        cognitiveMemory: getCognitiveMemoryStatus(graph),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to commit memory card.';
      console.error('[POST /api/incidents/:id/commit-memory]', error);
      res.status(500).json({ error: msg });
    }
  });

  // 11. Gradium EU Real-Time Voice Synthesis (TTS)
  app.post('/api/voice/tts', async (req, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Text is required for voice synthesis.' });
        return;
      }

      const result = await synthesizeGradiumVoice(text);
      if (!result) {
        res.status(200).json({
          fallbackToBrowserSpeech: true,
          reason: 'GRADIUM_API_KEY not configured or endpoint unreachable; using browser speech synthesis.',
        });
        return;
      }

      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('X-Voice-Provider', result.provider);
      res.send(result.audioBuffer);
    } catch (error) {
      console.error('[POST /api/voice/tts]', error);
      res.status(200).json({
        fallbackToBrowserSpeech: true,
        reason: 'Voice proxy error; using browser speech synthesis.',
      });
    }
  });

  // 11b. Acquired Property Multi-Format Handover & Gap Detection Scanner (Gemini Multimodal)
  app.post('/api/onboarding/scan-gaps', async (req, res) => {
    const startMs = Date.now();
    try {
      const rawNotes = typeof req.body?.rawNotes === 'string' ? req.body.rawNotes.trim() : '';
      const pmsRaw = typeof req.body?.pmsPlatform === 'string' ? req.body.pmsPlatform : 'Smoobu';
      const validPms: PmsPlatform[] = ['Apaleo', 'Hostaway', 'Smoobu', 'Mews'];
      const pmsPlatform: PmsPlatform = validPms.includes(pmsRaw as PmsPlatform)
        ? (pmsRaw as PmsPlatform)
        : 'Smoobu';
      const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined;
      const imageDataUrl =
        typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : undefined;

      if (!rawNotes && !imageUrl && !imageDataUrl) {
        res.status(400).json({
          error: 'Paste handover notes/chat export or attach an apartment photo to scan.',
        });
        return;
      }

      const scan = await scanAcquiredPropertyGapsWithGemini({
        rawNotes: rawNotes || 'Photo-only property walkthrough intake.',
        pmsPlatform,
        imageUrl,
        imageDataUrl,
      });

      markProviderCallSuccess('Google Gemini');

      await opsStore.recordEvent({
        incidentId: `ONB-${scan.propertyCode}`,
        propertyCode: scan.propertyCode,
        district: scan.district,
        eventType: 'pattern_detected',
        actor: `Gemini Onboarding Scanner (${scan.modelUsed})`,
        latencyMs: Date.now() - startMs,
        detail: `Scanned ${pmsPlatform} handover for ${scan.propertyCode}: ${scan.extractedAssets.length} assets, ${scan.detectedGaps.length} gaps (€${scan.estimatedMonthlyRevenueRiskEur}/mo risk)`,
      });

      res.json({
        scan,
        providers: getProviderStatuses(),
        analytics: opsStore.getAnalyticsSummary(),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to scan onboarding handover.';
      markProviderCallError('Google Gemini', msg);
      console.error('[POST /api/onboarding/scan-gaps]', error);
      res.status(500).json({ error: msg });
    }
  });

  // 11c. Commit Scanned Acquired Unit & Extracted Quirks into Live Portfolio + Cognee Graph
  app.post('/api/onboarding/commit-unit', async (req, res) => {
    try {
      const scan = req.body?.scan as OnboardingGapScanResult | undefined;
      if (!scan || !scan.propertyCode || !scan.propertyName) {
        res.status(400).json({ error: 'Valid onboarding scan payload is required.' });
        return;
      }

      const propId = `prop-acq-${Date.now()}`;
      const mappedAssets = scan.extractedAssets.map((a, idx) => {
        const lower = a.model.toLowerCase();
        const isVaillant = lower.includes('vaillant') || lower.includes('ecotec');
        const isFritz = lower.includes('fritz') || lower.includes('7590');
        const isNuki = lower.includes('nuki') || lower.includes('teddy');
        return {
          id: `asset-acq-${Date.now()}-${idx}`,
          name: a.name,
          category: a.category,
          model: isVaillant
            ? 'Vaillant ecoTEC plus VUW GB 246/5-5'
            : isFritz
              ? 'AVM FRITZ!Box 7590 AX'
              : a.model,
          supplierId: isVaillant
            ? 'sup-thermotech'
            : isFritz
              ? 'sup-telekom-biz'
              : isNuki
                ? 'sup-nuki-pro'
                : undefined,
          installBatch: isVaillant
            ? 'Batch-2024-Q4'
            : isFritz
              ? 'Batch-2025-Q2'
              : isNuki
                ? 'Batch-2025-Q3'
                : undefined,
          locationInUnit: a.locationInUnit,
          knownQuirk: a.knownQuirk || undefined,
        };
      });

      const newProperty: Property = {
        id: propId,
        code: scan.propertyCode,
        name: scan.propertyName,
        district: scan.district,
        address: scan.address,
        acquiredPortfolio: `Newly Acquired via ${scan.pmsPlatform} (Onboarded Today)`,
        acquisitionDate: new Date().toISOString().slice(0, 10),
        pmsPlatform: scan.pmsPlatform,
        occupancyPct: 84,
        ownerGroup: `${scan.district} Private Owner Group`,
        ownerRetentionStatus: scan.readinessScorePct < 70 ? 'watch' : 'healthy',
        wifiSsid: scan.wifiSsid,
        accessType: scan.accessType,
        nightlyRateEur: scan.nightlyRateEur,
        assets: mappedAssets,
      };

      opsStore.properties.unshift(newProperty);

      // Capture extracted quirks directly into Tribal Memory + Cognee Cloud
      const primaryQuirkAsset = mappedAssets.find((a) => a.knownQuirk);
      let memoryCard: TribalMemoryCard | undefined;
      if (primaryQuirkAsset) {
        memoryCard = {
          id: `mem-acq-${Date.now()}`,
          propertyId: newProperty.id,
          propertyCode: newProperty.code,
          district: newProperty.district,
          category: primaryQuirkAsset.category,
          title: `${newProperty.code} Handover Quirk · ${primaryQuirkAsset.model}`,
          symptom: `Acquired via ${scan.pmsPlatform} onboarding scan (${scan.detectedGaps.length} gaps flagged)`,
          rootCause: primaryQuirkAsset.knownQuirk || 'Legacy building equipment configuration',
          verifiedResolution: `Asset location: ${primaryQuirkAsset.locationInUnit}. ${primaryQuirkAsset.knownQuirk ?? ''}`,
          safetyNote: `Verify ${scan.detectedGaps[0]?.field ?? 'emergency shutoffs'} before first guest arrival.`,
          source: 'seeded_acquisition',
          syncedToCognee: false,
          createdAt: new Date().toISOString(),
        };
        const cSync = await memoryService.mapResolutionToMemory({
          property: newProperty,
          playbookCard: memoryCard,
        });
        opsStore.tribalMemory.unshift(memoryCard);

        await opsStore.recordEvent({
          incidentId: `ONB-${newProperty.code}`,
          propertyCode: newProperty.code,
          district: newProperty.district,
          eventType: 'memory_committed',
          actor: cSync.synced ? 'Cognee Cognitive Memory' : 'Arbio Onboarding Engine',
          latencyMs: 140,
          detail: `Onboarded ${newProperty.code} (${scan.pmsPlatform}) with ${mappedAssets.length} assets into live ORG`,
        });
      }

      const graph = opsStore.getOperationalGraph();
      res.json({
        property: newProperty,
        memoryCard,
        properties: opsStore.properties,
        tribalMemory: opsStore.tribalMemory,
        graph,
        clusters: opsStore.getRecurrenceClusters(),
        analytics: opsStore.getAnalyticsSummary(),
        providers: getProviderStatuses(),
        cognitiveMemory: getCognitiveMemoryStatus(graph),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to commit onboarded unit.';
      console.error('[POST /api/onboarding/commit-unit]', error);
      res.status(500).json({ error: msg });
    }
  });

  // 12. Import custom Arbio mock JSON dataset
  app.post('/api/dataset/import', (req, res) => {
    try {
      const payload = req.body as Record<string, unknown>;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        res.status(400).json({ error: 'Provide a valid JSON dataset object.' });
        return;
      }

      if (
        payload.properties !== undefined &&
        (!Array.isArray(payload.properties) ||
          !payload.properties.every(
            (p) =>
              p &&
              typeof p === 'object' &&
              typeof (p as Record<string, unknown>).id === 'string' &&
              typeof (p as Record<string, unknown>).code === 'string' &&
              typeof (p as Record<string, unknown>).name === 'string'
          ))
      ) {
        res.status(400).json({
          error: 'Each item in properties must include string id, code, and name fields.',
        });
        return;
      }

      const counts = opsStore.importPortfolioDataset(payload);
      res.json({
        imported: counts,
        properties: opsStore.properties,
        reservations: opsStore.reservations,
        technicians: opsStore.technicians,
        tribalMemory: opsStore.tribalMemory,
        graph: opsStore.getOperationalGraph(),
        clusters: opsStore.getRecurrenceClusters(),
        analytics: opsStore.getAnalyticsSummary(),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to import dataset.';
      res.status(400).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use((req, res, next) => {
      if (req.path === '/server.js' || req.path === '/server.js.map') {
        res.status(404).end();
        return;
      }
      next();
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  conflictRealtimeHub.attach(httpServer, () => ({
    type: 'conflict:init',
    analytics: conflictStore.getAnalytics(),
    learningRecords: conflictStore.learningRecords,
    timestamp: new Date().toISOString(),
  }));

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Arbio Intelligence server + WebSocket hub running on http://0.0.0.0:${PORT}`);
    if (!process.env.GEMINI_API_KEY) {
      console.warn('[Arbio One] GEMINI_API_KEY is not set; running in deterministic demo mode.');
    }
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
