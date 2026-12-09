import { InAppNotification } from '../models/Communication.js';
import { markInAppDelivery } from './integrationService.js';

export async function notifyApplicant(application, { eventType, title, message, integrationEventId = null }) {
  if (!application?.applicant) return null;
  let notification;
  try {
    notification = await InAppNotification.create({
      user: application.applicant,
      application: application._id,
      eventType,
      title,
      message,
      ...(integrationEventId ? { sourceEventId: integrationEventId } : {})
    });
  } catch (error) {
    if (error.code !== 11000 || !integrationEventId) throw error;
    notification = await InAppNotification.findOne({ sourceEventId: integrationEventId });
    if (!notification) throw error;
  }
  if (integrationEventId) await markInAppDelivery(integrationEventId, notification._id);
  return notification;
}
