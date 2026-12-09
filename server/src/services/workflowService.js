import { env } from '../config/env.js';
import { Application, AuditLog, Booking, Payment, Schedule, SystemSetting } from '../models/Domain.js';
import {
  BUSINESS_TIMEZONE,
  MIN_ADVANCE_DAYS,
  buildSlots,
  getEarliestBookableDate,
  getWeekdayForDate,
  isDateWithinAdvanceRule,
  isValidIsoDate
} from '../utils/businessTime.js';
import { createBlindIndex, decryptPii, encryptPii } from '../utils/crypto.js';
import { HttpError } from '../utils/httpError.js';

export const DEFAULT_BOOKING_SETTINGS = Object.freeze({
  currentFeeAmount: 1000,
  currentFeeVersion: 1,
  policyVersion: 'SRS-v1.1-DRAFT',
  allowCashPayment: false,
  timezone: BUSINESS_TIMEZONE,
  slotDurationMinutes: 30,
  minAdvanceDays: MIN_ADVANCE_DAYS,
  applicationHoldHours: 24,
  paymentDeadlineHours: 48,
  maxGuests: 50
});

export async function getBookingSettings() {
  const record = await SystemSetting.findOne({ key: 'booking' }).lean();
  return { ...DEFAULT_BOOKING_SETTINGS, ...(record?.value || {}) };
}

export async function writeAudit(req, { action, entityType, entityId = null, reason = null, changes = null }) {
  await AuditLog.create({
    actor: req?.user?._id || null,
    action,
    entityType,
    entityId,
    changes: { ...(changes || {}), ...(reason ? { reason } : {}) },
    ipAddress: req?.ip || null
  });
}

export async function expireDueReservations(now = new Date()) {
  let expiredCount = 0;
  const heldApplications = await Application.find({
    applicationState: { $in: ['PendingApproval', 'ChangesRequested'] },
    holdExpiresAt: { $lte: now }
  }).select('_id').lean();

  for (const { _id } of heldApplications) {
    const updated = await Application.findOneAndUpdate(
      {
        _id,
        applicationState: { $in: ['PendingApproval', 'ChangesRequested'] },
        holdExpiresAt: { $lte: now }
      },
      {
        $set: {
          applicationState: 'Expired',
          paymentState: 'Expired',
          bookingState: 'Expired',
          holdExpiresAt: null
        }
      },
      { new: true }
    ).select('_id applicationCode');
    if (!updated) continue;

    await Booking.updateOne(
      { application: updated._id, isActive: true },
      { $set: { isActive: false, state: 'Cancelled', holdExpiresAt: null } }
    );
    await AuditLog.create({
      actor: null,
      action: 'application.hold_expired',
      entityType: 'Application',
      entityId: updated._id,
      changes: { applicationCode: updated.applicationCode }
    });
    expiredCount += 1;
  }

  const unpaidApplications = await Application.find({
    applicationState: 'Approved',
    paymentState: { $in: ['AwaitingPayment', 'Rejected'] },
    paymentDeadlineAt: { $lte: now }
  }).select('_id applicationCode').lean();

  for (const { _id } of unpaidApplications) {
    const updated = await Application.findOneAndUpdate(
      {
        _id,
        applicationState: 'Approved',
        paymentState: { $in: ['AwaitingPayment', 'Rejected'] },
        paymentDeadlineAt: { $lte: now }
      },
      {
        $set: {
          applicationState: 'Expired',
          paymentState: 'Expired',
          bookingState: 'Expired'
        }
      },
      { new: true }
    ).select('_id applicationCode');
    if (!updated) continue;

    await Payment.updateOne(
      { application: updated._id, state: { $in: ['AwaitingPayment', 'Rejected'] } },
      { $set: { state: 'Expired' } }
    );
    await Booking.updateOne(
      { application: updated._id, isActive: true },
      { $set: { isActive: false, state: 'Cancelled', holdExpiresAt: null } }
    );
    await AuditLog.create({
      actor: null,
      action: 'payment.deadline_expired',
      entityType: 'Application',
      entityId: updated._id,
      changes: { applicationCode: updated.applicationCode }
    });
    expiredCount += 1;
  }
  return expiredCount;
}

export async function getAvailableSlots(date, now = new Date()) {
  if (!isValidIsoDate(date)) throw new HttpError(400, 'Date must use YYYY-MM-DD format.');
  if (!isDateWithinAdvanceRule(date, now)) {
    throw new HttpError(400, `Bookings must be made at least ${MIN_ADVANCE_DAYS} calendar days in advance.`);
  }

  await expireDueReservations(now);
  const specificSchedules = await Schedule.find({
    kind: { $in: ['Holiday', 'SpecialClosure'] },
    date
  }).lean();
  if (specificSchedules.some((item) => !item.isOpen)) {
    return { date, timezone: BUSINESS_TIMEZONE, scheduleConfigured: true, slots: [] };
  }

  const weekday = getWeekdayForDate(date);
  const weekly = await Schedule.findOne({ kind: 'Weekly', weekday }).lean();
  if (!weekly || !weekly.isOpen || !weekly.intervals.length) {
    return { date, timezone: BUSINESS_TIMEZONE, scheduleConfigured: Boolean(weekly), slots: [] };
  }

  const bookings = await Booking.find({
    slotDate: date,
    isActive: true
  }).select('startTime holdExpiresAt').lean();
  const occupied = new Set(bookings.map((booking) => booking.startTime));
  const slots = buildSlots(weekly.intervals).map((slot) => ({
    ...slot,
    status: occupied.has(slot.startTime) ? 'Booked' : 'Available'
  }));
  return { date, timezone: BUSINESS_TIMEZONE, scheduleConfigured: true, slots };
}

export async function validateRequestedSlot(date, startTime, endTime, now = new Date()) {
  const availability = await getAvailableSlots(date, now);
  const selected = availability.slots.find((slot) =>
    slot.startTime === startTime && slot.endTime === endTime && slot.status === 'Available'
  );
  if (!selected) throw new HttpError(409, 'That 30-minute slot is unavailable. Refresh availability and choose another slot.');
  return selected;
}

export function serializeApplication(application, { revealCnic = false } = {}) {
  const result = application.toObject();
  if (result.applicantCnicEncrypted) {
    if (revealCnic) {
      if (!env.piiEncryptionKey) {
        throw new HttpError(503, 'PII encryption is not configured on the server.');
      }
      result.applicantCnic = decryptPii(result.applicantCnicEncrypted, env.piiEncryptionKey);
    }
    delete result.applicantCnicEncrypted;
  }
  delete result.applicantCnicLookup;
  result.documentsState = result.documentState;
  result.feeAmountSnapshot = result.feeAmountPkr;
  result.readyForNikah = result.paymentState === 'Verified' && result.documentState === 'Complete';
  return result;
}

export function encryptApplicantCnic(cnic) {
  if (!env.piiEncryptionKey) throw new HttpError(503, 'PII encryption is not configured on the server.');
  return {
    applicantCnicEncrypted: encryptPii(cnic, env.piiEncryptionKey),
    applicantCnicLookup: createBlindIndex(cnic, env.piiEncryptionKey)
  };
}

export function createApplicationCode(id, date) {
  return `NKM-${date.replaceAll('-', '')}-${String(id).slice(-6).toUpperCase()}`;
}

export function getHoldExpiry(now = new Date()) {
  return new Date(now.getTime() + DEFAULT_BOOKING_SETTINGS.applicationHoldHours * 60 * 60 * 1000);
}

export async function getWeeklySchedule() {
  const records = await Schedule.find({ kind: 'Weekly' }).lean();
  const byWeekday = new Map(records.map((record) => [record.weekday, record]));
  const weeklySchedule = Array.from({ length: 7 }, (_, weekday) => {
    const record = byWeekday.get(weekday);
    return {
      weekday,
      isOpen: record?.isOpen || false,
      intervals: record?.isOpen ? record.intervals : []
    };
  });
  return weeklySchedule;
}

export async function replaceWeeklySchedule(weeklySchedule, actorId) {
  const operations = weeklySchedule.map((day) => ({
    updateOne: {
      filter: { kind: 'Weekly', weekday: day.weekday },
      update: {
        $set: {
          kind: 'Weekly',
          weekday: day.weekday,
          date: null,
          isOpen: day.isOpen,
          intervals: day.isOpen ? day.intervals : [],
          note: '',
          updatedBy: actorId
        }
      },
      upsert: true
    }
  }));
  await Schedule.bulkWrite(operations);
}

