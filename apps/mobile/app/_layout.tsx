import React from 'react';
import { Stack } from 'expo-router';
import { MobileStoreProvider } from '../src/state/mobile-store';

export default function RootLayout() {
  return (
    <MobileStoreProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </MobileStoreProvider>
  );
}
