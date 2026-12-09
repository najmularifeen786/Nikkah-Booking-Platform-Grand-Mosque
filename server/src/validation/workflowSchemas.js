import { z } from 'zod';
import { isValidIsoDate, minutesAfterMidnight } from '../utils/businessTime.js';

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDate);
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/).refine((value) => Number.isFinite(minutesAfterMidnight(value)));
const intervalSchema = z.object({
  startTime: timeSchema,
  endTime: timeSchema
}).strict().refine(
  (interval) => minutesAfterMidnight(interval.endTime) > minutesAfterMidnight(interval.startTime),
  'End time must be after start time.'
);

export const applicationInputSchema = z.object({
  applicantFullName: z.string().trim().min(2).max(120),
  applicantCnic: z.string().trim().regex(/^\d{5}-\d{7}-\d{1}$/),
  address: z.string().trim().min(3).max(500),
  residencyStatus: z.enum(['Resident', 'NonResident']),
  guestCount: z.number().int().min(1).max(50),
  mobileNumber: z.string().trim().regex(/^03\d{9}$/),
  email: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
  brideName: z.string().trim().min(2).max(120),
  groomName: z.string().trim().min(2).max(120),
  brideMaritalStatus: z.enum(['Unmarried', 'Married', 'Divorced', 'Widowed']),
  groomMaritalStatus: z.enum(['Unmarried', 'Married', 'Divorced', 'Widowed']),
  recommendedBy: z.string().trim().max(120).optional().default(''),
  consentAccepted: z.literal(true),
  requestedDate: isoDateSchema,
  slotStartTime: timeSchema,
  slotEndTime: timeSchema,
  consentPolicyVersion: z.string().trim().min(1).max(80)
}).strict().refine(
  (input) => minutesAfterMidnight(input.slotEndTime) - minutesAfterMidnight(input.slotStartTime) === 30,
  'Nikah bookings must use a 30-minute slot.'
);

const weeklyDaySchema = z.object({
  weekday: z.number().int().min(0).max(6),
  isOpen: z.boolean(),
  intervals: z.array(intervalSchema).max(4)
}).strict().refine((day) => day.isOpen ? day.intervals.length > 0 : day.intervals.length === 0);

export const weeklyScheduleSchema = z.object({
  weeklySchedule: z.array(weeklyDaySchema).length(7)
}).strict().refine(
  ({ weeklySchedule }) => new Set(weeklySchedule.map((day) => day.weekday)).size === 7,
  'Include exactly one schedule for each weekday.'
).refine(({ weeklySchedule }) => weeklySchedule.every(({ intervals }) => {
  const sorted = [...intervals].sort((a, b) => a.startTime.localeCompare(b.startTime));
  return sorted.every((interval, index) => index === 0 ||
    minutesAfterMidnight(interval.startTime) >= minutesAfterMidnight(sorted[index - 1].endTime));
}), 'Daily operating intervals must not overlap.');

export const settingsInputSchema = z.object({
  currentFeeAmount: z.number().int().nonnegative().safe()
}).strict();

export const blockedDateSchema = z.object({
  type: z.enum(['Holiday', 'SpecialClosure']),
  date: isoDateSchema,
  allDay: z.literal(true),
  reason: z.string().trim().min(1).max(500)
}).strict();

export const reasonSchema = z.object({
  reason: z.string().trim().min(1).max(1000)
}).strict();

export const rescheduleSchema = z.object({
  newDate: isoDateSchema,
  slotStartTime: timeSchema,
  slotEndTime: timeSchema,
  reason: z.string().trim().min(1).max(1000)
}).strict().refine(
  (input) => minutesAfterMidnight(input.slotEndTime) - minutesAfterMidnight(input.slotStartTime) === 30,
  'Nikah bookings must use a 30-minute slot.'
);
