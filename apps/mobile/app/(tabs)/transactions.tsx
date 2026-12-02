import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatINR } from '@mymoney/ui';
import { useMobileStore } from '../../src/state/mobile-store';

export default function TransactionsScreen() {
  const { transactions, addManualExpense } = useMobileStore();
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [isCash, setIsCash] = useState(false);

  const handleAdd = () => {
    const val = Number(amount);
    if (!val || val <= 0) return;
    addManualExpense(val, merchant.trim() || 'Expense', 'Food', isCash);
    setAmount('');
    setMerchant('');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Quick add expense</Text>
        <TextInput
          style={styles.input}
          placeholder="Amount (₹)"
          placeholderTextColor="#6B7892"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
        />
        <TextInput
          style={styles.input}
          placeholder="Where / Merchant"
          placeholderTextColor="#6B7892"
          value={merchant}
          onChangeText={setMerchant}
        />
        <View style={styles.actions}>
          <Pressable style={[styles.chip, isCash && styles.chipActive]} onPress={() => setIsCash(!isCash)}>
            <Text style={styles.chipText}>{isCash ? 'Cash' : 'Bank / UPI'}</Text>
          </Pressable>
          <Pressable style={styles.primaryBtn} onPress={handleAdd}>
            <Text style={styles.primaryBtnText}>Save</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>History</Text>
        {transactions.length === 0 ? (
          <Text style={styles.empty}>No transactions recorded yet.</Text>
        ) : (
          transactions.map((tx) => (
            <View key={tx.id} style={styles.row}>
              <View>
                <Text style={styles.rowTitle}>{tx.merchantOrCounterparty}</Text>
                <Text style={styles.sub}>{tx.categoryName} · {tx.paymentMethod.toUpperCase()}</Text>
              </View>
              <Text style={styles.rowAmount}>{formatINR(tx.amountPaise, { showDecimals: false })}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  content: { padding: 16, gap: 16 },
  card: { backgroundColor: '#0A0D14', borderRadius: 16, borderWidth: 1, borderColor: '#1E293B', padding: 16, gap: 10 },
  sectionTitle: { color: '#F3F6FC', fontSize: 15, fontWeight: '500' },
  input: { backgroundColor: '#121826', borderRadius: 10, borderWidth: 1, borderColor: '#1E293B', color: '#F3F6FC', padding: 12, fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  chip: { backgroundColor: '#121826', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: '#1E293B' },
  chipActive: { borderColor: '#C9A45C' },
  chipText: { color: '#F3F6FC', fontSize: 12 },
  primaryBtn: { backgroundColor: '#2855E8', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 10 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  empty: { color: '#6B7892', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#1E293B' },
  rowTitle: { color: '#F3F6FC', fontSize: 14 },
  sub: { color: '#6B7892', fontSize: 12 },
  rowAmount: { color: '#F06A6A', fontSize: 14, fontWeight: '500' },
});
