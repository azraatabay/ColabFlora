import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    Alert,
    ActivityIndicator,
    ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { logoutUser, resendVerificationEmail } from '@/services/authService';
import { Ionicons } from '@expo/vector-icons';
import { auth } from '@/firebaseConfig';

const COLORS = {
    pageBg: '#C5DEBA',
    cardBg: '#CCBB99',
    inputBg: '#E8DCCA',
    textDark: '#3A2E1F',
    textMuted: '#6B5D4D',
    accent: '#8B7355',
    white: '#FFFFFF',
    error: '#FF6B6B',
    success: '#27AE60',
};

export default function VerifyScreen() {
    const router = useRouter();
    const { email } = useLocalSearchParams<{ email: string }>();
    const [checkLoading, setCheckLoading] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);
    const [cooldown, setCooldown] = useState(0);

    // Cooldown timer for resend button
    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    // Start with a 60 second cooldown since email was just sent during registration
    useEffect(() => {
        setCooldown(60);
    }, []);

    const handleCheckVerification = async () => {
        setCheckLoading(true);
        try {
            const user = auth.currentUser;
            if (!user) throw new Error('Kullanıcı bulunamadı.');

            // Kullanıcı bilgilerini yenile
            await user.reload();

            if (user.emailVerified) {
                Alert.alert(
                    'Başarılı! 🎉',
                    'E-posta adresiniz doğrulandı. Giriş sayfasına yönlendiriliyorsunuz.',
                    [
                        {
                            text: 'Tamam',
                            onPress: async () => {
                                await logoutUser();
                                router.replace('/(auth)/login');
                            },
                        },
                    ]
                );
            } else {
                Alert.alert(
                    'Henüz Doğrulanmadı',
                    'E-posta adresiniz henüz doğrulanmamış. Lütfen e-posta kutunuzu kontrol edin ve doğrulama bağlantısına tıklayın.'
                );
            }
        } catch (error: any) {
            Alert.alert('Hata', error.message || 'Doğrulama durumu kontrol edilemedi.');
        } finally {
            setCheckLoading(false);
        }
    };

    const handleResend = async () => {
        if (cooldown > 0) return;
        setResendLoading(true);
        try {
            await resendVerificationEmail();
            setCooldown(60); // 60 saniyelik bekleme süresi
            Alert.alert(
                'Başarılı',
                'Yeni doğrulama e-postası gönderildi. Spam/Gereksiz klasörünü kontrol etmeyi unutmayın!'
            );
        } catch (error: any) {
            Alert.alert('Hata', error.message || 'E-posta tekrar gönderilemedi.');
        } finally {
            setResendLoading(false);
        }
    };

    const handleCancel = async () => {
        await logoutUser();
        router.replace('/(auth)/login');
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.card}>
                    <TouchableOpacity style={styles.backButton} onPress={handleCancel}>
                        <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
                    </TouchableOpacity>

                    {/* İkon */}
                    <View style={styles.iconContainer}>
                        <Ionicons name="mail-outline" size={64} color={COLORS.accent} />
                    </View>

                    <Text style={styles.title}>E-posta Doğrulama</Text>
                    <Text style={styles.description}>
                        <Text style={{ fontWeight: 'bold' }}>{email}</Text> adresine bir doğrulama bağlantısı
                        gönderdik. Lütfen e-posta kutunuzu kontrol edin ve bağlantıya tıklayın.
                    </Text>

                    {/* Doğrulamayı Kontrol Et */}
                    <TouchableOpacity
                        style={[styles.verifyButton, checkLoading && styles.disabledButton]}
                        onPress={handleCheckVerification}
                        disabled={checkLoading}
                    >
                        {checkLoading ? (
                            <ActivityIndicator color={COLORS.white} />
                        ) : (
                            <View style={styles.buttonRow}>
                                <Ionicons name="checkmark-circle-outline" size={22} color={COLORS.white} />
                                <Text style={styles.verifyButtonText}>Doğrulamayı Kontrol Et</Text>
                            </View>
                        )}
                    </TouchableOpacity>

                    {/* Tekrar Gönder */}
                    <TouchableOpacity
                        onPress={handleResend}
                        disabled={resendLoading || cooldown > 0}
                        style={[styles.resendButton, (cooldown > 0) && styles.resendButtonDisabled]}
                    >
                        {resendLoading ? (
                            <ActivityIndicator color={COLORS.accent} size="small" />
                        ) : (
                            <Text style={[styles.resendText, cooldown > 0 && { color: COLORS.textMuted }]}>
                                {cooldown > 0
                                    ? `Tekrar gönder (${cooldown}s)`
                                    : 'E-posta gelmedi mi? Tekrar Gönder'}
                            </Text>
                        )}
                    </TouchableOpacity>

                    {/* Bilgi Kutusu */}
                    <View style={styles.infoBox}>
                        <Ionicons name="information-circle-outline" size={20} color={COLORS.textMuted} />
                        <Text style={styles.infoText}>
                            E-posta almadıysanız lütfen{' '}
                            <Text style={{ fontWeight: 'bold' }}>Spam/Gereksiz</Text> klasörünü kontrol edin.
                            Doğrulama bağlantısına tıkladıktan sonra "Doğrulamayı Kontrol Et" butonuna basın.
                        </Text>
                    </View>
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.pageBg,
    },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: 24,
    },
    card: {
        backgroundColor: COLORS.cardBg,
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
    },
    backButton: {
        alignSelf: 'flex-start',
        marginBottom: 16,
    },
    iconContainer: {
        marginBottom: 16,
        padding: 16,
        borderRadius: 40,
        backgroundColor: 'rgba(139, 115, 85, 0.1)',
    },
    title: {
        fontSize: 28,
        fontWeight: '900',
        color: COLORS.textDark,
        marginBottom: 12,
    },
    description: {
        fontSize: 15,
        color: COLORS.textDark,
        textAlign: 'center',
        marginBottom: 32,
        lineHeight: 22,
    },
    verifyButton: {
        backgroundColor: COLORS.accent,
        width: '100%',
        paddingVertical: 16,
        borderRadius: 14,
        alignItems: 'center',
        marginBottom: 20,
    },
    verifyButtonText: {
        color: COLORS.white,
        fontSize: 18,
        fontWeight: '800',
        marginLeft: 8,
    },
    buttonRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    disabledButton: {
        opacity: 0.7,
    },
    resendButton: {
        padding: 8,
    },
    resendButtonDisabled: {
        opacity: 0.5,
    },
    resendText: {
        color: COLORS.textDark,
        fontSize: 14,
        fontWeight: '600',
        textDecorationLine: 'underline',
    },
    infoBox: {
        flexDirection: 'row',
        backgroundColor: 'rgba(58, 46, 31, 0.05)',
        padding: 12,
        borderRadius: 12,
        marginTop: 24,
        alignItems: 'center',
        gap: 10,
    },
    infoText: {
        flex: 1,
        fontSize: 12,
        color: COLORS.textMuted,
        lineHeight: 18,
    },
});
