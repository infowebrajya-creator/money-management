import type { PendingDetectedTransaction } from '@mymoney/transaction-engine';
import { processAndroidNotificationEvent, type NotificationEventPayload } from './notification-pipeline';

export interface NativeNotificationModule {
  isPermissionGranted(): Promise<boolean>;
  openNotificationSettings(): void;
}

export interface NativeEventEmitterLike {
  addListener(eventName: string, listener: (payload: NotificationEventPayload) => void): { remove(): void };
}

/**
 * Subscribes to live PhonePe, Google Pay, and Bank notifications on Samsung Galaxy S23.
 */
export function subscribeS23PaymentNotifications(params: {
  emitter: NativeEventEmitterLike;
  userId: string;
  defaultAccountId: string;
  getInbox: () => readonly PendingDetectedTransaction[];
  onDetected: (item: PendingDetectedTransaction) => void;
}) {
  return params.emitter.addListener('MyMoneyPaymentNotification', (event) => {
    const item = processAndroidNotificationEvent(
      params.userId,
      params.defaultAccountId,
      event,
      params.getInbox(),
    );
    if (item) {
      params.onDetected(item);
    }
  });
}
