import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Image, SafeAreaView } from 'react-native';
import { useRouter } from 'expo-router';
import { useOnboardingStore } from '@/store/useOnboardingStore';
import { auth, db } from '@/firebaseConfig';
import { doc, updateDoc } from 'firebase/firestore';

export default function WelcomeScreen() {
  const router = useRouter();
  const startMainOnboarding = useOnboardingStore((s) => s.startMainOnboarding);
  const completeMainOnboarding = useOnboardingStore((s) => s.completeMainOnboarding);

  const handleStart = async () => {
    // Önce yönlendirmeyi yap ki 'Welcome' ekranı ortadan kaybolsun
    router.replace('/(tabs)');
    
    // Geçiş animasyonunun tamamlanması için bekle (örn. 500ms), sonra tooltip'i aç
    setTimeout(() => {
      startMainOnboarding();
    }, 600);
  };

  const handleSkip = async () => {
    // Sadece skip ettiğinde Firestore güncellemeli! completeMainOnboarding() zaten bunu hallediyor.
    completeMainOnboarding();
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Lale Maskot */}
        <Image
          source={require('@/assets/images/tanitim_cicek.png')}
          style={styles.mascot}
          resizeMode="contain"
        />

        {/* Pembe Metin Kutusu */}
        <View style={styles.textBox}>
          <Text style={styles.text}>
            ColabFlora ailesine hoşgeldiniz. Ben yeni bitki dostunuz Lale. Uygulamayı keşfetmeye hazır mısınız?
          </Text>
        </View>

        {/* Butonlar */}
        <TouchableOpacity style={styles.startButton} onPress={handleStart} activeOpacity={0.8}>
          <Text style={styles.startButtonText}>Hazırım. Başlayalım.</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.skipButton} onPress={handleSkip} activeOpacity={0.8}>
          <Text style={styles.skipButtonText}>Tanıtımı geç.</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    width: '85%',
    maxWidth: 400,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascot: {
    width: 250,
    height: 250,
    marginBottom: -20,
    zIndex: 2,
  },
  textBox: {
    backgroundColor: '#FFE5EC',
    padding: 20,
    borderRadius: 20,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
    marginBottom: 30,
    zIndex: 1,
  },
  text: {
    color: '#333',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    fontWeight: '500',
  },
  startButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 25,
    width: '100%',
    alignItems: 'center',
    marginBottom: 15,
    shadowColor: '#4CAF50',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  startButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  skipButton: {
    paddingVertical: 10,
  },
  skipButtonText: {
    color: '#FFF',
    fontSize: 14,
    opacity: 0.7,
    textDecorationLine: 'underline',
  },
});
