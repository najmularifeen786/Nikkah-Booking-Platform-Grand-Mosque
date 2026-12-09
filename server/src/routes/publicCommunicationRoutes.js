import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { KnowledgeEntry, SupportEscalation } from '../models/Communication.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { answerFromApprovedKnowledge } from '../services/knowledgeRetrieval.js';
import { chatbotQuestionSchema, escalationInputSchema } from '../validation/communicationSchemas.js';
import {
  createIntegrationEventIntent,
  promoteIntegrationIntent
} from '../services/integrationService.js';

const router = Router();

const chatbotLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many questions. Please wait a minute and try again.' }
});
const escalationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many support requests. Please try again later.' }
});

function redactSensitiveText(value) {
  return value.replace(/\b(?:\d[\s-]*){13}\d?\b/g, '[redacted sensitive number]');
}

router.get('/public/faqs', asyncHandler(async (req, res) => {
  const language = String(req.query.lang || 'en');
  if (!['en', 'ur', 'roman-ur'].includes(language)) {
    return res.status(400).json({ message: 'Language must be en, ur, or roman-ur.' });
  }
  const faqs = await KnowledgeEntry.find({ isActive: true, language })
    .select('category language question answer')
    .sort({ category: 1, question: 1 })
    .lean();
  res.json({ faqs });
}));

router.post('/chatbot/ask', chatbotLimiter, asyncHandler(async (req, res) => {
  const { message } = chatbotQuestionSchema.parse(req.body);
  const decisionRequest = /\b(approve my|confirm my|my application status|my booking status|my payment status|my payment accepted|should i pay|should i book|legal advice|is my nikah valid|can i book (this|that)|is this slot available|availability for (this|that)|reserve this slot)\b/i
    .test(message) ||
    /\b(?:is|was|has|have|did|will)\s+my\s+(?:application|booking|payment|slot)\b.{0,60}\b(?:approved|accepted|confirmed|verified|valid|paid|complete|completed|okay|ok)\b/i.test(message) ||
    /\b(?:can|could|please)\s+(?:you|i)\s+(?:book|reserve|cancel|reschedule|approve|confirm|verify)\b/i.test(message) ||
    /\b(?:cancel|reschedule)\s+my\s+(?:application|booking|slot)\b/i.test(message) ||
    /\b(mera|meri|mere)\s+(application|booking|payment).{0,30}\b(status|approve|approved|confirm|confirmed|accept|verified)\b/i.test(message) ||
    /(میری درخواست.*(منظور|تصدیق)|میری ادائیگی.*(منظور|تصدیق|درست)|میری بکنگ.*(منظور|تصدیق)|میرا نکاح.*درست|قانونی مشورہ)/u.test(message);
  if (decisionRequest) {
    const isUrdu = /[\u0600-\u06ff]/u.test(message);
    const isRomanUrdu = /\b(kya|kaise|hai|hain|mera|meri|mujhe|karna|chahiye)\b/i.test(message);
    const answer = isUrdu
      ? 'میں درخواست، ادائیگی یا قانونی فیصلے نہیں کر سکتا۔ براہِ کرم انسانی معاونت کے لیے سوال بھیجیں۔'
      : isRomanUrdu
        ? 'Main application, payment, ya legal faisla nahi kar sakta. Barah-e-karam insani madad ke liye sawal bhejein.'
        : 'I cannot make application, payment, or legal decisions. Please send this question to human support.';
    return res.json({ answer, needsEscalation: true });
  }

  res.json(await answerFromApprovedKnowledge(message));
}));

router.post('/chatbot/escalate', escalationLimiter, asyncHandler(async (req, res) => {
  const input = escalationInputSchema.parse(req.body);
  const escalation = new SupportEscalation({
    ...input,
    question: redactSensitiveText(input.question),
    conversationSummary: redactSensitiveText(input.conversationSummary),
    applicationCode: input.applicationCode || null
  });
  const integrationIntent = createIntegrationEventIntent({
    eventType: 'support.handoff_requested',
    idempotencyKey: `support.handoff_requested:${escalation._id}`,
    aggregateType: 'SupportEscalation',
    aggregateId: escalation._id,
    inAppStatus: 'Skipped',
    payload: { escalationId: String(escalation._id) }
  });
  escalation.pendingIntegrationEvents.push(integrationIntent);
  await escalation.save();
  await promoteIntegrationIntent({
    sourceModel: SupportEscalation,
    aggregateId: escalation._id,
    intentId: integrationIntent.intentId
  });
  res.status(201).json({
    escalation: { _id: escalation._id, status: escalation.status },
    message: 'Your request was saved for mosque staff follow-up.'
  });
}));

export default router;
