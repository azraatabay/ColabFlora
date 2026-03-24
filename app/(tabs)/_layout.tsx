import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';

import { HapticTab } from '@/components/haptic-tab';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Calendar, Users, Clock, Flower, Store, User } from 'lucide-react-native';
import { useSocialStore } from '@/store/useSocialStore';

function IncomingPomodoroModal() {
  const incomingPomodoroRequest = useSocialStore(state => state.incomingPomodoroRequest);
  const acceptPomodoroRequest = useSocialStore(state => state.acceptPomodoroRequest);
  const declinePomodoroRequest = useSocialStore(state => state.declinePomodoroRequest);
  const router = useRouter();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];

  if (!incomingPomodoroRequest) return null;

  const handleAccept = async () => {
    await acceptPomodoroRequest(incomingPomodoroRequest.id);
    router.push('/pomodoro' as any);
  };

  const handleDecline = async () => {
    await declinePomodoroRequest(incomingPomodoroRequest.id);
  };

  return (
    <Modal animationType="fade" transparent={true} visible={!!incomingPomodoroRequest} onRequestClose={handleDecline}>
      <TouchableOpacity 
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={handleDecline}
      >
        <TouchableOpacity 
            activeOpacity={1}
            style={[styles.modalView, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => {}}
        >
          <Text style={[styles.modalTitle, { color: theme.text }]}>Davet Geldi!</Text>
          <Text style={[styles.modalText, { color: theme.text }]}>
            {incomingPomodoroRequest.senderName} seni {incomingPomodoroRequest.duration} dakikalık bir çalışmaya davet ediyor.
          </Text>
          <View style={styles.modalButtons}>
            <TouchableOpacity style={[styles.modalButton, { backgroundColor: theme.border }]} onPress={handleDecline}>
              <Text style={[styles.modalButtonText, { color: theme.text }]}>Reddet</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.modalButton, { backgroundColor: theme.primary }]} onPress={handleAccept}>
              <Text style={[styles.modalButtonText, { color: '#000' }]}>Kabul Et</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalView: { width: '85%', borderRadius: 20, padding: 20, borderWidth: 1, alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15 },
  modalText: { fontSize: 15, marginBottom: 20, textAlign: 'center' },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 15, width: '100%' },
  modalButton: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  modalButtonText: { fontWeight: 'bold', fontSize: 16 }
});

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <>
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
    <IncomingPomodoroModal />
    </>
  );
}
