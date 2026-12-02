import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatINR } from '@mymoney/ui';
import { useMobileStore } from '../../src/state/mobile-store';

export default function HomeScreen() {
  const { transactions, pending } = useMobileStore();
  const totalSpent = transactions
    .filter((t) => t.transactionType === 'expense')
    .reduce((s, t) => s + t.amountPaise, 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.label}>Spent this session</Text>
        <Text style={styles.figure}>{formatINR(totalSpent, { showDecimals: false })}</Text>
        <Text style={styles.sub}>{pending.length} pending payments to tag</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Recent transactions</Text>
        {transactions.length === 0 ? (
          <Text style={styles.empty}>No transactions yet. Pay with Google Pay or PhonePe to tag automatically.</Text>
        ) : (
          transactions.slice(0, 6).map((tx) => (
            <View key={tx.id} style={styles.row}>
              <View>
                <Text style={styles.rowTitle}>{tx.merchantOrCounterparty}</Text>
                <Text style={styles.sub}>{tx.categoryName}</Text>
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
  card: { backgroundColor: '#0A0D14', borderRadius: 16, borderWidth: 1, borderColor: '#1E293B', padding: 16, gap: 8 },
  label: { color: '#8B9BB4', fontSize: 12 },
  figure: { color: '#F3F6FC', fontSize: 30, fontWeight: '600' },
  sub: { color: '#6B7892', fontSize: 12 },
  sectionTitle: { color: '#F3F6FC', fontSize: 15, fontWeight: '500', marginBottom: 4 },
  empty: { color: '#6B7892', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#1E293B' },
  rowTitle: { color: '#F3F6FC', fontSize: 14 },
  rowAmount: { color: '#F06A6A', fontSize: 14, fontWeight: '500' },
});
