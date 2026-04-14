import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View } from 'react-native';
import { updateDoc, doc } from 'firebase/firestore';
import { db, auth } from '@/firebaseConfig';

const MAIN_ONBOARDING_KEY = '@colabflora_main_onboarding_seen';
const ROOM_ONBOARDING_KEY = '@colabflora_room_onboarding_seen';

export type OnboardingFlowType = 'main' | 'room';

// Global registry for target element refs — screens register their target views here
const targetRegistry: Record<string, View | null> = {};

export function registerOnboardingTarget(id: string, ref: View | null) {
  if (ref) {
    targetRegistry[id] = ref;
  }
}

export function unregisterOnboardingTarget(id: string) {
  delete targetRegistry[id];
}

export function measureOnboardingTarget(
  id: string,
  callback: (x: number, y: number, width: number, height: number) => void
) {
  const ref = targetRegistry[id];
  if (ref) {
    ref.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) {
        callback(x, y, width, height);
      }
    });
  }
}

interface OnboardingState {
  // Persistent flags
  hasSeenMainOnboarding: boolean;
  hasSeenRoomOnboarding: boolean;

  // Active flow state
  isMainOnboardingActive: boolean;
  isRoomOnboardingActive: boolean;
  currentStep: number;

  // Welcome modal (step 0 of main flow)
  isWelcomeVisible: boolean;
  hasTriggeredWelcome: boolean;

  // Actions
  loadOnboardingState: () => Promise<void>;
  startMainOnboarding: () => void;
  startRoomOnboarding: () => void;
  showWelcome: () => void;
  dismissWelcome: () => void;
  nextStep: () => void;
  skipOnboarding: () => void;
  completeMainOnboarding: () => Promise<void>;
  completeRoomOnboarding: () => Promise<void>;
  resetForNewUser: () => Promise<void>;
}

export const useOnboardingStore = create<OnboardingState>((set, get) => ({
  hasSeenMainOnboarding: false, // AsyncStorage yüklenene kadar false (yeni kullanıcı güvenli)
  hasSeenRoomOnboarding: false,

  isMainOnboardingActive: false,
  isRoomOnboardingActive: false,
  currentStep: 0,

  isWelcomeVisible: false,
  hasTriggeredWelcome: false,

  loadOnboardingState: async () => {
    try {
      const [mainSeen, roomSeen] = await Promise.all([
        AsyncStorage.getItem(MAIN_ONBOARDING_KEY),
        AsyncStorage.getItem(ROOM_ONBOARDING_KEY),
      ]);
      set({
        hasSeenMainOnboarding: mainSeen === 'true',
        hasSeenRoomOnboarding: roomSeen === 'true',
      });
    } catch (e) {
      console.error('[Onboarding] Failed to load state:', e);
    }
  },

  showWelcome: () => {
    // KİLİT MEKANİZMASI: Eğer bu oturumda Lale zaten 1 kere gösterildiyse, 
    // dışarıdan gelen tüm showWelcome() çağrılarını doğrudan reddet (Sonsuz döngüyü kır).
    if (get().hasTriggeredWelcome) return; 

    set({ 
      isWelcomeVisible: true, 
      isMainOnboardingActive: false, 
      isRoomOnboardingActive: false,
      hasTriggeredWelcome: true, // Ekran açıldığı an kilidi kapat!
    });
  },

  dismissWelcome: () => {
    set({ isWelcomeVisible: false });
  },

  startMainOnboarding: () => {
    set({
      isMainOnboardingActive: true,
      isRoomOnboardingActive: false,
      currentStep: 0,
      isWelcomeVisible: false,
    });
  },

  startRoomOnboarding: () => {
    set({
      isRoomOnboardingActive: true,
      isMainOnboardingActive: false,
      currentStep: 0,
      isWelcomeVisible: false,
    });
  },

  nextStep: () => {
    set((state) => ({
      currentStep: state.currentStep + 1,
    }));
  },

  skipOnboarding: () => {
    const { isMainOnboardingActive, isRoomOnboardingActive } = get();
    if (isMainOnboardingActive) {
      get().completeMainOnboarding();
    } else if (isRoomOnboardingActive) {
      get().completeRoomOnboarding();
    }
    set({
      isMainOnboardingActive: false,
      isRoomOnboardingActive: false,
      currentStep: 0,
      isWelcomeVisible: false,
    });
  },

  completeMainOnboarding: async () => {
    set({
      isMainOnboardingActive: false,
      hasSeenMainOnboarding: true,
      currentStep: 0,
    });
    try {
      await AsyncStorage.setItem(MAIN_ONBOARDING_KEY, 'true');
      const user = auth.currentUser;
      if (user) {
        await updateDoc(doc(db, 'users', user.uid), { has_completed_onboarding: true }).catch(() => {});
      }
    } catch (e) {
      console.error('[Onboarding] Failed to save main state:', e);
    }
  },

  completeRoomOnboarding: async () => {
    set({
      isRoomOnboardingActive: false,
      hasSeenRoomOnboarding: true,
      currentStep: 0,
    });
    try {
      await AsyncStorage.setItem(ROOM_ONBOARDING_KEY, 'true');
    } catch (e) {
      console.error('[Onboarding] Failed to save room state:', e);
    }
  },

  resetForNewUser: async () => {
    set({
      hasSeenMainOnboarding: false,
      hasSeenRoomOnboarding: false,
      isMainOnboardingActive: false,
      isRoomOnboardingActive: false,
      currentStep: 0,
      isWelcomeVisible: false,
      hasTriggeredWelcome: false,
    });
    try {
      await AsyncStorage.multiRemove([MAIN_ONBOARDING_KEY, ROOM_ONBOARDING_KEY]);
    } catch (e) {
      console.error('[Onboarding] Failed to reset state:', e);
    }
  },
}));
