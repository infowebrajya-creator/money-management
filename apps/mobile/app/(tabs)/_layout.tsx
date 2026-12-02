import React from 'react';
import { Tabs } from 'expo-router';
import { ArrowLeftRight, BellRing, Home, Settings } from 'lucide-react-native';
import { useMobileStore } from '../../src/state/mobile-store';

export default function TabsLayout() {
  const { pending } = useMobileStore();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#000000' },
        headerShadowVisible: false,
        headerTintColor: '#F3F6FC',
        headerTitleStyle: { fontWeight: '600', fontSize: 18 },
        tabBarStyle: {
          backgroundColor: '#0A0D14',
          borderTopColor: '#1E293B',
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: '#3B6BFF',
        tabBarInactiveTintColor: '#6B7892',
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home color={color} size={size - 2} strokeWidth={1.75} />,
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: 'Transactions',
          tabBarIcon: ({ color, size }) => (
            <ArrowLeftRight color={color} size={size - 2} strokeWidth={1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="pending"
        options={{
          title: 'Pending',
          tabBarBadge: pending.length > 0 ? pending.length : undefined,
          tabBarBadgeStyle: { backgroundColor: '#2855E8', color: '#FFFFFF', fontSize: 10 },
          tabBarIcon: ({ color, size }) => <BellRing color={color} size={size - 2} strokeWidth={1.75} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size - 2} strokeWidth={1.75} />,
        }}
      />
    </Tabs>
  );
}
