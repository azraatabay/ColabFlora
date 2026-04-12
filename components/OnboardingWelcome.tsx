import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Modal, Image, Dimensions } from 'react-native';
import { useOnboardingStore } from '@/store/useOnboardingStore';

const { width, height } = Dimensions.get('window');

export function OnboardingWelcome() {
  const isWelcomeVisible = useOnboardingStore((s) => s.isWelcomeVisible);
  const startMainOnboarding = useOnboardingStore((s) => s.startMainOnboarding);
  const skipOnboarding = useOnboardingStore((s) => s.skipOnboarding);
  const dismissWelcome = useOnboardingStore((s) => s.dismissWelcome);
  const completeMainOnboarding = useOnboardingStore((s) => s.completeMainOnboarding);

  if (!isWelcomeVisible) return null;

  const handleStart = () => {
    dismissWelcome(); // Önce Welcome modalını kapat
    
    // Modal kapanma animasyonunun ve Takvim sayfasının render olmasının bitmesini kesin olarak bekle
    setTimeout(() => {
      startMainOnboarding(); // Overlay'i sadece ekran tamamen temizlendikten sonra tetikle
    }, 800); 
  };

  const handleSkip = () => {
    dismissWelcome();
    completeMainOnboarding();
  };

  return (
    <Modal
      visible={isWelcomeVisible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleSkip}
    >
      <View style={styles.overlay}>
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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    width: '85%',
  },
  mascot: {
    width: 180,
    height: 220,
    marginBottom: -30,
    zIndex: 2,
  },
  textBox: {
    backgroundColor: '#E8A0A0',
    borderRadius: 24,
    padding: 28,
    paddingTop: 45,
    width: '100%',
    alignItems: 'center',
    zIndex: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  text: {
    fontSize: 17,
    color: '#3A2E1F',
    textAlign: 'center',
    lineHeight: 26,
    fontWeight: '500',
  },
  startButton: {
    backgroundColor: '#E8A0A0',
    borderRadius: 30,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 24,
    width: '80%',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#C88080',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  startButtonText: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#3A2E1F',
  },
  skipButton: {
    backgroundColor: '#E8A0A0',
    borderRadius: 30,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 14,
    width: '80%',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#C88080',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  skipButtonText: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#3A2E1F',
  },
});
