import express, { Router } from 'express';
import { liveDemoStore } from './liveDemoStore.ts';
import { processGuestMessage } from './ontologyPipeline.ts';
import {
  sanitizeMediaUrl,
  sendTwilioWhatsAppMessage,
  validateTwilioSignature,
} from './twilioService.ts';

export const whatsappRouter = Router();

/**
 * POST /api/whatsapp/inbound
 * Twilio WhatsApp webhook:
 * 1. Parses application/x-www-form-urlencoded (From, Body, NumMedia, MediaUrl0)
 * 2. Validates X-Twilio-Signature using TWILIO_AUTH_TOKEN (HMAC-SHA1 + timingSafeEqual)
 * 3. Returns HTTP 200 (<Response></Response>) immediately (< 200ms, well within Twilio's 2s SLA)
 * 4. Processes asynchronously: sends quick acknowledgement, then runs the exact 8-stage ontology pipeline & sends resolution via Twilio REST API.
 */
whatsappRouter.post(
  '/inbound',
  express.urlencoded({ extended: false, limit: '256kb' }),
  (req, res) => {
    const rawParams = (req.body ?? {}) as Record<string, unknown>;
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawParams)) {
      if (typeof v === 'string') {
        params[k] = v;
      } else if (v !== undefined && v !== null) {
        params[k] = String(v);
      }
    }

    const forwardedProto = req.header('x-forwarded-proto');
    const protocol = forwardedProto ? forwardedProto.split(',')[0].trim() : req.protocol;
    const host = req.header('x-forwarded-host') || req.get('host') || 'localhost:3000';
    const fullUrl = `${protocol}://${host}${req.originalUrl}`;

    const sigCheck = validateTwilioSignature({
      signatureHeader: req.header('x-twilio-signature'),
      fullUrl,
      params,
    });

    if (!sigCheck.valid) {
      res.status(403).type('text/plain').send(`Forbidden: ${sigCheck.reason ?? 'Invalid Twilio signature'}`);
      return;
    }

    const from = (params.From ?? '').trim();
    const body = (params.Body ?? '').trim();
    const numMedia = Number(params.NumMedia ?? '0');
    const mediaUrl0 = numMedia > 0 ? sanitizeMediaUrl(params.MediaUrl0) : undefined;

    if (!from || (!body && !mediaUrl0)) {
      res.status(400).type('text/plain').send('Missing From or Body');
      return;
    }

    // Respond to Twilio immediately (< 2 seconds requirement) with empty TwiML so async REST API sends both ACK & resolution cleanly
    res.status(200).type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');

    // Process asynchronously without blocking Twilio webhook response
    setImmediate(() => {
      void (async () => {
        try {
          const { guest } = liveDemoStore.findGuestByPhone(from);
          const isGerman = /(heizung|eiskalt|doppelt|tür|wlan|parken|gereinigt|bitte|nicht)/i.test(
            body
          );
          const ackText = isGerman
            ? `Danke ${guest.name.split(' ')[0]} — Arbio prüft deine Buchung gerade live und meldet sich in wenigen Sekunden.`
            : `Thanks ${guest.name.split(' ')[0]} — Arbio is checking your stay record live and will reply in a few seconds.`;

          // Send fast acknowledgement via Twilio REST API (if configured)
          await sendTwilioWhatsAppMessage({
            to: from,
            body: ackText,
          });

          // Run the EXACT same 8-stage ontology pipeline as the in-app simulator
          await processGuestMessage({
            channel: 'whatsapp',
            senderPhone: from,
            body: body || 'Sent photo attachment',
            mediaUrl: mediaUrl0,
          });
        } catch (err) {
          console.error('[WhatsApp Inbound Pipeline Error]', err);
        }
      })();
    });
  }
);
