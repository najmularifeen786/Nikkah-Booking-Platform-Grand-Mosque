import { Router } from 'express';
import { KnowledgeEntry, SupportEscalation } from '../models/Communication.js';
import { requireAdmin, requireAuth } from '../middleware/requireAuth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { writeAudit } from '../services/workflowService.js';
import {
  escalationUpdateSchema,
  knowledgeEntrySchema,
  knowledgeUpdateSchema
} from '../validation/communicationSchemas.js';

const router = Router();
router.use(requireAuth);

router.get('/knowledge', requireAdmin, asyncHandler(async (_req, res) => {
  const entries = await KnowledgeEntry.find().sort({ updatedAt: -1 }).limit(500).lean();
  res.json({ entries });
}));

router.post('/knowledge', requireAdmin, asyncHandler(async (req, res) => {
  const input = knowledgeEntrySchema.parse(req.body);
  const entry = await KnowledgeEntry.create({
    ...input,
    isActive: true,
    createdBy: req.user._id,
    updatedBy: req.user._id
  });
  await writeAudit(req, {
    action: 'chatbot.knowledge_published',
    entityType: 'KnowledgeEntry',
    entityId: entry._id,
    changes: { category: entry.category, language: entry.language }
  });
  res.status(201).json({ entry });
}));

router.patch('/knowledge/:id', requireAdmin, asyncHandler(async (req, res) => {
  const input = knowledgeUpdateSchema.parse(req.body);
  const entry = await KnowledgeEntry.findByIdAndUpdate(
    req.params.id,
    { $set: { ...input, updatedBy: req.user._id } },
    { new: true, runValidators: true }
  );
  if (!entry) throw new HttpError(404, 'Knowledge entry not found.');
  await writeAudit(req, {
    action: input.isActive ? 'chatbot.knowledge_activated' : 'chatbot.knowledge_deactivated',
    entityType: 'KnowledgeEntry',
    entityId: entry._id,
    changes: { isActive: entry.isActive }
  });
  res.json({ entry });
}));

router.get('/escalations', requireAdmin, asyncHandler(async (_req, res) => {
  const escalations = await SupportEscalation.find().sort({ createdAt: -1 }).limit(200).lean();
  res.json({ escalations });
}));

router.patch('/escalations/:id', requireAdmin, asyncHandler(async (req, res) => {
  const { status } = escalationUpdateSchema.parse(req.body);
  const escalation = await SupportEscalation.findByIdAndUpdate(
    req.params.id,
    {
      $set: {
        status,
        resolvedBy: status === 'Resolved' ? req.user._id : null,
        resolvedAt: status === 'Resolved' ? new Date() : null
      }
    },
    { new: true, runValidators: true }
  );
  if (!escalation) throw new HttpError(404, 'Support request not found.');
  await writeAudit(req, {
    action: `support_escalation.${status.toLowerCase()}`,
    entityType: 'SupportEscalation',
    entityId: escalation._id,
    changes: { status }
  });
  res.json({ escalation });
}));

export default router;
