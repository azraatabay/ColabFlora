import React, { useState, useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, ScrollView, Image, Dimensions, FlatList, Alert, ActivityIndicator, ActionSheetIOS, Platform } from 'react-native';
import { Settings, Camera, Flame, Users, MessageCircle, UserPlus, Ban, X, Clock } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useEconomyStore } from '@/store/useEconomyStore';
import { useSocialStore, Friend } from '@/store/useSocialStore';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import * as ImagePicker from 'expo-image-picker';
import { auth, db, storage } from '@/firebaseConfig';
import { doc, getDoc, updateDoc, collection, onSnapshot } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

const badgeAssetMap: Record<string, any> = {
    tulip: require('../../assets/images/lale_rozet.png'),
    rose: require('../../assets/images/gul_rozet.png'),
    daffodil: require('../../assets/images/nergis_rozet.png'),
    hyacinth: require('../../assets/images/sumbul_rozet.png'),
    cactus: require('../../assets/images/kaktus_rozet.png'),
    daisy: require('../../assets/images/papatya_rozet.png'),
    mushroom: require('../../assets/images/mantar_rozet.png')
};

const FLOWER_NAMES: Record<string, string> = {
    tulip: 'Lale',
    rose: 'Gül',
    daffodil: 'Nergis',
    hyacinth: 'Sümbül',
    cactus: 'Kaktüs',
    daisy: 'Papatya',
    mushroom: 'Mantar'
};

// Tüm olası rozetlerin dizisi (sadece isimlerini listelemek isterseniz)
const ALL_POSSIBLE_BADGES = Object.keys(badgeAssetMap);

const WEEKLY_STATS = [
    { day: 'Pazartesi', hours: '6s 15dk' },
    { day: 'Salı', hours: '5s 23dk' },
    { day: 'Çarşamba', hours: '4s 50dk' },
    { day: 'Perşembe', hours: '7s 10dk' },
    { day: 'Cuma', hours: '5s 05dk' },
    { day: 'Cumartesi', hours: '2s 30dk' },
    { day: 'Pazar', hours: '1s 45dk' },
];

export default function ProfileScreen() {
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const router = useRouter();
    const insets = useSafeAreaInsets();

    const { plantedFlowers, badges } = useEconomyStore();
    const { friends, blockUser, removeFriend } = useSocialStore();

    const [activeTab, setActiveTab] = useState<'profile' | 'friends'>('profile');
    const [selectedUser, setSelectedUser] = useState<Friend | null>(null);

    // Profil verileri
    const [userData, setUserData] = useState<{ username: string; profileImageUrl: string | null }>({ username: 'Yükleniyor...', profileImageUrl: null });
    const [uploading, setUploading] = useState(false);

    // Kullanıcı verisini çek
    useEffect(() => {
        const fetchUserData = async () => {
            if (auth.currentUser) {
                const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
                if (userDoc.exists()) {
                    setUserData({
                        username: userDoc.data().username || 'Kullanıcı',
                        profileImageUrl: userDoc.data().profileImageUrl || null,
                    });
                }
            }
        };
        fetchUserData();
    }, [auth.currentUser]);

    // Kazanılan rozetlerin isimlerini normalize et (flowerType bazlı)
    const earnedBadgeTypes = badges.map(b => b.flowerType?.toLowerCase() || b.id.replace('_rozet', '').toLowerCase());

    // Fotoğraf Seçme Mantığı
    const handlePickImage = async () => {
        const options = ['İptal', 'Galeriden Seç', 'Fotoğraf Çek'];
        if (userData.profileImageUrl) options.push('Fotoğrafı Görüntüle');

        const showOptions = () => {
            if (Platform.OS === 'ios') {
                ActionSheetIOS.showActionSheetWithOptions(
                    {
                        options,
                        cancelButtonIndex: 0,
                    },
                    (buttonIndex) => {
                        if (buttonIndex === 1) openGallery();
                        else if (buttonIndex === 2) openCamera();
                        else if (buttonIndex === 3 && userData.profileImageUrl) viewPhoto();
                    }
                );
            } else {
                Alert.alert('Fotoğraf Değiştir', 'Nereden fotoğraf eklemek istersiniz?', [
                    { text: 'Galeriden Seç', onPress: openGallery },
                    { text: 'Fotoğraf Çek', onPress: openCamera },
                    ...(userData.profileImageUrl ? [{ text: 'Fotoğrafı Görüntüle', onPress: viewPhoto }] : []),
                    { text: 'İptal', style: 'cancel' }
                ]);
            }
        };

        const uploadToFirebase = async (uri: string) => {
            if (!auth.currentUser) return;
            setUploading(true);
            try {
                const response = await fetch(uri);
                const blob = await response.blob();
                const fileRef = ref(storage, `profiles/${auth.currentUser.uid}.jpg`);
                await uploadBytes(fileRef, blob);
                const photoUrl = await getDownloadURL(fileRef);

                await updateDoc(doc(db, 'users', auth.currentUser.uid), {
                    profileImageUrl: photoUrl
                });

                setUserData(prev => ({ ...prev, profileImageUrl: photoUrl }));
            } catch (error) {
                Alert.alert('Hata', 'Fotoğraf yüklenirken bir hata oluştu.');
            } finally {
                setUploading(false);
            }
        };

        const openGallery = async () => {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.5,
            });
            if (!result.canceled) await uploadToFirebase(result.assets[0].uri);
        };

        const openCamera = async () => {
            const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
            if (permissionResult.granted === false) {
                Alert.alert('Kamera İzni Gerekli', 'Fotoğraf çekmek için kameraya izin vermelisiniz.');
                return;
            }
            const result = await ImagePicker.launchCameraAsync({
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.5,
            });
            if (!result.canceled) await uploadToFirebase(result.assets[0].uri);
        };

        const viewPhoto = () => {
            // Şimdilik sadece URL'yi konsola yazdır veya küçük bi Alert göster
            // Normalde Image Modal kullanılabilir
            Alert.alert("Profil Fotoğrafı", "Mevcut fotoğrafınız ekranda görülüyor.");
        };

        showOptions();
    };

    // Get unique types of fully grown flowers (level >= 5)
    const fullyGrownTypes = Array.from(new Set(
        plantedFlowers.filter(f => (f.currentLevel ?? f.growthStage) >= 5).map(f => f.type)
    ));

    const handleBlockUser = (user: Friend) => {
        Alert.alert(
            "Kullanıcıyı Engelle",
            `${user.name} adlı kullanıcıyı engellemek istediğinize emin misiniz? Artık iletişim kuramayacaksınız.`,
            [
                { text: "İptal", style: "cancel" },
                {
                    text: "Engelle", style: "destructive", onPress: () => {
                        blockUser(user);
                        setSelectedUser(null);
                        Alert.alert("Engellendi", `${user.name} engellendi listesine eklendi.`);
                    }
                }
            ]
        );
    };

    const handleRemoveFriend = (user: Friend) => {
        Alert.alert(
            "Arkadaşlıktan Çıkar",
            `${user.name} adlı kişiyi arkadaş listenizden çıkarmak istiyor musunuz?`,
            [
                { text: "İptal", style: "cancel" },
                {
                    text: "Çıkar", style: "destructive", onPress: () => {
                        removeFriend(user.id);
                        setSelectedUser(null);
                    }
                }
            ]
        );
    };

    const handleColabRequest = (user: Friend) => {
        Alert.alert(
            "Başarılı",
            `${user.name} adlı kullanıcıya birlikte çalışma isteğiniz gönderildi.`
        );
        setSelectedUser(null);

        // Simulasyon: Karşı tarafa gitmiş gibi 3 saniye sonra bildirim göster
        setTimeout(() => {
            Alert.alert(
                "Yeni Çalışma İsteği",
                `${userData.username || 'Bir arkadaşınız'} sizinle birlikte çalışmak istiyor!`,
                [
                    { text: "Reddet", style: "cancel" },
                    { text: "Kabul Et ve Başla", onPress: () => router.push('/pomodoro') }
                ]
            );
        }, 4000);
    };

    const renderFriendItem = ({ item }: { item: Friend }) => (
        <TouchableOpacity
            // ...
            style={[styles.friendCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => setSelectedUser(item)}
        >
            <View style={[styles.friendAvatarPlaceholder, { backgroundColor: theme.background }]}>
                <Users size={20} color={theme.icon} />
            </View>
            <AppText style={[styles.friendName, { color: theme.text }]}>{item.name}</AppText>
            <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity 
                    style={[styles.iconButton, { backgroundColor: theme.primary + '33' }]}
                    onPress={() => router.push(`/chat?uid=${item.id}` as any)}
                >
                    <MessageCircle size={18} color={theme.primary} />
                </TouchableOpacity>
            </View>
        </TouchableOpacity>
    );

    const renderFriendsList = () => (
        <View style={[styles.section, { flex: 1, marginBottom: 0 }]}>
            <FlatList
                data={friends}
                keyExtractor={(item) => item.id}
                renderItem={renderFriendItem}
                contentContainerStyle={{ paddingBottom: 20 }}
                ListEmptyComponent={() => (
                    <AppText style={[styles.emptyText, { color: theme.icon, textAlign: 'center', marginTop: 20 }]}>Henüz ekli bir arkadaşınız yok.</AppText>
                )}
            />
        </View>
    );

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
                <AppText style={[styles.headerTitle, { color: theme.text }]}>Profil</AppText>
                <TouchableOpacity onPress={() => router.push('/settings')} style={styles.settingsButton}>
                    <Settings size={28} color={theme.text} />
                </TouchableOpacity>
            </View>

            {/* Tabs */}
            <View style={styles.tabsContainer}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'profile' && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
                    onPress={() => setActiveTab('profile')}
                >
                    <AppText style={[styles.tabText, { color: activeTab === 'profile' ? theme.text : theme.icon }]}>Ben</AppText>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'friends' && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
                    onPress={() => setActiveTab('friends')}
                >
                    <AppText style={[styles.tabText, { color: activeTab === 'friends' ? theme.text : theme.icon }]}>Arkadaşlarım ({friends.length})</AppText>
                </TouchableOpacity>
            </View>

            {activeTab === 'profile' ? (
                <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
                    {/* Profile Info */}
                        <View style={styles.profileSection}>
                            <TouchableOpacity onPress={handlePickImage} disabled={uploading} activeOpacity={0.8}>
                                <View style={[styles.avatarPlaceholder, { borderColor: theme.border, backgroundColor: theme.card }]}>
                                    {uploading ? (
                                        <ActivityIndicator color={theme.primary} size="large" />
                                    ) : userData.profileImageUrl ? (
                                        <Image source={{ uri: userData.profileImageUrl }} style={styles.profileImage} />
                                    ) : (
                                        <>
                                            <Settings color={theme.icon} size={40} style={{ opacity: 0 }} />
                                            <Camera color={theme.icon} size={32} style={{ position: 'absolute' }} />
                                        </>
                                    )}
                                </View>
                            </TouchableOpacity>
                            <AppText style={[styles.userName, { color: theme.text }]}>@{userData.username}</AppText>
                        </View>

                        {/* Badges */}
                        <View style={styles.section}>
                            <AppText style={[styles.sectionTitle, { color: theme.text }]}>Çiçek Rozetleri</AppText>
                            <ScrollView 
                                horizontal 
                                showsHorizontalScrollIndicator={false} 
                                contentContainerStyle={{ paddingHorizontal: 16, gap: 15, justifyContent: 'flex-start', flexGrow: 1 }}
                            >
                                {ALL_POSSIBLE_BADGES.map((type, index) => {
                                    const isBadgeUnlocked = earnedBadgeTypes.includes(type.toLowerCase());
                                    const flowerName = FLOWER_NAMES[type] || type;
                                    const imageSource = badgeAssetMap[type];

                                    return (
                                        <TouchableOpacity 
                                            key={`${type}-${index}`} 
                                            style={[styles.earnedBadgeContainer, { borderColor: isBadgeUnlocked ? '#ddd' : '#eee' }]}
                                            onPress={() => {
                                                if (isBadgeUnlocked) {
                                                    Alert.alert("Tebrikler!", `${flowerName} uzmanı rozetini kazandın.`);
                                                } else {
                                                    Alert.alert("Kilitli Rozet", `Bu rozeti açmak için ${flowerName} çiçeğini 5. seviyeye ulaştır.`);
                                                }
                                            }}
                                        >
                                            {imageSource ? (
                                                <Image 
                                                    source={imageSource} 
                                                    style={[
                                                        styles.earnedBadgeImage,
                                                        !isBadgeUnlocked && { tintColor: 'gray', opacity: 0.6 }
                                                    ]} 
                                                    resizeMode="cover" 
                                                />
                                            ) : (
                                                <View style={styles.fallbackBadge}>
                                                    {/* Varsayılan, silik bir rozet/saksı görünümü */}
                                                </View>
                                            )}
                                            {!isBadgeUnlocked && (
                                                <View style={{ position: 'absolute', top: 5, right: 5, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 10, padding: 2 }}>
                                                    <Ionicons name="lock-closed" size={12} color="#FFF" />
                                                </View>
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        </View>

                        {/* Weekly Analysis */}
                        <View style={styles.section}>
                            <AppText style={[styles.sectionTitle, { color: theme.text }]}>Haftalık Çalışma Saatleri</AppText>
                            <View style={[styles.statsContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
                                {WEEKLY_STATS.map((stat, index) => (
                                    <View key={index} style={[styles.statRow, { borderBottomColor: index === WEEKLY_STATS.length - 1 ? 'transparent' : theme.border }]}>
                                        <AppText style={[styles.statDay, { color: theme.text }]}>{stat.day}</AppText>
                                        <View style={styles.statHoursContainer}>
                                            <Flame size={16} color={theme.primary} style={{ marginRight: 6 }} />
                                            <AppText style={[styles.statHours, { color: theme.text }]}>{stat.hours}</AppText>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        </View>
                </ScrollView>
            ) : (
                renderFriendsList()
            )}

            {/* Diğer Kullanıcı Profili Modalı */}
            {
                selectedUser && (
                    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background, zIndex: 100 }]}>
                        <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
                            <TouchableOpacity onPress={() => setSelectedUser(null)} style={styles.settingsButton}>
                                <X size={28} color={theme.text} />
                            </TouchableOpacity>
                            <AppText style={[styles.headerTitle, { color: theme.text, fontSize: 20 }]}>{selectedUser?.name}</AppText>
                            <View style={{ width: 28 }} />
                        </View>

                        <ScrollView contentContainerStyle={{ paddingBottom: 40, alignItems: 'center' }}>
                            <View style={[styles.avatarPlaceholder, { borderColor: theme.border, backgroundColor: theme.card, marginTop: 40 }]}>
                                <Users color={theme.icon} size={40} />
                            </View>
                            <AppText style={[styles.userName, { color: theme.text, marginBottom: 20 }]}>{selectedUser?.name}</AppText>

                            <View style={{ flexDirection: 'row', gap: 15, marginBottom: 20 }}>
                                <TouchableOpacity 
                                    style={[styles.actionBtn, { backgroundColor: theme.primary }]}
                                    onPress={() => {
                                        router.push(`/chat?uid=${selectedUser?.id}` as any);
                                        setSelectedUser(null);
                                    }}
                                >
                                    <MessageCircle size={20} color="#000" />
                                    <AppText style={{ fontWeight: 'bold', color: '#000' }}>Mesaj</AppText>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.actionBtn, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1 }]} onPress={() => selectedUser && handleRemoveFriend(selectedUser)}>
                                    <UserPlus size={20} color={theme.text} />
                                    <AppText style={{ fontWeight: 'bold', color: theme.text }}>Arkadaşlıktan Çıkar</AppText>
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity 
                                style={[styles.actionBtn, { backgroundColor: theme.primary + '11', borderColor: theme.primary, borderWidth: 1, marginBottom: 40, width: '80%', alignSelf: 'center', justifyContent: 'center' }]} 
                                onPress={() => selectedUser && handleColabRequest(selectedUser)}
                            >
                                <Clock size={20} color={theme.primary} />
                                <AppText style={{ fontWeight: 'bold', color: theme.primary }}>Birlikte Çalışma İsteği Gönder</AppText>
                            </TouchableOpacity>

                            <View style={[styles.section, { width: '100%' }]}>
                                <AppText style={[styles.sectionTitle, { color: theme.text }]}>Çiçek Rozetleri</AppText>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgesScroll}>
                                     {/* Mock badges for other user */}
                                     <View style={[styles.earnedBadgeContainer, { borderColor: '#ddd' }]}>
                                         <Image source={badgeAssetMap['tulip']} style={styles.earnedBadgeImage} resizeMode="cover" />
                                     </View>
                                     <View style={[styles.earnedBadgeContainer, { borderColor: '#ddd' }]}>
                                         <Image source={badgeAssetMap['rose']} style={styles.earnedBadgeImage} resizeMode="cover" />
                                     </View>
                                </ScrollView>
                            </View>

                            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: '#EF4444', borderWidth: 1, marginTop: 40, width: '80%', alignSelf: 'center' }]} onPress={() => selectedUser && handleBlockUser(selectedUser)}>
                                <Ban size={20} color="#EF4444" />
                                <AppText style={{ fontWeight: 'bold', color: '#EF4444' }}>Kullanıcıyı Engelle</AppText>
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                )
            }
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 10 },
    headerTitle: { fontSize: 28, fontWeight: 'bold' },
    settingsButton: { padding: 8 },
    profileSection: { alignItems: 'center', marginVertical: 30 },
    avatarPlaceholder: { width: 120, height: 120, borderRadius: 60, borderWidth: 3, borderStyle: 'solid', overflow: 'hidden', justifyContent: 'center', alignItems: 'center', elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8 },
    profileImage: { width: '100%', height: '100%' },
    userName: { fontSize: 24, fontWeight: 'bold', marginTop: 15 },
    section: { paddingHorizontal: 20, marginBottom: 25 },
    sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15 },
    badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 15, justifyContent: 'flex-start' },
    earnedBadgeContainer: { width: 70, height: 70, borderRadius: 35, borderWidth: 2, overflow: 'hidden', justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
    earnedBadgeImage: { width: '100%', height: '100%' },
    fallbackBadge: { width: '100%', height: '100%', backgroundColor: '#eee', borderRadius: 35 },
    emptyText: { fontSize: 14, fontStyle: 'italic', textAlign: 'center' },
    badgesScroll: { gap: 12, paddingRight: 20 },
    statsContainer: { borderRadius: 16, borderWidth: 1, padding: 16, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
    statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
    statDay: { fontSize: 16, fontWeight: '500' },
    statHoursContainer: { flexDirection: 'row', alignItems: 'center' },
    statHours: { fontSize: 16, fontWeight: 'bold' },
    tabsContainer: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#ccc' },
    tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabText: { fontSize: 16, fontWeight: 'bold' },
    friendCard: { flexDirection: 'row', alignItems: 'center', padding: 16, marginBottom: 12, borderRadius: 16, borderWidth: 1, elevation: 1 },
    friendAvatarPlaceholder: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    friendName: { fontSize: 16, fontWeight: '600', flex: 1 },
    iconButton: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
    actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, gap: 8 }
});
