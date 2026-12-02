import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, BellRing, Landmark, Wallet } from 'lucide-react-native';
import { formatINR } from '@mymoney/ui';
import { useMobileStore } from '../../src/state/mobile-store';

export default function HomeScreen() {
  const router = useRouter();
  const { accounts, transactions, pending, userEmail, syncing, refreshLedger } = useMobileStore();

  const totalBalance = accounts.reduce((s, a) => s + a.balancePaise, 0);
  const bankBalance = accounts
    .filter((a) => a.accountType !== 'cash_wallet')
    .reduce((s, a) => s + a.balancePaise, 0);
  const cashBalance = accounts
    .filter((a) => a.accountType === 'cash_wallet')
    .reduce((s, a) => s + a.balancePaise, 0);

  const totalIncome = transactions
    .filter((t) => t.transactionType === 'income' || t.transactionType === 'refund')
    .reduce((s, t) => s + t.amountPaise, 0);
  const totalSpent = transactions
    .filter((t) => t.transactionType === 'expense')
    .reduce((s, t) => s + t.amountPaise, 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={syncing} onRefresh={() => void refreshLedger()} tintColor="#3B6BFF" />
      }
    >
      {/* Hero Balance Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <Text style={styles.label}>Total balance</Text>
          <View style={styles.statusPill}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: userEmail ? '#16A36A' : '#C9A45C' },
              ]}
            />
            <Text style={styles.statusText}>{userEmail ? 'Synced' : 'Local'}</Text>
          </View>
        </View>
        <Text style={styles.heroFigure}>{formatINR(totalBalance, { showDecimals: false })}</Text>

        <View style={styles.splitRow}>
          <View style={styles.splitItem}>
            <Landmark color="#8B9BB4" size={14} />
            <Text style={styles.splitLabel}>Bank: </Text>
            <Text style={styles.splitVal}>{formatINR(bankBalance, { showDecimals: false })}</Text>
          </View>
          <View style={styles.splitItem}>
            <Wallet color="#C9A45C" size={14} />
            <Text style={styles.splitLabel}>Cash: </Text>
            <Text style={styles.splitVal}>{formatINR(cashBalance, { showDecimals: false })}</Text>
          </View>
        </View>
      </View>

      {/* Income / Spent Summary */}
      <View style={styles.metricsRow}>
        <View style={[styles.card, styles.metricCard]}>
          <View style={styles.metricHeader}>
            <ArrowDownLeft color="#16A36A" size={15} />
            <Text style={styles.label}>Income</Text>
          </View>
          <Text style={[styles.metricFigure, { color: '#16A36A' }]}>
            {formatINR(totalIncome, { showDecimals: false })}
          </Text>
        </View>

        <View style={[styles.card, styles.metricCard]}>
          <View style={styles.metricHeader}>
            <ArrowUpRight color="#E05252" size={15} />
            <Text style={styles.label}>Spent</Text>
          </View>
          <Text style={[styles.metricFigure, { color: '#F3F6FC' }]}>
            {formatINR(totalSpent, { showDecimals: false })}
          </Text>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.primaryBtn]}
          onPress={() => router.push('/(tabs)/transactions')}
        >
          <Text style={styles.primaryBtnText}>+ Add Expense / Income</Text>
        </TouchableOpacity>
        {pending.length > 0 && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.goldBtn]}
            onPress={() => router.push('/(tabs)/pending')}
          >
            <BellRing color="#C9A45C" size={14} />
            <Text style={styles.goldBtnText}>Tag {pending.length}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Sign-in reminder when local */}
      {!userEmail && (
        <TouchableOpacity style={styles.syncBanner} onPress={() => router.push('/(tabs)/settings')}>
          <Text style={styles.syncBannerText}>
            Sign in under Settings to sync balances &amp; GPay/PhonePe tags with your web dashboard.
          </Text>
        </TouchableOpacity>
      )}

      {/* Recent Transactions */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent transactions</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/transactions')}>
            <Text style={styles.link}>See all</Text>
          </TouchableOpacity>
        </View>

        {transactions.length === 0 ? (
          <Text style={styles.empty}>
            No transactions yet. Tap &ldquo;+ Add Expense / Income&rdquo; or pay via Google Pay / PhonePe.
          </Text>
        ) : (
          transactions.slice(0, 6).map((tx) => {
            const isIncome = tx.transactionType === 'income' || tx.transactionType === 'refund';
            return (
              <View key={tx.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {tx.merchantOrCounterparty}
                  </Text>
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
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  heroCard: {
    backgroundColor: '#0A0D14',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 18,
    gap: 10,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#121826',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { color: '#8B9BB4', fontSize: 11, fontWeight: '500' },
  heroFigure: { color: '#F3F6FC', fontSize: 34, fontWeight: '700', letterSpacing: -0.5 },
  splitRow: { flexDirection: 'row', gap: 18, paddingTop: 4 },
  splitItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  splitLabel: { color: '#6B7892', fontSize: 12 },
  splitVal: { color: '#F3F6FC', fontSize: 12, fontWeight: '600' },
  metricsRow: { flexDirection: 'row', gap: 12 },
  metricCard: { flex: 1, gap: 6 },
  metricHeader: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricFigure: { fontSize: 20, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtn: { flex: 1, backgroundColor: '#2855E8' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  goldBtn: { backgroundColor: '#121826', borderWidth: 1, borderColor: '#C9A45C' },
  goldBtnText: { color: '#C9A45C', fontSize: 13, fontWeight: '600' },
  syncBanner: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E3A8A',
    padding: 12,
  },
  syncBannerText: { color: '#93C5FD', fontSize: 12, lineHeight: 18 },
  card: {
    backgroundColor: '#0A0D14',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 16,
    gap: 8,
  },
  label: { color: '#8B9BB4', fontSize: 12 },
  sub: { color: '#6B7892', fontSize: 12 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: '#F3F6FC', fontSize: 15, fontWeight: '600' },
  link: { color: '#3B6BFF', fontSize: 12, fontWeight: '500' },
  empty: { color: '#6B7892', fontSize: 13, lineHeight: 19, paddingVertical: 8 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    gap: 10,
  },
  rowTitle: { color: '#F3F6FC', fontSize: 14, fontWeight: '500' },
  rowAmount: { fontSize: 14, fontWeight: '600' },
});
