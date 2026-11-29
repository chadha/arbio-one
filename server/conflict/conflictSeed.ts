import type {
  AvailabilityIncident,
  CleaningProvider,
  CleaningTask,
  ConflictApartment,
  ConflictBooking,
  ConflictCustomer,
  ConflictPolicy,
} from '../../shared/conflictTypes.ts';

export interface ConflictBusinessDataset {
  customers: ConflictCustomer[];
  apartments: ConflictApartment[];
  bookings: ConflictBooking[];
  providers: CleaningProvider[];
  cleaningTasks: CleaningTask[];
  incidents: AvailabilityIncident[];
  policies: ConflictPolicy[];
}

export const REFERENCE_DEMO_PROMPT =
  "My apartment was unavailable for four days because the cleaning team didn't arrive. I lost revenue. I want to understand what happened and how this will be resolved.";

export const GUEST_DEMO_PROMPT =
  'I checked into Berlin Apartment 108 on booking BK-2026-1089 and the unit had not been cleaned properly after the previous guest. We had to wait three hours before settling in.';

export const GUEST_LOCKOUT_DEMO_PROMPT =
  "I'm locked outside Berlin Apartment 108 on booking BK-2026-1089. I lost my key and can't get back in.";

export const GUEST_LOCKSMITH_DEMO_PROMPT =
  "I lost the physical key to Berlin Apartment 108 on booking BK-2026-1089 and I need an emergency locksmith dispatch or permanent lock rekey.";

export function buildConflictSeedDataset(): ConflictBusinessDataset {
  return {
    customers: [
      {
        id: 'own-lindner-01',
        type: 'owner',
        name: 'Marcus Lindner',
        email: 'm.lindner@berlin-altbau-estates.example',
        phoneMasked: '+49 170 •••• 482',
        tenantId: 'tenant-lindner-ber',
        ownerAgreementId: 'AGR-BER-204-2025',
        ownerRevenueSharePct: 80,
      },
      {
        id: 'gst-weber-02',
        type: 'guest',
        name: 'Sophia Weber',
        email: 'sophia.weber@example.de',
        phoneMasked: '+49 151 •••• 914',
        tenantId: 'tenant-guest-weber',
      },
      {
        id: 'own-krause-03',
        type: 'owner',
        name: 'Dr. Katrin Krause',
        email: 'k.krause@mitte-living.example',
        phoneMasked: '+49 172 •••• 119',
        tenantId: 'tenant-krause-ber',
        ownerAgreementId: 'AGR-BER-312-2025',
        ownerRevenueSharePct: 80,
      },
    ],

    apartments: [
      {
        id: 'apt-ber-204',
        code: 'BER-APT-204',
        name: 'Berlin Apartment 204',
        district: 'Prenzlauer Berg',
        address: 'Kastanienallee 204, 10435 Berlin',
        ownerId: 'own-lindner-01',
        nightlyRateEur: 215,
        availabilityStatus: 'blocked_cleaning',
      },
      {
        id: 'apt-ber-108',
        code: 'BER-APT-108',
        name: 'Berlin Apartment 108',
        district: 'Mitte',
        address: 'Torstrasse 108, 10119 Berlin',
        ownerId: 'own-krause-03',
        nightlyRateEur: 190,
        availabilityStatus: 'available',
      },
      {
        id: 'apt-ber-312',
        code: 'BER-APT-312',
        name: 'Berlin Apartment 312',
        district: 'Friedrichshain',
        address: 'Boxhagener Str. 312, 10245 Berlin',
        ownerId: 'own-krause-03',
        nightlyRateEur: 180,
        availabilityStatus: 'available',
      },
    ],

    bookings: [
      {
        id: 'BK-2026-1042',
        apartmentId: 'apt-ber-204',
        guestName: 'Jonas Bergmann (Relocated)',
        checkIn: '2026-11-18',
        checkOut: '2026-11-22',
        nights: 4,
        nightlyRateEur: 215,
        totalRevenueEur: 860,
        status: 'cancelled_operational_failure',
        channel: 'Airbnb Direct Sync',
      },
      {
        id: 'BK-2026-1089',
        apartmentId: 'apt-ber-108',
        guestName: 'Sophia Weber',
        checkIn: '2026-11-24',
        checkOut: '2026-11-26',
        nights: 2,
        nightlyRateEur: 190,
        totalRevenueEur: 380,
        status: 'confirmed',
        channel: 'Booking.com',
      },
      {
        id: 'BK-2026-0991',
        apartmentId: 'apt-ber-312',
        guestName: 'Claire Moreau',
        checkIn: '2026-11-11',
        checkOut: '2026-11-13',
        nights: 2,
        nightlyRateEur: 180,
        totalRevenueEur: 360,
        status: 'completed',
        channel: 'Direct',
      },
    ],

    providers: [
      {
        id: 'prov-berlinsparkle',
        name: 'BerlinSparkle Cleaning GmbH',
        contractId: 'VEND-CLN-BER-014',
        slaWindowHours: 3,
        activeSince: '2025-03-01',
        reliabilityScorePct: 76,
      },
      {
        id: 'prov-spreeclean',
        name: 'SpreeClean Rapid Turnaround',
        contractId: 'VEND-CLN-BER-029',
        slaWindowHours: 2,
        activeSince: '2025-08-15',
        reliabilityScorePct: 97,
      },
    ],

    cleaningTasks: [
      {
        id: 'CLN-2026-8841',
        apartmentId: 'apt-ber-204',
        bookingId: 'BK-2026-1042',
        providerId: 'prov-berlinsparkle',
        scheduledAt: '2026-11-18T11:00:00Z',
        status: 'missed_no_show',
        notes:
          'Assigned turnover crew did not check in via Nuki Smart Lock log. Unit remained locked in dirty state and PMS auto-blocked calendar Nov 18–22.',
      },
      {
        id: 'CLN-2026-8622',
        apartmentId: 'apt-ber-312',
        bookingId: 'BK-2026-0991',
        providerId: 'prov-berlinsparkle',
        scheduledAt: '2026-11-11T10:30:00Z',
        status: 'delayed',
        notes: 'Crew arrived 3h 40m late; emergency backup cleaner dispatched to salvage check-in.',
      },
      {
        id: 'CLN-2026-8410',
        apartmentId: 'apt-ber-108',
        bookingId: 'BK-2026-1089',
        providerId: 'prov-berlinsparkle',
        scheduledAt: '2026-11-24T11:00:00Z',
        status: 'delayed',
        notes: 'Turnover delayed by 3h 15m due to route overbooking by BerlinSparkle dispatch.',
      },
    ],

    incidents: [
      {
        id: 'INC-AVAIL-204-01',
        apartmentId: 'apt-ber-204',
        bookingId: 'BK-2026-1042',
        cleaningTaskId: 'CLN-2026-8841',
        providerId: 'prov-berlinsparkle',
        title: '4-Day Calendar Unavailability Following Missed Cleaning Turnover',
        category: 'cleaning_failure',
        occurredAt: '2026-11-18T14:30:00Z',
        affectedDates: ['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'],
        affectedNights: 4,
        status: 'open',
        summary:
          'Missed turnover task CLN-2026-8841 triggered automatic PMS availability block from Nov 18 through Nov 21, forcing relocation of booking BK-2026-1042.',
      },
      {
        id: 'INC-CLN-312-PRIOR',
        apartmentId: 'apt-ber-312',
        bookingId: 'BK-2026-0991',
        cleaningTaskId: 'CLN-2026-8622',
        providerId: 'prov-berlinsparkle',
        title: 'Delayed Turnover Cleaning (3h 40m SLA Breach)',
        category: 'cleaning_failure',
        occurredAt: '2026-11-11T14:10:00Z',
        affectedDates: ['2026-11-11'],
        affectedNights: 1,
        status: 'resolved',
        summary:
          'BerlinSparkle Cleaning GmbH missed morning window at Berlin Apartment 312; resolved via emergency dispatch.',
      },
      {
        id: 'INC-CLN-108-PRIOR',
        apartmentId: 'apt-ber-108',
        bookingId: 'BK-2026-1089',
        cleaningTaskId: 'CLN-2026-8410',
        providerId: 'prov-berlinsparkle',
        title: 'Late Check-In Turnover Delay (3h 15m SLA Breach)',
        category: 'cleaning_failure',
        occurredAt: '2026-11-24T14:15:00Z',
        affectedDates: ['2026-11-24'],
        affectedNights: 1,
        status: 'resolved',
        summary:
          'Guest Sophia Weber waited 3h after scheduled check-in due to delayed cleaning by BerlinSparkle Cleaning GmbH.',
      },
    ],

    policies: [
      {
        id: 'pol-fin-01',
        code: 'POL-FIN-01',
        title: 'Owner & Guest Financial Compensation Governance',
        category: 'financial_approval',
        autoApproveCapEur: 150,
        ruleSummary:
          'Any compensation credit or payout above €150 requires explicit Operations Manager approval before financial execution. Estimated revenue loss must never be paid automatically.',
      },
      {
        id: 'pol-ops-04',
        code: 'POL-OPS-04',
        title: 'Mandatory Corrective Cleaning & Calendar Verification',
        category: 'operational_remediation',
        ruleSummary:
          'Following a missed turnover or blocked calendar, dispatch a verified backup cleaning crew within 4 hours and verify unit readiness before lifting PMS availability blocks.',
      },
      {
        id: 'pol-vend-03',
        code: 'POL-VEND-03',
        title: 'Recurring Cleaning Provider SLA Escalation',
        category: 'vendor_governance',
        ruleSummary:
          'If a cleaning provider is associated with 3 or more delayed or missed cleaning incidents within 30 days, automatically escalate for vendor contract review and assign backup coverage.',
      },
      {
        id: 'pol-own-07',
        code: 'POL-OWN-07',
        title: 'Owner Agreement §7.3 — Operational Availability Protection',
        category: 'owner_sla',
        ruleSummary:
          'Under Agreement AGR-BER-204-2025 §7.3, verified unavailability caused by an Arbio-managed turnover failure qualifies for owner net-share compensation review (80% net share of lost booking revenue).',
      },
    ],
  };
}
