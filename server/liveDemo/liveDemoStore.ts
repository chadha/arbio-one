import fs from 'node:fs';
import path from 'node:path';
import type { Response } from 'express';
import type {
  LiveApprovalAction,
  LiveAsset,
  LiveBooking,
  LiveCleaningRecord,
  LiveConversation,
  LiveDemoKpis,
  LiveDemoStateSnapshot,
  LiveGuest,
  LiveLockEvent,
  LivePayment,
  LivePolicy,
  LiveProperty,
  LiveTechnician,
  LiveTicket,
  OrganizationalMemoryItem,
  PipelineRunTrace,
  TwilioConfigStatus,
} from '../../shared/livePipelineTypes.js';

const DATA_FILE_PATH = path.resolve(process.cwd(), '.data', 'arbio-live-demo.json');

export function normalizePhoneNumber(raw: string): string {
  const cleaned = raw.replace(/^whatsapp:/i, '').replace(/[^\d+]/g, '').trim();
  if (!cleaned) return '';
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

export interface LiveDemoSeedData {
  guests: LiveGuest[];
  properties: LiveProperty[];
  bookings: LiveBooking[];
  payments: LivePayment[];
  assets: LiveAsset[];
  lockEvents: LiveLockEvent[];
  cleaningRecords: LiveCleaningRecord[];
  technicians: LiveTechnician[];
  policies: LivePolicy[];
  tickets: LiveTicket[];
  approvals: LiveApprovalAction[];
  conversations: LiveConversation[];
  traces: PipelineRunTrace[];
  memory: OrganizationalMemoryItem[];
  revenueProtectedEur: number;
  recoveryCostEur: number;
  refundsApprovedEur: number;
  netStayValueDeltaEur: number;
}

export function buildLiveDemoSeed(): LiveDemoSeedData {
  const now = Date.now();
  const isoAt = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const guests: LiveGuest[] = [
    {
      id: 'guest-sophia',
      ontologyUri: 'Guest:SophiaWeber',
      name: 'Sophia Weber',
      phone: '+491705550108',
      language: 'de',
      role: 'guest',
      vip: true,
    },
    {
      id: 'guest-marcus',
      ontologyUri: 'Guest:MarcusLindner',
      name: 'Marcus Lindner',
      phone: '+491705550142',
      language: 'en',
      role: 'guest',
    },
    {
      id: 'owner-lena',
      ontologyUri: 'Guest:LenaBrandt',
      name: 'Lena Brandt (Owner · Apt 204)',
      phone: '+491705550204',
      language: 'en',
      role: 'owner',
    },
  ];

  const properties: LiveProperty[] = [
    {
      id: 'apt108',
      ontologyUri: 'Property:BerlinApt108',
      code: 'BER-108',
      name: 'Berlin Apartment 108 Kreuzberg',
      address: 'Oranienstraße 42, 10969 Berlin-Kreuzberg',
      district: 'Kreuzberg',
      wifiNetwork: 'Arbio-Berlin-108',
      wifiPassword: 'Kreuzberg2026!',
      parkingDetails:
        'Underground courtyard garage Bay B14 (entrance via Oranienstraße 42, gate code 4418#, free for your stay).',
      entrancePhotoUrl: '/src/assets/images/arrival_courtyard_entrance_1795941143648.jpg',
      checkInTime: '15:00',
      checkOutTime: '11:00',
      nightlyRateEur: 148,
    },
    {
      id: 'apt204',
      ontologyUri: 'Property:BerlinApt204',
      code: 'BER-204',
      name: 'Berlin Apartment 204 Mitte',
      address: 'Torstraße 118, 10119 Berlin-Mitte',
      district: 'Mitte',
      wifiNetwork: 'Arbio-Berlin-204',
      wifiPassword: 'MitteLoft2026!',
      parkingDetails:
        'Public Q-Park Alexanderplatz (250m walk, €18/24h) or reserved courtyard spot C04 on request.',
      entrancePhotoUrl: '/src/assets/images/arrival_courtyard_entrance_1795941143648.jpg',
      checkInTime: '15:00',
      checkOutTime: '11:00',
      nightlyRateEur: 130,
    },
  ];

  const bookings: LiveBooking[] = [
    {
      id: 'BK-2026-1089',
      ontologyUri: 'Booking:BK-2026-1089',
      guestId: 'guest-sophia',
      propertyId: 'apt108',
      nights: 3,
      status: 'checked_in',
      checkedInAt: 'Today 21:45',
      totalAmountEur: 444,
      baseNightlyValueEur: 444,
      upsellsPaused: false,
    },
    {
      id: 'BK-2026-1042',
      ontologyUri: 'Booking:BK-2026-1042',
      guestId: 'guest-marcus',
      propertyId: 'apt204',
      nights: 3,
      status: 'checked_in',
      checkedInAt: 'Yesterday 16:20',
      nextGuestArrivalTime: '15:00',
      totalAmountEur: 412,
      baseNightlyValueEur: 412,
      upsellsPaused: false,
    },
    {
      id: 'BK-2026-2049',
      ontologyUri: 'Booking:BK-2026-2049',
      guestId: 'owner-lena',
      propertyId: 'apt204',
      nights: 3,
      status: 'upcoming',
      nextGuestArrivalTime: '15:00',
      totalAmountEur: 390,
      baseNightlyValueEur: 390,
      upsellsPaused: false,
    },
  ];

  const payments: LivePayment[] = [
    {
      id: 'PAY-1089-01',
      ontologyUri: 'Payment:PAY-1089-01',
      bookingId: 'BK-2026-1089',
      guestId: 'guest-sophia',
      amountEur: 444.0,
      currency: 'EUR',
      cardLast4: '9082',
      timestamp: isoAt(-24 * 60 * 60 * 1000),
      status: 'captured',
      referenceCode: 'STRP-1089-A',
    },
    {
      id: 'PAY-412-A',
      ontologyUri: 'Payment:PAY-412-A',
      bookingId: 'BK-2026-1042',
      guestId: 'guest-marcus',
      amountEur: 412.0,
      currency: 'EUR',
      cardLast4: '4417',
      timestamp: isoAt(-4 * 60 * 60 * 1000),
      status: 'captured',
      referenceCode: 'STRP-1042-001',
    },
    {
      id: 'PAY-412-B',
      ontologyUri: 'Payment:PAY-412-B',
      bookingId: 'BK-2026-1042',
      guestId: 'guest-marcus',
      amountEur: 412.0,
      currency: 'EUR',
      cardLast4: '4417',
      timestamp: isoAt(-4 * 60 * 60 * 1000 + 2 * 60 * 1000),
      status: 'captured',
      referenceCode: 'STRP-1042-002-DUP',
    },
  ];

  const assets: LiveAsset[] = [
    {
      id: 'asset-heating-apt108',
      ontologyUri: 'Asset:Heating#apt108',
      propertyId: 'apt108',
      type: 'heating',
      name: 'Vaillant ecoTEC Heating Thermostat',
      model: 'Vaillant ecoTEC plus VUW 246/5-5',
      resetProcedure: [
        'Check the pressure dial on the Vaillant boiler (normal range is 1.2–1.8 bar).',
        'Press and hold the crossed-flame Reset button for 3 seconds until the display clears.',
        'Set the wall thermostat to 21°C and wait 2 minutes for the radiators to warm up.',
      ],
      status: 'fault',
    },
    {
      id: 'asset-smartlock-apt108',
      ontologyUri: 'Asset:SmartLock#apt108',
      propertyId: 'apt108',
      type: 'smart_lock',
      name: 'Nuki Smart Lock Pro (Apt 108)',
      model: 'Nuki Smart Lock 4.0 Pro + Keypad',
      backupPin: '884291#',
      status: 'warning',
    },
    {
      id: 'asset-router-apt108',
      ontologyUri: 'Asset:Router#apt108',
      propertyId: 'apt108',
      type: 'router',
      name: 'FRITZ!Box 7590 AX Router',
      model: 'AVM FRITZ!Box 7590 AX',
      status: 'operational',
    },
    {
      id: 'asset-ac-apt204',
      ontologyUri: 'Asset:AC#apt204',
      propertyId: 'apt204',
      type: 'ac',
      name: 'Daikin Split Climate Unit',
      model: 'Daikin Perfera FTXM25',
      status: 'operational',
    },
  ];

  const lockEvents: LiveLockEvent[] = [
    {
      id: 'lock-ev-1',
      assetId: 'asset-smartlock-apt108',
      propertyId: 'apt108',
      bookingId: 'BK-2026-1089',
      result: 'failed_pin',
      minutesAgo: 4,
      timestamp: isoAt(-4 * 60 * 1000),
      note: 'Keypad PIN rejected (wrong suffix or door latch resistance).',
    },
    {
      id: 'lock-ev-2',
      assetId: 'asset-smartlock-apt108',
      propertyId: 'apt108',
      bookingId: 'BK-2026-1089',
      result: 'failed_pin',
      minutesAgo: 2,
      timestamp: isoAt(-2 * 60 * 1000),
      note: 'Second consecutive failed PIN entry on Apt 108 keypad.',
    },
  ];

  const cleaningRecords: LiveCleaningRecord[] = [
    {
      id: 'CLN-204-TODAY',
      ontologyUri: 'CleaningRecord:CLN-204-TODAY',
      propertyId: 'apt204',
      scheduledDate: new Date().toISOString().slice(0, 10),
      status: 'missed',
      providerName: 'BerlinSparkle Cleaning GmbH',
      providerMissesLast30Days: 3,
      nextGuestArrivalTime: '15:00',
      backupCleanerName: 'Klara Neumann',
      backupCleanerCompany: 'QuickClean Berlin Express',
      backupCleanerEta: '13:40 (finished before 15:00 check-in)',
      protectedRevenueEur: 390,
    },
  ];

  const technicians: LiveTechnician[] = [
    {
      id: 'tech-jonas',
      ontologyUri: 'Technician:JonasBecker',
      name: 'Jonas Becker',
      specialty: 'heating',
      company: 'Berlin ThermoService GmbH',
      onCall: true,
      etaMinutes: 35,
      phone: '+49 170 5550911',
    },
    {
      id: 'tech-klara',
      ontologyUri: 'Technician:KlaraNeumann',
      name: 'Klara Neumann',
      specialty: 'cleaning',
      company: 'QuickClean Berlin Express',
      onCall: true,
      etaMinutes: 40,
      phone: '+49 170 5550922',
    },
  ];

  const policies: LivePolicy[] = [
    {
      id: 'POL-FIN-01',
      ontologyUri: 'Policy:POL-FIN-01',
      name: 'Financial Approval Cap (€150)',
      rule: 'Any refund, credit, or compensation exceeding €150 (and all money disbursements) requires explicit Human Ops approval before execution.',
      thresholdEur: 150,
      requiresHumanApproval: true,
    },
    {
      id: 'POL-SAFE-01',
      ontologyUri: 'Policy:POL-SAFE-01',
      name: 'Safety Immediate Human Escalation',
      rule: 'Gas smell, fire, smoke, electrical sparks, or medical emergencies escalate immediately to Human Ops & emergency guidance.',
      requiresHumanApproval: true,
    },
    {
      id: 'POL-LOCK-01',
      ontologyUri: 'Policy:POL-LOCK-01',
      name: 'Lockout 3-Strike Human Call Rule',
      rule: 'After 2 failed PINs, issue verified backup PIN + entrance photo. On a 3rd failed attempt, escalate immediately to a live human phone call.',
      requiresHumanApproval: true,
    },
    {
      id: 'POL-FDE-01',
      ontologyUri: 'Policy:POL-FDE-01',
      name: 'Fix → Delight → Earn Hierarchy',
      rule: 'All paid upsells and revenue offers pause automatically whenever an active Basic issue exists on the stay.',
      requiresHumanApproval: false,
    },
  ];

  const conversations: LiveConversation[] = [
    {
      id: 'conv-sophia',
      guestId: 'guest-sophia',
      guestName: 'Sophia Weber',
      guestPhone: '+491705550108',
      guestLanguage: 'de',
      bookingId: 'BK-2026-1089',
      propertyId: 'apt108',
      propertyName: 'Berlin Apartment 108 Kreuzberg',
      channel: 'simulator',
      status: 'active',
      upsellsPaused: false,
      messages: [
        {
          id: 'seed-msg-sophia-1',
          conversationId: 'conv-sophia',
          sender: 'arbio',
          senderName: 'Arbio Concierge',
          channel: 'simulator',
          language: 'de',
          text: 'Willkommen in der Berlin Apartment 108 Kreuzberg, Sophia! Dein Check-in um 21:45 Uhr ist bestätigt. Schreib uns jederzeit hier auf WhatsApp, wenn du etwas brauchst.',
          timestamp: isoAt(-20 * 60 * 1000),
        },
      ],
      updatedAt: isoAt(-20 * 60 * 1000),
    },
    {
      id: 'conv-marcus',
      guestId: 'guest-marcus',
      guestName: 'Marcus Lindner',
      guestPhone: '+491705550142',
      guestLanguage: 'en',
      bookingId: 'BK-2026-1042',
      propertyId: 'apt204',
      propertyName: 'Berlin Apartment 204 Mitte',
      channel: 'simulator',
      status: 'active',
      upsellsPaused: false,
      messages: [
        {
          id: 'seed-msg-marcus-1',
          conversationId: 'conv-marcus',
          sender: 'arbio',
          senderName: 'Arbio Concierge',
          channel: 'simulator',
          language: 'en',
          text: 'Welcome to Berlin Apartment 204 Mitte, Marcus! Message us right here if you need anything during your 3-night stay.',
          timestamp: isoAt(-45 * 60 * 1000),
        },
      ],
      updatedAt: isoAt(-45 * 60 * 1000),
    },
    {
      id: 'conv-apt204',
      guestId: 'owner-lena',
      guestName: 'Lena Brandt (Owner · Apt 204)',
      guestPhone: '+491705550204',
      guestLanguage: 'en',
      bookingId: 'BK-2026-2049',
      propertyId: 'apt204',
      propertyName: 'Berlin Apartment 204 Mitte',
      channel: 'simulator',
      status: 'active',
      upsellsPaused: false,
      messages: [
        {
          id: 'seed-msg-lena-1',
          conversationId: 'conv-apt204',
          sender: 'arbio',
          senderName: 'Arbio Ops Desk',
          channel: 'simulator',
          language: 'en',
          text: 'Hello Lena — Berlin Apartment 204 Mitte turnover monitoring is active ahead of the 15:00 arrival.',
          timestamp: isoAt(-35 * 60 * 1000),
        },
      ],
      updatedAt: isoAt(-35 * 60 * 1000),
    },
  ];

  const memory: OrganizationalMemoryItem[] = [
    {
      id: 'mem-seed-1',
      kind: 'incident_learning',
      title: 'Vaillant ecoTEC Reset Playbook · Apt 108',
      detail: '3-step boiler reset clears minor pressure lockouts in 68% of winter cases; if fault persists, Jonas Becker resolves on-site within 35 min.',
      propertyId: 'apt108',
      propertyName: 'Berlin Apartment 108 Kreuzberg',
      rootCause: 'Winter pressure drop / ignition lockout on Vaillant ecoTEC',
      recommendation: 'Guide guest through 3-step reset once before dispatching Jonas Becker.',
      timeToFixMinutes: 35,
      cogneeSynced: Boolean(process.env.COGNEE_API_URL && process.env.COGNEE_API_KEY),
      cogneeStatus: process.env.COGNEE_API_URL ? 'Cognee connected' : 'Local organizational memory',
      createdAt: isoAt(-2 * 60 * 60 * 1000),
    },
  ];

  return {
    guests,
    properties,
    bookings,
    payments,
    assets,
    lockEvents,
    cleaningRecords,
    technicians,
    policies,
    tickets: [],
    approvals: [],
    conversations,
    traces: [],
    memory,
    revenueProtectedEur: 0,
    recoveryCostEur: 0,
    refundsApprovedEur: 0,
    netStayValueDeltaEur: 0,
  };
}

export class LiveDemoStore {
  public data: LiveDemoSeedData;
  private readonly persistToDisk: boolean;
  private subscribers = new Set<Response>();
  private idCounter = 100;

  constructor(options?: { persistToDisk?: boolean }) {
    this.persistToDisk =
      options?.persistToDisk ?? process.env.ARBIO_DISABLE_FILE_PERSISTENCE !== 'true';
    this.data = this.loadInitialState();
  }

  public nextId(prefix: string): string {
    this.idCounter += 1;
    return `${prefix}-${Date.now()}-${this.idCounter}`;
  }

  private loadInitialState(): LiveDemoSeedData {
    if (!this.persistToDisk) {
      return buildLiveDemoSeed();
    }
    try {
      if (fs.existsSync(DATA_FILE_PATH)) {
        const raw = fs.readFileSync(DATA_FILE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as LiveDemoSeedData;
        if (
          parsed &&
          Array.isArray(parsed.guests) &&
          Array.isArray(parsed.bookings) &&
          Array.isArray(parsed.conversations)
        ) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed if persisted file is corrupted
    }
    return buildLiveDemoSeed();
  }

  public persist(): void {
    if (!this.persistToDisk) return;
    try {
      const dir = path.dirname(DATA_FILE_PATH);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch {
      // Non-fatal in ephemeral containers
    }
  }

  public resetToSeed(): LiveDemoStateSnapshot {
    this.data = buildLiveDemoSeed();
    this.persist();
    const snapshot = this.getSnapshot();
    this.broadcast('state:reset', snapshot);
    return snapshot;
  }

  public cloneIsolated(): LiveDemoStore {
    const isolated = new LiveDemoStore({ persistToDisk: false });
    isolated.data = buildLiveDemoSeed();
    return isolated;
  }

  public findGuestByPhone(rawPhone: string): { guest: LiveGuest; mappedViaFallback: boolean } {
    const normalized = normalizePhoneNumber(rawPhone);
    const exact = this.data.guests.find(
      (g) => normalizePhoneNumber(g.phone) === normalized
    );
    if (exact) {
      return { guest: exact, mappedViaFallback: false };
    }

    const demoOverride = process.env.TWILIO_DEMO_PHONE_OVERRIDE
      ? normalizePhoneNumber(process.env.TWILIO_DEMO_PHONE_OVERRIDE)
      : '';
    if (demoOverride && normalized === demoOverride) {
      return { guest: this.data.guests[0], mappedViaFallback: false };
    }

    // Fallback for live stage WhatsApp demos from any presenter's real phone -> Sophia Weber
    return { guest: this.data.guests[0], mappedViaFallback: true };
  }

  public getGuest(guestId: string): LiveGuest | undefined {
    return this.data.guests.find((g) => g.id === guestId);
  }

  public getBookingForGuest(guestId: string): LiveBooking | undefined {
    return this.data.bookings.find((b) => b.guestId === guestId);
  }

  public getProperty(propertyId: string): LiveProperty | undefined {
    return this.data.properties.find((p) => p.id === propertyId);
  }

  public getConversationForGuest(guestId: string): LiveConversation {
    let conv = this.data.conversations.find((c) => c.guestId === guestId);
    if (!conv) {
      const guest = this.getGuest(guestId) ?? this.data.guests[0];
      const booking = this.getBookingForGuest(guest.id) ?? this.data.bookings[0];
      const property = this.getProperty(booking.propertyId) ?? this.data.properties[0];
      conv = {
        id: `conv-${guest.id}`,
        guestId: guest.id,
        guestName: guest.name,
        guestPhone: guest.phone,
        guestLanguage: guest.language,
        bookingId: booking.id,
        propertyId: property.id,
        propertyName: property.name,
        channel: 'simulator',
        status: 'active',
        upsellsPaused: booking.upsellsPaused,
        messages: [],
        updatedAt: new Date().toISOString(),
      };
      this.data.conversations.unshift(conv);
    }
    return conv;
  }

  public getTwilioStatus(): TwilioConfigStatus {
    const sid = (process.env.TWILIO_ACCOUNT_SID ?? '').trim();
    const token = (process.env.TWILIO_AUTH_TOKEN ?? '').trim();
    const from = (process.env.TWILIO_WHATSAPP_FROM ?? '').trim();
    const maskedFrom = from
      ? from.length > 6
        ? `${from.slice(0, 12)}•••${from.slice(-4)}`
        : 'configured'
      : null;

    return {
      configured: Boolean(sid && token && from),
      whatsappFromMasked: maskedFrom,
      signatureValidationEnabled: Boolean(token),
      webhookPath: '/api/whatsapp/inbound',
      cogneeConfigured: Boolean(process.env.COGNEE_API_URL && process.env.COGNEE_API_KEY),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    };
  }

  public computeKpis(): LiveDemoKpis {
    const traces = this.data.traces;
    const avgFirstReplyMs =
      traces.length > 0
        ? Math.round(traces.reduce((acc, t) => acc + t.firstReplyMs, 0) / traces.length)
        : 0;

    const resolvedTickets = this.data.tickets.filter((t) => t.status === 'resolved');
    const avgResolutionMinutes =
      resolvedTickets.length > 0
        ? Math.max(
            2,
            Math.round(
              resolvedTickets.reduce((acc, t) => {
                const start = new Date(t.createdAt).getTime();
                const end = t.resolvedAt ? new Date(t.resolvedAt).getTime() : Date.now();
                return acc + Math.max(1, (end - start) / 60000);
              }, 0) / resolvedTickets.length
            )
          )
        : traces.length > 0
          ? 18
          : 0;

    const guestMessageCount = this.data.conversations.reduce(
      (acc, c) => acc + c.messages.filter((m) => m.sender === 'guest').length,
      0
    );
    const activeConvsWithGuestMsgs = this.data.conversations.filter((c) =>
      c.messages.some((m) => m.sender === 'guest')
    ).length;
    const messagesPerIncident =
      activeConvsWithGuestMsgs > 0
        ? Number((guestMessageCount / activeConvsWithGuestMsgs).toFixed(1))
        : 0;

    const fcrCount = traces.filter(
      (t) =>
        t.lane === 'info' ||
        t.useCase === 'UC4_CLEANING' ||
        t.useCase === 'UC3_LOCKOUT' ||
        (t.useCase === 'UC1_HEATING' && !t.requiresHumanApproval)
    ).length;
    const firstContactResolutionPct =
      traces.length > 0 ? Math.round((fcrCount / traces.length) * 100) : 100;

    const baseStayValue = this.data.bookings.reduce((acc, b) => acc + b.baseNightlyValueEur, 0);
    const netStayValueEur =
      baseStayValue +
      this.data.revenueProtectedEur -
      this.data.recoveryCostEur +
      this.data.netStayValueDeltaEur;

    const anticipationMissesLogged = this.data.memory.filter(
      (m) => m.kind === 'anticipation_miss'
    ).length;

    return {
      avgFirstReplyMs,
      avgResolutionMinutes,
      messagesPerIncident,
      firstContactResolutionPct,
      netStayValueEur,
      revenueProtectedEur: this.data.revenueProtectedEur,
      recoveryCostEur: this.data.recoveryCostEur,
      refundsApprovedEur: this.data.refundsApprovedEur,
      totalTracesRun: traces.length,
      anticipationMissesLogged,
    };
  }

  public getSnapshot(): LiveDemoStateSnapshot {
    return {
      conversations: this.data.conversations,
      traces: this.data.traces.slice(0, 30),
      approvals: this.data.approvals,
      tickets: this.data.tickets,
      memory: this.data.memory.slice(0, 30),
      kpis: this.computeKpis(),
      twilioStatus: this.getTwilioStatus(),
      seedEntities: {
        guests: this.data.guests,
        properties: this.data.properties,
        bookings: this.data.bookings,
        payments: this.data.payments,
        assets: this.data.assets,
        lockEvents: this.data.lockEvents,
        cleaningRecords: this.data.cleaningRecords,
        technicians: this.data.technicians,
        policies: this.data.policies,
      },
      updatedAt: new Date().toISOString(),
    };
  }

  public subscribe(res: Response): () => void {
    this.subscribers.add(res);
    return () => {
      this.subscribers.delete(res);
    };
  }

  public broadcast(event: string, payload: unknown): void {
    if (this.subscribers.size === 0) return;
    const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of this.subscribers) {
      try {
        res.write(frame);
      } catch {
        this.subscribers.delete(res);
      }
    }
  }
}

export const liveDemoStore = new LiveDemoStore();
