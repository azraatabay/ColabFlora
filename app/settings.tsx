import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, Switch, TouchableOpacity, ScrollView, Alert, Share, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db } from '@/firebaseConfig';
import { sendPasswordResetEmail, deleteUser } from 'firebase/auth';
import { doc, getDoc, deleteDoc, collection, getDocs, writeBatch } from 'firebase/firestore';
import { useOnboardingStore } from '@/store/useOnboardingStore';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useThemeContext, ThemeType } from '@/context/ThemeContext';
import { useSocialStore } from '@/store/useSocialStore';
import { AppText } from '@/components/AppText';
import { ChevronLeft, ChevronDown, ChevronUp, Info, Share2, LogOut, ShieldAlert, Ban, Type, Palette } from 'lucide-react-native';
import { logoutUser } from '@/services/authService';

// Theme options for the accordion
const THEME_OPTIONS: { key: ThemeType; label: string; bgColor: string; accentColor: string }[] = [
    { key: 'light', label: 'Açık', bgColor: '#FFFFFF', accentColor: '#A0CFD3' },
    { key: 'dark', label: 'Koyu', bgColor: '#000000', accentColor: '#7E57C2' },
    { key: 'pastelGreen', label: 'Pastel Yeşil', bgColor: '#F1F8E9', accentColor: '#81C784' },
    { key: 'pastelBlue', label: 'Pastel Mavi', bgColor: '#E3F2FD', accentColor: '#64B5F6' },
    { key: 'pastelPurple', label: 'Pastel Mor', bgColor: '#F3E5F5', accentColor: '#B39DDB' },
];

export default function SettingsScreen() {
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const router = useRouter();

    const { theme: selectedTheme, setTheme: setSelectedTheme, fontSizeMultiplier, setFontSizeMultiplier } = useThemeContext();
    const { privacyGoalsVisible, togglePrivacy, blockedUsers, unblockUser } = useSocialStore();
    const resetForNewUser = useOnboardingStore((s) => s.resetForNewUser);

    // Accordion state for Görünüm section
    const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);

    const [userData, setUserData] = useState<{ email: string; phone: string }>({ email: 'Yükleniyor...', phone: 'Yükleniyor...' });
    const MOCK_USER_ID = auth.currentUser?.uid || 'Giriş yapılmadı';

    // Kullanıcı verisini çek
    useEffect(() => {
        const fetchUserData = async () => {
            if (auth.currentUser) {
                const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
                if (userDoc.exists()) {
                    setUserData({
                        email: userDoc.data().email || auth.currentUser.email || 'Belirtilmedi',
                        phone: userDoc.data().phone || 'Belirtilmedi',
                    });
                } else if (auth.currentUser.email) {
                    setUserData({ email: auth.currentUser.email, phone: 'Belirtilmedi' });
                }
            }
        };
        fetchUserData();
    }, []);

    const handleLogout = async () => {
        Alert.alert(
            "Çıkış Yap",
            "Hesabınızdan çıkış yapmak istediğinize emin misiniz?",
            [
                { text: "İptal", style: "cancel" },
                {
                    text: "Çıkış Yap",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            await logoutUser();
                            // Yönlendirme AuthContext tarafından otomatik yapılacak
                        } catch (error) {
                            Alert.alert('Hata', 'Çıkış yapılırken bir hata oluştu.');
                        }
                    }
                }
            ]
        );
    };

    const handlePasswordReset = async () => {
        if (!auth.currentUser?.email) {
            Alert.alert("Hata", "E-posta adresiniz bulunamadı.");
            return;
        }

        try {
            await sendPasswordResetEmail(auth, auth.currentUser.email);
            Alert.alert("Başarılı", "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.");
        } catch (error) {
            Alert.alert("Hata", "Şifre sıfırlama e-postası gönderilemedi.");
        }
    };

    const handleRecommendUs = async () => {
        try {
            await Share.share({
                message: 'Ben ColabFlora ile odakta kalıyor ve bahçemi büyütüyorum! Sen de bana katıl: https://colabflora.app/invite',
            });
        } catch (error) {
            console.log(error);
        }
    };

    const handleShareStory = async () => {
        try {
            await Share.share({
                message: 'Bugün ColabFlora\'da 5 saat çalıştım ve harika çiçekler yetiştirdim! 🌸📚',
            });
        } catch (error) {
            console.log(error);
        }
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            "Hesabımı Sil",
            "Hesabınızı silmek istediğinize emin misiniz? Bu işlem geri alınamaz ve tüm verileriniz (bahçeniz, hedefleriniz) kaybolur.",
            [
                { text: "Vazgeç", style: "cancel" },
                {
                    text: "Evet, Sil",
                    style: "destructive",
                    onPress: async () => {
                        const user = auth.currentUser;
                        if (!user) return;
                        try {
                            const uid = user.uid;
                            const batch = writeBatch(db);

                            // Firestore: kullanıcı dökümanını sil
                            batch.delete(doc(db, 'users', uid));

                            // Firestore: kişisel bahçeyi sil
                            const flowersSnap = await getDocs(collection(db, 'users', uid, 'plantedFlowers'));
                            flowersSnap.forEach(d => batch.delete(d.ref));

                            // Firestore: tohumları sil
                            const seedsSnap = await getDocs(collection(db, 'users', uid, 'ownedSeeds'));
                            seedsSnap.forEach(d => batch.delete(d.ref));

                            await batch.commit();

                            // AsyncStorage ve Zustand store'u sıfırla (yeni kullanıcı için temiz başlangıç)
                            await resetForNewUser();

                            // Firebase Auth: kullanıcıyı sil
                            await deleteUser(user);

                            router.replace('/');
                        } catch (error: any) {
                            if (error.code === 'auth/requires-recent-login') {
                                Alert.alert(
                                    "Yeniden Giriş Gerekli",
                                    "Hesabınızı silmek için önce çıkış yapıp tekrar giriş yapmanız gerekiyor."
                                );
                            } else {
                                Alert.alert("Hata", "Hesap silinirken bir sorun oluştu. Lütfen tekrar deneyin.");
                            }
                        }
                    }
                }
            ]
        );
    };

    return (
        <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: theme.border }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ChevronLeft size={28} color={theme.text} />
                </TouchableOpacity>
                <AppText style={[styles.headerTitle, { color: theme.text }]}>Ayarlar</AppText>
                <View style={{ width: 28 }} />
            </View>

            <View style={styles.content}>
                {/* ======= GÖRÜNÜM (Appearance) Accordion ======= */}
                <View style={styles.section}>
                    <TouchableOpacity
                        style={[styles.accordionHeader, { backgroundColor: theme.card, borderColor: theme.border }]}
                        onPress={() => setIsAppearanceOpen(!isAppearanceOpen)}
                        activeOpacity={0.7}
                    >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <Palette size={20} color={theme.tint} />
                            <AppText style={[styles.sectionTitle, { color: theme.tint, marginBottom: 0, marginLeft: 0 }]}>GÖRÜNÜM</AppText>
                        </View>
                        {isAppearanceOpen
                            ? <ChevronUp size={22} color={theme.icon} />
                            : <ChevronDown size={22} color={theme.icon} />
                        }
                    </TouchableOpacity>

                    {isAppearanceOpen && (
                        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTopWidth: 0, paddingVertical: 16, paddingHorizontal: 12 }]}>
                            <View style={styles.swatchRow}>
                                {THEME_OPTIONS.map((option) => {
                                    const isActive = selectedTheme === option.key;
                                    return (
                                        <TouchableOpacity
                                            key={option.key}
                                            style={styles.swatchContainer}
                                            onPress={() => setSelectedTheme(option.key)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={[
                                                styles.swatchOuter,
                                                isActive && { borderColor: theme.tint, borderWidth: 2.5 },
                                            ]}>
                                                <View style={styles.swatchInner}>
                                                    <View style={[styles.swatchHalf, { backgroundColor: option.bgColor, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 }]} />
                                                    <View style={[styles.swatchHalf, { backgroundColor: option.accentColor, borderTopRightRadius: 20, borderBottomRightRadius: 20 }]} />
                                                </View>
                                            </View>
                                            {isActive && (
                                                <View style={[styles.swatchCheckDot, { backgroundColor: theme.tint }]} />
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    )}
                </View>

                {/* Gizlilik */}
                <View style={styles.section}>
                    <AppText style={[styles.sectionTitle, { color: theme.tint }]}>Gizlilik</AppText>
                    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                        <View style={styles.settingRow}>
                            <AppText style={[styles.settingLabel, { color: theme.text, flex: 1 }]}>Hedeflerimi görebilsinler</AppText>
                            <Switch
                                value={privacyGoalsVisible}
                                onValueChange={togglePrivacy}
                                trackColor={{ false: '#EF4444', true: '#2ECC71' }}
                                thumbColor={theme.background}
                            />
                        </View>
                    </View>
                </View>

                {/* Engellenenler */}
                <View style={styles.section}>
                    <AppText style={[styles.sectionTitle, { color: theme.tint }]}>Engellenenler</AppText>
                    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, padding: 0 }]}>
                        {blockedUsers.length === 0 ? (
                            <AppText style={{ padding: 16, color: theme.icon, fontStyle: 'italic' }}>Engellenmiş kimse yok.</AppText>
                        ) : (
                            blockedUsers.map((user, index) => (
                                <View key={user.id} style={[styles.actionRow, index !== blockedUsers.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                                        <Ban size={22} color={theme.icon} />
                                        <AppText style={[styles.actionText, { color: theme.text }]}>{user.name}</AppText>
                                    </View>
                                    <TouchableOpacity onPress={() => unblockUser(user.id)} style={{ padding: 8, backgroundColor: 'rgba(239, 68, 68, 0.1)', borderRadius: 8 }}>
                                        <AppText style={{ color: '#EF4444', fontWeight: 'bold' }}>Kaldır</AppText>
                                    </TouchableOpacity>
                                </View>
                            ))
                        )}
                    </View>
                </View>

                {/* Account details */}
                <View style={styles.section}>
                    <AppText style={[styles.sectionTitle, { color: theme.tint }]}>Hesabım</AppText>
                    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                        <View style={styles.inputGroup}>
                            <AppText style={[styles.inputLabel, { color: theme.icon }]}>E-posta</AppText>
                            <TextInput
                                style={[styles.inputField, { color: theme.text, borderBottomColor: theme.border }]}
                                value={userData.email}
                                editable={false}
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <AppText style={[styles.inputLabel, { color: theme.icon }]}>Telefon Numarası</AppText>
                            <TextInput
                                style={[styles.inputField, { color: theme.text, borderBottomColor: theme.border }]}
                                value={userData.phone}
                                editable={false}
                            />
                        </View>
                        <TouchableOpacity style={styles.actionRow} onPress={handlePasswordReset}>
                            <AppText style={[styles.actionText, { color: theme.text }]}>Şifre Değiştir</AppText>
                            <ChevronLeft size={20} color={theme.icon} style={{ transform: [{ rotate: '180deg' }] }} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* User ID */}
                <View style={styles.section}>
                    <AppText style={[styles.sectionTitle, { color: theme.tint }]}>Kullanıcı ID</AppText>
                    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, paddingVertical: 12 }]}>
                        <AppText style={[styles.idText, { color: theme.text }]}>{MOCK_USER_ID}</AppText>
                        <TouchableOpacity>
                            <AppText style={[styles.copyText, { color: theme.primary }]}>Kopyala</AppText>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Sharing & Community */}
                <View style={styles.section}>
                    <AppText style={[styles.sectionTitle, { color: theme.tint }]}>Topluluk</AppText>
                    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border, padding: 0 }]}>
                        <TouchableOpacity style={[styles.actionRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]} onPress={handleRecommendUs}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                                <Info size={22} color={theme.icon} />
                                <AppText style={[styles.actionText, { color: theme.text }]}>Bizi Öner</AppText>
                            </View>
                            <ChevronLeft size={20} color={theme.icon} style={{ transform: [{ rotate: '180deg' }] }} />
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.actionRow} onPress={handleShareStory}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                                <Share2 size={22} color={theme.icon} />
                                <AppText style={[styles.actionText, { color: theme.text }]}>Sosyal Medyada Paylaş</AppText>
                            </View>
                            <ChevronLeft size={20} color={theme.icon} style={{ transform: [{ rotate: '180deg' }] }} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Danger Zone */}
                <View style={[styles.section, { marginBottom: 60, marginTop: 20 }]}>
                    <TouchableOpacity
                        style={[styles.deleteButton, { backgroundColor: theme.card, borderColor: theme.border, marginBottom: 12 }]}
                        onPress={handleLogout}
                    >
                        <LogOut size={22} color={theme.text} />
                        <AppText style={[styles.deleteButtonText, { color: theme.text }]}>Çıkış Yap</AppText>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.deleteButton, { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: '#EF4444' }]}
                        onPress={handleDeleteAccount}
                    >
                        <ShieldAlert size={22} color="#EF4444" />
                        <AppText style={styles.deleteButtonText}>Hesabımı Sil</AppText>
                    </TouchableOpacity>
                </View>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingTop: 60,
        paddingBottom: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    backButton: {
        padding: 8,
        marginLeft: -8,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    content: {
        padding: 20,
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 10,
        marginLeft: 4,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    card: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 16,
        overflow: 'hidden',
    },
    // Accordion header style
    accordionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1,
    },
    settingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    settingLabel: {
        fontSize: 16,
        fontWeight: '500',
    },
    inputGroup: {
        marginBottom: 16,
    },
    inputLabel: {
        fontSize: 13,
        marginBottom: 4,
    },
    inputField: {
        fontSize: 16,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    actionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 16,
    },
    actionText: {
        fontSize: 16,
        fontWeight: '500',
    },
    idText: {
        fontSize: 16,
        fontWeight: '600',
        letterSpacing: 1,
        marginBottom: 8,
    },
    copyText: {
        fontSize: 14,
        fontWeight: 'bold',
    },
    swatchRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
    },
    swatchContainer: {
        alignItems: 'center',
        gap: 6,
    },
    swatchOuter: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        borderColor: 'transparent',
        padding: 3,
        overflow: 'hidden',
    },
    swatchInner: {
        flex: 1,
        flexDirection: 'row',
        borderRadius: 20,
        overflow: 'hidden',
    },
    swatchHalf: {
        flex: 1,
    },
    swatchCheckDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginTop: 4,
    },
    deleteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderRadius: 16,
        borderWidth: 1,
        gap: 10,
    },
    deleteButtonText: {
        color: '#EF4444',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
