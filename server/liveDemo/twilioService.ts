import crypto from 'node:crypto';

export interface TwilioSignatureCheckInput {
  signatureHeader: string | undefined;
  fullUrl: string;
  params: Record<string, string>;
  authToken?: string;
}

export interface TwilioSignatureCheckResult {
  valid: boolean;
  reason?: string;
  enforced: boolean;
}

/**
 * Computes Twilio's official X-Twilio-Signature HMAC-SHA1 over fullUrl + sorted POST params.
 * Uses crypto.timingSafeEqual to prevent timing attacks.
 */
export function computeTwilioSignature(
  fullUrl: string,
  params: Record<string, string>,
  authToken: string
): string {
  const sortedKeys = Object.keys(params).sort();
  let data = fullUrl;
  for (const key of sortedKeys) {
    data += key + (params[key] ?? '');
  }
  return crypto.createHmac('sha1', authToken).update(data, 'utf-8').digest('base64');
}

export function validateTwilioSignature(
  input: TwilioSignatureCheckInput
): TwilioSignatureCheckResult {
  const authToken = (input.authToken ?? process.env.TWILIO_AUTH_TOKEN ?? '').trim();
  if (!authToken) {
    return {
      valid: true,
      enforced: false,
      reason: 'TWILIO_AUTH_TOKEN not set; running in simulator/sandbox mode without signature enforcement.',
    };
  }

  const provided = (input.signatureHeader ?? '').trim();
  if (!provided) {
    return {
      valid: false,
      enforced: true,
      reason: 'Missing X-Twilio-Signature header.',
    };
  }

  // Cloud Run / reverse proxies can forward https externally while Express sees http internally;
  // check the exact computed URL and its https equivalent if needed.
  const candidateUrls = [input.fullUrl];
  if (input.fullUrl.startsWith('http://')) {
    candidateUrls.push(input.fullUrl.replace(/^http:\/\//, 'https://'));
  }

  for (const url of candidateUrls) {
    const expected = computeTwilioSignature(url, input.params, authToken);
    const a = Buffer.from(expected, 'utf-8');
    const b = Buffer.from(provided, 'utf-8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true, enforced: true };
    }
  }

  return {
    valid: false,
    enforced: true,
    reason: 'Invalid X-Twilio-Signature HMAC-SHA1 digest.',
  };
}

export interface SendWhatsAppResult {
  sent: boolean;
  mode: 'twilio_live' | 'simulator_fallback';
  sid?: string;
  error?: string;
}

export async function sendTwilioWhatsAppMessage(input: {
  to: string;
  body: string;
  mediaUrl?: string;
}): Promise<SendWhatsAppResult> {
  const accountSid = (process.env.TWILIO_ACCOUNT_SID ?? '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN ?? '').trim();
  const fromRaw = (process.env.TWILIO_WHATSAPP_FROM ?? '').trim();

  if (!accountSid || !authToken || !fromRaw) {
    return {
      sent: false,
      mode: 'simulator_fallback',
      error: 'Twilio environment variables not configured; delivered in-app only.',
    };
  }

  const formatWa = (value: string) => {
    const clean = value.trim();
    if (clean.toLowerCase().startsWith('whatsapp:')) return clean;
    const digits = clean.replace(/[^\d+]/g, '');
    return `whatsapp:${digits.startsWith('+') ? digits : `+${digits}`}`;
  };

  const form = new URLSearchParams();
  form.set('From', formatWa(fromRaw));
  form.set('To', formatWa(input.to));
  form.set('Body', input.body);

  // Only pass publicly reachable HTTPS media URLs to Twilio
  if (input.mediaUrl && /^https:\/\//i.test(input.mediaUrl)) {
    form.set('MediaUrl', input.mediaUrl);
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
    accountSid
  )}/Messages.json`;

  try {
    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        sent: false,
        mode: 'simulator_fallback',
        error: `Twilio API returned HTTP ${res.status}: ${errText.slice(0, 180)}`,
      };
    }

    const json = (await res.json()) as { sid?: string };
    return {
      sent: true,
      mode: 'twilio_live',
      sid: json.sid,
    };
  } catch (err) {
    return {
      sent: false,
      mode: 'simulator_fallback',
      error: err instanceof Error ? err.message : 'Twilio request failed.',
    };
  }
}

export function sanitizeMediaUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  // Allow relative local demo asset paths or https URLs only (blocks javascript:, file:, private SSRF)
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}
