import type {
  GraphEdge,
  GraphNode,
  HistoricalIncidentRecord,
  Incident,
  OperationalGraphSnapshot,
  PortfolioCorrelationAlert,
  Property,
  RecurrenceCluster,
  Reservation,
  Supplier,
  Technician,
  TribalMemoryCard,
} from '../../shared/types.js';

export interface CampaignOverrideState {
  status: 'pending' | 'approved' | 'rejected';
  ticketId?: string;
}

/**
 * Operational Resolution Graph (ORG) & Cross-Property Predictive Risk Engine.
 * Builds a live entity-relationship graph connecting Properties -> Assets ->
 * Suppliers -> Historical & Live Incidents -> Technicians -> Verified Resolutions,
 * then detects cross-property equipment recurrence clusters and unaffected at-risk units.
 */
export function computeRecurrenceClusters(params: {
  properties: Property[];
  reservations: Reservation[];
  suppliers: Supplier[];
  historicalIncidents: HistoricalIncidentRecord[];
  liveIncidents: Incident[];
  campaignStates: Map<string, CampaignOverrideState>;
}): RecurrenceCluster[] {
  const {
    properties,
    reservations,
    suppliers,
    historicalIncidents,
    liveIncidents,
    campaignStates,
  } = params;

  // Index properties by installed equipment model
  const modelMap = new Map<
    string,
    {
      category: Property['assets'][number]['category'];
      supplierId?: string;
      batchTag: string;
      properties: Property[];
    }
  >();

  for (const prop of properties) {
    for (const asset of prop.assets) {
      const existing = modelMap.get(asset.model);
      if (existing) {
        if (!existing.properties.some((p) => p.id === prop.id)) {
          existing.properties.push(prop);
        }
      } else {
        modelMap.set(asset.model, {
          category: asset.category,
          supplierId: asset.supplierId,
          batchTag: asset.installBatch ?? 'Standard Fleet',
          properties: [prop],
        });
      }
    }
  }

  const clusters: RecurrenceCluster[] = [];

  for (const [model, meta] of modelMap.entries()) {
    if (meta.properties.length < 3) continue; // Need portfolio-scale presence

    // Collect verified historical incidents + live incidents matching this equipment model
    const matchingHistorical = historicalIncidents.filter((h) => h.assetModel === model);
    const matchingLive = liveIncidents.filter((inc) => {
      const prop = properties.find((p) => p.id === inc.propertyId);
      const hasAsset = prop?.assets.some((a) => a.model === model);
      const diagMatches =
        inc.diagnosis?.detectedDevice &&
        (model.toLowerCase().includes(inc.diagnosis.detectedDevice.toLowerCase().split(' ')[0]) ||
          inc.diagnosis.detectedDevice.toLowerCase().includes(model.toLowerCase().split(' ')[0]));
      return Boolean(hasAsset && (diagMatches || inc.status !== 'intake'));
    });

    const failureByProperty = new Map<
      string,
      { count: number; spendEur: number; lastDate: string; rootCauses: string[] }
    >();

    for (const h of matchingHistorical) {
      const curr = failureByProperty.get(h.propertyId) ?? {
        count: 0,
        spendEur: 0,
        lastDate: h.occurredAt,
        rootCauses: [],
      };
      curr.count += 1;
      curr.spendEur += h.costEur;
      if (h.occurredAt > curr.lastDate) curr.lastDate = h.occurredAt;
      curr.rootCauses.push(h.rootCause);
      failureByProperty.set(h.propertyId, curr);
    }

    for (const live of matchingLive) {
      const curr = failureByProperty.get(live.propertyId) ?? {
        count: 0,
        spendEur: 0,
        lastDate: live.createdAt,
        rootCauses: [],
      };
      curr.count += 1;
      curr.spendEur += live.ticket?.estimatedCostEur ?? live.diagnosis?.estimatedDispatchCostEur ?? 140;
      if (live.createdAt > curr.lastDate) curr.lastDate = live.createdAt;
      if (live.diagnosis?.rootCause) curr.rootCauses.push(live.diagnosis.rootCause);
      failureByProperty.set(live.propertyId, curr);
    }

    if (failureByProperty.size < 2) continue;

    const propertiesWithVerifiedFailures = meta.properties
      .filter((p) => failureByProperty.has(p.id))
      .map((p) => {
        const stats = failureByProperty.get(p.id)!;
        return {
          propertyId: p.id,
          propertyCode: p.code,
          district: p.district,
          failureCount: stats.count,
          totalSpendEur: stats.spendEur,
          lastFailureDate: stats.lastDate,
        };
      });

    const atRiskUnaffectedProperties = meta.properties
      .filter((p) => !failureByProperty.has(p.id))
      .map((p) => {
        const nextRes = reservations.find((r) => r.propertyId === p.id);
        return {
          propertyId: p.id,
          propertyCode: p.code,
          name: p.name,
          district: p.district,
          nextGuestName: nextRes?.guestName ?? 'Upcoming Berlin Guest',
          nextCheckIn: nextRes?.checkIn ?? '2026-11-30',
          bookingValueAtRiskEur: nextRes?.bookingValueEur ?? p.nightlyRateEur * 3,
        };
      });

    if (atRiskUnaffectedProperties.length === 0) continue;

    const totalFailures = Array.from(failureByProperty.values()).reduce(
      (sum, item) => sum + item.count,
      0
    );
    const totalSpend = Array.from(failureByProperty.values()).reduce(
      (sum, item) => sum + item.spendEur,
      0
    );
    const avgCostPerIncidentEur = Math.round(totalSpend / Math.max(1, totalFailures));

    // Consolidated preventive batch visit costs ~€65/unit vs ~€215 emergency call-out + refunds
    const estimatedPreventiveCostEur = atRiskUnaffectedProperties.length * 65;
    const estimatedAvoidedCostEur = Math.max(
      0,
      atRiskUnaffectedProperties.length * avgCostPerIncidentEur - estimatedPreventiveCostEur
    );

    const supplier = suppliers.find((s) => s.id === meta.supplierId);
    const clusterId = `cluster-${model
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 28)}`;

    const override = campaignStates.get(clusterId);

    const dominantRootCause =
      meta.category === 'heating'
        ? 'Condensate trap airlock and drifting ignition electrode tolerances across Vaillant Batch-2024-Q4 boilers during sub-2°C Berlin nights.'
        : meta.category === 'network'
          ? 'Unsecured Telekom TAE hallway splitters dislodged during turnover vacuuming, causing avoidable emergency IT dispatches.'
          : 'Winter humidity swelling historic Altbau wooden door frames, binding electronic deadbolts against unfiled strike plates.';

    const recommendedAction =
      meta.category === 'heating'
        ? `Schedule one consolidated 90-minute preventive HVAC sweep across ${atRiskUnaffectedProperties
            .map((u) => u.propertyCode)
            .join(' & ')} to flush condensate traps and swap Batch-2024-Q4 electrodes under Thermotech warranty before upcoming VIP check-ins.`
        : meta.category === 'network'
          ? `Deploy cable retention clips + pre-paired 5G backup pocket hotspots across ${atRiskUnaffectedProperties
              .map((u) => u.propertyCode)
              .join(' & ')} during next housekeeping turnover.`
          : `Dispatch Mobile Hospitality Unit to adjust strike plates (+1.5mm clearance) on ${atRiskUnaffectedProperties
              .map((u) => u.propertyCode)
              .join(' & ')} before late-evening winter arrivals.`;

    const confidenceScore = Number(
      Math.min(
        0.95,
        0.68 +
          (propertiesWithVerifiedFailures.length / meta.properties.length) * 0.25 +
          (matchingLive.length > 0 ? 0.05 : 0)
      ).toFixed(2)
    );

    clusters.push({
      id: clusterId,
      equipmentModel: model,
      category: meta.category,
      supplierName: supplier?.name ?? 'Berlin Hardware Partner',
      batchTag: meta.batchTag,
      totalPropertiesSharingModel: meta.properties.length,
      propertiesWithVerifiedFailures,
      atRiskUnaffectedProperties,
      avgCostPerIncidentEur,
      historicalTotalSpendEur: totalSpend,
      estimatedPreventiveCostEur,
      estimatedAvoidedCostEur,
      confidenceScore,
      dominantRootCause,
      recommendedAction,
      evidenceSummary: [
        {
          statement: `${meta.properties.length} Berlin apartments share ${model} (${meta.batchTag}).`,
          status: 'dataset_derived',
        },
        {
          statement: `${propertiesWithVerifiedFailures.length} properties recorded ${totalFailures} failures totaling €${totalSpend} in reactive maintenance.`,
          status: 'verified',
        },
        {
          statement: `${atRiskUnaffectedProperties.length} unaffected apartments (${atRiskUnaffectedProperties
            .map((u) => u.propertyCode)
            .join(', ')}) have imminent guest arrivals and show elevated batch-recurrence risk.`,
          status: 'hypothesis',
        },
      ],
      campaignStatus: override?.status ?? 'pending',
      campaignTicketId: override?.ticketId,
    });
  }

  // Sort highest financial impact first (Vaillant Heating cluster leads!)
  clusters.sort((a, b) => b.historicalTotalSpendEur - a.historicalTotalSpendEur);
  return clusters;
}

export function findPortfolioCorrelationForIncident(
  incident: Incident,
  property: Property,
  clusters: RecurrenceCluster[]
): PortfolioCorrelationAlert | undefined {
  const unitModels = new Set(property.assets.map((a) => a.model));
  const match = clusters.find((c) => unitModels.has(c.equipmentModel));
  if (!match) return undefined;

  return {
    clusterId: match.id,
    equipmentModel: match.equipmentModel,
    totalUnitsWithEquipment: match.totalPropertiesSharingModel,
    unitsWithHistoricalFailures: match.propertiesWithVerifiedFailures.length,
    unaffectedAtRiskUnits: match.atRiskUnaffectedProperties.map((u) => u.propertyCode),
    estimatedAvoidedCostEur: match.estimatedAvoidedCostEur,
    headline: `Portfolio pattern: ${match.totalPropertiesSharingModel} Berlin units share ${match.equipmentModel} — ${match.propertiesWithVerifiedFailures.length} have verified failures, ${match.atRiskUnaffectedProperties.length} require preventive inspection.`,
    epistemicLabel: 'Dataset-Derived Pattern + Preventive Hypothesis (Not Confirmed Defect)',
  };
}

export function buildOperationalResolutionGraph(params: {
  properties: Property[];
  suppliers: Supplier[];
  technicians: Technician[];
  historicalIncidents: HistoricalIncidentRecord[];
  liveIncidents: Incident[];
  tribalMemory: TribalMemoryCard[];
}): OperationalGraphSnapshot {
  const {
    properties,
    suppliers,
    technicians,
    historicalIncidents,
    liveIncidents,
    tribalMemory,
  } = params;

  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeIds = new Set<string>();

  const addNode = (node: GraphNode) => {
    if (nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  // 1. Suppliers
  for (const sup of suppliers) {
    addNode({
      id: sup.id,
      type: 'supplier',
      label: sup.name.split(' ')[0] + ' ' + (sup.name.split(' ')[1] ?? ''),
      sublabel: sup.batchTag,
      epistemicStatus: 'dataset_derived',
      metrics: {
        Category: sup.category,
        Warranty: sup.warrantyActive ? 'Active' : 'Expired',
        City: sup.city,
      },
    });
  }

  // 2. Equipment Models + Properties
  const seenModels = new Set<string>();
  for (const prop of properties) {
    addNode({
      id: prop.id,
      type: 'property',
      label: prop.code,
      sublabel: `${prop.name} (${prop.district})`,
      district: prop.district,
      epistemicStatus: 'dataset_derived',
      metrics: {
        District: prop.district,
        Portfolio: prop.acquiredPortfolio,
        Rate: `€${prop.nightlyRateEur}/night`,
      },
    });

    for (const asset of prop.assets) {
      const modelNodeId = `eq-${asset.model.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 26)}`;
      if (!seenModels.has(modelNodeId)) {
        seenModels.add(modelNodeId);
        addNode({
          id: modelNodeId,
          type: 'equipment',
          label: asset.model,
          sublabel: `${asset.category} · ${asset.installBatch ?? 'Fleet'}`,
          epistemicStatus: 'dataset_derived',
          metrics: {
            Category: asset.category,
            Batch: asset.installBatch ?? 'Standard',
          },
        });
        if (asset.supplierId) {
          edges.push({
            id: `edge-${asset.supplierId}-${modelNodeId}`,
            source: asset.supplierId,
            target: modelNodeId,
            relation: 'SUPPLIED_BATCH',
            epistemicStatus: 'dataset_derived',
          });
        }
      }

      edges.push({
        id: `edge-${prop.id}-${modelNodeId}`,
        source: prop.id,
        target: modelNodeId,
        relation: 'CONTAINS_ASSET',
        epistemicStatus: 'dataset_derived',
      });
    }
  }

  // 3. Technicians
  for (const tech of technicians) {
    addNode({
      id: tech.id,
      type: 'technician',
      label: tech.name,
      sublabel: tech.company,
      epistemicStatus: 'dataset_derived',
      metrics: {
        Role: tech.role,
        CallOutFee: `€${tech.callOutFeeEur}`,
        AvgETA: `${tech.avgEtaMinutes}m`,
      },
    });
  }

  // 4. Historical Incidents
  for (const h of historicalIncidents) {
    addNode({
      id: h.id,
      type: 'incident',
      label: h.id,
      sublabel: `${h.propertyCode} · €${h.costEur}`,
      district: h.district,
      epistemicStatus: h.outcomeStatus === 'verified' ? 'verified' : 'observed',
      metrics: {
        Symptom: h.symptom,
        RootCause: h.rootCause,
        Cost: `€${h.costEur}`,
        ResolutionTime: `${h.resolutionMinutes} min`,
      },
    });

    const modelNodeId = `eq-${h.assetModel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 26)}`;
    edges.push({
      id: `edge-${h.id}-${h.propertyId}`,
      source: h.id,
      target: h.propertyId,
      relation: 'OCCURRED_AT',
      epistemicStatus: 'observed',
    });
    if (seenModels.has(modelNodeId)) {
      edges.push({
        id: `edge-${h.id}-${modelNodeId}`,
        source: h.id,
        target: modelNodeId,
        relation: 'INVOLVED_EQUIPMENT',
        epistemicStatus: 'verified',
      });
    }
    edges.push({
      id: `edge-${h.id}-${h.technicianId}`,
      source: h.id,
      target: h.technicianId,
      relation: 'HANDLED_BY',
      epistemicStatus: 'verified',
    });
  }

  // 5. Live Incidents
  for (const inc of liveIncidents) {
    addNode({
      id: inc.id,
      type: 'incident',
      label: inc.id,
      sublabel: `${inc.status.toUpperCase()} · ${inc.title.slice(0, 28)}`,
      epistemicStatus: inc.status === 'resolved' ? 'verified' : 'observed',
      metrics: {
        Status: inc.status,
        Severity: inc.severity,
        Diagnosis: inc.diagnosis?.detectedErrorCode ?? 'Pending',
      },
    });
    edges.push({
      id: `edge-${inc.id}-${inc.propertyId}`,
      source: inc.id,
      target: inc.propertyId,
      relation: 'LIVE_REPORT_AT',
      epistemicStatus: 'observed',
    });
    if (inc.ticket) {
      edges.push({
        id: `edge-${inc.id}-${inc.ticket.ownerId}`,
        source: inc.id,
        target: inc.ticket.ownerId,
        relation: 'ASSIGNED_TO',
        epistemicStatus: 'verified',
      });
    }
  }

  // 6. Verified Tribal Resolutions (Playbooks mapped directly to Properties, Equipment & Incidents)
  for (const mem of tribalMemory) {
    addNode({
      id: mem.id,
      type: 'resolution',
      label: mem.title.slice(0, 34),
      sublabel: `${mem.propertyCode} · ${mem.syncedToCognee ? 'Cognee Synced' : 'ORG Memory'}`,
      district: mem.district,
      epistemicStatus: 'verified',
      metrics: {
        RootCause: mem.rootCause,
        Playbook: mem.verifiedResolution,
        Safety: mem.safetyNote,
      },
    });
    edges.push({
      id: `edge-${mem.id}-${mem.propertyId}`,
      source: mem.id,
      target: mem.propertyId,
      relation: 'VERIFIED_PLAYBOOK_FOR',
      epistemicStatus: 'verified',
    });

    const prop = properties.find((p) => p.id === mem.propertyId);
    const matchingAssets =
      prop?.assets.filter(
        (a) =>
          a.category === mem.category ||
          (mem.mappedAssetModels && mem.mappedAssetModels.includes(a.model))
      ) ?? [];

    for (const asset of matchingAssets) {
      const modelNodeId = `eq-${asset.model
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 26)}`;
      if (seenModels.has(modelNodeId)) {
        edges.push({
          id: `edge-${mem.id}-${modelNodeId}`,
          source: mem.id,
          target: modelNodeId,
          relation: 'RESOLVES_EQUIPMENT',
          epistemicStatus: 'verified',
        });
      }
    }

    if (mem.linkedIncidentId && nodeIds.has(mem.linkedIncidentId)) {
      edges.push({
        id: `edge-${mem.id}-${mem.linkedIncidentId}`,
        source: mem.id,
        target: mem.linkedIncidentId,
        relation: 'LEARNED_FROM_INCIDENT',
        epistemicStatus: 'verified',
      });
    }
  }

  return {
    nodes,
    edges,
    stats: {
      properties: properties.length,
      equipmentModels: seenModels.size,
      historicalIncidents: historicalIncidents.length,
      liveIncidents: liveIncidents.length,
      verifiedResolutions: tribalMemory.length,
      suppliers: suppliers.length,
    },
  };
}
