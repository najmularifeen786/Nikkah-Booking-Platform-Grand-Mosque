import { z } from 'zod';

export const knowledgeEntrySchema = z.object({
  category: z.enum(['Instructions', 'BookingPolicy', 'Payments', 'Documents', 'General']),
  language: z.enum(['en', 'ur', 'roman-ur']),
  question: z.string().trim().min(3).max(500),
  answer: z.string().trim().min(3).max(3000)
}).strict();

export const knowledgeUpdateSchema = z.object({
  isActive: z.boolean()
}).strict();

export const escalationInputSchema = z.object({
  question: z.string().trim().min(2).max(500),
  conversationSummary: z.string().trim().max(2500).optional().default(''),
  userContact: z.string().trim().min(3).max(254),
  applicationCode: z.string().trim().max(80).optional()
}).strict();

export const escalationUpdateSchema = z.object({
  status: z.enum(['InProgress', 'Resolved'])
}).strict();

export const chatbotQuestionSchema = z.object({
  message: z.string().trim().min(1).max(500)
}).strict();
