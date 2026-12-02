import React, { createContext, useContext, useEffect, useState } from 'react';
import { NativeEventEmitter, NativeModules } from 'react-native';
import * as Linking from 'expo-linking';
import {
  parsePaymentNotification,
  type PendingDetectedTransaction,
} from '@mymoney/transaction-engine';
import type { Transaction } from '@mymoney/shared-types';
import { processAndroidNotificationEvent } from '../detection/notification-pipeline';

interface MobileStoreValue {
  transactions: Transaction[];
  pending: PendingDetectedTransaction[];
  activeTagItem: PendingDetectedTransaction | null;
  setActiveTagItem: (item: PendingDetectedTransaction | null) => void;
  confirmPending: (item: PendingDetectedTransaction, categoryName: string, reason?: string) => void;
  rejectPending: (id: string) => void;
  addManualExpense: (amountRupees: number, merchant: string, categoryName: string, isCash: boolean) => void;
}

const MobileStoreContext = createContext<MobileStoreValue | null>(null);

export function MobileStoreProvider({ children }: { children: React.ReactNode }) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pending, setPending] = useState<PendingDetectedTransaction[]>([]);
  const [activeTagItem, setActiveTagItem] = useState<PendingDetectedTransaction | null>(null);

  // Listen to live Google Pay / PhonePe notifications from MyMoneyNotificationModule
  useEffect(() => {
    const mod = NativeModules.MyMoneyNotificationModule;
    if (!mod) return;
    const emitter = new NativeEventEmitter(mod);
    const sub = emitter.addListener('MyMoneyPaymentNotification', (event) => {
      const parsed = processAndroidNotificationEvent('user-aryan', 'primary', event, pending);
      if (parsed) {
        setPending((prev) => [parsed, ...prev]);
        setActiveTagItem(parsed);
      }
    });
    return () => sub.remove();
  }, [pending]);

  // Handle tap on Android notification deep link: mymoney://tag?pkg=...&title=...&body=...&ts=...
  useEffect(() => {
    const handleUrl = (url: string | null) => {
      if (!url) return;
      const parsedUrl = Linking.parse(url);
      if (parsedUrl.hostname !== 'tag') return;
      const q = parsedUrl.queryParams ?? {};
      const body = typeof q.body === 'string' ? q.body : '';
      const title = typeof q.title === 'string' ? q.title : 'Google Pay';
      const pkg = typeof q.pkg === 'string' ? q.pkg : 'com.google.android.apps.nbu.paisa.user';
      const ts = typeof q.ts === 'string' ? Number(q.ts) : Date.now();
      if (!body) return;

      const item = parsePaymentNotification('user-aryan', 'primary', {
        packageName: pkg,
        title,
        body,
        receivedAt: new Date(ts).toISOString(),
      });
      if (item) {
        setPending((prev) => [item, ...prev]);
        setActiveTagItem(item);
      }
    };

    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, []);

  const confirmPending = (item: PendingDetectedTransaction, categoryName: string, reason?: string) => {
    const tx: Transaction = {
      id: item.id,
      accountId: 'primary',
      categoryName,
      transactionType: item.direction === 'credit' ? 'income' : 'expense',
      amountPaise: item.amountPaise,
      paymentMethod: 'upi',
      merchantOrCounterparty: item.merchant,
      notes: reason,
      occurredAt: item.occurredAt,
      status: 'posted',
      source: 'upi_auto',
    };
    setTransactions((prev) => [tx, ...prev]);
    setPending((prev) => prev.filter((p) => p.id !== item.id));
    setActiveTagItem(null);
  };

  const rejectPending = (id: string) => {
    setPending((prev) => prev.filter((p) => p.id !== id));
    if (activeTagItem?.id === id) setActiveTagItem(null);
  };

  const addManualExpense = (amountRupees: number, merchant: string, categoryName: string, isCash: boolean) => {
    const amountPaise = Math.round(amountRupees * 100);
    if (amountPaise <= 0) return;
    const tx: Transaction = {
      id: `${Date.now()}`,
      accountId: isCash ? 'cash' : 'primary',
      categoryName,
      transactionType: 'expense',
      amountPaise,
      paymentMethod: isCash ? 'cash' : 'upi',
      merchantOrCounterparty: merchant || categoryName,
      occurredAt: new Date().toISOString(),
      status: 'posted',
      source: 'manual',
    };
    setTransactions((prev) => [tx, ...prev]);
  };

  return (
    <MobileStoreContext.Provider
      value={{
        transactions,
        pending,
        activeTagItem,
        setActiveTagItem,
        confirmPending,
        rejectPending,
        addManualExpense,
      }}
    >
      {children}
    </MobileStoreContext.Provider>
  );
}

export function useMobileStore() {
  const ctx = useContext(MobileStoreContext);
  if (!ctx) throw new Error('useMobileStore must be used inside MobileStoreProvider');
  return ctx;
}
