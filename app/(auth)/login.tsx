import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    Image,
    Alert,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { sendPasswordResetEmail } from 'firebase/auth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '@/firebaseConfig';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { signInWithGoogle, getGoogleSignInErrorMessage } from '@/utils/googleSignIn';
import { loginUser } from '@/services/authService';

// ── Tasarım renk paleti ──
const COLORS = {
    pageBg: '#C5DEBA',
    cardBg: '#CCBB99',
    inputBg: '#E8DCCA',
    textDark: '#3A2E1F',
    textMuted: '#6B5D4D',
    bottomBar: '#A8C89A',
    white: '#FFFFFF',
    placeholder: '#9A8B78',
    socialBtnBg: '#F5F0EB',
    dividerLine: '#3A2E1F',
    accent: '#8B7355',
};

export default function LoginScreen() {
    const router = useRouter();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    // Şifremi unuttum modal
    const [forgotModalVisible, setForgotModalVisible] = useState(false);
    const [resetEmail, setResetEmail] = useState('');
    const [resetLoading, setResetLoading] = useState(false);

    // ── Giriş yap ──
    const handleLogin = async () => {
        if (!email.trim() || !password.trim()) {
            Alert.alert('Uyarı', 'Lütfen e-posta ve şifre alanlarını doldurun.');
            return;
        }

        setLoading(true);
        let loginEmail = email.trim();

        try {
            console.log("Giriş akışı başlatıldı: ", email);

            // 1. ADIM: Kullanıcı Adı ile Giriş Kontrolü
            if (!loginEmail.includes('@')) {
                console.log("Kullanıcı adı sorgulanıyor:", loginEmail);
                try {
                    const usersRef = collection(db, 'users');
                    const q = query(usersRef, where('username', '==', loginEmail.toLowerCase()));
                    const querySnapshot = await getDocs(q);

                    if (!querySnapshot.empty) {
                        // Gerçek e-postayı Firestore'dan al
                        loginEmail = querySnapshot.docs[0].data().email;
                        console.log("E-posta adresi bulundu:", loginEmail);
                    } else {
                        Alert.alert('Giriş Hatası', 'Kullanıcı adı bulunamadı. Lütfen e-posta adresinizi kullanarak giriş yapın.');
                        setLoading(false);
                        return;
                    }
                } catch (firestoreError: any) {
                    console.warn("Firestore sorgu hatası (Username lookup):", firestoreError?.message);
                    Alert.alert('Giriş Hatası', 'Kullanıcı adı sorgulanamadı. Lütfen e-postanızla giriş yapmayı deneyin.');
                    setLoading(false);
                    return;
                }
            }

            // 2. ADIM: Firebase Auth (Kimlik Doğrulama)
            try {
                await loginUser(loginEmail, password);
                console.log("Auth: Giriş başarılı!");
            } catch (authError: any) {
                // Hata objesinin varlığını güvenli şekilde kontrol et
                const errorCode = authError?.code || 'unknown';
                console.error("Auth Hata Kodu:", errorCode);
                
                let message = 'Giriş yapılamadı.';
                if (errorCode === 'auth/user-not-found' || errorCode === 'auth/invalid-credential') {
                    message = 'E-posta/Kullanıcı adı veya şifre hatalı.';
                } else if (errorCode === 'auth/wrong-password') {
                    message = 'Şifre hatalı.';
                } else if (errorCode === 'auth/invalid-email') {
                    message = 'Geçersiz e-posta formatı. Lütfen kontrol edin.';
                } else if (errorCode === 'auth/too-many-requests') {
                    message = 'Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin.';
                } else if (errorCode === 'auth/network-request-failed') {
                    message = 'İnternet bağlantınızı kontrol edin.';
                }
                
                Alert.alert('Giriş Hatası', message);
                setLoading(false);
                return;
            }

            // 3. ADIM: İkincil İşlemler ve Yönlendirme (Kritik)
            try {
                if (rememberMe) await AsyncStorage.setItem('rememberMe', 'true');
                else await AsyncStorage.removeItem('rememberMe');
            } catch (e) {
                console.warn("AsyncStorage hatası:", e);
            }

            // Her durumda ana sayfaya yönlendir
            router.replace('/(tabs)');
            
        } catch (error: any) {
            console.error("Giriş akışında beklenmedik hata:", error?.message);
            Alert.alert('Hata', 'Giriş işlemi sırasında teknik bir sorun oluştu.');
        } finally {
            setLoading(false);
        }
    };

    // ── Şifremi unuttum ──
    const handlePasswordReset = async () => {
        if (!resetEmail.trim()) {
            Alert.alert('Uyarı', 'Lütfen e-posta adresinizi girin.');
            return;
        }

        setResetLoading(true);
        try {
            await sendPasswordResetEmail(auth, resetEmail.trim());
            Alert.alert(
                'Başarılı',
                'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.',
                [{ text: 'Tamam', onPress: () => setForgotModalVisible(false) }]
            );
            setResetEmail('');
        } catch (error: any) {
            let message = 'Şifre sıfırlama bağlantısı gönderilemedi.';
            if (error.code === 'auth/user-not-found') {
                message = 'Bu e-posta adresine kayıtlı bir hesap bulunamadı.';
            } else if (error.code === 'auth/invalid-email') {
                message = 'Geçersiz e-posta adresi.';
            }
            Alert.alert('Hata', message);
        } finally {
            setResetLoading(false);
        }
    };

    // ── Google ile giriş ──
    const handleGoogleLogin = async () => {
        setGoogleLoading(true);
        try {
            await signInWithGoogle();
            // Başarılı giriş → AuthContext otomatik olarak yönlendirir
        } catch (error: any) {
            const message = getGoogleSignInErrorMessage(error);
            if (message) {
                Alert.alert('Google Giriş Hatası', message);
            }
        } finally {
            setGoogleLoading(false);
        }
    };

    const handleAppleLogin = () => {
        Alert.alert('Apple ile Giriş', 'Bu özellik yakında aktif edilecektir.\n\nFirebase Console → Authentication → Sign-in method bölümünden Apple sağlayıcısını aktif edin.');
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* ── Logo ── */}
                <View style={styles.logoContainer}>
                    <Image
                        source={require('@/assets/images/ColabFloraIcon.png')}
                        style={styles.logo}
                        resizeMode="contain"
                    />
                    <Text style={styles.logoText}>COLAB FLORA</Text>
                </View>

                {/* ── Kart ── */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>Giriş Yapın</Text>

                    {/* E-posta */}
                    <Text style={styles.inputLabel}>Kullanıcı adı veya e-posta:</Text>
                    <TextInput
                        style={styles.input}
                        value={email}
                        onChangeText={setEmail}
                        placeholder="kullanici_adi veya ornek@eposta.com"
                        placeholderTextColor={COLORS.placeholder}
                        autoCapitalize="none"
                        autoCorrect={false}
                    />

                    {/* Şifre */}
                    <Text style={styles.inputLabel}>Şifre:</Text>
                    <View style={styles.passwordContainer}>
                        <TextInput
                            style={styles.passwordInput}
                            value={password}
                            onChangeText={setPassword}
                            placeholder="••••••••"
                            placeholderTextColor={COLORS.placeholder}
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                        />
                        <TouchableOpacity
                            style={styles.eyeButton}
                            onPress={() => setShowPassword(!showPassword)}
                        >
                            <Ionicons
                                name={showPassword ? 'eye' : 'eye-off'}
                                size={22}
                                color={COLORS.textMuted}
                            />
                        </TouchableOpacity>
                    </View>

                    {/* Oturumum açık kalsın + Şifremi unuttum */}
                    <View style={styles.optionsRow}>
                        <TouchableOpacity
                            style={styles.checkboxRow}
                            onPress={() => setRememberMe(!rememberMe)}
                            activeOpacity={0.7}
                        >
                            <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                                {rememberMe && (
                                    <Ionicons name="checkmark" size={14} color={COLORS.white} />
                                )}
                            </View>
                            <Text style={styles.checkboxLabel}>Oturumum açık kalsın.</Text>
                        </TouchableOpacity>

                        <TouchableOpacity onPress={() => setForgotModalVisible(true)}>
                            <Text style={styles.forgotText}>Şifremi unuttum?</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Giriş Yap Butonu */}
                    <TouchableOpacity
                        style={[styles.loginButton, loading && styles.buttonDisabled]}
                        onPress={handleLogin}
                        disabled={loading}
                        activeOpacity={0.8}
                    >
                        {loading ? (
                            <ActivityIndicator color={COLORS.white} />
                        ) : (
                            <Text style={styles.loginButtonText}>Giriş Yap</Text>
                        )}
                    </TouchableOpacity>

                    {/* Ayırıcı */}
                    <View style={styles.dividerContainer}>
                        <View style={styles.dividerLine} />
                        <Text style={styles.dividerText}>ya da</Text>
                        <View style={styles.dividerLine} />
                    </View>

                    {/* Sosyal Giriş Butonları */}
                    <View style={styles.socialRow}>
                        <TouchableOpacity
                            style={[styles.socialButton, googleLoading && styles.buttonDisabled]}
                            onPress={handleGoogleLogin}
                            disabled={googleLoading}
                            activeOpacity={0.7}
                        >
                            {googleLoading ? (
                                <ActivityIndicator color="#4285F4" size="small" />
                            ) : (
                                <Text style={styles.socialGText}>G</Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.socialButton}
                            onPress={handleAppleLogin}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="logo-apple" size={30} color="#000" />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* ── Alt bar: Kayıt ol ── */}
                <TouchableOpacity
                    style={styles.bottomBar}
                    onPress={() => router.push('/(auth)/register')}
                    activeOpacity={0.8}
                >
                    <Text style={styles.bottomBarText}>
                        Hesabınız yok mu?{' '}
                        <Text style={styles.bottomBarLink}>Kayıt olun.</Text>
                    </Text>
                </TouchableOpacity>
            </ScrollView>

            {/* ── Şifremi Unuttum Modal ── */}
            <Modal
                visible={forgotModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setForgotModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Şifre Sıfırlama</Text>
                        <Text style={styles.modalDescription}>
                            Kayıtlı e-posta adresinizi girin. Size şifre sıfırlama bağlantısı göndereceğiz.
                        </Text>

                        <TextInput
                            style={styles.modalInput}
                            value={resetEmail}
                            onChangeText={setResetEmail}
                            placeholder="E-posta adresiniz"
                            placeholderTextColor={COLORS.placeholder}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                        />

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.modalCancelButton}
                                onPress={() => {
                                    setForgotModalVisible(false);
                                    setResetEmail('');
                                }}
                            >
                                <Text style={styles.modalCancelText}>İptal</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.modalSendButton, resetLoading && styles.buttonDisabled]}
                                onPress={handlePasswordReset}
                                disabled={resetLoading}
                            >
                                {resetLoading ? (
                                    <ActivityIndicator color={COLORS.white} size="small" />
                                ) : (
                                    <Text style={styles.modalSendText}>Gönder</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </KeyboardAvoidingView>
    );
}

// ─────────────────────── Stiller ───────────────────────
const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.pageBg,
    },
    scrollContent: {
        flexGrow: 1,
        alignItems: 'center',
        paddingTop: 60,
        paddingBottom: 30,
        paddingHorizontal: 24,
    },

    // ── Logo ──
    logoContainer: {
        alignItems: 'center',
        marginBottom: 24,
    },
    logo: {
        width: 110,
        height: 110,
        borderRadius: 55,
    },
    logoText: {
        fontSize: 28,
        fontWeight: '900',
        color: COLORS.textDark,
        marginTop: 8,
        letterSpacing: 3,
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },

    // ── Kart ──
    card: {
        width: '100%',
        backgroundColor: COLORS.cardBg,
        borderRadius: 20,
        paddingHorizontal: 24,
        paddingVertical: 28,
        marginBottom: 20,
        // Gölge
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
        elevation: 6,
    },
    cardTitle: {
        fontSize: 26,
        fontWeight: '700',
        color: COLORS.textDark,
        marginBottom: 20,
    },

    // ── Input ──
    inputLabel: {
        fontSize: 15,
        fontWeight: '600',
        color: COLORS.textDark,
        marginBottom: 8,
    },
    input: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 15,
        color: COLORS.textDark,
        marginBottom: 16,
    },
    passwordContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        marginBottom: 12,
    },
    passwordInput: {
        flex: 1,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 15,
        color: COLORS.textDark,
    },
    eyeButton: {
        paddingHorizontal: 14,
        paddingVertical: 14,
    },

    // ── Seçenekler satırı ──
    optionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 22,
        flexWrap: 'wrap',
    },
    checkboxRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 4,
        borderWidth: 2,
        borderColor: COLORS.textDark,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
        backgroundColor: 'transparent',
    },
    checkboxChecked: {
        backgroundColor: COLORS.textDark,
        borderColor: COLORS.textDark,
    },
    checkboxLabel: {
        fontSize: 13,
        color: COLORS.textDark,
        fontWeight: '500',
    },
    forgotText: {
        fontSize: 13,
        color: COLORS.textDark,
        fontWeight: '600',
        textDecorationLine: 'underline',
    },

    // ── Giriş Yap butonu ──
    loginButton: {
        backgroundColor: COLORS.accent,
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        marginBottom: 20,
    },
    loginButtonText: {
        color: COLORS.white,
        fontSize: 17,
        fontWeight: '700',
    },
    buttonDisabled: {
        opacity: 0.6,
    },

    // ── Ayırıcı ──
    dividerContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: COLORS.dividerLine,
    },
    dividerText: {
        marginHorizontal: 16,
        fontSize: 14,
        color: COLORS.textDark,
        fontWeight: '500',
    },

    // ── Sosyal butonlar ──
    socialRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 40,
    },
    socialButton: {
        width: 64,
        height: 64,
        borderRadius: 16,
        backgroundColor: COLORS.socialBtnBg,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 3,
    },
    socialIconImage: {
        width: 28,
        height: 28,
        position: 'absolute',
    },
    socialGText: {
        fontSize: 26,
        fontWeight: '700',
        color: '#4285F4',
    },

    // ── Alt bar ──
    bottomBar: {
        width: '100%',
        backgroundColor: COLORS.bottomBar,
        borderRadius: 16,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    bottomBarText: {
        fontSize: 15,
        color: COLORS.textDark,
        fontWeight: '500',
    },
    bottomBarLink: {
        fontWeight: '800',
        textDecorationLine: 'underline',
    },

    // ── Modal ──
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    modalContent: {
        width: '100%',
        backgroundColor: COLORS.white,
        borderRadius: 20,
        padding: 24,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: COLORS.textDark,
        marginBottom: 8,
    },
    modalDescription: {
        fontSize: 14,
        color: COLORS.textMuted,
        marginBottom: 20,
        lineHeight: 20,
    },
    modalInput: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 15,
        color: COLORS.textDark,
        marginBottom: 20,
    },
    modalButtons: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 12,
    },
    modalCancelButton: {
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 10,
        backgroundColor: '#E8E0D6',
    },
    modalCancelText: {
        fontSize: 15,
        fontWeight: '600',
        color: COLORS.textDark,
    },
    modalSendButton: {
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 10,
        backgroundColor: COLORS.accent,
    },
    modalSendText: {
        fontSize: 15,
        fontWeight: '600',
        color: COLORS.white,
    },
});
