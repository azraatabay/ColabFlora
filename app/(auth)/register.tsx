import React, { useState, useRef, useCallback } from 'react';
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
    Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import { auth, db } from '@/firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { signInWithGoogle, getGoogleSignInErrorMessage } from '@/utils/googleSignIn';
import { registerUser } from '@/services/authService';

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
    error: '#C0392B',
    disabledBtn: '#B8A88A',
    success: '#27AE60',
    ruleDefault: '#A09080',
    suggestBtnBg: '#5B8C5A',
    manualBtnBg: '#8B7355',
};

// ── Validasyon helpers ──
const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isValidPhone = (phone: string) => /^\+?[0-9]{10,15}$/.test(phone.replace(/[\s\-()]/g, ''));

// ── Şifre kuralları ──
const PASSWORD_RULES = [
    { key: 'length', label: 'En az 8 karakter', test: (pw: string) => pw.length >= 8 },
    { key: 'uppercase', label: 'En az 1 büyük harf', test: (pw: string) => /[A-Z]/.test(pw) },
    { key: 'digit', label: 'En az 1 rakam', test: (pw: string) => /[0-9]/.test(pw) },
    {
        key: 'special',
        label: 'En az 1 özel karakter (.,!@# vb.)',
        test: (pw: string) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw),
    },
];

const isPasswordValid = (pw: string) => PASSWORD_RULES.every((r) => r.test(pw));

// ── Güçlü şifre üretici ──
const generateStrongPassword = (): string => {
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const digits = '0123456789';
    const specials = '!@#$%^&*_+-=?';
    const all = upper + lower + digits + specials;

    // En az 1 tane her türden garanti et
    let pw = '';
    pw += upper[Math.floor(Math.random() * upper.length)];
    pw += lower[Math.floor(Math.random() * lower.length)];
    pw += digits[Math.floor(Math.random() * digits.length)];
    pw += specials[Math.floor(Math.random() * specials.length)];

    // Kalan 8 karakteri rastgele doldur (toplam 12)
    for (let i = 4; i < 12; i++) {
        pw += all[Math.floor(Math.random() * all.length)];
    }

    // Karıştır (Fisher-Yates)
    const arr = pw.split('');
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.join('');
};

export default function RegisterScreen() {
    const router = useRouter();

    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [day, setDay] = useState('');
    const [month, setMonth] = useState('');
    const [year, setYear] = useState('');
    const [phone, setPhone] = useState('');
    const [acceptTerms, setAcceptTerms] = useState(false);
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    // Şifre seçim arayüzü durumları
    const [showPasswordOptions, setShowPasswordOptions] = useState(false);
    const [showPasswordRules, setShowPasswordRules] = useState(false);
    const [generatedPassword, setGeneratedPassword] = useState(false);

    // Animasyon
    const optionsAnim = useRef(new Animated.Value(0)).current;
    const rulesAnim = useRef(new Animated.Value(0)).current;

    // Şifre input ref
    const passwordInputRef = useRef<TextInput>(null);

    // Alan bazlı hata mesajları
    const [errors, setErrors] = useState<{ [key: string]: string }>({});

    // ── Şifre tüm kuralları sağlıyor mu ──
    const allPasswordRulesMet = isPasswordValid(password);
    const passwordsMatch = password.length > 0 && password === confirmPassword;

    // ── Kayıt butonu aktif mi ──
    const isRegisterEnabled =
        username.trim().length >= 3 &&
        isValidEmail(email.trim()) &&
        allPasswordRulesMet &&
        passwordsMatch &&
        acceptTerms &&
        !loading;

    // ── Animasyon yardımcıları ──
    const animateIn = useCallback((anim: Animated.Value) => {
        Animated.timing(anim, {
            toValue: 1,
            duration: 250,
            useNativeDriver: false,
        }).start();
    }, []);

    const animateOut = useCallback((anim: Animated.Value) => {
        Animated.timing(anim, {
            toValue: 0,
            duration: 200,
            useNativeDriver: false,
        }).start();
    }, []);

    // ── Şifre alanına odaklanma ──
    const handlePasswordFocus = () => {
        if (!generatedPassword && !showPasswordRules) {
            setShowPasswordOptions(true);
            animateIn(optionsAnim);
        }
    };

    // ── Güçlü şifre öner ──
    const handleSuggestPassword = () => {
        const strong = generateStrongPassword();
        setPassword(strong);
        setConfirmPassword(strong);
        setShowPassword(true);
        setShowConfirmPassword(true);
        setGeneratedPassword(true);

        // Seçenekleri kapat
        animateOut(optionsAnim);
        setTimeout(() => setShowPasswordOptions(false), 200);

        // Kuralları göster (hepsi yeşil olacak)
        setShowPasswordRules(true);
        animateIn(rulesAnim);

        // Hataları temizle
        setErrors((prev) => {
            const copy = { ...prev };
            delete copy.password;
            delete copy.confirmPassword;
            return copy;
        });
    };

    // ── Kendi şifreni oluştur ──
    const handleManualPassword = () => {
        setGeneratedPassword(false);

        // Seçenekleri kapat
        animateOut(optionsAnim);
        setTimeout(() => setShowPasswordOptions(false), 200);

        // Kuralları göster
        setShowPasswordRules(true);
        animateIn(rulesAnim);

        // Input'a odaklan
        setTimeout(() => passwordInputRef.current?.focus(), 250);
    };

    // ── Doğum tarihi formatlama ──
    const getFormattedBirthDate = (): string | undefined => {
        if (!day && !month && !year) return undefined;
        const d = parseInt(day, 10);
        const m = parseInt(month, 10);
        const y = parseInt(year, 10);
        const date = new Date(y, m - 1, d);
        if (
            date.getFullYear() === y &&
            date.getMonth() === m - 1 &&
            date.getDate() === d
        ) {
            return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
        return undefined;
    };

    // ── Validasyon ──
    const validate = (): boolean => {
        const newErrors: { [key: string]: string } = {};

        if (!username.trim()) {
            newErrors.username = 'Kullanıcı adı boş bırakılamaz.';
        } else if (username.trim().length < 3) {
            newErrors.username = 'Kullanıcı adı en az 3 karakter olmalıdır.';
        } else if (!/^[a-zA-Z0-9._]+$/.test(username.trim())) {
            newErrors.username = 'Sadece harf, rakam, nokta ve alt çizgi kullanılabilir.';
        }

        if (!email.trim()) {
            newErrors.email = 'E-posta alanı boş bırakılamaz.';
        } else if (!isValidEmail(email.trim())) {
            newErrors.email = 'Geçerli bir e-posta adresi girin.';
        }

        if (!password) {
            newErrors.password = 'Şifre alanı boş bırakılamaz.';
        } else if (!allPasswordRulesMet) {
            newErrors.password = 'Şifre tüm gereksinimleri karşılamıyor.';
        }

        if (!confirmPassword) {
            newErrors.confirmPassword = 'Şifre tekrar alanı boş bırakılamaz.';
        } else if (password !== confirmPassword) {
            newErrors.confirmPassword = 'Şifreler uyuşmuyor.';
        }

        // Doğum tarihi girilmişse geçerli olmalı (isteğe bağlı alan)
        if (day || month || year) {
            const formatted = getFormattedBirthDate();
            if (!formatted) {
                newErrors.birthDate = 'Geçerli bir doğum tarihi girin (Örn: 15 / 06 / 1998).';
            }
        }

        // Telefon numarası girilmişse formatını kontrol et
        if (phone.trim()) {
            if (!isValidPhone(phone.trim())) {
                newErrors.phone = 'Geçersiz telefon numarası formatı (Örn: +905551234567).';
            }
        }

        if (!acceptTerms) {
            newErrors.terms = 'Şartları ve Koşulları kabul etmelisiniz.';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    // ── Kayıt ol ──
    const handleRegister = async () => {
        // Gelişmiş Regex ve Boşluk Kontrolü
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email.trim() || !emailRegex.test(email.trim())) {
            Alert.alert('Geçersiz E-posta', 'Lütfen geçerli bir e-posta adresi girdiğinizden emin olun (Örn: isim@mail.com)');
            return;
        }

        // Telefon numarası girilmişse format kontrolü
        if (phone.trim() && !isValidPhone(phone.trim())) {
            Alert.alert('Geçersiz Telefon Numarası', 'Lütfen geçerli bir telefon numarası girin (Örn: +905551234567).');
            return;
        }

        if (!validate()) return;
        
        console.log('Validasyon geçildi, Firebase\'e gidiliyor:', email);

        setLoading(true);
        try {
            const birthDate = getFormattedBirthDate();
            const phoneValue = phone.trim() || undefined;
            await registerUser(email.trim(), password, username.trim(), birthDate, phoneValue);

            // Başarılı kayıt — Doğrulama sayfasına yönlendir
            router.push({
                pathname: '/(auth)/verify',
                params: { email: email.trim() }
            });
        } catch (error: any) {
            console.error('Kayıt Hatası: ', error);
            let message = 'Kayıt sırasında bir hata oluştu.';
            
            if (error.code === 'auth/invalid-email') {
                message = 'Geçersiz e-posta adresi.';
            } else if (error.code === 'auth/email-already-in-use') {
                message = 'Bu e-posta adresi zaten kullanımda.';
            } else if (error.code === 'auth/weak-password') {
                message = 'Şifre çok zayıf.';
            } else if (error.code === 'auth/operation-not-allowed') {
                message = 'E-posta/şifre girişi aktif değil.';
            } else if (error.code === 'permission-denied' || error.message?.includes('Missing or insufficient permissions')) {
                message = 'Veritabanı izin hatası. Lütfen Firestore güvenlik kurallarınızı kontrol edin.';
            }

            Alert.alert('Kayıt Hatası', message);
        } finally {
            setLoading(false);
        }
    };

    // ── Google ile kayıt ──
    const handleGoogleRegister = async () => {
        setGoogleLoading(true);
        try {
            await signInWithGoogle();
            // Başarılı kayıt → AuthContext otomatik olarak yönlendirir
        } catch (error: any) {
            const message = getGoogleSignInErrorMessage(error);
            if (message) {
                Alert.alert('Google Kayıt Hatası', message);
            }
        } finally {
            setGoogleLoading(false);
        }
    };

    const handleAppleRegister = () => {
        Alert.alert('Apple ile Kayıt', 'Bu özellik yakında aktif edilecektir.\n\nFirebase Console → Authentication → Sign-in method bölümünden Apple sağlayıcısını aktif edin.');
    };

    // ── Normal Input bileşeni (Ad, Soyad, E-posta) ──
    const renderInput = (
        label: string,
        value: string,
        onChangeText: (text: string) => void,
        errorKey: string,
        options?: {
            placeholder?: string;
            keyboardType?: 'email-address' | 'default' | 'phone-pad';
            textContentType?: 'emailAddress' | 'none';
        }
    ) => (
        <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>{label}</Text>
            <View style={[
                styles.inputWrapper,
                errors[errorKey] ? styles.inputError : null,
            ]}>
                <TextInput
                    style={styles.input}
                    value={value}
                    onChangeText={(text) => {
                        onChangeText(text);
                        if (errors[errorKey]) {
                            setErrors((prev) => {
                                const copy = { ...prev };
                                delete copy[errorKey];
                                return copy;
                            });
                        }
                    }}
                    placeholder={options?.placeholder || ''}
                    placeholderTextColor={COLORS.placeholder}
                    keyboardType={options?.keyboardType || 'default'}
                    autoCapitalize={options?.keyboardType === 'email-address' ? 'none' : 'words'}
                    autoCorrect={false}
                    textContentType={options?.textContentType || 'none'}
                />
            </View>
            {errors[errorKey] ? (
                <Text style={styles.errorText}>{errors[errorKey]}</Text>
            ) : null}
        </View>
    );

    // ── Şifre kuralları bileşeni ──
    const renderPasswordRules = () => {
        if (!showPasswordRules) return null;

        const animatedStyle = {
            opacity: rulesAnim,
            maxHeight: rulesAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 200],
            }),
        };

        return (
            <Animated.View style={[styles.rulesContainer, animatedStyle]}>
                {PASSWORD_RULES.map((rule) => {
                    const passed = rule.test(password);
                    return (
                        <View key={rule.key} style={styles.ruleRow}>
                            <Ionicons
                                name={passed ? 'checkmark-circle' : 'close-circle'}
                                size={18}
                                color={passed ? COLORS.success : COLORS.ruleDefault}
                                style={styles.ruleIcon}
                            />
                            <Text
                                style={[
                                    styles.ruleText,
                                    { color: passed ? COLORS.success : COLORS.ruleDefault },
                                ]}
                            >
                                {rule.label}
                            </Text>
                        </View>
                    );
                })}
            </Animated.View>
        );
    };

    // ── Şifre seçim arayüzü ──
    const renderPasswordOptions = () => {
        if (!showPasswordOptions) return null;

        const animatedStyle = {
            opacity: optionsAnim,
            transform: [
                {
                    translateY: optionsAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-10, 0],
                    }),
                },
            ],
        };

        return (
            <Animated.View style={[styles.optionsContainer, animatedStyle]}>
                <TouchableOpacity
                    style={styles.suggestButton}
                    onPress={handleSuggestPassword}
                    activeOpacity={0.8}
                >
                    <Ionicons name="shield-checkmark" size={20} color={COLORS.white} />
                    <Text style={styles.suggestButtonText}>Güçlü Şifre Öner</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.manualButton}
                    onPress={handleManualPassword}
                    activeOpacity={0.8}
                >
                    <Ionicons name="create-outline" size={20} color={COLORS.white} />
                    <Text style={styles.manualButtonText}>Kendi Şifreni Oluştur</Text>
                </TouchableOpacity>
            </Animated.View>
        );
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
                    <Text style={styles.cardTitle}>Kayıt Olun</Text>

                    {renderInput('Kullanıcı Adı:', username, setUsername, 'username', {
                        placeholder: 'kullanici_adi',
                    })}

                    {renderInput('E-posta:', email, setEmail, 'email', {
                        placeholder: 'ornek@eposta.com',
                        keyboardType: 'email-address',
                        textContentType: 'emailAddress',
                    })}

                    {renderInput('Telefon Numarası: (İsteğe bağlı)', phone, setPhone, 'phone', {
                        placeholder: '+905551234567',
                        keyboardType: 'phone-pad',
                    })}

                    {/* ── Şifre alanı (özel) ── */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Şifre:</Text>
                        <View style={[
                            styles.passwordContainer,
                            errors.password ? styles.inputError : null,
                        ]}>
                            <TextInput
                                ref={passwordInputRef}
                                style={styles.passwordInput}
                                value={password}
                                onChangeText={(text) => {
                                    setPassword(text);
                                    if (generatedPassword) setGeneratedPassword(false);
                                    if (!showPasswordRules) {
                                        setShowPasswordRules(true);
                                        animateIn(rulesAnim);
                                    }
                                    if (errors.password) {
                                        setErrors((prev) => {
                                            const copy = { ...prev };
                                            delete copy.password;
                                            return copy;
                                        });
                                    }
                                }}
                                onFocus={handlePasswordFocus}
                                placeholder="••••••••"
                                placeholderTextColor={COLORS.placeholder}
                                secureTextEntry={!showPassword}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="off"
                                textContentType="oneTimeCode"
                                {...(Platform.OS === 'ios' ? { passwordRules: '' } : {})}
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
                        {errors.password ? (
                            <Text style={styles.errorText}>{errors.password}</Text>
                        ) : null}

                        {/* Şifre seçim arayüzü */}
                        {renderPasswordOptions()}

                        {/* Dinamik şifre kuralları */}
                        {renderPasswordRules()}
                    </View>

                    {/* ── Şifre Tekrar alanı (özel) ── */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Şifreyi Tekrarla:</Text>
                        <View style={[
                            styles.passwordContainer,
                            errors.confirmPassword ? styles.inputError : null,
                        ]}>
                            <TextInput
                                style={styles.passwordInput}
                                value={confirmPassword}
                                onChangeText={(text) => {
                                    setConfirmPassword(text);
                                    if (errors.confirmPassword) {
                                        setErrors((prev) => {
                                            const copy = { ...prev };
                                            delete copy.confirmPassword;
                                            return copy;
                                        });
                                    }
                                }}
                                placeholder="••••••••"
                                placeholderTextColor={COLORS.placeholder}
                                secureTextEntry={!showConfirmPassword}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="off"
                                textContentType="oneTimeCode"
                                {...(Platform.OS === 'ios' ? { passwordRules: '' } : {})}
                            />
                            <TouchableOpacity
                                style={styles.eyeButton}
                                onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                            >
                                <Ionicons
                                    name={showConfirmPassword ? 'eye' : 'eye-off'}
                                    size={22}
                                    color={COLORS.textMuted}
                                />
                            </TouchableOpacity>
                        </View>
                        {errors.confirmPassword ? (
                            <Text style={styles.errorText}>{errors.confirmPassword}</Text>
                        ) : null}
                        {/* Şifreler eşleşme durumu */}
                        {confirmPassword.length > 0 && (
                            <View style={styles.matchRow}>
                                <Ionicons
                                    name={passwordsMatch ? 'checkmark-circle' : 'close-circle'}
                                    size={16}
                                    color={passwordsMatch ? COLORS.success : COLORS.error}
                                />
                                <Text
                                    style={[
                                        styles.matchText,
                                        { color: passwordsMatch ? COLORS.success : COLORS.error },
                                    ]}
                                >
                                    {passwordsMatch ? 'Şifreler eşleşiyor' : 'Şifreler uyuşmuyor'}
                                </Text>
                            </View>
                        )}
                    </View>

                    {/* ── Doğum Tarihi alanı ── */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Doğum Tarihi: (İsteğe bağlı)</Text>
                        <View style={styles.birthDateRow}>
                            <View style={[
                                styles.birthDateInput,
                                errors.birthDate ? styles.inputError : null,
                            ]}>
                                <TextInput
                                    style={styles.input}
                                    value={day}
                                    onChangeText={(t) => {
                                        setDay(t.replace(/[^0-9]/g, '').slice(0, 2));
                                        if (errors.birthDate) setErrors((p) => { const c = { ...p }; delete c.birthDate; return c; });
                                    }}
                                    placeholder="GG"
                                    placeholderTextColor={COLORS.placeholder}
                                    keyboardType="numeric"
                                    maxLength={2}
                                />
                            </View>
                            <Text style={styles.birthDateSep}>/</Text>
                            <View style={[
                                styles.birthDateInput,
                                errors.birthDate ? styles.inputError : null,
                            ]}>
                                <TextInput
                                    style={styles.input}
                                    value={month}
                                    onChangeText={(t) => {
                                        setMonth(t.replace(/[^0-9]/g, '').slice(0, 2));
                                        if (errors.birthDate) setErrors((p) => { const c = { ...p }; delete c.birthDate; return c; });
                                    }}
                                    placeholder="AA"
                                    placeholderTextColor={COLORS.placeholder}
                                    keyboardType="numeric"
                                    maxLength={2}
                                />
                            </View>
                            <Text style={styles.birthDateSep}>/</Text>
                            <View style={[
                                styles.birthDateInputYear,
                                errors.birthDate ? styles.inputError : null,
                            ]}>
                                <TextInput
                                    style={styles.input}
                                    value={year}
                                    onChangeText={(t) => {
                                        setYear(t.replace(/[^0-9]/g, '').slice(0, 4));
                                        if (errors.birthDate) setErrors((p) => { const c = { ...p }; delete c.birthDate; return c; });
                                    }}
                                    placeholder="YYYY"
                                    placeholderTextColor={COLORS.placeholder}
                                    keyboardType="numeric"
                                    maxLength={4}
                                />
                            </View>
                        </View>
                        {errors.birthDate ? (
                            <Text style={styles.errorText}>{errors.birthDate}</Text>
                        ) : null}
                    </View>

                    {/* Şartlar ve Koşullar */}
                    <TouchableOpacity
                        style={styles.termsRow}
                        onPress={() => {
                            setAcceptTerms(!acceptTerms);
                            if (errors.terms) {
                                setErrors((prev) => {
                                    const copy = { ...prev };
                                    delete copy.terms;
                                    return copy;
                                });
                            }
                        }}
                        activeOpacity={0.7}
                    >
                        <View style={[styles.checkbox, acceptTerms && styles.checkboxChecked]}>
                            {acceptTerms && (
                                <Ionicons name="checkmark" size={14} color={COLORS.white} />
                            )}
                        </View>
                        <Text style={styles.termsText}>
                            Şartları ve Koşulları kabul ediyorum.
                        </Text>
                    </TouchableOpacity>
                    {errors.terms ? (
                        <Text style={[styles.errorText, { marginTop: -4, marginBottom: 8 }]}>
                            {errors.terms}
                        </Text>
                    ) : null}

                    {/* Kayıt Ol Butonu */}
                    <TouchableOpacity
                        style={[
                            styles.registerButton,
                            !isRegisterEnabled && styles.registerButtonDisabled,
                        ]}
                        onPress={handleRegister}
                        disabled={!isRegisterEnabled}
                        activeOpacity={0.8}
                    >
                        {loading ? (
                            <ActivityIndicator color={COLORS.white} />
                        ) : (
                            <Text style={styles.registerButtonText}>Kayıt Ol</Text>
                        )}
                    </TouchableOpacity>

                    {/* Ayırıcı */}
                    <View style={styles.dividerContainer}>
                        <View style={styles.dividerLine} />
                        <Text style={styles.dividerText}>ya da</Text>
                        <View style={styles.dividerLine} />
                    </View>

                    {/* Sosyal butonlar */}
                    <View style={styles.socialRow}>
                        <TouchableOpacity
                            style={[styles.socialButton, googleLoading && { opacity: 0.6 }]}
                            onPress={handleGoogleRegister}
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
                            onPress={handleAppleRegister}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="logo-apple" size={30} color="#000" />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* ── Alt bar: Giriş yapın ── */}
                <TouchableOpacity
                    style={styles.bottomBar}
                    onPress={() => router.push('/(auth)/login')}
                    activeOpacity={0.8}
                >
                    <Text style={styles.bottomBarText}>
                        Hesabınız var mı?{' '}
                        <Text style={styles.bottomBarLink}>Giriş yapın.</Text>
                    </Text>
                </TouchableOpacity>
            </ScrollView>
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
        marginBottom: 20,
    },
    logo: {
        width: 100,
        height: 100,
        borderRadius: 50,
    },
    logoText: {
        fontSize: 26,
        fontWeight: '900',
        color: COLORS.textDark,
        marginTop: 6,
        letterSpacing: 3,
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },

    // ── Kart ──
    card: {
        width: '100%',
        backgroundColor: COLORS.cardBg,
        borderRadius: 20,
        paddingHorizontal: 24,
        paddingVertical: 24,
        marginBottom: 16,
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
        marginBottom: 14,
    },

    // ── Input grup ──
    inputGroup: {
        marginBottom: 10,
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: COLORS.textDark,
        marginBottom: 6,
    },
    inputWrapper: {
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    input: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        fontSize: 15,
        color: COLORS.textDark,
    },
    passwordContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    passwordInput: {
        flex: 1,
        paddingHorizontal: 16,
        paddingVertical: 12,
        fontSize: 15,
        color: COLORS.textDark,
    },
    eyeButton: {
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    inputError: {
        borderColor: COLORS.error,
    },
    errorText: {
        fontSize: 12,
        color: COLORS.error,
        marginTop: 4,
        fontWeight: '500',
    },

    // ── Şifre seçim kutusu ──
    optionsContainer: {
        marginTop: 10,
        backgroundColor: COLORS.inputBg,
        borderRadius: 14,
        padding: 12,
        gap: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 3,
    },
    suggestButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.suggestBtnBg,
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 16,
        gap: 8,
    },
    suggestButtonText: {
        color: COLORS.white,
        fontSize: 15,
        fontWeight: '700',
    },
    manualButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.manualBtnBg,
        borderRadius: 10,
        paddingVertical: 12,
        paddingHorizontal: 16,
        gap: 8,
    },
    manualButtonText: {
        color: COLORS.white,
        fontSize: 15,
        fontWeight: '700',
    },

    // ── Şifre kuralları ──
    rulesContainer: {
        marginTop: 8,
        backgroundColor: 'rgba(232, 220, 202, 0.6)',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        overflow: 'hidden',
    },
    ruleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 3,
    },
    ruleIcon: {
        marginRight: 8,
    },
    ruleText: {
        fontSize: 13,
        fontWeight: '500',
    },

    // ── Şifre eşleşme ──
    matchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 6,
        gap: 6,
    },
    matchText: {
        fontSize: 12,
        fontWeight: '600',
    },

    // ── Doğum Tarihi ──
    birthDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    birthDateInput: {
        flex: 1,
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    birthDateInputYear: {
        flex: 2,
        backgroundColor: COLORS.inputBg,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    birthDateSep: {
        fontSize: 20,
        fontWeight: '700',
        color: COLORS.textDark,
    },

    // ── Checkbox ──
    termsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 14,
        marginTop: 4,
    },
    checkbox: {
        width: 22,
        height: 22,
        borderRadius: 4,
        borderWidth: 2,
        borderColor: COLORS.textDark,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
        backgroundColor: 'transparent',
    },
    checkboxChecked: {
        backgroundColor: COLORS.textDark,
        borderColor: COLORS.textDark,
    },
    termsText: {
        fontSize: 13,
        color: COLORS.textDark,
        fontWeight: '500',
        flex: 1,
    },

    // ── Kayıt Ol butonu ──
    registerButton: {
        backgroundColor: COLORS.accent,
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        marginBottom: 18,
    },
    registerButtonDisabled: {
        backgroundColor: COLORS.disabledBtn,
        opacity: 0.7,
    },
    registerButtonText: {
        color: COLORS.white,
        fontSize: 18,
        fontWeight: '800',
    },

    // ── Ayırıcı ──
    dividerContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 18,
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
        marginTop: 4,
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
});
