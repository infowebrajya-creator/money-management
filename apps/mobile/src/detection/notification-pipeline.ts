import {
  matchDetectedTransaction,
  parsePaymentNotification,
  type PendingDetectedTransaction,
  type RawNotificationPayload,
} from '@mymoney/transaction-engine';

export interface NotificationEventPayload {
  packageName: string;
  title: string;
  body: string;
  receivedAtMs: number;
}

/**
 * Processes an incoming Android notification event into the Detected Transaction Inbox,
 * running OTP/PIN filtering and PhonePe+Bank duplicate matching.
 */
export function processAndroidNotificationEvent(
  userId: string,
  defaultAccountId: string,
  event: NotificationEventPayload,
  currentInbox: readonly PendingDetectedTransaction[],
): PendingDetectedTransaction | null {
  const raw: RawNotificationPayload = {
    packageName: event.packageName,
    title: event.title,
    body: event.body,
    receivedAt: new Date(event.receivedAtMs).toISOString(),
  };

  const parsed = parsePaymentNotification(userId, defaultAccountId, raw);
  if (!parsed) return null;

  const match = matchDetectedTransaction(parsed, currentInbox);
  if (match) {
    parsed.duplicateWarningOfId = match.matchedWithId;
    parsed.duplicateReason = match.reason;
  }

  return parsed;
}
