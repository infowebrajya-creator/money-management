import React, { useEffect, useState } from 'react';
import { NativeModules, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function SettingsScreen() {
  const [granted, setGranted] = useState<boolean | null>(null);
  const mod = NativeModules.MyMoneyNotificationModule;

  useEffect(() => {
    if (mod?.isPermissionGranted) {
      void mod.isPermissionGranted().then(setGranted);
    }
  }, [mod]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>Aryan Rajput</Text>
        <Text style={styles.sub}>aaryanrajputofficial@gmail.com · INR · Asia/Kolkata</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Samsung S23 Notification Access</Text>
        <Text style={styles.sub}>
          Status: {granted === null ? 'Check on Android device' : granted ? 'Granted' : 'Not granted'}
        </Text>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => mod?.openNotificationSettings?.()}
        >
          <Text style={styles.primaryBtnText}>Open Android Notification Access</Text>
        </Pressable>
        <Text style={styles.sub}>
          Also set Settings → Apps → My Money → Battery → Unrestricted so One UI does not pause Google Pay or PhonePe detection.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  content: { padding: 16, gap: 16 },
  card: { backgroundColor: '#0A0D14', borderRadius: 16, borderWidth: 1, borderColor: '#1E293B', padding: 16, gap: 10 },
  title: { color: '#F3F6FC', fontSize: 15, fontWeight: '500' },
  sub: { color: '#8B9BB4', fontSize: 12, lineHeight: 18 },
  primaryBtn: { backgroundColor: '#2855E8', borderRadius: 10, padding: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '500' },
});
