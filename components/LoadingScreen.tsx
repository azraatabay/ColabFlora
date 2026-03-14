import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, ImageBackground, Animated } from 'react-native';

const TEXTS = [
    'Her 25 dakikalık odaklanma 10 flora kazandırır.',
    'Arkadaşlarınızla odaklanmaya başlayın.',
    'Derine odaklan, köklerini sal.',
    'Bahçeniz verimliliğinizle büyüyor...'
];

export default function LoadingScreen({ onLayoutRootView }: { onLayoutRootView?: () => Promise<void> | void }) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const fadeAnim = useRef(new Animated.Value(1)).current;

    // Fully loaded progress bar (100% width)
    const progress = 1;

    useEffect(() => {
        const interval = setInterval(() => {
            // Fade out
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 500,
                useNativeDriver: true,
            }).start(() => {
                // Change text
                setCurrentIndex((prev) => (prev + 1) % TEXTS.length);
                // Fade in
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 500,
                    useNativeDriver: true,
                }).start();
            });
        }, 3000);

        return () => clearInterval(interval);
    }, [fadeAnim]);

    return (
        <ImageBackground
            source={require('../assets/images/splash.png')}
            style={styles.background}
            resizeMode="cover"
            onLayout={() => {
                if (onLayoutRootView) onLayoutRootView();
            }}
        >
            {/* 
        Görselin üst kısmındaki "COLAB FLORA" metnini ve kaktüsü kapatmamak için
        içerikleri alt tarafa (flex-end) hizalıyoruz.
      */}
            <View style={styles.bottomContainer}>
                {/* Yüklenme Barı (Progress Bar) Container */}
                <View style={styles.progressBarWrapper}>
                    <View style={[styles.progressBarFill, { width: `${progress * 100}%` }]} />
                </View>

                {/* Dinamik ve Animasyonlu Yüklenme Metinleri */}
                <Animated.Text style={[styles.text, { opacity: fadeAnim }]}>
                    {TEXTS[currentIndex]}
                </Animated.Text>
            </View>
        </ImageBackground>
    );
}

const styles = StyleSheet.create({
    background: {
        flex: 1,
        width: '100%',
        height: '100%',
        justifyContent: 'flex-end',
        alignItems: 'center',
    },
    bottomContainer: {
        marginBottom: 100, // Alt kısımdan uygun bir dikey boşluk ayarı
        paddingHorizontal: 30,
        alignItems: 'center',
        width: '100%',
    },
    progressBarWrapper: {
        width: '60%',
        height: 8,
        backgroundColor: 'rgba(255, 255, 255, 0.4)', // Arka planla uyumlu yarı saydam açık bar
        borderRadius: 4,
        marginBottom: 20, // ProgressBar ile metin arasındaki dikey boşluk
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: '#1A531A', // İstenilen koyu yeşil renk
        borderRadius: 4,
    },
    text: {
        color: '#F0FFF0', // Beyaz/Açık yeşil (Honeydew) tonu, arka planda iyi okunması için
        fontSize: 16,
        textAlign: 'center',
        fontWeight: '500',
        fontStyle: 'italic', // İtalikleştirildi
        // Arka plan kutusu kalktığı için, metnin her türlü arka planda okunabilmesi adına ince bir metin gölgesi eklendi
        textShadowColor: 'rgba(0, 0, 0, 0.4)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
    },
});
