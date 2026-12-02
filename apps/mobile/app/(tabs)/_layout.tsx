import React from 'react';
import { Tabs } from 'expo-router';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#000000' },
        headerTintColor: '#F3F6FC',
        tabBarStyle: { backgroundColor: '#0A0D14', borderTopColor: '#1E293B' },
        tabBarActiveTintColor: '#3B6BFF',
        tabBarInactiveTintColor: '#8B9BB4',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transactions' }} />
      <Tabs.Screen name="pending" options={{ title: 'Pending' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
