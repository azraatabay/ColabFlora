import React, { useState, useEffect } from 'react';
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
    Linking,
    BackHandler,
    SafeAreaView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { logoutUser, resendVerificationEmail } from '@/services/authService';
import { Ionicons } from '@expo/vector-icons';
import { auth } from '@/firebaseConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';

const COLORS = {
    pageBg: '#C5DEBA',
    cardBg: '#CCBB99',
    textDark: '#3A2E1F',
    textMuted: '#6B5D4D',
    accent: '#8B7355',
    white: '#FFFFFF',
    success: '#27AE60',
    emailBtn: '#5B8C5A',
    warningBg: '#FFF3CD',
    warningText: '#856404',
};

const getEmailAppUrl = (email: string): { url: string; label: string } => {
    const domain = email?.split('@')[1]?.toLowerCase() || '';
    if (domain === 'gmail.com') {
        return { url: Platform.OS === 'ios' ? 'googlegmail://' : 'https://mail.google.com', label: "Gmail'i A\u00e7" };
    }
    if (domain === 'outlook.com' || domain === 'hotmail.com' || domain === 'live.com') {
        return { url: Platform.OS === 'ios' ? 'ms-outlook://' : 'https://outlook.live.com', label: "Outlook'u A\u00e7" };
    }
    if (domain === 'yahoo.com' || domain === 'ymail.com') {
        return { url: 'https://mail.yahoo.com', label: "Yahoo Mail'i A\u00e7" };
    }
    if (domain === 'icloud.com' || domain === 'me.com' || domain === 'mac.com') {
        return { url: Platform.OS === 'ios' ? 'message://' : 'https://www.icloud.com/mail', label: "iCloud Mail'i A\u00e7" };
    }
    if (domain === 'yandex.com' || domain === 'yandex.com.tr') {
        return { url: 'https://mail.yandex.com', label: "Yandex Mail'i A\u00e7" };
    }
    return { url: 'mailto:', label: "E-posta Uygulamas\u0131n\u0131 A\u00e7" };
};

export default function VerifyScreen() {
    const router = useRouter();
    const { email } = useLocalSearchParams<{ email: string }>();
    const [checkLoading, setCheckLoading] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [signOutLoading, setSignOutLoading] = useState(false);
    const [verified, setVerified] = useState(false);

    // Android geri tusu engelle
    useEffect(() => {
        const backAction = () => {
            Alert.alert(
                'Do\u011frulama Gerekli',
                'Hesab\u0131n\u0131z\u0131 kullanabilmek i\u00e7in e-posta do\u011frulamas\u0131n\u0131 tamamlaman\u0131z gerekiyor.',
                [
                    { text: 'Tamam', style: 'cancel' },
                    {
                        text: 'Vazge\u00e7',
                        style: 'destructive',
                        onPress: async () => {
                            await logoutUser();
                            router.replace('/(auth)/login');
                        },
                    },
                ]
            );
            return true;
        };
        const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
        return () => backHandler.remove();
    }, []);

    // Cooldown timer
    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    useEffect(() => {
        setCooldown(60);
    }, []);

    const emailApp = getEmailAppUrl(email || '');

    const handleSignOut = async () => {
        setSignOutLoading(true);
        try {
            await logoutUser();
            router.replace('/(auth)/login');
        } catch (error: any) {
            Alert.alert('Hata', error.message || 'Çıkış yapılamadı.');
        } finally {
            setSignOutLoading(false);
        }
    };

    const handleOpenEmailApp = async () => {
        try {
            if (Platform.OS === 'ios') {
                const gmailUrl = 'googlegmail://';
                const defaultMailUrl = 'message://';
                
                const canOpenGmail = await Linking.canOpenURL(gmailUrl);
                if (canOpenGmail) {
                    await Linking.openURL(gmailUrl);
                } else {
                    await Linking.openURL(defaultMailUrl);
                }
            } else {
                // Android için
                await Linking.openURL('mailto:');
            }
        } catch (error) {
            Alert.alert('Hata', 'E-posta uygulaması açılamadı. Lütfen e-posta uygulamanızı manuel olarak açın.');
        }
    };

    const handleCheckVerification = async () => {
        setCheckLoading(true);
        try {
            await auth.currentUser?.reload(); // Firebase'den güncel durumu çek
            const user = auth.currentUser;
            
            if (user?.emailVerified) {
                await user.getIdToken(true); // Global Context'in güncellenmesi için token yeniliyoruz
                // Sadece email doğrulandıktan sonra, dedicated welcome ekranına geç
                router.replace('/welcome');
            } else {
                Alert.alert("Uyarı", "E-posta henüz doğrulanmamış.");
            }
        } catch (error: any) {
            Alert.alert('Hata', error.message || 'Durum kontrol edilemedi.');
        } finally {
            setCheckLoading(false);
        }
    };

    const handleResend = async () => {
        if (cooldown > 0) return;
        setResendLoading(true);
        try {
            await resendVerificationEmail();
            setCooldown(60);
            Alert.alert(
                'G\u00f6nderildi',
                'Yeni do\u011frulama e-postas\u0131 g\u00f6nderildi. Spam/Gereksiz klas\u00f6r\u00fcn\u00fc kontrol etmeyi unutmay\u0131n!'
            );
        } catch (error: any) {
            Alert.alert('Hata', error.message || 'E-posta tekrar g\u00f6nderilemedi.');
        } finally {
            setResendLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {/* Üst Bar - Çıkış Yap Butonu */}
                <View style={styles.topBar}>
                    <TouchableOpacity
                        style={styles.signOutButton}
                        onPress={handleSignOut}
                        activeOpacity={0.7}
                        disabled={signOutLoading}
                    >
                        {signOutLoading ? (
                            <ActivityIndicator color={COLORS.textDark} size="small" />
                        ) : (
                            <>
                                <Ionicons name="log-out-outline" size={20} color={COLORS.textDark} />
                                <Text style={styles.signOutText}>Çıkış Yap</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={styles.scrollContent}>
                    <View style={styles.card}>
                        {/* Ikon */}
                    <View style={styles.iconContainer}>
                        <Ionicons name={verified ? "checkmark-circle" : "mail-outline"} size={64} color={verified ? COLORS.success : COLORS.accent} />
                    </View>

                    <Text style={styles.title}>E-posta Do{'\u011f'}rulama</Text>

                    {/* Zorunlu uyari */}
                    <View style={styles.warningBox}>
                        <Ionicons name="warning-outline" size={20} color={COLORS.warningText} />
                        <Text style={styles.warningText}>
                            Do{'\u011f'}rulama e-postas{'\u0131'} g{'\u00f6'}nderildi. L{'\u00fc'}tfen spam (gereksiz) klas{'\u00f6'}r{'\u00fc'}n{'\u00fc'} kontrol etmeyi unutmay{'\u0131'}n.
                        </Text>
                    </View>

                    <Text style={styles.description}>
                        <Text style={{ fontWeight: 'bold' }}>{email}</Text> adresine bir do{'\u011f'}rulama ba{'\u011f'}lant{'\u0131'}s{'\u0131'}
                        {' '}g{'\u00f6'}nderdik. Do{'\u011f'}rulamadan devam edemezsiniz.
                    </Text>

                    {/* Adim Adim */}
                    <View style={styles.stepsContainer}>
                        <View style={styles.stepRow}>
                            <View style={styles.stepNumber}><Text style={styles.stepNumberText}>1</Text></View>
                            <Text style={styles.stepText}>A{'\u015f'}a{'\u011f'}{'\u0131'}daki butona t{'\u0131'}klayarak e-posta uygulaman{'\u0131'}z{'\u0131'} a{'\u00e7'}{'\u0131'}n</Text>
                        </View>
                        <View style={styles.stepRow}>
                            <View style={styles.stepNumber}><Text style={styles.stepNumberText}>2</Text></View>
                            <Text style={styles.stepText}>Gelen do{'\u011f'}rulama e-postas{'\u0131'}ndaki ba{'\u011f'}lant{'\u0131'}ya t{'\u0131'}klay{'\u0131'}n</Text>
                        </View>
                        <View style={[styles.stepRow, { marginBottom: 0 }]}>
                            <View style={styles.stepNumber}><Text style={styles.stepNumberText}>3</Text></View>
                            <Text style={styles.stepText}>Buraya d{'\u00f6'}n{'\u00fc'}p a{'\u015f'}a{'\u011f'}{'\u0131'}daki "Do{'\u011f'}rulad{'\u0131'}m, Devam Et" butonuna bas{'\u0131'}n</Text>
                        </View>
                    </View>

                    {/* Mail Uygulamasini Ac */}
                    <TouchableOpacity
                        style={styles.emailButton}
                        onPress={handleOpenEmailApp}
                        activeOpacity={0.8}
                    >
                        <View style={styles.buttonRow}>
                            <Ionicons name="mail-open-outline" size={22} color={COLORS.white} />
                            <Text style={styles.emailButtonText}>{emailApp.label}</Text>
                            <Ionicons name="open-outline" size={18} color={COLORS.white} />
                        </View>
                    </TouchableOpacity>

                    {/* Dogruladim Devam Et */}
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
                                <Text style={styles.verifyButtonText}>Do{'\u011f'}rulad{'\u0131'}m, Devam Et</Text>
                            </View>
                        )}
                    </TouchableOpacity>

                    {/* Tekrar Gonder */}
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
                                    ? `Tekrar g\u00f6nder (${cooldown}s)`
                                    : 'E-posta gelmedi mi? Tekrar G\u00f6nder'}
                            </Text>
                        )}
                    </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: COLORS.pageBg,
    },
    container: {
        flex: 1,
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: Platform.OS === 'android' ? 12 : 8,
        paddingBottom: 4,
    },
    signOutButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(58, 46, 31, 0.08)',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        gap: 6,
    },
    signOutText: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.textDark,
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
    warningBox: {
        flexDirection: 'row',
        backgroundColor: COLORS.warningBg,
        padding: 12,
        borderRadius: 12,
        marginBottom: 16,
        alignItems: 'center',
        gap: 10,
        width: '100%',
    },
    warningText: {
        flex: 1,
        fontSize: 13,
        color: COLORS.warningText,
        fontWeight: '600',
        lineHeight: 18,
    },
    description: {
        fontSize: 15,
        color: COLORS.textDark,
        textAlign: 'center',
        marginBottom: 24,
        lineHeight: 22,
    },
    stepsContainer: {
        width: '100%',
        marginBottom: 24,
        backgroundColor: 'rgba(58, 46, 31, 0.05)',
        borderRadius: 14,
        padding: 16,
    },
    stepRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    stepNumber: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: COLORS.accent,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    stepNumberText: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '800',
    },
    stepText: {
        flex: 1,
        fontSize: 14,
        color: COLORS.textDark,
        fontWeight: '500',
        lineHeight: 20,
    },
    emailButton: {
        backgroundColor: COLORS.emailBtn,
        width: '100%',
        paddingVertical: 16,
        borderRadius: 14,
        alignItems: 'center',
        marginBottom: 12,
    },
    emailButtonText: {
        color: COLORS.white,
        fontSize: 17,
        fontWeight: '800',
        marginHorizontal: 10,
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
        fontSize: 17,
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
});
