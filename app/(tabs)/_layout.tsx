import { Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/haptic-tab';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Calendar, Users, Clock, Flower, Store, User } from 'lucide-react-native';

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
        tabBarInactiveTintColor: Colors[colorScheme ?? 'light'].tabIconDefault,
        tabBarStyle: {
          backgroundColor: Colors[colorScheme ?? 'light'].background,
          borderTopColor: Colors[colorScheme ?? 'light'].border,
        },
        headerStyle: {
          backgroundColor: Colors[colorScheme ?? 'light'].background,
          shadowColor: 'transparent', // remove border on iOS
          elevation: 0, // remove border on android
        },
        headerTintColor: Colors[colorScheme ?? 'light'].text,
        headerTitleStyle: {
          fontWeight: 'bold',
        },
        tabBarButton: HapticTab,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Takvim',
          tabBarIcon: ({ color, size }) => <Calendar size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="groups"
        options={{
          title: 'Odalar',
          tabBarIcon: ({ color, size }) => <Users size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="pomodoro"
        options={{
          title: 'Pomodoro',
          tabBarIcon: ({ color, size }) => <Clock size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="garden"
        options={{
          headerShown: false,
          title: 'Bahçe',
          tabBarIcon: ({ color, size }) => <Flower size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          headerShown: false,
          title: 'Profil',
          tabBarIcon: ({ color, size }) => <User size={size || 24} color={color} />,
        }}
      />
      <Tabs.Screen
        name="market"
        options={{
          href: null,
          title: 'Market',
          tabBarIcon: ({ color, size }) => <Store size={size || 24} color={color} />,
        }}
      />
    </Tabs>
  );
}
