import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AppState,
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import * as Linking from 'expo-linking';
import {
  parsePaymentNotification,
  type PendingDetectedTransaction,
} from '@mymoney/transaction-engine';
import type { Account, PaymentMethod, Transaction } from '@mymoney/shared-types';
import {
  processAndroidNotificationEvent,
  type NotificationEventPayload,
} from '../detection/notification-pipeline';
import {
  deleteLocalTransaction,
  loadLocalPending,
  loadLocalTransactions,
  removeLocalPending,
  replaceLocalTransactions,
  saveLocalPending,
  saveLocalTransaction,
} from '../db/local-db';
import {
  fetchMobileLedgerFromSupabase,
  mobileSupabase,
  pushTransactionToSupabase,
  reverseTransactionInSupabase,
  updateTransactionInSupabase,
} from '../lib/supabase';

export interface ManualEntryInput {
  type: 'expense' | 'income';
  amountRupees: number;
  merchant: string;
  categoryName: string;
  paymentMethod: PaymentMethod;
  notes?: string;
}

interface MobileStoreValue {
  accounts: Account[];
  transactions: Transaction[];
  pending: PendingDetectedTransaction[];
  activeTagItem: PendingDetectedTransaction | null;
  userEmail: string | null;
  syncing: boolean;
  setActiveTagItem: (item: PendingDetectedTransaction | null) => void;
  confirmPending: (item: PendingDetectedTransaction, categoryName: string, reason?: string) => Promise<void>;
  rejectPending: (id: string) => void;
  addManualTransaction: (input: ManualEntryInput) => Promise<void>;
  updateTransaction: (tx: Transaction) => Promise<void>;
  deleteOrReverseTransaction: (tx: Transaction) => Promise<void>;
  triggerTestPrompt: (app: 'google_pay' | 'phonepe') => void;
  signInWithSupabase: (email: string, password: string) => Promise<string | null>;
  signOutFromSupabase: () => Promise<void>;
  refreshLedger: () => Promise<void>;
}

const MobileStoreContext = createContext<MobileStoreValue | null>(null);

export function MobileStoreProvider({ children }: { children: React.ReactNode }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pending, setPending] = useState<PendingDetectedTransaction[]>([]);
  const [activeTagItem, setActiveTagItem] = useState<PendingDetectedTransaction | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const pendingRef = useRef<PendingDetectedTransaction[]>([]);
  pendingRef.current = pending;

  const enqueueParsedEvents = useCallback((events: NotificationEventPayload[]) => {
    if (events.length === 0) return;
    const newlyAdded: PendingDetectedTransaction[] = [];
    let workingList = [...pendingRef.current];

    for (const ev of events) {
      const parsed = processAndroidNotificationEvent('user-aryan', 'primary', ev, workingList);
      if (parsed) {
        const alreadyQueued = workingList.some(
          (p) => p.fingerprintHash === parsed.fingerprintHash && Math.abs(new Date(p.occurredAt).getTime() - new Date(parsed.occurredAt).getTime()) < 5000,
        );
        if (!alreadyQueued) {
          saveLocalPending(parsed);
          workingList = [parsed, ...workingList];
          newlyAdded.push(parsed);
        }
      }
    }

    if (newlyAdded.length > 0) {
      setPending(workingList);
      setActiveTagItem(newlyAdded[0] ?? null);
    }
  }, []);

  const drainNativeQueue = useCallback(async () => {
    const mod = NativeModules.MyMoneyNotificationModule;
    if (!mod?.consumeQueuedNotifications) return;
    try {
      const queued = (await mod.consumeQueuedNotifications()) as NotificationEventPayload[];
      if (Array.isArray(queued) && queued.length > 0) {
        enqueueParsedEvents(queued);
      }
    } catch {
      // Ignore native bridge error
    }
  }, [enqueueParsedEvents]);

  const refreshLedger = useCallback(async () => {
    setSyncing(true);
    try {
      const { data: sessionRes } = await mobileSupabase.auth.getSession();
      const email = sessionRes.session?.user?.email ?? null;
      setUserEmail(email);

      if (email) {
        const live = await fetchMobileLedgerFromSupabase();
        setAccounts(live.accounts);
        setTransactions(live.transactions);
        replaceLocalTransactions(live.transactions);
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  // Load SQLite cache, request Android 13+ notification permission, drain native queue, and restore session
  useEffect(() => {
    const initialPending = loadLocalPending();
    pendingRef.current = initialPending;
    setTransactions(loadLocalTransactions());
    setPending(initialPending);
    void refreshLedger();
    void drainNativeQueue();

    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      void PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void drainNativeQueue();
      }
    });

    const { data: listener } = mobileSupabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
      if (session?.user) {
        void refreshLedger();
      }
    });
    return () => {
      appSub.remove();
      listener.subscription.unsubscribe();
    };
  }, [refreshLedger, drainNativeQueue]);

  // Listen to live Google Pay / PhonePe notifications from MyMoneyNotificationModule
  useEffect(() => {
    const mod = NativeModules.MyMoneyNotificationModule;
    if (!mod) return;
    const emitter = new NativeEventEmitter(mod);
    const sub = emitter.addListener('MyMoneyPaymentNotification', (event: NotificationEventPayload) => {
      enqueueParsedEvents([event]);
    });
    return () => sub.remove();
  }, [enqueueParsedEvents]);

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
        saveLocalPending(item);
        setPending((prev) => [item, ...prev]);
        setActiveTagItem(item);
      }
    };

    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, []);

  const confirmPending = async (
    item: PendingDetectedTransaction,
    categoryName: string,
    reason?: string,
  ) => {
    const tx: Transaction = {
      id: item.id,
      accountId: accounts[0]?.id ?? 'primary',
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
    saveLocalTransaction(tx);
    removeLocalPending(item.id);
    setTransactions((prev) => [tx, ...prev]);
    setPending((prev) => prev.filter((p) => p.id !== item.id));
    setActiveTagItem(null);

    if (userEmail) {
      await pushTransactionToSupabase(tx);
      void refreshLedger();
    }
  };

  const rejectPending = (id: string) => {
    removeLocalPending(id);
    setPending((prev) => prev.filter((p) => p.id !== id));
    if (activeTagItem?.id === id) setActiveTagItem(null);
  };

  const addManualTransaction = async (input: ManualEntryInput) => {
    const amountPaise = Math.round(input.amountRupees * 100);
    if (amountPaise <= 0) return;

    const tx: Transaction = {
      id: `local-${Date.now()}`,
      accountId: accounts[0]?.id ?? (input.paymentMethod === 'cash' ? 'cash' : 'primary'),
      categoryName: input.categoryName,
      transactionType: input.type,
      amountPaise,
      paymentMethod: input.paymentMethod,
      merchantOrCounterparty: input.merchant.trim() || input.categoryName,
      notes: input.notes?.trim() || undefined,
      occurredAt: new Date().toISOString(),
      status: 'posted',
      source: 'manual',
    };

    saveLocalTransaction(tx);
    setTransactions((prev) => [tx, ...prev]);

    if (userEmail) {
      await pushTransactionToSupabase(tx);
      void refreshLedger();
    }
  };

  const updateTransaction = async (updated: Transaction) => {
    saveLocalTransaction(updated);
    setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    if (userEmail) {
      await updateTransactionInSupabase(updated);
      void refreshLedger();
    }
  };

  const deleteOrReverseTransaction = async (tx: Transaction) => {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tx.id);
    if (userEmail && isUuid && tx.status === 'posted') {
      await reverseTransactionInSupabase(tx.id);
      await refreshLedger();
    } else {
      deleteLocalTransaction(tx.id);
      setTransactions((prev) => prev.filter((t) => t.id !== tx.id));
    }
  };

  const triggerTestPrompt = (app: 'google_pay' | 'phonepe') => {
    const parsed = parsePaymentNotification('user-aryan', 'primary', {
      packageName:
        app === 'google_pay' ? 'com.google.android.apps.nbu.paisa.user' : 'com.phonepe.app',
      title: app === 'google_pay' ? 'Google Pay' : 'PhonePe',
      body: app === 'google_pay' ? 'Paid ₹250 to Swiggy' : 'Paid ₹500 to IndianOil Petrol',
      receivedAt: new Date().toISOString(),
    });
    if (!parsed) return;
    saveLocalPending(parsed);
    setPending((prev) => [parsed, ...prev]);
    setActiveTagItem(parsed);
  };

  const signInWithSupabase = async (email: string, password: string): Promise<string | null> => {
    const { error } = await mobileSupabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) return error.message;
    await refreshLedger();
    return null;
  };

  const signOutFromSupabase = async () => {
    await mobileSupabase.auth.signOut();
    setUserEmail(null);
    setAccounts([]);
  };

  return (
    <MobileStoreContext.Provider
      value={{
        accounts,
        transactions,
        pending,
        activeTagItem,
        userEmail,
        syncing,
        setActiveTagItem,
        confirmPending,
        rejectPending,
        addManualTransaction,
        updateTransaction,
        deleteOrReverseTransaction,
        triggerTestPrompt,
        signInWithSupabase,
        signOutFromSupabase,
        refreshLedger,
      }}
    >
      {children}
    </MobileStoreContext.Provider>
  );
}

export function useMobileStore(): MobileStoreValue {
  const ctx = useContext(MobileStoreContext);
  if (!ctx) throw new Error('useMobileStore must be used inside MobileStoreProvider');
  return ctx;
}
