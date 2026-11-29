import crypto from 'node:crypto';
import type {
  OtpDeliveryStatus,
  TrustGateActionType,
  TrustGateProviderMode,
  TrustGateProviderStatus,
  VerificationChallengeView,
  VerificationChannel,
  VerificationOutcome,
} from '../../shared/trustgateTypes.js';

interface InternalVerificationChallenge {
  challengeId: string;
  vonageRequestId?: string;
  providerMode: TrustGateProviderMode;
  guestId: string;
  bookingId: string;
  incidentId: string;
  sessionId: string;
  requestedAction: TrustGateActionType;
  maskedPhone: string;
  primaryChannel: VerificationChannel;
  fallbackChannel?: VerificationChannel;
  deliveryStatus: OtpDeliveryStatus;
  verificationStatus: VerificationOutcome;
  attemptsUsed: number;
  maxAttempts: number;
  createdAtMs: number;
  expiresAtMs: number;
  verifiedAt?: string;
  consumedAt?: string;
  /** Stored strictly as salted SHA-256 hash in sandbox mode — never raw OTP */
  sandboxCodeSalt?: string;
  sandboxCodeHash?: string;
}

export interface VonageAdapterOverrides {
  forceServiceUnavailable?: boolean;
  customTtlMs?: number;
  customMaxAttempts?: number;
  customCooldownMs?: number;
  fixedSandboxOtpForTest?: string;
  nowFn?: () => number;
}

export interface StartVerificationParams {
  guestId: string;
  bookingId: string;
  incidentId: string;
  sessionId: string;
  requestedAction: TrustGateActionType;
  phoneE164: string;
  maskedPhone: string;
  primaryChannel?: VerificationChannel;
  fallbackChannel?: VerificationChannel;
  overrides?: VonageAdapterOverrides;
}

export interface StartVerificationResult {
  challenge: VerificationChallengeView;
  duplicateReused: boolean;
  serviceUnavailable: boolean;
  errorMessage?: string;
  /** Returned ONLY in sandbox mock mode on initial creation for interactive demo testing; never logged or persisted */
  sandboxTestOtpHint?: string;
}

export interface CheckVerificationParams {
  challengeId: string;
  code: string;
  guestId: string;
  bookingId: string;
  incidentId: string;
  sessionId: string;
  overrides?: VonageAdapterOverrides;
}

export interface CheckVerificationResult {
  verified: boolean;
  status: VerificationOutcome;
  /** Enumeration-safe message for callers */
  publicMessage: string;
  /** Internal audit reason (never leaks OTPs) */
  auditReason: string;
  challenge?: VerificationChallengeView;
  httpStatus: number;
}

const DEFAULT_OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_DUPLICATE_COOLDOWN_MS = 45 * 1000; // 45s active challenge dedupe window

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf-8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function buildVonageAuthHeader(): string | null {
  const apiKey = process.env.VONAGE_API_KEY?.trim();
  const apiSecret = process.env.VONAGE_API_SECRET?.trim();
  if (apiKey && apiSecret) {
    const basic = Buffer.from(`${apiKey}:${apiSecret}`, 'utf-8').toString('base64');
    return `Basic ${basic}`;
  }

  const appId = process.env.VONAGE_APPLICATION_ID?.trim();
  const rawPrivateKey = process.env.VONAGE_PRIVATE_KEY?.trim();
  if (appId && rawPrivateKey) {
    const privateKeyPem = rawPrivateKey.replace(/\\n/g, '\n');
    const nowSec = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
      JSON.stringify({
        application_id: appId,
        iat: nowSec,
        exp: nowSec + 300,
        jti: crypto.randomUUID(),
      })
    );
    const signingInput = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    const signature = base64UrlEncode(signer.sign(privateKeyPem));
    return `Bearer ${signingInput}.${signature}`;
  }

  return null;
}

function hashOtp(code: string, salt: string): Buffer {
  return crypto.createHash('sha256').update(`${salt}:${code}`, 'utf-8').digest();
}

function toPublicView(c: InternalVerificationChallenge): VerificationChallengeView {
  return {
    challengeId: c.challengeId,
    vonageRequestId: c.vonageRequestId,
    providerMode: c.providerMode,
    providerLabel:
      c.providerMode === 'vonage_live'
        ? 'Vonage Verify API v2 (Live)'
        : 'Vonage Sandbox Mock (Simulated — Not Live Vonage)',
    guestId: c.guestId,
    bookingId: c.bookingId,
    incidentId: c.incidentId,
    sessionId: c.sessionId,
    requestedAction: c.requestedAction,
    maskedPhone: c.maskedPhone,
    primaryChannel: c.primaryChannel,
    fallbackChannel: c.fallbackChannel,
    deliveryStatus: c.deliveryStatus,
    verificationStatus: c.verificationStatus,
    attemptsUsed: c.attemptsUsed,
    maxAttempts: c.maxAttempts,
    expiresAt: new Date(c.expiresAtMs).toISOString(),
    createdAt: new Date(c.createdAtMs).toISOString(),
    verifiedAt: c.verifiedAt,
    consumedAt: c.consumedAt,
  };
}

/**
 * Validates Vonage Verify v2 webhook signature (HMAC-SHA256 or Bearer JWT HS256 using VONAGE_SIGNATURE_SECRET).
 */
export function validateVonageWebhookSignature(params: {
  rawBody: string;
  signatureHeader?: string;
  authorizationHeader?: string;
  secretOverride?: string;
}): { valid: boolean; reason: string } {
  const secret = (params.secretOverride ?? process.env.VONAGE_SIGNATURE_SECRET ?? '').trim();
  if (!secret) {
    return {
      valid: false,
      reason: 'VONAGE_SIGNATURE_SECRET is not configured on the server.',
    };
  }

  // Case 1: HMAC-SHA256 hex signature header (X-Vonage-Signature / X-Hub-Signature-256)
  if (params.signatureHeader) {
    const presented = params.signatureHeader.replace(/^sha256=/i, '').trim();
    const expected = crypto
      .createHmac('sha256', secret)
      .update(params.rawBody, 'utf-8')
      .digest('hex');

    const a = Buffer.from(presented, 'utf-8');
    const b = Buffer.from(expected, 'utf-8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true, reason: 'Valid HMAC-SHA256 webhook signature.' };
    }
    return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature.' };
  }

  // Case 2: Vonage HS256 JWT Bearer header with payload_hash verification
  if (params.authorizationHeader?.startsWith('Bearer ')) {
    const token = params.authorizationHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
      return { valid: false, reason: 'Malformed webhook JWT.' };
    }
    const [hdr, pay, sig] = parts;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(`${hdr}.${pay}`, 'utf-8').digest()
    );
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: 'Invalid webhook JWT signature.' };
    }
    try {
      const payloadJson = JSON.parse(Buffer.from(pay, 'base64url').toString('utf-8')) as {
        payload_hash?: string;
      };
      if (payloadJson.payload_hash) {
        const bodyHash = crypto.createHash('sha256').update(params.rawBody, 'utf-8').digest('hex');
        const ha = Buffer.from(payloadJson.payload_hash, 'utf-8');
        const hb = Buffer.from(bodyHash, 'utf-8');
        if (ha.length !== hb.length || !crypto.timingSafeEqual(ha, hb)) {
          return { valid: false, reason: 'Webhook payload_hash mismatch.' };
        }
      }
      return { valid: true, reason: 'Valid Vonage HS256 webhook JWT.' };
    } catch {
      return { valid: false, reason: 'Unreadable webhook JWT payload.' };
    }
  }

  return { valid: false, reason: 'Missing webhook signature header.' };
}

/**
 * Independent Identity Verification Service powered by Vonage Verify API v2.
 * Supports live Vonage Verify v2 (SMS primary + Voice fallback) and clearly labelled sandbox mock mode.
 */
export class IdentityVerificationService {
  private challenges = new Map<string, InternalVerificationChallenge>();

  public getProviderStatus(): TrustGateProviderStatus {
    const liveConfigured = Boolean(buildVonageAuthHeader());
    const mode: TrustGateProviderMode = liveConfigured ? 'vonage_live' : 'vonage_sandbox_mock';
    return {
      provider: 'Vonage Verify API v2',
      mode,
      liveConfigured,
      channels: ['sms', 'voice'],
      webhookSignatureConfigured: Boolean(process.env.VONAGE_SIGNATURE_SECRET?.trim()),
      notice: liveConfigured
        ? 'Live Vonage Verify API v2 credentials configured (SMS primary, Voice fallback).'
        : 'Sandbox Mock Mode active (VONAGE_API_KEY / VONAGE_API_SECRET not set). Simulated OTPs are explicitly labelled and never treated as live Vonage delivery.',
    };
  }

  public getChallenge(challengeId: string): VerificationChallengeView | undefined {
    const found = this.challenges.get(challengeId);
    return found ? toPublicView(found) : undefined;
  }

  public findByVonageRequestId(requestId: string): VerificationChallengeView | undefined {
    for (const c of this.challenges.values()) {
      if (c.vonageRequestId === requestId) {
        return toPublicView(c);
      }
    }
    return undefined;
  }

  public applyWebhookDeliveryStatus(
    vonageRequestId: string,
    status: OtpDeliveryStatus
  ): VerificationChallengeView | undefined {
    for (const c of this.challenges.values()) {
      if (c.vonageRequestId === vonageRequestId) {
        c.deliveryStatus = status;
        return toPublicView(c);
      }
    }
    return undefined;
  }

  public triggerVoiceFallback(challengeId: string): VerificationChallengeView | undefined {
    const c = this.challenges.get(challengeId);
    if (!c || c.verificationStatus !== 'pending') return undefined;
    c.deliveryStatus = 'delivered_voice';
    return toPublicView(c);
  }

  public clearAll(): void {
    this.challenges.clear();
  }

  public async initiateVerification(
    params: StartVerificationParams
  ): Promise<StartVerificationResult> {
    const now = params.overrides?.nowFn ? params.overrides.nowFn() : Date.now();
    const ttlMs = params.overrides?.customTtlMs ?? DEFAULT_OTP_TTL_MS;
    const maxAttempts = params.overrides?.customMaxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    const cooldownMs = params.overrides?.customCooldownMs ?? DEFAULT_DUPLICATE_COOLDOWN_MS;
    const primaryChannel = params.primaryChannel ?? 'sms';
    const fallbackChannel = params.fallbackChannel ?? 'voice';

    const authHeader = buildVonageAuthHeader();
    const providerMode: TrustGateProviderMode = authHeader ? 'vonage_live' : 'vonage_sandbox_mock';

    // Duplicate verification protection: reuse existing active pending challenge within cooldown
    for (const existing of this.challenges.values()) {
      const sameBinding =
        existing.incidentId === params.incidentId &&
        existing.bookingId === params.bookingId &&
        existing.guestId === params.guestId &&
        existing.requestedAction === params.requestedAction;
      if (
        sameBinding &&
        existing.verificationStatus === 'pending' &&
        now < existing.expiresAtMs &&
        now - existing.createdAtMs < cooldownMs
      ) {
        return {
          challenge: toPublicView(existing),
          duplicateReused: true,
          serviceUnavailable: false,
        };
      }
    }

    const challengeId = `tgv_${crypto.randomBytes(16).toString('hex')}`;

    // Forced or live upstream unavailability handling
    if (params.overrides?.forceServiceUnavailable) {
      const unavailableChallenge: InternalVerificationChallenge = {
        challengeId,
        providerMode,
        guestId: params.guestId,
        bookingId: params.bookingId,
        incidentId: params.incidentId,
        sessionId: params.sessionId,
        requestedAction: params.requestedAction,
        maskedPhone: params.maskedPhone,
        primaryChannel,
        fallbackChannel,
        deliveryStatus: 'service_unavailable',
        verificationStatus: 'service_unavailable',
        attemptsUsed: 0,
        maxAttempts,
        createdAtMs: now,
        expiresAtMs: now + ttlMs,
      };
      this.challenges.set(challengeId, unavailableChallenge);
      return {
        challenge: toPublicView(unavailableChallenge),
        duplicateReused: false,
        serviceUnavailable: true,
        errorMessage:
          'Identity verification provider is temporarily unavailable. Sensitive access remains blocked; escalate to Operations Manager.',
      };
    }

    // LIVE VONAGE VERIFY API v2 FLOW
    if (authHeader) {
      const targetTo = (process.env.VONAGE_TEST_TO_NUMBER?.trim() || params.phoneE164).replace(
        /[^\d+]/g,
        ''
      );
      const e164Digits = targetTo.replace(/^\+/, '');
      const brand = (process.env.VONAGE_BRAND_NAME?.trim() || 'Arbio TrustGate').slice(0, 18);

      const workflow: Array<{ channel: string; to: string }> = [
        { channel: primaryChannel, to: e164Digits },
      ];
      if (fallbackChannel && fallbackChannel !== primaryChannel) {
        workflow.push({ channel: fallbackChannel, to: e164Digits });
      }

      try {
        const response = await fetch('https://api.nexmo.com/v2/verify', {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            brand,
            workflow,
            channel_timeout: 60,
            code_length: 6,
            client_ref: `${params.incidentId}:${params.bookingId}`.slice(0, 40),
          }),
          signal: AbortSignal.timeout(10000),
        });

        const payload = (await response.json().catch(() => ({}))) as {
          request_id?: string;
          title?: string;
          detail?: string;
        };

        if (!response.ok || !payload.request_id) {
          const failedChallenge: InternalVerificationChallenge = {
            challengeId,
            providerMode: 'vonage_live',
            guestId: params.guestId,
            bookingId: params.bookingId,
            incidentId: params.incidentId,
            sessionId: params.sessionId,
            requestedAction: params.requestedAction,
            maskedPhone: params.maskedPhone,
            primaryChannel,
            fallbackChannel,
            deliveryStatus: 'service_unavailable',
            verificationStatus: 'service_unavailable',
            attemptsUsed: 0,
            maxAttempts,
            createdAtMs: now,
            expiresAtMs: now + ttlMs,
          };
          this.challenges.set(challengeId, failedChallenge);
          return {
            challenge: toPublicView(failedChallenge),
            duplicateReused: false,
            serviceUnavailable: true,
            errorMessage:
              payload.detail ||
              payload.title ||
              `Vonage Verify API v2 returned HTTP ${response.status}.`,
          };
        }

        const liveChallenge: InternalVerificationChallenge = {
          challengeId,
          vonageRequestId: payload.request_id,
          providerMode: 'vonage_live',
          guestId: params.guestId,
          bookingId: params.bookingId,
          incidentId: params.incidentId,
          sessionId: params.sessionId,
          requestedAction: params.requestedAction,
          maskedPhone: params.maskedPhone,
          primaryChannel,
          fallbackChannel,
          deliveryStatus: primaryChannel === 'sms' ? 'delivered_sms' : 'delivered_voice',
          verificationStatus: 'pending',
          attemptsUsed: 0,
          maxAttempts,
          createdAtMs: now,
          expiresAtMs: now + ttlMs,
        };
        this.challenges.set(challengeId, liveChallenge);
        return {
          challenge: toPublicView(liveChallenge),
          duplicateReused: false,
          serviceUnavailable: false,
        };
      } catch {
        const failedChallenge: InternalVerificationChallenge = {
          challengeId,
          providerMode: 'vonage_live',
          guestId: params.guestId,
          bookingId: params.bookingId,
          incidentId: params.incidentId,
          sessionId: params.sessionId,
          requestedAction: params.requestedAction,
          maskedPhone: params.maskedPhone,
          primaryChannel,
          fallbackChannel,
          deliveryStatus: 'service_unavailable',
          verificationStatus: 'service_unavailable',
          attemptsUsed: 0,
          maxAttempts,
          createdAtMs: now,
          expiresAtMs: now + ttlMs,
        };
        this.challenges.set(challengeId, failedChallenge);
        return {
          challenge: toPublicView(failedChallenge),
          duplicateReused: false,
          serviceUnavailable: true,
          errorMessage: 'Unable to reach Vonage Verify API v2 upstream endpoint.',
        };
      }
    }

    // CLEARLY LABELLED SANDBOX MOCK FLOW (NEVER REPRESENTED AS REAL VONAGE)
    const sandboxOtp =
      params.overrides?.fixedSandboxOtpForTest ??
      String(crypto.randomInt(100000, 999999));
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashOtp(sandboxOtp, salt).toString('hex');

    const mockChallenge: InternalVerificationChallenge = {
      challengeId,
      vonageRequestId: `mock-v2-${crypto.randomBytes(8).toString('hex')}`,
      providerMode: 'vonage_sandbox_mock',
      guestId: params.guestId,
      bookingId: params.bookingId,
      incidentId: params.incidentId,
      sessionId: params.sessionId,
      requestedAction: params.requestedAction,
      maskedPhone: params.maskedPhone,
      primaryChannel,
      fallbackChannel,
      deliveryStatus: primaryChannel === 'sms' ? 'delivered_sms' : 'delivered_voice',
      verificationStatus: 'pending',
      attemptsUsed: 0,
      maxAttempts,
      createdAtMs: now,
      expiresAtMs: now + ttlMs,
      sandboxCodeSalt: salt,
      sandboxCodeHash: codeHash,
    };
    this.challenges.set(challengeId, mockChallenge);

    return {
      challenge: toPublicView(mockChallenge),
      duplicateReused: false,
      serviceUnavailable: false,
      sandboxTestOtpHint:
        process.env.VONAGE_ALLOW_MOCK_DEMO_HINT === 'false' ? undefined : sandboxOtp,
    };
  }

  public async checkVerification(
    params: CheckVerificationParams
  ): Promise<CheckVerificationResult> {
    const now = params.overrides?.nowFn ? params.overrides.nowFn() : Date.now();
    const challenge = this.challenges.get(params.challengeId);

    // Enumeration protection: identical opaque error whether challengeId is missing OR bound to another booking/guest/session
    if (!challenge) {
      return {
        verified: false,
        status: 'failed_binding_mismatch',
        publicMessage: 'Verification challenge is invalid or cannot be verified for this session.',
        auditReason: 'Challenge lookup failed (unknown challenge ID).',
        httpStatus: 403,
      };
    }

    const bindingMatches =
      challenge.guestId === params.guestId &&
      challenge.bookingId === params.bookingId &&
      challenge.incidentId === params.incidentId &&
      challenge.sessionId === params.sessionId;

    if (!bindingMatches) {
      return {
        verified: false,
        status: 'failed_binding_mismatch',
        publicMessage: 'Verification challenge is invalid or cannot be verified for this session.',
        auditReason:
          'Rejected verification check due to guest/booking/incident/session binding mismatch.',
        challenge: toPublicView(challenge),
        httpStatus: 403,
      };
    }

    // Replay prevention: already consumed / verified challenges cannot be checked again
    if (challenge.consumedAt || challenge.verificationStatus === 'verified') {
      return {
        verified: false,
        status: 'failed_max_attempts',
        publicMessage: 'This verification challenge has already been used and cannot be replayed.',
        auditReason: 'Blocked OTP replay attempt on already-consumed challenge.',
        challenge: toPublicView(challenge),
        httpStatus: 409,
      };
    }

    if (challenge.verificationStatus === 'service_unavailable' || params.overrides?.forceServiceUnavailable) {
      challenge.verificationStatus = 'service_unavailable';
      return {
        verified: false,
        status: 'service_unavailable',
        publicMessage: 'Verification service is currently unavailable. Please escalate to Operations.',
        auditReason: 'Verification check blocked because verification service is unavailable.',
        challenge: toPublicView(challenge),
        httpStatus: 503,
      };
    }

    // Expiry check
    if (now > challenge.expiresAtMs) {
      challenge.verificationStatus = 'failed_expired';
      return {
        verified: false,
        status: 'failed_expired',
        publicMessage: 'Verification code has expired. Request a new code to continue.',
        auditReason: 'OTP verification rejected: challenge TTL expired.',
        challenge: toPublicView(challenge),
        httpStatus: 410,
      };
    }

    // Retry limit check
    if (challenge.attemptsUsed >= challenge.maxAttempts) {
      challenge.verificationStatus = 'failed_max_attempts';
      return {
        verified: false,
        status: 'failed_max_attempts',
        publicMessage: 'Maximum verification attempts reached. Challenge locked.',
        auditReason: `OTP verification locked after reaching max attempts (${challenge.maxAttempts}).`,
        challenge: toPublicView(challenge),
        httpStatus: 429,
      };
    }

    const normalizedCode = params.code.trim();
    if (!/^\d{4,8}$/.test(normalizedCode)) {
      challenge.attemptsUsed += 1;
      if (challenge.attemptsUsed >= challenge.maxAttempts) {
        challenge.verificationStatus = 'failed_max_attempts';
      }
      return {
        verified: false,
        status:
          challenge.attemptsUsed >= challenge.maxAttempts
            ? 'failed_max_attempts'
            : 'failed_invalid_otp',
        publicMessage: 'Invalid verification code format.',
        auditReason: `Malformed OTP format attempt ${challenge.attemptsUsed}/${challenge.maxAttempts}.`,
        challenge: toPublicView(challenge),
        httpStatus: challenge.attemptsUsed >= challenge.maxAttempts ? 429 : 400,
      };
    }

    challenge.attemptsUsed += 1;

    // LIVE VONAGE VERIFY API v2 CHECK
    if (challenge.providerMode === 'vonage_live' && challenge.vonageRequestId) {
      const authHeader = buildVonageAuthHeader();
      if (!authHeader) {
        challenge.verificationStatus = 'service_unavailable';
        return {
          verified: false,
          status: 'service_unavailable',
          publicMessage: 'Verification provider credentials unavailable.',
          auditReason: 'Missing Vonage credentials during live check.',
          challenge: toPublicView(challenge),
          httpStatus: 503,
        };
      }

      try {
        const response = await fetch(
          `https://api.nexmo.com/v2/verify/${encodeURIComponent(challenge.vonageRequestId)}`,
          {
            method: 'POST',
            headers: {
              Authorization: authHeader,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ code: normalizedCode }),
            signal: AbortSignal.timeout(10000),
          }
        );

        const payload = (await response.json().catch(() => ({}))) as {
          status?: string;
          title?: string;
          detail?: string;
        };

        if (response.ok && payload.status === 'completed') {
          const verifiedIso = new Date(now).toISOString();
          challenge.verificationStatus = 'verified';
          challenge.verifiedAt = verifiedIso;
          challenge.consumedAt = verifiedIso;
          return {
            verified: true,
            status: 'verified',
            publicMessage: 'Identity verified via Vonage Verify API v2.',
            auditReason: 'Live Vonage Verify v2 check returned status=completed.',
            challenge: toPublicView(challenge),
            httpStatus: 200,
          };
        }

        if (response.status === 410) {
          challenge.verificationStatus = 'failed_expired';
          return {
            verified: false,
            status: 'failed_expired',
            publicMessage: 'Verification code has expired.',
            auditReason: 'Vonage Verify v2 reported expired/completed challenge (HTTP 410).',
            challenge: toPublicView(challenge),
            httpStatus: 410,
          };
        }

        const locked = challenge.attemptsUsed >= challenge.maxAttempts;
        challenge.verificationStatus = locked ? 'failed_max_attempts' : 'failed_invalid_otp';
        return {
          verified: false,
          status: challenge.verificationStatus,
          publicMessage: locked
            ? 'Maximum verification attempts reached. Challenge locked.'
            : 'The verification code did not match. Please try again.',
          auditReason: `Vonage Verify v2 check failed (HTTP ${response.status}; attempt ${challenge.attemptsUsed}/${challenge.maxAttempts}).`,
          challenge: toPublicView(challenge),
          httpStatus: locked ? 429 : 400,
        };
      } catch {
        challenge.verificationStatus = 'service_unavailable';
        return {
          verified: false,
          status: 'service_unavailable',
          publicMessage: 'Verification service temporarily unreachable.',
          auditReason: 'Network/timeout error during live Vonage Verify v2 check.',
          challenge: toPublicView(challenge),
          httpStatus: 503,
        };
      }
    }

    // SANDBOX MOCK CHECK (timing-safe salted hash verification)
    if (!challenge.sandboxCodeSalt || !challenge.sandboxCodeHash) {
      return {
        verified: false,
        status: 'service_unavailable',
        publicMessage: 'Sandbox challenge state corrupted.',
        auditReason: 'Missing sandbox hash state.',
        challenge: toPublicView(challenge),
        httpStatus: 500,
      };
    }

    const candidateHash = hashOtp(normalizedCode, challenge.sandboxCodeSalt);
    const expectedHash = Buffer.from(challenge.sandboxCodeHash, 'hex');
    const matched =
      candidateHash.length === expectedHash.length &&
      crypto.timingSafeEqual(candidateHash, expectedHash);

    if (matched) {
      const verifiedIso = new Date(now).toISOString();
      challenge.verificationStatus = 'verified';
      challenge.verifiedAt = verifiedIso;
      challenge.consumedAt = verifiedIso;
      return {
        verified: true,
        status: 'verified',
        publicMessage:
          'Identity verified in Sandbox Mock Mode (Simulated — not a real Vonage verification).',
        auditReason: 'Sandbox mock OTP verified via timing-safe salted SHA-256 comparison.',
        challenge: toPublicView(challenge),
        httpStatus: 200,
      };
    }

    const locked = challenge.attemptsUsed >= challenge.maxAttempts;
    challenge.verificationStatus = locked ? 'failed_max_attempts' : 'failed_invalid_otp';
    return {
      verified: false,
      status: challenge.verificationStatus,
      publicMessage: locked
        ? 'Maximum verification attempts reached. Challenge locked.'
        : `Incorrect verification code (${challenge.maxAttempts - challenge.attemptsUsed} attempt(s) remaining).`,
      auditReason: `Sandbox mock OTP mismatch (attempt ${challenge.attemptsUsed}/${challenge.maxAttempts}).`,
      challenge: toPublicView(challenge),
      httpStatus: locked ? 429 : 400,
    };
  }
}

export const identityVerificationService = new IdentityVerificationService();
