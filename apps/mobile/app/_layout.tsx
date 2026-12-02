import React from 'react';
import { StatusBar } from 'react-native';
import { Stack } from 'expo-router';
import { MobileStoreProvider } from '../src/state/mobile-store';

export default function RootLayout() {
  return (
    <MobileStoreProvider>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#000000' } }} />
    </MobileStoreProvider>
  );
}
