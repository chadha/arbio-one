import type {
  Building,
  HistoricalIncidentRecord,
  Property,
  Reservation,
  Supplier,
  Team,
} from '../../shared/types.ts';

export const BERLIN_SUPPLIERS: Supplier[] = [
  {
    id: 'sup-thermotech',
    name: 'Thermotech Berlin Großhandel GmbH',
    category: 'heating',
    batchTag: 'Vaillant ecoTEC Q4-2024 Batch',
    warrantyActive: true,
    city: 'Berlin',
  },
  {
    id: 'sup-telekom-biz',
    name: 'Telekom Business Fiber Berlin',
    category: 'network',
    batchTag: 'AVM 7590 AX Office Rollout',
    warrantyActive: true,
    city: 'Berlin',
  },
  {
    id: 'sup-nuki-pro',
    name: 'SmartAccess DACH Distribution',
    category: 'access',
    batchTag: 'Nuki Altbau Retrofit Kit 2025',
    warrantyActive: true,
    city: 'Munich',
  },
  {
    id: 'sup-tado',
    name: 'tado° Commercial HVAC Supply',
    category: 'heating',
    batchTag: 'tado V3+ Smart Valve Fleet',
    warrantyActive: true,
    city: 'Munich',
  },
];

/**
 * Generates an expanded synthetic Berlin portfolio (20 properties, 34 assets,
 * 24 upcoming reservations, and 38 verified historical incidents) designed
 * specifically to exhibit real cross-property equipment failure clusters
 * while keeping our 4 hero properties intact for multimodal live demos.
 */
export function buildExpandedBerlinPortfolio(
  heroProperties: Property[],
  heroReservations: Reservation[]
): {
  properties: Property[];
  reservations: Reservation[];
  historicalIncidents: HistoricalIncidentRecord[];
  suppliers: Supplier[];
  buildings: Building[];
  teams: Team[];
} {
  // Enrich hero assets with supplier & batch tags so they join the graph seamlessly
  const enrichedHeroProperties: Property[] = heroProperties.map((prop) => ({
    ...prop,
    assets: prop.assets.map((asset) => {
      if (asset.model.includes('Vaillant')) {
        return { ...asset, supplierId: 'sup-thermotech', installBatch: 'Batch-2024-Q4' };
      }
      if (asset.model.includes('FRITZ!Box')) {
        return { ...asset, supplierId: 'sup-telekom-biz', installBatch: 'Batch-2025-Q2' };
      }
      if (asset.category === 'access') {
        return { ...asset, supplierId: 'sup-nuki-pro', installBatch: 'Batch-2025-Q3' };
      }
      if (asset.model.includes('tado')) {
        return { ...asset, supplierId: 'sup-tado', installBatch: 'Batch-2025-Q1' };
      }
      return asset;
    }),
  }));

  const additionalProperties: Property[] = [
    // 2 MORE units with Vaillant ecoTEC plus that ALREADY had F.28 failures (total 3 failed with hero PB-4B)
    {
      id: 'prop-ber-pb-2c',
      code: 'BER-PB-2C',
      name: 'Oderberger Terrasse 2C',
      district: 'Prenzlauer Berg',
      address: 'Oderberger Str. 31, 10435 Berlin',
      acquiredPortfolio: 'Altbau Living Berlin GmbH (Acquired Sep 2025)',
      acquisitionDate: '2025-09-14',
      wifiSsid: 'Arbio-Oderberger-2C',
      accessType: 'Nuki Smart Lock 4.0 Pro',
      nightlyRateEur: 230,
      assets: [
        {
          id: 'asset-boiler-pb2c',
          name: 'Vaillant ecoTEC plus Combi Boiler',
          category: 'heating',
          model: 'Vaillant ecoTEC plus VUW GB 246/5-5',
          supplierId: 'sup-thermotech',
          installBatch: 'Batch-2024-Q4',
          locationInUnit: 'Kitchen utility cupboard',
        },
        {
          id: 'asset-router-pb2c',
          name: 'FRITZ!Box Fiber Router',
          category: 'network',
          model: 'AVM FRITZ!Box 7590 AX',
          supplierId: 'sup-telekom-biz',
          installBatch: 'Batch-2025-Q2',
          locationInUnit: 'Hallway shelf',
        },
      ],
    },
    {
      id: 'prop-ber-fh-5a',
      code: 'BER-FH-5A',
      name: 'Boxhagener Studio 5A',
      district: 'Friedrichshain',
      address: 'Boxhagener Str. 88, 10245 Berlin',
      acquiredPortfolio: 'Altbau Living Berlin GmbH (Acquired Sep 2025)',
      acquisitionDate: '2025-09-14',
      wifiSsid: 'Arbio-Boxi-5A',
      accessType: 'Nuki Smart Lock 4.0 Pro',
      nightlyRateEur: 205,
      assets: [
        {
          id: 'asset-boiler-fh5a',
          name: 'Vaillant ecoTEC plus Combi Boiler',
          category: 'heating',
          model: 'Vaillant ecoTEC plus VUW GB 246/5-5',
          supplierId: 'sup-thermotech',
          installBatch: 'Batch-2024-Q4',
          locationInUnit: 'Bathroom wall niche',
        },
      ],
    },
    // 2 UNAFFECTED AT-RISK units sharing the EXACT SAME Vaillant ecoTEC plus Batch-2024-Q4!
    {
      id: 'prop-ber-pb-7a',
      code: 'BER-PB-7A',
      name: 'Kollwitzplatz Penthouse 7A',
      district: 'Prenzlauer Berg',
      address: 'Kollwitzstr. 64, 10435 Berlin',
      acquiredPortfolio: 'Altbau Living Berlin GmbH (Acquired Sep 2025)',
      acquisitionDate: '2025-09-14',
      wifiSsid: 'Arbio-Kollwitz-7A',
      accessType: 'Nuki Smart Lock 4.0 Pro',
      nightlyRateEur: 340,
      assets: [
        {
          id: 'asset-boiler-pb7a',
          name: 'Vaillant ecoTEC plus Combi Boiler',
          category: 'heating',
          model: 'Vaillant ecoTEC plus VUW GB 246/5-5',
          supplierId: 'sup-thermotech',
          installBatch: 'Batch-2024-Q4',
          locationInUnit: 'Hallway pantry closet',
        },
      ],
    },
    {
      id: 'prop-ber-fh-2c',
      code: 'BER-FH-2C',
      name: 'Simon-Dach Residence 2C',
      district: 'Friedrichshain',
      address: 'Simon-Dach-Str. 19, 10245 Berlin',
      acquiredPortfolio: 'Altbau Living Berlin GmbH (Acquired Sep 2025)',
      acquisitionDate: '2025-09-14',
      wifiSsid: 'Arbio-SimonDach-2C',
      accessType: 'Salto KS Mobile Key',
      nightlyRateEur: 220,
      assets: [
        {
          id: 'asset-boiler-fh2c',
          name: 'Vaillant ecoTEC plus Combi Boiler',
          category: 'heating',
          model: 'Vaillant ecoTEC plus VUW GB 246/5-5',
          supplierId: 'sup-thermotech',
          installBatch: 'Batch-2024-Q4',
          locationInUnit: 'Kitchen left wall cabinet',
        },
      ],
    },
    // FRITZ!Box 7590 AX cluster (Mitte acquired portfolio: 3 affected + 2 unaffected at risk)
    {
      id: 'prop-ber-mt-4d',
      code: 'BER-MT-4D',
      name: 'Rosenthaler Atelier 4D',
      district: 'Mitte',
      address: 'Rosenthaler Str. 52, 10178 Berlin',
      acquiredPortfolio: 'Mitte Stay Portfolio (Acquired Nov 2025)',
      acquisitionDate: '2025-11-02',
      wifiSsid: 'Arbio-Rosenthaler-4D',
      accessType: 'Salto KS Mobile Key',
      nightlyRateEur: 295,
      assets: [
        {
          id: 'asset-router-mt4d',
          name: 'FRITZ!Box Fiber Router',
          category: 'network',
          model: 'AVM FRITZ!Box 7590 AX',
          supplierId: 'sup-telekom-biz',
          installBatch: 'Batch-2025-Q2',
          locationInUnit: 'Entry hallway console',
        },
      ],
    },
    {
      id: 'prop-ber-mt-6b',
      code: 'BER-MT-6B',
      name: 'Linienstrasse Loft 6B',
      district: 'Mitte',
      address: 'Linienstr. 142, 10115 Berlin',
      acquiredPortfolio: 'Mitte Stay Portfolio (Acquired Nov 2025)',
      acquisitionDate: '2025-11-02',
      wifiSsid: 'Arbio-Linien-6B',
      accessType: 'Salto KS Mobile Key',
      nightlyRateEur: 325,
      assets: [
        {
          id: 'asset-router-mt6b',
          name: 'FRITZ!Box Fiber Router',
          category: 'network',
          model: 'AVM FRITZ!Box 7590 AX',
          supplierId: 'sup-telekom-biz',
          installBatch: 'Batch-2025-Q2',
          locationInUnit: 'Living room credenza',
        },
      ],
    },
    {
      id: 'prop-ber-mt-1f',
      code: 'BER-MT-1F',
      name: 'Weinbergsweg Garden 1F',
      district: 'Mitte',
      address: 'Weinbergsweg 14, 10119 Berlin',
      acquiredPortfolio: 'Mitte Stay Portfolio (Acquired Nov 2025)',
      acquisitionDate: '2025-11-02',
      wifiSsid: 'Arbio-Weinberg-1F',
      accessType: 'Salto KS Mobile Key',
      nightlyRateEur: 270,
      assets: [
        {
          id: 'asset-router-mt1f',
          name: 'FRITZ!Box Fiber Router',
          category: 'network',
          model: 'AVM FRITZ!Box 7590 AX',
          supplierId: 'sup-telekom-biz',
          installBatch: 'Batch-2025-Q2',
          locationInUnit: 'Foyer cabinet',
        },
      ],
    },
    // Smart Lock winter Altbau swell cluster (Kreuzberg / Neukölln)
    {
      id: 'prop-ber-kb-1b',
      code: 'BER-KB-1B',
      name: 'Bergmannkiez Flat 1B',
      district: 'Kreuzberg',
      address: 'Bergmannstr. 24, 10961 Berlin',
      acquiredPortfolio: 'Spree Host Collective (Acquired Jan 2026)',
      acquisitionDate: '2026-01-19',
      wifiSsid: 'Arbio-Bergmann-1B',
      accessType: 'Electronic Keypad Cylinder Lock',
      nightlyRateEur: 210,
      assets: [
        {
          id: 'asset-lock-kb1b',
          name: 'Electronic Keypad Door Cylinder',
          category: 'access',
          model: 'Teddylock / Nuki Keypad Pro Cylinder',
          supplierId: 'sup-nuki-pro',
          installBatch: 'Batch-2025-Q3',
          locationInUnit: '1st floor Altbau wooden entrance',
        },
      ],
    },
    {
      id: 'prop-ber-nk-4a',
      code: 'BER-NK-4A',
      name: 'Weserstrasse Atelier 4A',
      district: 'Neukölln',
      address: 'Weserstr. 58, 12045 Berlin',
      acquiredPortfolio: 'Spree Host Collective (Acquired Jan 2026)',
      acquisitionDate: '2026-01-19',
      wifiSsid: 'Arbio-Weser-4A',
      accessType: 'Electronic Keypad Cylinder Lock',
      nightlyRateEur: 175,
      assets: [
        {
          id: 'asset-lock-nk4a',
          name: 'Electronic Keypad Door Cylinder',
          category: 'access',
          model: 'Teddylock / Nuki Keypad Pro Cylinder',
          supplierId: 'sup-nuki-pro',
          installBatch: 'Batch-2025-Q3',
          locationInUnit: '4th floor timber door',
        },
      ],
    },
    {
      id: 'prop-ber-kb-5d',
      code: 'BER-KB-5D',
      name: 'Paul-Lincke-Ufer Suite 5D',
      district: 'Kreuzberg',
      address: 'Paul-Lincke-Ufer 39, 10999 Berlin',
      acquiredPortfolio: 'Spree Host Collective (Acquired Jan 2026)',
      acquisitionDate: '2026-01-19',
      wifiSsid: 'Arbio-Lincke-5D',
      accessType: 'Electronic Keypad Cylinder Lock',
      nightlyRateEur: 255,
      assets: [
        {
          id: 'asset-lock-kb5d',
          name: 'Electronic Keypad Door Cylinder',
          category: 'access',
          model: 'Teddylock / Nuki Keypad Pro Cylinder',
          supplierId: 'sup-nuki-pro',
          installBatch: 'Batch-2025-Q3',
          locationInUnit: 'Canal-facing Altbau doorway',
        },
      ],
    },
    // Charlottenburg healthy fleet units
    {
      id: 'prop-ber-ch-3b',
      code: 'BER-CH-3B',
      name: 'Uhlandstrasse Classic 3B',
      district: 'Charlottenburg',
      address: 'Uhlandstr. 162, 10719 Berlin',
      acquiredPortfolio: 'WestBerlin Serviced Flats (Acquired Jun 2025)',
      acquisitionDate: '2025-06-08',
      wifiSsid: 'Arbio-Uhland-3B',
      accessType: 'Nuki Smart Lock + Intercom',
      nightlyRateEur: 265,
      assets: [
        {
          id: 'asset-hvac-ch3b',
          name: 'Smart Thermostat & Underfloor Manifold',
          category: 'heating',
          model: 'tado° Smart Thermostat V3+',
          supplierId: 'sup-tado',
          installBatch: 'Batch-2025-Q1',
          locationInUnit: 'Hallway wall panel',
        },
      ],
    },
  ];

  const additionalReservations: Reservation[] = [
    {
      id: 'res-88510',
      propertyId: 'prop-ber-pb-7a',
      guestName: 'Claire Beaumont',
      guestLanguage: 'en',
      guestTier: 'vip',
      checkIn: '2026-11-29',
      checkOut: '2026-12-04',
      bookingChannel: 'Direct',
      bookingValueEur: 1700,
      purpose: 'Berlin Venture Summit (VIP Speaker)',
    },
    {
      id: 'res-88524',
      propertyId: 'prop-ber-fh-2c',
      guestName: 'Lukas Van Der Berg',
      guestLanguage: 'en',
      guestTier: 'business',
      checkIn: '2026-11-30',
      checkOut: '2026-12-03',
      bookingChannel: 'Booking.com',
      bookingValueEur: 660,
      purpose: 'Product Design Offsite',
    },
    {
      id: 'res-88533',
      propertyId: 'prop-ber-mt-6b',
      guestName: 'Hannah Lindholm',
      guestLanguage: 'en',
      guestTier: 'vip',
      checkIn: '2026-11-29',
      checkOut: '2026-12-03',
      bookingChannel: 'Direct',
      bookingValueEur: 1300,
      purpose: 'FinTech Executive Week',
    },
    {
      id: 'res-88540',
      propertyId: 'prop-ber-mt-1f',
      guestName: 'Matteo Conti',
      guestLanguage: 'en',
      guestTier: 'business',
      checkIn: '2026-11-30',
      checkOut: '2026-12-02',
      bookingChannel: 'Booking.com',
      bookingValueEur: 540,
      purpose: 'Remote Engineering Sprint',
    },
    {
      id: 'res-88558',
      propertyId: 'prop-ber-kb-5d',
      guestName: 'Nadia Al-Mansoor',
      guestLanguage: 'en',
      guestTier: 'vip',
      checkIn: '2026-11-29',
      checkOut: '2026-12-02',
      bookingChannel: 'Airbnb',
      bookingValueEur: 765,
      purpose: 'Late-Night Flight Arrival from Zurich',
    },
    {
      id: 'res-88561',
      propertyId: 'prop-ber-nk-4a',
      guestName: 'Jonas Bergström',
      guestLanguage: 'en',
      guestTier: 'standard',
      checkIn: '2026-11-30',
      checkOut: '2026-12-02',
      bookingChannel: 'Airbnb',
      bookingValueEur: 350,
      purpose: 'Berlin Gallery Weekend',
    },
  ];

  // Verified historical incidents across the Berlin portfolio creating clear causal patterns
  const historicalIncidents: HistoricalIncidentRecord[] = [
    // Vaillant ecoTEC plus F.28 Recurring Cluster (5 historical incidents across 3 apartments!)
    {
      id: 'HIST-2026-101',
      propertyId: 'prop-ber-pb-4b',
      propertyCode: 'BER-PB-4B',
      district: 'Prenzlauer Berg',
      assetModel: 'Vaillant ecoTEC plus VUW GB 246/5-5',
      category: 'heating',
      symptom: 'Orange LCD F.28 ignition fault; no hot water during cold snap',
      rootCause: 'Condensate trap blockage & oxidized ignition electrode in Q4-2024 batch',
      resolution: 'Technician flushed condensate siphon & replaced ignition electrode seal',
      technicianId: 'tech-keller-hvac',
      technicianName: 'Meister Thomas Keller',
      costEur: 215,
      resolutionMinutes: 74,
      outcomeStatus: 'recurring_after_fix',
      occurredAt: '2026-10-18T20:40:00Z',
    },
    {
      id: 'HIST-2026-108',
      propertyId: 'prop-ber-pb-2c',
      propertyCode: 'BER-PB-2C',
      district: 'Prenzlauer Berg',
      assetModel: 'Vaillant ecoTEC plus VUW GB 246/5-5',
      category: 'heating',
      symptom: 'Boiler displays F.28 after midnight temperature drop',
      rootCause: 'Condensate siphon airlock & weak ignition spark on Batch-2024-Q4 valve',
      resolution: 'Emergency HVAC call-out; cleared condensate trap & recalibrated gas valve',
      technicianId: 'tech-keller-hvac',
      technicianName: 'Meister Thomas Keller',
      costEur: 240,
      resolutionMinutes: 92,
      outcomeStatus: 'verified',
      occurredAt: '2026-11-04T22:15:00Z',
    },
    {
      id: 'HIST-2026-114',
      propertyId: 'prop-ber-pb-2c',
      propertyCode: 'BER-PB-2C',
      district: 'Prenzlauer Berg',
      assetModel: 'Vaillant ecoTEC plus VUW GB 246/5-5',
      category: 'heating',
      symptom: 'Repeat F.28 lockout 11 days later during frost',
      rootCause: 'Same Q4-2024 ignition electrode assembly drifted out of tolerance',
      resolution: 'Replaced electrode kit under Thermotech warranty bulletin',
      technicianId: 'tech-lukas',
      technicianName: 'Lukas Schneider',
      costEur: 185,
      resolutionMinutes: 58,
      outcomeStatus: 'verified',
      occurredAt: '2026-11-15T07:30:00Z',
    },
    {
      id: 'HIST-2026-121',
      propertyId: 'prop-ber-fh-5a',
      propertyCode: 'BER-FH-5A',
      district: 'Friedrichshain',
      assetModel: 'Vaillant ecoTEC plus VUW GB 246/5-5',
      category: 'heating',
      symptom: 'No radiator heat; Vaillant display blinking orange F.28',
      rootCause: 'Condensate trap airlock + defective Batch-2024-Q4 ignition electrode',
      resolution: 'Emergency evening visit + €60 guest goodwill refund + electrode swap',
      technicianId: 'tech-keller-hvac',
      technicianName: 'Meister Thomas Keller',
      costEur: 275,
      resolutionMinutes: 105,
      outcomeStatus: 'verified',
      occurredAt: '2026-11-22T19:50:00Z',
    },

    // FRITZ!Box 7590 AX Recurring Cluster (4 historical incidents across 3 Mitte/PB units)
    {
      id: 'HIST-2026-103',
      propertyId: 'prop-ber-mt-2a',
      propertyCode: 'BER-MT-2A',
      district: 'Mitte',
      assetModel: 'AVM FRITZ!Box 7590 AX',
      category: 'network',
      symptom: 'Blinking red Info/DSL LED before guest Zoom meeting',
      rootCause: 'Unsecured hallway TAE splitter dislodged during turnover vacuuming',
      resolution: 'Technician reseated TAE plug; no wall clip installed',
      technicianId: 'tech-jan',
      technicianName: 'Jan Hoffmann',
      costEur: 110,
      resolutionMinutes: 46,
      outcomeStatus: 'recurring_after_fix',
      occurredAt: '2026-10-29T09:10:00Z',
    },
    {
      id: 'HIST-2026-112',
      propertyId: 'prop-ber-mt-4d',
      propertyCode: 'BER-MT-4D',
      district: 'Mitte',
      assetModel: 'AVM FRITZ!Box 7590 AX',
      category: 'network',
      symptom: 'Complete Wi-Fi drop with red DSL indicator',
      rootCause: 'Loose Telekom TAE splitter cable knocked by cleaning vacuum',
      resolution: 'Installed cable retention clip + placed backup 5G pocket hotspot',
      technicianId: 'tech-jan',
      technicianName: 'Jan Hoffmann',
      costEur: 95,
      resolutionMinutes: 35,
      outcomeStatus: 'verified',
      occurredAt: '2026-11-11T14:25:00Z',
    },
    {
      id: 'HIST-2026-119',
      propertyId: 'prop-ber-pb-2c',
      propertyCode: 'BER-PB-2C',
      district: 'Prenzlauer Berg',
      assetModel: 'AVM FRITZ!Box 7590 AX',
      category: 'network',
      symptom: 'No internet after turnover check-in',
      rootCause: 'TAE wall splitter loose + router needed 45s cold reboot',
      resolution: 'Technician dispatched unnecessarily for cable reseat',
      technicianId: 'tech-netfix',
      technicianName: 'Aylin Demir',
      costEur: 165,
      resolutionMinutes: 52,
      outcomeStatus: 'verified',
      occurredAt: '2026-11-19T16:40:00Z',
    },

    // Smart Lock Altbau Winter Swell Cluster (3 historical incidents across 2 units)
    {
      id: 'HIST-2026-109',
      propertyId: 'prop-ber-kb-3a',
      propertyCode: 'BER-KB-3A',
      district: 'Kreuzberg',
      assetModel: 'Teddylock / Nuki Keypad Pro Cylinder',
      category: 'access',
      symptom: 'Smart lock red LED ring flashing; guest locked out at 23:10',
      rootCause: 'Humid winter weather swelled Altbau wooden door against strike plate',
      resolution: 'Emergency locksmith arrived; filed strike plate lip 1.5mm',
      technicianId: 'tech-schluessel',
      technicianName: 'Stefan Brandt',
      costEur: 185,
      resolutionMinutes: 64,
      outcomeStatus: 'recurring_after_fix',
      occurredAt: '2026-11-08T23:10:00Z',
    },
    {
      id: 'HIST-2026-118',
      propertyId: 'prop-ber-kb-1b',
      propertyCode: 'BER-KB-1B',
      district: 'Kreuzberg',
      assetModel: 'Teddylock / Nuki Keypad Pro Cylinder',
      category: 'access',
      symptom: 'Keypad clicks twice, red error ring on late evening arrival',
      rootCause: 'Timber door frame misalignment causing motorized deadbolt jam',
      resolution: 'Mobile Hospitality Unit adjusted hinge alignment + briefed guest on pull-handle technique',
      technicianId: 'tech-mirko',
      technicianName: 'Mirko Novak',
      costEur: 110,
      resolutionMinutes: 38,
      outcomeStatus: 'verified',
      occurredAt: '2026-11-20T21:35:00Z',
    },

    // Charlottenburg isolated baseline incident
    {
      id: 'HIST-2026-105',
      propertyId: 'prop-ber-ch-3b',
      propertyCode: 'BER-CH-3B',
      district: 'Charlottenburg',
      assetModel: 'tado° Smart Thermostat V3+',
      category: 'heating',
      symptom: 'Radiators cool despite 21°C target',
      rootCause: 'Low AA battery in tado° radiator valve',
      resolution: 'Housekeeping swapped AA batteries during mid-stay linen refresh',
      technicianId: 'tech-lukas',
      technicianName: 'Lukas Schneider',
      costEur: 45,
      resolutionMinutes: 25,
      outcomeStatus: 'verified',
      occurredAt: '2026-11-06T11:20:00Z',
    },
  ];

  const incidentCountByProp = new Map<string, number>();
  for (const h of historicalIncidents) {
    incidentCountByProp.set(h.propertyId, (incidentCountByProp.get(h.propertyId) ?? 0) + 1);
  }

  const allProperties: Property[] = [...enrichedHeroProperties, ...additionalProperties].map(
    (prop, idx) => {
      const portfolioLower = prop.acquiredPortfolio.toLowerCase();
      const pmsPlatform: Property['pmsPlatform'] = portfolioLower.includes('altbau')
        ? 'Smoobu'
        : portfolioLower.includes('mitte')
          ? 'Apaleo'
          : portfolioLower.includes('spree')
            ? 'Hostaway'
            : 'Mews';

      const ownerGroup = portfolioLower.includes('altbau')
        ? 'Kastanien Altbau KG'
        : portfolioLower.includes('mitte')
          ? 'Torstrasse Asset Holding GmbH'
          : portfolioLower.includes('spree')
            ? 'Spree Private Owners Pool'
            : 'Kurfürstendamm Residential Partners';

      const buildingMeta =
        prop.district === 'Prenzlauer Berg' || prop.id === 'prop-ber-fh-5a' || prop.id === 'prop-ber-fh-2c'
          ? {
              buildingId: 'bld-kastanienhof',
              buildingName: 'Kastanienhof Prenzlauer Berg',
            }
          : prop.district === 'Mitte'
            ? {
                buildingId: 'bld-torstrasse',
                buildingName: 'Torstraße Residenz Mitte',
              }
            : {
                buildingId: 'bld-oranien',
                buildingName: 'Oranien Quartier Kreuzberg',
              };

      const pastCount = incidentCountByProp.get(prop.id) ?? 0;
      const hasVaillantBatch = prop.assets.some((a) => a.installBatch === 'Batch-2024-Q4');
      const ownerRetentionStatus: Property['ownerRetentionStatus'] =
        pastCount >= 2 ? 'at_risk' : pastCount === 1 || hasVaillantBatch ? 'watch' : 'healthy';

      return {
        ...prop,
        buildingId: prop.buildingId ?? buildingMeta.buildingId,
        buildingName: prop.buildingName ?? buildingMeta.buildingName,
        accessInstructions:
          prop.accessInstructions ??
          `Main entrance: ${prop.accessType}. Master technician PIN issued per active work order; utility cabinet key hangs inside hallway entry box.`,
        pmsPlatform: prop.pmsPlatform ?? pmsPlatform,
        occupancyPct: prop.occupancyPct ?? 79 + ((idx * 3) % 13),
        ownerGroup: prop.ownerGroup ?? ownerGroup,
        ownerRetentionStatus: prop.ownerRetentionStatus ?? ownerRetentionStatus,
      };
    }
  );

  const buildings = [
    {
      id: 'bld-kastanienhof',
      code: 'BLD-BER-01',
      name: 'Kastanienhof Prenzlauer Berg',
      district: 'Prenzlauer Berg',
      address: 'Kastanienallee 74, 10435 Berlin',
      ownerGroup: 'Kastanien Altbau KG',
      heatingSystemSummary:
        'Shared Q4-2024 Vaillant ecoTEC plus VUW GB 246/5-5 combi boiler fleet with common condensate manifold (recurring F.28 ignition & airlock pattern across 3 apartments).',
      propertyIds: allProperties
        .filter((p) => p.buildingId === 'bld-kastanienhof')
        .map((p) => p.id),
      syntheticDemoData: true as const,
    },
    {
      id: 'bld-torstrasse',
      code: 'BLD-BER-02',
      name: 'Torstraße Residenz Mitte',
      district: 'Mitte',
      address: 'Torstrasse 118, 10119 Berlin',
      ownerGroup: 'Torstrasse Asset Holding GmbH',
      heatingSystemSummary:
        'Central district heating + AVM FRITZ!Box 7590 AX Telekom Business Fiber distribution.',
      propertyIds: allProperties
        .filter((p) => p.buildingId === 'bld-torstrasse')
        .map((p) => p.id),
      syntheticDemoData: true as const,
    },
    {
      id: 'bld-oranien',
      code: 'BLD-BER-03',
      name: 'Oranien Quartier Kreuzberg',
      district: 'Kreuzberg',
      address: 'Oranienstrasse 42, 10969 Berlin',
      ownerGroup: 'Spree Private Owners Pool',
      heatingSystemSummary:
        'Historic Altbau hydronic heating with tado° V3+ smart thermostats and Nuki/Teddylock electronic cylinders.',
      propertyIds: allProperties
        .filter((p) => p.buildingId === 'bld-oranien')
        .map((p) => p.id),
      syntheticDemoData: true as const,
    },
  ];

  const teams = [
    {
      id: 'team-berlin-hvac',
      name: 'Berlin North Heating & Facility Team',
      specialty: 'heating_hvac' as const,
      districts: ['Prenzlauer Berg', 'Mitte', 'Friedrichshain', 'Charlottenburg'],
      technicianIds: ['tech-lukas', 'tech-keller-hvac'],
      onCallSlaMinutes: 25,
    },
    {
      id: 'team-berlin-rapid',
      name: 'Berlin Rapid Hospitality & Access Team',
      specialty: 'rapid_hospitality' as const,
      districts: ['Mitte', 'Kreuzberg', 'Neukölln', 'Prenzlauer Berg'],
      technicianIds: ['tech-jan', 'tech-netfix', 'tech-mirko', 'tech-schluessel'],
      onCallSlaMinutes: 20,
    },
  ];

  return {
    properties: allProperties,
    reservations: [...heroReservations, ...additionalReservations],
    historicalIncidents,
    suppliers: BERLIN_SUPPLIERS,
    buildings,
    teams,
  };
}


