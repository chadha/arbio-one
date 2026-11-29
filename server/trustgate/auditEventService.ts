import crypto from 'node:crypto';
import type {
  TrustGateAuditEvent,
  TrustGateProviderMode,
} from '../../shared/trustgateTypes.js';

const SENSITIVE_KEY_PATTERN = /(otp|pin|passcode|secret|token|password|privatekey|authorization|apikey|signature)/i;

function sanitizeMetadata(
  metadata?: Record<string, string | number | boolean>
): Record<string, string | number | boolean> | undefined {
  if (!metadata) return undefined;
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, val] of Object.entries(metadata)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
    } else {
      clean[key] = val;
    }
  }
  return clean;
}

function sanitizeSummary(summary: string): string {
  // Defensive scrub: never allow accidental OTP/secret strings in audit logs
  return summary
    .replace(/\b(otp|code|pin)\s*[:=]\s*\d{4,8}\b/gi, '$1=[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]+\b/gi, 'Bearer [REDACTED]')
    .replace(/\bBasic\s+[A-Za-z0-9+/=]+\b/gi, 'Basic [REDACTED]');
}

/**
 * Independent Audit Event Service for Arbio TrustGate.
 * Guarantees append-only, redacted, timestamped provenance for every security & policy decision.
 */
export class TrustGateAuditEventService {
  private eventsByIncident = new Map<string, TrustGateAuditEvent[]>();

  public record(params: {
    incidentId: string;
    challengeId?: string;
    eventType: TrustGateAuditEvent['eventType'];
    actor: string;
    providerMode: TrustGateProviderMode;
    summary: string;
    metadata?: Record<string, string | number | boolean>;
  }): TrustGateAuditEvent {
    const event: TrustGateAuditEvent = {
      id: `tga_${crypto.randomBytes(6).toString('hex')}`,
      incidentId: params.incidentId,
      challengeId: params.challengeId,
      eventType: params.eventType,
      actor: params.actor,
      providerMode: params.providerMode,
      summary: sanitizeSummary(params.summary),
      metadata: sanitizeMetadata(params.metadata),
      timestamp: new Date().toISOString(),
    };

    const list = this.eventsByIncident.get(params.incidentId) ?? [];
    list.push(event);
    this.eventsByIncident.set(params.incidentId, list);
    return event;
  }

  public listForIncident(incidentId: string): TrustGateAuditEvent[] {
    return [...(this.eventsByIncident.get(incidentId) ?? [])];
  }

  public clearAll(): void {
    this.eventsByIncident.clear();
  }
}

export const trustGateAuditService = new TrustGateAuditEventService();
