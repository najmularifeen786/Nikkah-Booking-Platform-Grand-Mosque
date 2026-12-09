import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getBookingSettings } from '../services/workflowService.js';

const router = Router();

router.get('/booking-policy', asyncHandler(async (_req, res) => {
  const settings = await getBookingSettings();
  res.json({
    policy: {
      currentFeeAmount: settings.currentFeeAmount,
      currentFeeVersion: settings.currentFeeVersion,
      maxGuests: settings.maxGuests,
      slotDurationMinutes: settings.slotDurationMinutes,
      minAdvanceDays: settings.minAdvanceDays,
      timezone: settings.timezone,
      policyVersion: settings.policyVersion
    }
  });
}));

export default router;
