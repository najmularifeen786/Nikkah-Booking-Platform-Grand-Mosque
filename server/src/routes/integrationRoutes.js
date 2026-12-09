import { Router } from 'express';
import { z } from 'zod';
import { requireN8nIntegration } from '../middleware/requireN8nIntegration.js';
import { recordIntegrationDelivery } from '../services/integrationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

const router = Router();

const deliveryUpdateSchema = z.object({
  eventId: z.string().uuid(),
  channel: z.enum(['WhatsApp', 'Email']),
  status: z.enum(['ProviderAccepted', 'Delivered', 'Failed']),
  callbackId: z.string().uuid(),
  attemptNumber: z.number().int().min(1).max(1000),
  providerMessageId: z.string().max(200).optional(),
  deliveredAt: z.coerce.date().optional(),
  error: z.string().max(500).optional()
}).strict();

router.post('/n8n/deliveries', requireN8nIntegration, asyncHandler(async (req, res) => {
  const input = deliveryUpdateSchema.parse(req.body);
  if (input.status === 'Failed' && !input.error) {
    throw new HttpError(400, 'A delivery error is required for failed attempts.');
  }
  const event = await recordIntegrationDelivery(input);
  if (!event) throw new HttpError(404, 'Integration event not found.');
  const delivery = event.deliveries.find((item) => item.channel === input.channel);
  if (!delivery) throw new HttpError(409, 'Delivery channel is not configured for this event.');
  res.json({
    eventId: event.eventId,
    channel: delivery.channel,
    status: delivery.status,
    retryCount: delivery.retryCount
  });
}));

export default router;
