import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BellRing } from 'lucide-react-native';
import { formatINR } from '@mymoney/ui';
import { useMobileStore } from '../../src/state/mobile-store';

const CATEGORIES = ['Food', 'Groceries', 'Petrol', 'Transportation', 'Shopping', 'Bills', 'Personal', 'Other'];

export default function PendingScreen() {
  const {
    pending,
    activeTagItem,
    setActiveTagItem,
    confirmPending,
    rejectPending,
    triggerTestPrompt,
  } = useMobileStore();
  const [selectedCat, setSelectedCat] = useState('Food');
  const [reason, setReason] = useState('');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Pending UPI alerts</Text>
            <Text style={styles.sub}>{pending.length} waiting for category &amp; reason</Text>
          </View>
          <Pressable style={styles.testBtn} onPress={() => triggerTestPrompt('google_pay')}>
            <BellRing color="#3B6BFF" size={14} />
            <Text style={styles.testBtnText}>Test GPay</Text>
          </Pressable>
        </View>

        {pending.length === 0 ? (
          <Text style={styles.empty}>
            No pending alerts. After you pay on Google Pay or PhonePe, tap the My Money notification (or Test GPay above) to tag where and why.
          </Text>
        ) : (
          pending.map((item) => (
            <View key={item.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{item.merchant}</Text>
                <Text style={styles.sub}>
                  {item.paymentSource === 'google_pay'
                    ? 'Google Pay'
                    : item.paymentSource === 'phonepe'
                      ? 'PhonePe'
                      : 'Bank Alert'}
                </Text>
              </View>
              <Text style={styles.amount}>{formatINR(item.amountPaise, { showDecimals: false })}</Text>
              <Pressable style={styles.tagBtn} onPress={() => setActiveTagItem(item)}>
                <Text style={styles.tagBtnText}>Tag</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>

      <Modal visible={Boolean(activeTagItem)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalAmount}>
              {activeTagItem ? formatINR(activeTagItem.amountPaise, { showDecimals: false }) : ''}
            </Text>
            <Text style={styles.sub}>{activeTagItem?.merchant}</Text>
            <Text style={styles.label}>Where did you spend it?</Text>
            <View style={styles.chipGrid}>
              {CATEGORIES.map((cat) => (
                <Pressable
                  key={cat}
                  style={[styles.chip, selectedCat === cat && styles.chipSelected]}
                  onPress={() => setSelectedCat(cat)}
                >
                  <Text style={styles.chipText}>{cat}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Reason (optional)"
              placeholderTextColor="#6B7892"
              value={reason}
              onChangeText={setReason}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={styles.ignoreBtn}
                onPress={() => activeTagItem && rejectPending(activeTagItem.id)}
              >
                <Text style={styles.chipText}>Ignore</Text>
              </Pressable>
              <Pressable
                style={styles.saveBtn}
                onPress={() => {
                  if (!activeTagItem) return;
                  void confirmPending(activeTagItem, selectedCat, reason.trim() || undefined);
                  setReason('');
                }}
              >
                <Text style={styles.saveBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  content: { padding: 16, gap: 16 },
  card: {
    backgroundColor: '#0A0D14',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 16,
    gap: 12,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { color: '#F3F6FC', fontSize: 15, fontWeight: '600' },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#121826',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  testBtnText: { color: '#3B6BFF', fontSize: 12, fontWeight: '600' },
  empty: { color: '#6B7892', fontSize: 13, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  rowTitle: { color: '#F3F6FC', fontSize: 14, fontWeight: '500' },
  sub: { color: '#8B9BB4', fontSize: 12 },
  amount: { color: '#F3F6FC', fontSize: 14, fontWeight: '600' },
  tagBtn: { backgroundColor: '#2855E8', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  tagBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end', padding: 16 },
  modalCard: {
    backgroundColor: '#0A0D14',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 20,
    gap: 12,
  },
  modalAmount: { color: '#F3F6FC', fontSize: 28, fontWeight: '700' },
  label: { color: '#8B9BB4', fontSize: 12, marginTop: 4 },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: '#121826',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  chipSelected: { backgroundColor: '#2855E8', borderColor: '#2855E8' },
  chipText: { color: '#F3F6FC', fontSize: 12, fontWeight: '500' },
  input: {
    backgroundColor: '#121826',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    color: '#F3F6FC',
    padding: 12,
    fontSize: 14,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  ignoreBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  saveBtn: { backgroundColor: '#2855E8', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
