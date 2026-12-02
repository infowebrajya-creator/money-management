import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatINR } from '@mymoney/ui';
import type { PaymentMethod } from '@mymoney/shared-types';
import { useMobileStore } from '../../src/state/mobile-store';

const EXPENSE_CATS = ['Food', 'Groceries', 'Petrol', 'Transportation', 'Shopping', 'Bills', 'Other'];
const INCOME_CATS = ['Salary', 'Freelancing', 'Business', 'Refunds', 'Other'];

export default function TransactionsScreen() {
  const { transactions, addManualTransaction } = useMobileStore();
  const [entryType, setEntryType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [categoryName, setCategoryName] = useState('Food');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const categories = entryType === 'expense' ? EXPENSE_CATS : INCOME_CATS;

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (filter === 'expense' && t.transactionType !== 'expense') return false;
      if (filter === 'income' && t.transactionType !== 'income' && t.transactionType !== 'refund') {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          t.merchantOrCounterparty.toLowerCase().includes(q) ||
          t.categoryName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, filter, search]);

  const handleAdd = async () => {
    const val = Number(amount);
    if (!val || val <= 0 || saving) return;
    setSaving(true);
    try {
      await addManualTransaction({
        type: entryType,
        amountRupees: val,
        merchant: merchant.trim() || categoryName,
        categoryName,
        paymentMethod,
      });
      setAmount('');
      setMerchant('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Quick Add Card */}
      <View style={styles.card}>
        <View style={styles.segmentRow}>
          <Pressable
            style={[styles.segment, entryType === 'expense' && styles.segmentActiveExpense]}
            onPress={() => {
              setEntryType('expense');
              setCategoryName('Food');
            }}
          >
            <Text style={styles.segmentText}>Expense</Text>
          </Pressable>
          <Pressable
            style={[styles.segment, entryType === 'income' && styles.segmentActiveIncome]}
            onPress={() => {
              setEntryType('income');
              setCategoryName('Salary');
            }}
          >
            <Text style={styles.segmentText}>Income</Text>
          </Pressable>
        </View>

        <TextInput
          style={styles.amountInput}
          placeholder="₹ 0"
          placeholderTextColor="#6B7892"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />
        <TextInput
          style={styles.input}
          placeholder={entryType === 'expense' ? 'Where / Merchant (e.g. Swiggy)' : 'Source (e.g. Client)'}
          placeholderTextColor="#6B7892"
          value={merchant}
          onChangeText={setMerchant}
        />

        <View style={styles.chipWrap}>
          {categories.map((cat) => (
            <Pressable
              key={cat}
              style={[styles.chip, categoryName === cat && styles.chipSelected]}
              onPress={() => setCategoryName(cat)}
            >
              <Text style={styles.chipText}>{cat}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.actions}>
          <View style={styles.methodRow}>
            {(['upi', 'cash', 'bank_transfer'] as PaymentMethod[]).map((m) => (
              <Pressable
                key={m}
                style={[styles.chip, paymentMethod === m && styles.chipGold]}
                onPress={() => setPaymentMethod(m)}
              >
                <Text style={styles.chipText}>{m === 'bank_transfer' ? 'Bank' : m.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={styles.primaryBtn} onPress={() => void handleAdd()}>
            <Text style={styles.primaryBtnText}>{saving ? 'Saving...' : 'Save'}</Text>
          </Pressable>
        </View>
      </View>

      {/* History Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>History ({filtered.length})</Text>
        <TextInput
          style={styles.input}
          placeholder="Search merchant or category..."
          placeholderTextColor="#6B7892"
          value={search}
          onChangeText={setSearch}
        />
        <View style={styles.methodRow}>
          {(['all', 'expense', 'income'] as const).map((f) => (
            <Pressable
              key={f}
              style={[styles.chip, filter === f && styles.chipSelected]}
              onPress={() => setFilter(f)}
            >
              <Text style={styles.chipText}>{f.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>

        {filtered.length === 0 ? (
          <Text style={styles.empty}>No matching transactions.</Text>
        ) : (
          filtered.map((tx) => {
            const isIncome = tx.transactionType === 'income' || tx.transactionType === 'refund';
            return (
              <View key={tx.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{tx.merchantOrCounterparty}</Text>
                  <Text style={styles.sub}>
                    {tx.categoryName} · {tx.paymentMethod.toUpperCase()}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.rowAmount,
                    { color: isIncome ? '#16A36A' : '#E05252' },
                  ]}
                >
                  {isIncome ? '+' : '-'}
                  {formatINR(tx.amountPaise, { showDecimals: false })}
                </Text>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  content: { padding: 16, gap: 16, paddingBottom: 28 },
  card: {
    backgroundColor: '#0A0D14',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 16,
    gap: 12,
  },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#121826',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  segmentActiveExpense: { borderColor: '#E05252', backgroundColor: '#2A1215' },
  segmentActiveIncome: { borderColor: '#16A36A', backgroundColor: '#0F291E' },
  segmentText: { color: '#F3F6FC', fontSize: 13, fontWeight: '600' },
  amountInput: {
    backgroundColor: '#121826',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    color: '#F3F6FC',
    padding: 14,
    fontSize: 22,
    fontWeight: '700',
  },
  input: {
    backgroundColor: '#121826',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    color: '#F3F6FC',
    padding: 11,
    fontSize: 14,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  methodRow: { flexDirection: 'row', gap: 6 },
  chip: {
    backgroundColor: '#121826',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  chipSelected: { backgroundColor: '#2855E8', borderColor: '#2855E8' },
  chipGold: { borderColor: '#C9A45C' },
  chipText: { color: '#F3F6FC', fontSize: 12, fontWeight: '500' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  primaryBtn: { backgroundColor: '#2855E8', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  sectionTitle: { color: '#F3F6FC', fontSize: 15, fontWeight: '600' },
  empty: { color: '#6B7892', fontSize: 13 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  rowTitle: { color: '#F3F6FC', fontSize: 14, fontWeight: '500' },
  sub: { color: '#6B7892', fontSize: 12 },
  rowAmount: { fontSize: 14, fontWeight: '600' },
});
