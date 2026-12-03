import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pencil, RotateCcw } from 'lucide-react-native';
import { formatINR } from '@mymoney/ui';
import type { PaymentMethod, Transaction } from '@mymoney/shared-types';
import { useMobileStore } from '../../src/state/mobile-store';

const EXPENSE_CATS = ['Food', 'Groceries', 'Petrol', 'Transportation', 'Shopping', 'Bills', 'Personal', 'Other'];
const INCOME_CATS = ['Salary', 'Freelancing', 'Business', 'Refunds', 'Other'];

export default function TransactionsScreen() {
  const {
    transactions,
    addManualTransaction,
    updateTransaction,
    deleteOrReverseTransaction,
  } = useMobileStore();
  const [entryType, setEntryType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [categoryName, setCategoryName] = useState('Food');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit modal state
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editType, setEditType] = useState<'expense' | 'income'>('expense');
  const [editAmount, setEditAmount] = useState('');
  const [editMerchant, setEditMerchant] = useState('');
  const [editCategory, setEditCategory] = useState('Food');
  const [editMethod, setEditMethod] = useState<PaymentMethod>('upi');
  const [editNotes, setEditNotes] = useState('');

  const categories = entryType === 'expense' ? EXPENSE_CATS : INCOME_CATS;
  const editCategories = editType === 'expense' ? EXPENSE_CATS : INCOME_CATS;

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
          t.categoryName.toLowerCase().includes(q) ||
          (t.notes ?? '').toLowerCase().includes(q)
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
        notes: notes.trim() || undefined,
      });
      setAmount('');
      setMerchant('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    const isInc = tx.transactionType === 'income' || tx.transactionType === 'refund';
    setEditType(isInc ? 'income' : 'expense');
    setEditAmount(String(tx.amountPaise / 100));
    setEditMerchant(tx.merchantOrCounterparty);
    setEditCategory(tx.categoryName || 'Other');
    setEditMethod(tx.paymentMethod);
    setEditNotes(tx.notes ?? '');
  };

  const handleSaveEdit = async () => {
    if (!editingTx) return;
    const val = Number(editAmount);
    if (!val || val <= 0) return;

    await updateTransaction({
      ...editingTx,
      transactionType: editType,
      amountPaise: Math.round(val * 100),
      merchantOrCounterparty: editMerchant.trim() || editCategory,
      categoryName: editCategory,
      paymentMethod: editMethod,
      notes: editNotes.trim() || undefined,
    });
    setEditingTx(null);
  };

  const handleDeleteOrReverse = async () => {
    if (!editingTx) return;
    await deleteOrReverseTransaction(editingTx);
    setEditingTx(null);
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
        <TextInput
          style={styles.input}
          placeholder="Reason / Note (optional)"
          placeholderTextColor="#6B7892"
          value={notes}
          onChangeText={setNotes}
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
        <Text style={styles.sectionTitle}>History ({filtered.length}) · Tap any row to edit</Text>
        <TextInput
          style={styles.input}
          placeholder="Search merchant, category, or note..."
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
              <Pressable key={tx.id} style={styles.row} onPress={() => openEditModal(tx)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{tx.merchantOrCounterparty}</Text>
                  <Text style={styles.sub}>
                    {tx.categoryName} · {tx.paymentMethod.toUpperCase()}
                    {tx.notes ? ` · ${tx.notes}` : ''}
                  </Text>
                </View>
                <View style={styles.rowRight}>
                  <Text
                    style={[
                      styles.rowAmount,
                      { color: isIncome ? '#16A36A' : '#E05252' },
                    ]}
                  >
                    {isIncome ? '+' : '-'}
                    {formatINR(tx.amountPaise, { showDecimals: false })}
                  </Text>
                  <View style={styles.editPill}>
                    <Pencil color="#3B6BFF" size={11} />
                    <Text style={styles.editPillText}>Edit</Text>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </View>

      {/* Edit / Reverse Payment Modal */}
      <Modal visible={Boolean(editingTx)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Edit payment</Text>

            <View style={styles.segmentRow}>
              <Pressable
                style={[styles.segment, editType === 'expense' && styles.segmentActiveExpense]}
                onPress={() => {
                  setEditType('expense');
                  if (!EXPENSE_CATS.includes(editCategory)) setEditCategory('Food');
                }}
              >
                <Text style={styles.segmentText}>Expense</Text>
              </Pressable>
              <Pressable
                style={[styles.segment, editType === 'income' && styles.segmentActiveIncome]}
                onPress={() => {
                  setEditType('income');
                  if (!INCOME_CATS.includes(editCategory)) setEditCategory('Salary');
                }}
              >
                <Text style={styles.segmentText}>Income</Text>
              </Pressable>
            </View>

            <TextInput
              style={styles.amountInput}
              placeholder="Amount (₹)"
              placeholderTextColor="#6B7892"
              keyboardType="numeric"
              value={editAmount}
              onChangeText={setEditAmount}
            />
            <TextInput
              style={styles.input}
              placeholder="Merchant / Counterparty"
              placeholderTextColor="#6B7892"
              value={editMerchant}
              onChangeText={setEditMerchant}
            />
            <TextInput
              style={styles.input}
              placeholder="Reason / Notes (optional)"
              placeholderTextColor="#6B7892"
              value={editNotes}
              onChangeText={setEditNotes}
            />

            <View style={styles.chipWrap}>
              {editCategories.map((cat) => (
                <Pressable
                  key={cat}
                  style={[styles.chip, editCategory === cat && styles.chipSelected]}
                  onPress={() => setEditCategory(cat)}
                >
                  <Text style={styles.chipText}>{cat}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.methodRow}>
              {(['upi', 'cash', 'bank_transfer'] as PaymentMethod[]).map((m) => (
                <Pressable
                  key={m}
                  style={[styles.chip, editMethod === m && styles.chipGold]}
                  onPress={() => setEditMethod(m)}
                >
                  <Text style={styles.chipText}>{m === 'bank_transfer' ? 'Bank' : m.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.modalActions}>
              <Pressable style={styles.dangerBtn} onPress={() => void handleDeleteOrReverse()}>
                <RotateCcw color="#E05252" size={14} />
                <Text style={styles.dangerText}>Reverse</Text>
              </Pressable>
              <View style={styles.methodRow}>
                <Pressable style={styles.outlineBtn} onPress={() => setEditingTx(null)}>
                  <Text style={styles.chipText}>Cancel</Text>
                </Pressable>
                <Pressable style={styles.primaryBtn} onPress={() => void handleSaveEdit()}>
                  <Text style={styles.primaryBtnText}>Save</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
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
  methodRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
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
  primaryBtn: { backgroundColor: '#2855E8', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  outlineBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#4C1D24',
    backgroundColor: '#2A1215',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dangerText: { color: '#E05252', fontSize: 13, fontWeight: '600' },
  sectionTitle: { color: '#F3F6FC', fontSize: 15, fontWeight: '600' },
  empty: { color: '#6B7892', fontSize: 13 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    gap: 10,
  },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#121826',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  editPillText: { color: '#3B6BFF', fontSize: 11, fontWeight: '600' },
  rowTitle: { color: '#F3F6FC', fontSize: 14, fontWeight: '500' },
  sub: { color: '#6B7892', fontSize: 12 },
  rowAmount: { fontSize: 14, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end', padding: 16 },
  modalCard: {
    backgroundColor: '#0A0D14',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 18,
    gap: 12,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
});
