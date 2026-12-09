import { Router } from 'express';
import { InAppNotification } from '../models/Communication.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

const router = Router();
router.use(requireAuth);

router.get('/mine', asyncHandler(async (req, res) => {
  const [notifications, unreadCount] = await Promise.all([
    InAppNotification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(30).lean(),
    InAppNotification.countDocuments({ user: req.user._id, readAt: null })
  ]);
  res.json({ notifications, unreadCount });
}));

router.patch('/read-all', asyncHandler(async (req, res) => {
  const result = await InAppNotification.updateMany(
    { user: req.user._id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  res.json({ updatedCount: result.modifiedCount });
}));

router.patch('/:id/read', asyncHandler(async (req, res) => {
  const notification = await InAppNotification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, readAt: null },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!notification) {
    const exists = await InAppNotification.exists({ _id: req.params.id, user: req.user._id });
    if (!exists) throw new HttpError(404, 'Notification not found.');
    return res.json({ notification: await InAppNotification.findById(req.params.id).lean() });
  }
  res.json({ notification });
}));

export default router;
