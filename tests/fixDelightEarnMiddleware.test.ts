import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReplyCardDraft, UnifiedStayRecord } from '../shared/inboxTypes.ts';
import type { Incident } from '../shared/types.ts';
import {
  evaluateStayBasicExpectations,
  filterRenderableRevenueCards,
  guardDraftResponse,
} from '../src/middleware/fixDelightEarnMiddleware.ts';
import { fixDelightEarnMiddleware } from '../src/hooks/useUnifiedInbox.ts';

function makeHealthyStay(overrides?: Partial<UnifiedStayRecord>): UnifiedStayRecord {
  return {
    stayId: 'stay-test-1',
    bookingCode: 'ARB-BER-1001',
    guestName: 'Sophia',
    guestLanguage: 'en',
    partyLabel: '2 adults · 3 nights',
    nights: 3,
    city: 'Berlin',
    propertyId: 'prop-ber-108',
    propertyName: 'Berlin Mitte Loft · BER-108',
    apartmentCode: 'BER-108',
    checkInDate: '2026-11-28',
    checkOutDate: '2026-12-01',
    checkInWindow: '15:00',
    checkOutWindow: '11:00',
    cleanedByTime: '10:30',
    wifiNetwork: 'Arbio-108',
    wifiPassword: 'pass',
    parkingNote: 'Courtyard spot #4',
    heatingTempC: 21.5,
    smartLockReady: true,
    gdprPersonalizationConsent: true,
    activeRulePhase: 'earn',
    openProblem: null,
    delightScore: 8.6,
    preIncidentScore: null,
    scoreHistory: [],
    netStayValue: {
      baseBookingEur: 690,
      revenueGeneratedEur: 0,
      revenueProtectedEur: 0,
      recoveryCostEur: 0,
      otaCommissionSavedEur: 0,
      netValueCreatedEur: 0,
      totalStayValueEur: 690,
      events: [],
    },
    messages: [],
    replyCards: [],
    demoBeatIndex: 0,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

function makeUpsellCard(stayId: string): ReplyCardDraft {
  return {
    id: 'rc-upsell-1',
    stayId,
    messageId: 'msg-1',
    channel: 'whatsapp',
    lane: 'request',
    rulePhase: 'earn',
    guestLanguage: 'en',
    draftText: 'We can activate early check-in at 11:00 for €25.',
    whyLine: 'Apartment cleaned by 10:30',
    groundedFacts: ['Cleaned by 10:30'],
    involvesMoney: true,
    requiresHumanApproval: true,
    handoffToHuman: false,
    offer: {
      id: 'off-1',
      category: 'early_checkin',
      label: 'Early Check-in at 11:00',
      amountEur: 25,
      isCost: false,
      otaCommissionSavedEur: 0,
      status: 'pending_ops_approval',
    },
    status: 'awaiting_approval',
  };
}

function makeOpenIncident(propertyId: string): Incident {
  return {
    id: 'INC-901',
    title: 'Vaillant boiler F28 ignition fault',
    propertyId,
    buildingId: 'bldg-mitte',
    reservationId: 'res-1',
    status: 'triaged',
    lifecycleState: 'InProgress',
    severity: 'high',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    deflectedAutonomously: false,
    messages: [],
    evidence: [],
  };
}

test('Middleware detects Basic expectation failures in stay record and blocks revenue action cards', () => {
  const coldStay = makeHealthyStay({ heatingTempC: 15.8 });
  const coldGate = evaluateStayBasicExpectations({ stay: coldStay });
  assert.equal(coldGate.phase, 'fix');
  assert.equal(coldGate.hasBasicExpectationFailure, true);
  assert.equal(coldGate.canRenderRevenueActionCards, false);

  const lockStay = makeHealthyStay({ smartLockReady: false });
  const lockGate = evaluateStayBasicExpectations({ stay: lockStay });
  assert.equal(lockGate.phase, 'fix');
  assert.equal(lockGate.canRenderRevenueActionCards, false);

  const problemStay = makeHealthyStay({
    openProblem: {
      incidentId: 'INC-108',
      title: 'No hot water',
      openedAt: new Date().toISOString(),
      status: 'dispatched',
    },
  });
  const problemGate = evaluateStayBasicExpectations({ stay: problemStay });
  assert.equal(problemGate.phase, 'fix');
  assert.equal(problemGate.canRenderRevenueActionCards, false);
});

test('filterRenderableRevenueCards strips upsell cards when an operational incident is open on the property', () => {
  const stay = makeHealthyStay();
  const staysById = new Map([[stay.stayId, stay]]);
  const upsellCard = makeUpsellCard(stay.stayId);
  const openIncident = makeOpenIncident(stay.propertyId);

  // With open operational incident -> revenue card MUST be suppressed from rendering
  const blocked = filterRenderableRevenueCards({
    cards: [upsellCard],
    staysById,
    incidents: [openIncident],
  });
  assert.equal(blocked.allowedCards.length, 0);
  assert.equal(blocked.suppressedCards.length, 1);

  // Once operational incident is Closed -> revenue card renders cleanly
  const resolvedIncident: Incident = {
    ...openIncident,
    status: 'resolved',
    lifecycleState: 'Closed',
  };
  const allowed = filterRenderableRevenueCards({
    cards: [upsellCard],
    staysById,
    incidents: [resolvedIncident],
  });
  assert.equal(allowed.allowedCards.length, 1);
  assert.equal(allowed.suppressedCards.length, 0);
});

test('GuestChannelPanel draft guard blocks upsell language while a Basic issue is open and supplies a Fix-first rewrite', () => {
  const openIncident = makeOpenIncident('prop-ber-108');
  const gate = evaluateStayBasicExpectations({
    stay: makeHealthyStay(),
    activeIncident: openIncident,
  });
  assert.equal(gate.canRenderRevenueActionCards, false);

  // Trying to draft a paid late checkout upsell while boiler incident is open -> blocked!
  const blockedDraft = guardDraftResponse({
    draftText: 'Would you like to add late checkout until 14:00 for €30?',
    guestName: 'Sophia',
    apartmentCode: 'BER-108',
    gate,
  });
  assert.equal(blockedDraft.allowedToSend, false);
  assert.equal(blockedDraft.containsBlockedUpsellCopy, true);
  assert.ok(blockedDraft.suggestedFixFirstDraft);

  // Calm fix-first response -> allowed cleanly
  const calmDraft = guardDraftResponse({
    draftText: 'Our technician Jonas is 10 minutes away to restore your heating.',
    guestName: 'Sophia',
    apartmentCode: 'BER-108',
    gate,
  });
  assert.equal(calmDraft.allowedToSend, true);
  assert.equal(calmDraft.containsBlockedUpsellCopy, false);
});

test('fixDelightEarnMiddleware in useUnifiedInbox blocks revenue cards & upsell drafts until all critical status flags are marked resolved', () => {
  const stay = makeHealthyStay();
  const upsellCard = makeUpsellCard(stay.stayId);

  // Critical flag still open -> revenue action card & upsell draft must be blocked
  const blocked = fixDelightEarnMiddleware({
    stay,
    actionCards: [upsellCard],
    draftText: 'Want to upgrade to late check-out for €30?',
    criticalStatusFlags: {
      heating_fault: 'dispatched',
      smart_lock: 'resolved',
    },
  });
  assert.equal(blocked.allCriticalFlagsResolved, false);
  assert.equal(blocked.canRenderRevenueActionCards, false);
  assert.equal(blocked.visibleActionCards.length, 0);
  assert.equal(blocked.blockedActionCards.length, 1);
  assert.equal(blocked.draftGuard.allowedToSend, false);
  assert.equal(blocked.draftGuard.containsBlockedUpsellCopy, true);

  // Once every critical status flag is marked 'resolved' -> revenue action card & drafting unlock
  const resolved = fixDelightEarnMiddleware({
    stay,
    actionCards: [upsellCard],
    draftText: 'Want to upgrade to late check-out for €30?',
    criticalStatusFlags: {
      heating_fault: 'resolved',
      smart_lock: 'resolved',
    },
  });
  assert.equal(resolved.allCriticalFlagsResolved, true);
  assert.equal(resolved.canRenderRevenueActionCards, true);
  assert.equal(resolved.visibleActionCards.length, 1);
  assert.equal(resolved.blockedActionCards.length, 0);
  assert.equal(resolved.draftGuard.allowedToSend, true);
});

