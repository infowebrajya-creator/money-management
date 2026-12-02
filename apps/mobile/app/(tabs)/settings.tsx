import React, { useEffect, useState } from 'react';
import {
  NativeModules,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMobileStore } from '../../src/state/mobile-store';

export default function SettingsScreen() {
  const { userEmail, syncing, signInWithSupabase, signOutFromSupabase, refreshLedger } =
    useMobileStore();
  const [email, setEmail] = useState('aaryanrajputofficial@gmail.com');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [granted, setGranted] = useState<boolean | null>(null);
  const mod = NativeModules.MyMoneyNotificationModule;

  useEffect(() => {
    if (mod?.isPermissionGranted) {
      void mod.isPermissionGranted().then(setGranted);
    }
  }, [mod]);

  const handleSignIn = async () => {
    setAuthError(null);
    if (!email.trim() || !password) {
      setAuthError('Enter your Supabase email and password.');
      return;
    }
    const err = await signInWithSupabase(email, password);
    if (err) setAuthError(err);
    else setPassword('');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Supabase Cloud Sync Card */}
      <View style={styles.card}>
        <Text style={styles.title}>Supabase Cloud Sync</Text>
        {userEmail ? (
          <>
            <Text style={styles.sub}>Signed in as {userEmail} · INR · Asia/Kolkata</Text>
            <View style={styles.rowBtns}>
              <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={() => void refreshLedger()}>
                <Text style={styles.primaryBtnText}>{syncing ? 'Syncing...' : 'Sync Now'}</Text>
              </Pressable>
              <Pressable style={styles.outlineBtn} onPress={() => void signOutFromSupabase()}>
                <Text style={styles.outlineBtnText}>Sign Out</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.sub}>
              Sign in with the same account you use on the web app so S23 payments sync live.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor="#6B7892"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#6B7892"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            {authError && <Text style={styles.errText}>{authError}</Text>}
            <Pressable style={styles.primaryBtn} onPress={() => void handleSignIn()}>
              <Text style={styles.primaryBtnText}>Sign In &amp; Sync</Text>
            </Pressable>
          </>
        )}
      </View>

      {/* Notification Access Card */}
      <View style={styles.card}>
        <Text style={styles.title}>Samsung S23 Notification Access</Text>
        <Text style={styles.sub}>
          Status:{' '}
          <Text style={{ color: granted ? '#16A36A' : '#C9A45C', fontWeight: '600' }}>
            {granted === null ? 'Check on Android device' : granted ? 'Granted' : 'Not granted'}
          </Text>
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
  card: {
    backgroundColor: '#0A0D14',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 16,
    gap: 10,
  },
  title: { color: '#F3F6FC', fontSize: 15, fontWeight: '600' },
  sub: { color: '#8B9BB4', fontSize: 12, lineHeight: 18 },
  input: {
    backgroundColor: '#121826',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    color: '#F3F6FC',
    padding: 12,
    fontSize: 14,
  },
  errText: { color: '#E05252', fontSize: 12 },
  rowBtns: { flexDirection: 'row', gap: 10 },
  primaryBtn: { backgroundColor: '#2855E8', borderRadius: 10, padding: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  outlineBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  outlineBtnText: { color: '#8B9BB4', fontSize: 13, fontWeight: '500' },
});
