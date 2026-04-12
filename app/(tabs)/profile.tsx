import React, { useState, useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, ScrollView, Image, Dimensions, FlatList, Alert, ActivityIndicator, ActionSheetIOS, Platform, TextInput, Modal } from 'react-native';
import { Settings, Camera, Flame, Users, MessageCircle, UserPlus, Ban, X, Clock, Check, Bell } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useEconomyStore } from '@/store/useEconomyStore';
import { useSocialStore, Friend } from '@/store/useSocialStore';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import { useOnboardingTarget } from '@/hooks/useOnboardingTarget';
import * as ImagePicker from 'expo-image-picker';
import { auth, db, storage } from '@/firebaseConfig';
import { collection, query, where, getDocs, doc, getDoc, updateDoc, onSnapshot, deleteDoc, serverTimestamp, increment, limit, orderBy } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, G } from 'react-native-svg';
import { useWeeklyStudy } from '@/hooks/useWeeklyStudy';
import { socialService } from '@/services/socialService';
import { IncomingRequests } from '@/components/IncomingRequests';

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

const ALL_POSSIBLE_BADGES = Object.keys(badgeAssetMap);

export default function ProfileScreen() {
    const friendsTabRef = useOnboardingTarget('onboarding-friends-tab');
    const messagesTabRef = useOnboardingTarget('onboarding-messages-tab');
    const badgesRef = useOnboardingTarget('onboarding-badges');

    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const router = useRouter();
    const insets = useSafeAreaInsets();

    const { plantedFlowers, badges } = useEconomyStore();
    const { friends, blockUser, removeFriend, initSocialListeners, cleanupListeners } = useSocialStore();
    const { stats: weeklyStats, loading: statsLoading } = useWeeklyStudy(auth.currentUser?.uid);

    const [activeTab, setActiveTab] = useState<'profile' | 'friends' | 'messages'>('profile');
    const [selectedUser, setSelectedUser] = useState<Friend | null>(null);

    // Mesajlar State
    const [recentChats, setRecentChats] = useState<any[]>([]);
    const [unreadUniqueUsers, setUnreadUniqueUsers] = useState(0);

    // Bildirim State
    const [notifications, setNotifications] = useState<any[]>([]);
    const [isNotificationModalVisible, setIsNotificationModalVisible] = useState(false);
    const unreadNotificationsCount = notifications.filter(n => n.status === 'unread').length;

    // Profil veriler
    const [userData, setUserData] = useState<{ username: string; profileImageUrl: string | null }>({ username: 'Yükleniyor...', profileImageUrl: null });
    const [userDataLoading, setUserDataLoading] = useState(true);
    const [uploading, setUploading] = useState(false);

    // Seçili Arkadaş Stats (Bar Chart - Current Week)
    const [selectedUserStats, setSelectedUserStats] = useState<any[]>([]);
    const [statsLoadingSec, setStatsLoadingSec] = useState(false);

    useEffect(() => {
        let unsubscribe = () => { };
        if (selectedUser?.id) {
            setStatsLoadingSec(true);

            const today = new Date();
            const dayOfWeek = today.getDay();
            const distToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
            const monday = new Date(today);
            monday.setDate(today.getDate() + distToMonday);

            const getStr = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            const mondayStr = getStr(monday);

            const sunday = new Date(monday);
            sunday.setDate(monday.getDate() + 6);
            const sundayStr = getStr(sunday);

            const q = query(
                collection(db, 'studySessions', selectedUser.id, 'sessions'),
                where('__name__', '>=', mondayStr),
                where('__name__', '<=', sundayStr),
                orderBy('__name__', 'asc')
            );

            unsubscribe = onSnapshot(q, (snapshot) => {
                // Return id mapping
                setSelectedUserStats(snapshot.docs.map(s => ({ id: s.id, ...s.data() })));
                setStatsLoadingSec(false);
            }, (error) => {
                console.log("Stats snapshot yetki/okuma hatası (göz ardı edilebilir):", error.message);
                setSelectedUserStats([]);
                setStatsLoadingSec(false);
            });
        }
        return () => unsubscribe();
    }, [selectedUser?.id]);

    // Arama ve İstek State
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const { isRequesting, sendFriendRequest } = useSocialStore();
    const [requestSentTo, setRequestSentTo] = useState<string[]>([]);

    // Gelen Arkadaşlık İstekleri (Entegre Mantık)
    const [incomingRequests, setIncomingRequests] = useState<any[]>([]);
    const [requestsLoading, setRequestsLoading] = useState(true);

    // Gelen İstekleri Dinle (onSnapshot)
    useEffect(() => {
        if (!auth.currentUser) return;

        const q = query(
            collection(db, 'friendships'),
            where('receiverId', '==', auth.currentUser.uid),
            where('status', '==', 'pending')
        );

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            const requestsData = [];
            for (const docSnap of snapshot.docs) {
                const data = docSnap.data();
                // Gönderen detaylarını çek
                const userSnap = await getDoc(doc(db, 'users', data.senderId));
                requestsData.push({
                    id: docSnap.id,
                    ...data,
                    senderData: userSnap.exists() ? userSnap.data() : null
                });
            }
            setIncomingRequests(requestsData);
            setRequestsLoading(false);
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        return () => unsubscribe();
    }, [auth.currentUser]);

    // Bildirimleri Dinle (Yeni Eklenen)
    useEffect(() => {
        if (!auth.currentUser) return;
        const q = query(
            collection(db, 'users', auth.currentUser.uid, 'notifications'),
            orderBy('timestamp', 'desc')
        );
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const notifsData = snapshot.docs.map(docSnap => ({
                id: docSnap.id,
                ...docSnap.data()
            }));
            setNotifications(notifsData);
        }, (error) => {
            console.log("Bildirim dinleme hatası:", error.message);
        });
        return () => unsubscribe();
    }, [auth.currentUser]);

    // Mesaj Listesi ve Okunmamış Sayısı Dinle
    useEffect(() => {
        if (!auth.currentUser) return;

        const q = query(
            collection(db, 'chats'),
            where('participants', 'array-contains', auth.currentUser.uid)
        );

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            const chatsData: any[] = [];
            let unreadCount = 0;

            for (const docSnap of snapshot.docs) {
                const data = docSnap.data();
                const otherUid = data.participants.find((id: string) => id !== auth.currentUser?.uid);

                // Fetch other user's info
                const userSnap = await getDoc(doc(db, 'users', otherUid));
                const otherUserData = userSnap.exists() ? userSnap.data() : null;

                const myUnreadCount = data.unreadCounts?.[auth.currentUser!.uid] || 0;
                if (myUnreadCount > 0) unreadCount++;

                chatsData.push({
                    id: docSnap.id,
                    otherUserId: otherUid,
                    otherUserData: otherUserData,
                    ...data
                });
            }

            // Sort by lastMessageTime descending
            chatsData.sort((a, b) => {
                const aTime = a.lastMessageTime?.toMillis?.() || 0;
                const bTime = b.lastMessageTime?.toMillis?.() || 0;
                return bTime - aTime;
            });

            setRecentChats(chatsData);
            setUnreadUniqueUsers(unreadCount);
        }, (error) => {
            console.log("Mesajlar dinleyici hatası:", error.message);
        });

        return () => unsubscribe();
    }, [auth.currentUser]);

    // Giden İstekleri Dinle (Search UI için)
    const [outboundRequests, setOutboundRequests] = useState<string[]>([]);
    useEffect(() => {
        if (!auth.currentUser) return;
        const q = query(
            collection(db, 'friendships'),
            where('senderId', '==', auth.currentUser.uid),
            where('status', '==', 'pending')
        );
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const outbounds = snapshot.docs.map(doc => doc.data().receiverId);
            setOutboundRequests(outbounds);
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });
        return () => unsubscribe();
    }, [auth.currentUser]);

    // İstek Aksiyonları kaldırıldı (aşağıda güncel hali var)
    // Sosyal dinleyicileri başlat
    useEffect(() => {
        initSocialListeners();
        return () => cleanupListeners();
    }, []);

    // Kullanıcı verisini çek
    useEffect(() => {
        const fetchUserData = async () => {
            const uid = auth.currentUser?.uid;
            if (!uid) {
                setUserDataLoading(false);
                return;
            }

            try {
                setUserDataLoading(true);
                const userDoc = await getDoc(doc(db, 'users', uid));
                if (userDoc.exists()) {
                    const data = userDoc.data();
                    let fetchedUsername = data.username?.trim();
                    if (!fetchedUsername && data.displayName) {
                        fetchedUsername = data.displayName.replace(/\s+/g, '').toLowerCase();
                    }
                    if (!fetchedUsername && data.email) {
                        fetchedUsername = data.email.split('@')[0].replace(/\s+/g, '').toLowerCase();
                    }

                    setUserData({
                        username: fetchedUsername || 'İsimsizKullanıcı',
                        profileImageUrl: data.profileImageUrl || null,
                    });
                } else {
                    setUserData({
                        username: 'İsimsizKullanıcı',
                        profileImageUrl: null,
                    });
                }
            } catch (error) {
                console.error("Profil çekme hatası:", error);
                setUserData({
                    username: 'İsimsizKullanıcı',
                    profileImageUrl: null,
                });
            } finally {
                setUserDataLoading(false);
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

        const uploadToCloudinary = async (uri: string) => {
            if (!auth.currentUser) return;
            const userId = auth.currentUser.uid;
            setUploading(true);

            // CLOUDINARY
            const CLOUD_NAME = "dk7tped9t";
            const UPLOAD_PRESET = "ml_default";

            try {
                // 1. Görseli FormData'ya Ekleme
                const data = new FormData();
                data.append('file', {
                    uri: uri,
                    type: 'image/jpeg',
                    name: `profile_${userId}.jpg`
                } as any);
                data.append('upload_preset', UPLOAD_PRESET);
                data.append('cloud_name', CLOUD_NAME);

                // 2. Cloudinary REST API'sine İsteği Atma (Unsigned Upload)
                const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
                    method: 'POST',
                    body: data,
                    headers: {
                        'Accept': 'application/json',
                        'Content-Type': 'multipart/form-data',
                    }
                });

                const result = await response.json();

                if (result.error) {
                    throw new Error(result.error.message);
                }

                const photoUrl = result.secure_url;

                // 3. Firestore Güncellemesi (Cloudinary Bağlantısı İle)
                await updateDoc(doc(db, 'users', userId), {
                    profilePhoto: photoUrl,     // Kullanıcının talep ettiği alan
                    profileImageUrl: photoUrl   // Mevcut sistemin desteklenmesi için
                });

                setUserData(prev => ({ ...prev, profileImageUrl: photoUrl }));
            } catch (error: any) {
                // 4. Hata Yönetimi
                console.log("Cloudinary Yükleme Hatası:", error);
                Alert.alert('Hata', `Fotoğraf yüklenirken bir hata oluştu: ${error.message || ''}`);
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
            if (!result.canceled) await uploadToCloudinary(result.assets[0].uri);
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
            if (!result.canceled) await uploadToCloudinary(result.assets[0].uri);
        };

        const viewPhoto = () => {
            Alert.alert("Profil Fotoğrafı", "Mevcut fotoğrafınız ekranda görülüyor.");
        };

        showOptions();
    };

    const handleBlockUser = (user: Friend) => {
        Alert.alert(
            "Kullanıcıyı Engelle",
            `${user.name} adlı kullanıcıyı engellemek istediğinize emin misiniz? Artık iletişim kuramayacaksınız.`,
            [
                { text: "İptal", style: "cancel" },
                {
                    text: "Engelle", style: "destructive", onPress: async () => {
                        await blockUser(user.id);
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
                    text: "Çıkar", style: "destructive", onPress: async () => {
                        await removeFriend(user.id);
                        setSelectedUser(null);
                    }
                }
            ]
        );
    };

    const handleColabRequest = async (user: Friend) => {
        try {
            await socialService.sendStudyRequest(user.id);
            Alert.alert(
                "Başarılı",
                `${user.name} adlı kullanıcıya birlikte çalışma isteğiniz gönderildi.`
            );
            setSelectedUser(null);
        } catch (error) {
            Alert.alert("Hata", "İstek gönderilirken bir hata oluştu.");
        }
    };

    const handleSearch = async (text: string) => {
        const val = text.trim();
        if (!val) {
            setSearchResults([]);
            return;
        }
        setIsSearching(true);
        try {
            const searchVal = val.toLowerCase();
            const q = query(
                collection(db, 'users'),
                where('username', '>=', searchVal),
                where('username', '<=', searchVal + '\uf8ff'),
                limit(10)
            );
            const snapshot = await getDocs(q);
            const results = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(u => u.id !== auth.currentUser?.uid);

            // KURAL 3: Sadece yeni gelen listeyi bas (Overwrite yap)
            setSearchResults(results);
        } catch (error) {
            console.error("Arama hatası:", error);
        } finally {
            setIsSearching(false);
        }
    };

    const handleSendFriendRequest = async (targetUser: any) => {
        // Optimistic UI: immediately mark as sent so button updates instantly
        setOutboundRequests(prev => [...prev, targetUser.id]);
        setRequestSentTo(prev => [...prev, targetUser.id]);

        const success = await sendFriendRequest(targetUser.id);
        if (success) {
            // State already updated above — nothing else needed
        } else {
            // Rollback optimistic update on failure
            setOutboundRequests(prev => prev.filter(id => id !== targetUser.id));
            setRequestSentTo(prev => prev.filter(id => id !== targetUser.id));
            Alert.alert("Bildirim", "İstek gönderilemedi. Zaten bir isteğiniz olabilir veya zaten arkadaşsınız.");
        }
    };

    const handleAcceptFriend = async (requestId: string, senderId: string, notificationId?: string) => {
        try {
            await socialService.acceptFriendRequest(requestId, senderId);
            if (notificationId) await socialService.markNotificationAsRead(notificationId);
            Alert.alert('Başarılı', 'Arkadaşlık isteği kabul edildi.');
        } catch (error) {
            console.error(error);
            Alert.alert('Hata', 'İstek kabul edilirken bir hata oluştu.');
        }
    };

    const handleRejectFriend = async (requestId: string, notificationId?: string) => {
        try {
            await socialService.declineFriendRequest(requestId);
            if (notificationId) await socialService.markNotificationAsRead(notificationId);
        } catch (error) {
            console.error(error);
            Alert.alert('Hata', 'İstek reddedilirken bir hata oluştu.');
        }
    };

    const renderFriendItem = ({ item }: { item: Friend }) => (
        <TouchableOpacity
            style={[styles.friendCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => setSelectedUser(item)}
        >
            <View style={[styles.friendAvatarPlaceholder, { backgroundColor: theme.background }]}>
                {item.avatarUrl ? (
                    <Image source={{ uri: item.avatarUrl }} style={styles.friendAvatar} />
                ) : (
                    <Users size={20} color={theme.icon} />
                )}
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

    const renderIncomingRequests = () => {
        if (incomingRequests.length === 0) return null;

        return (
            <View style={{ marginBottom: 20 }}>
                <AppText style={[styles.sectionTitle, { color: theme.text }]}>Gelen İstekler ({incomingRequests.length})</AppText>
                {requestsLoading ? (
                    <ActivityIndicator color={theme.primary} />
                ) : (
                    <FlatList
                        data={incomingRequests}
                        keyExtractor={(item) => item.id}
                        scrollEnabled={false}
                        renderItem={({ item }) => (
                            <View style={[styles.friendCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                                <View style={[styles.friendAvatarPlaceholder, { backgroundColor: theme.background }]}>
                                    {item.senderData?.profileImageUrl ? (
                                        <Image source={{ uri: item.senderData.profileImageUrl }} style={styles.friendAvatar} />
                                    ) : (
                                        <Users size={20} color={theme.icon} />
                                    )}
                                </View>
                                <View style={{ flex: 1 }}>
                                    <AppText style={[styles.friendName, { color: theme.text }]}>
                                        {item.senderData?.username ? `@${item.senderData.username}` : 'Kullanıcı'}
                                    </AppText>
                                    <AppText style={{ fontSize: 12, color: theme.icon }}>Sana arkadaşlık isteği gönderdi</AppText>
                                </View>
                                <View style={{ flexDirection: 'row', gap: 8 }}>
                                    <TouchableOpacity
                                        style={[styles.actionBtnSmall, { backgroundColor: theme.secondary }]}
                                        onPress={() => handleAcceptFriend(item.id, item.senderId)}
                                    >
                                        <Check size={16} color="#FFF" />
                                        <AppText style={{ color: '#FFF', fontWeight: 'bold', fontSize: 12 }}>Onayla</AppText>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.actionBtnSmall, { backgroundColor: '#FEE2E2', borderColor: '#EF4444', borderWidth: 1 }]}
                                        onPress={() => handleRejectFriend(item.id)}
                                    >
                                        <X size={16} color="#EF4444" />
                                        <AppText style={{ color: '#EF4444', fontSize: 12 }}>Sil</AppText>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}
                    />
                )}
            </View>
        );
    };

    const renderFriendsList = () => (
        <View style={[styles.section, { flex: 1, marginBottom: 0 }]}>
            {renderIncomingRequests()}

            <View style={[styles.searchContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <TextInput
                    style={[styles.searchInput, { color: theme.text }]}
                    placeholder="Kullanıcı ara..."
                    placeholderTextColor={theme.icon}
                    value={searchQuery}
                    onChangeText={(text) => {
                        setSearchQuery(text);
                        handleSearch(text);
                    }}
                    autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => handleSearch(searchQuery)} disabled={isSearching}>
                    {isSearching ? <ActivityIndicator size="small" color={theme.primary} /> : <Ionicons name="search" size={20} color={theme.icon} />}
                </TouchableOpacity>
            </View>

            {searchResults.length > 0 && (
                <View style={{ marginBottom: 20 }}>
                    <AppText style={[styles.sectionTitle, { fontSize: 14, color: theme.icon }]}>Arama Sonuçları</AppText>
                    <FlatList
                        data={searchResults}
                        keyExtractor={(item: any) => item.uid || item.id}
                        scrollEnabled={false}
                        renderItem={({ item: user }) => {
                            const isFriend = friends.some(f => f.id === user.id);
                            const isSent = outboundRequests.includes(user.id);

                            return (
                                <View style={[styles.friendCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                                    <AppText style={[styles.friendName, { color: theme.text }]}>@{user.username}</AppText>

                                    {isFriend ? (
                                        <TouchableOpacity style={[styles.actionBtn, { paddingVertical: 6, paddingHorizontal: 12, backgroundColor: theme.card }]} disabled>
                                            <AppText style={{ color: theme.icon, fontSize: 12 }}>Arkadaşsınız</AppText>
                                        </TouchableOpacity>
                                    ) : (
                                        <TouchableOpacity
                                            style={[styles.actionBtn, { paddingVertical: 6, paddingHorizontal: 12, backgroundColor: isSent ? theme.card : theme.primary }]}
                                            onPress={() => !isSent && handleSendFriendRequest(user)}
                                            disabled={isSent || isRequesting}
                                        >
                                            {isSent ? (
                                                <AppText style={{ color: theme.icon, fontSize: 12 }}>İstek Gönderildi</AppText>
                                            ) : (
                                                <>
                                                    {isRequesting ? <ActivityIndicator size="small" color="#000" /> : <UserPlus size={16} color="#000" />}
                                                    <AppText style={{ color: '#000', fontWeight: 'bold', fontSize: 12 }}>İstek At</AppText>
                                                </>
                                            )}
                                        </TouchableOpacity>
                                    )}

                                    <TouchableOpacity onPress={() => setSearchResults([])} style={{ padding: 5 }}>
                                        <X size={16} color={theme.icon} />
                                    </TouchableOpacity>
                                </View>
                            );
                        }}
                    />
                </View>
            )}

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

    const renderMessagesList = () => (
        <View style={[styles.section, { flex: 1, marginBottom: 0 }]}>
            <FlatList
                data={recentChats}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ paddingBottom: 20 }}
                ListEmptyComponent={() => (
                    <AppText style={[styles.emptyText, { color: theme.icon, textAlign: 'center', marginTop: 20 }]}>Henüz bir mesajınız yok.</AppText>
                )}
                renderItem={({ item }) => {
                    const unreadCount = item.unreadCounts?.[auth.currentUser?.uid || ''] || 0;
                    const showUnread = unreadCount > 0;
                    const displayName = item.otherUserData?.username || 'Kullanıcı';

                    return (
                        <TouchableOpacity
                            style={[styles.friendCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                            onPress={() => router.push(`/chat?uid=${item.otherUserId}` as any)}
                        >
                            <View style={[styles.friendAvatarPlaceholder, { backgroundColor: theme.background }]}>
                                {item.otherUserData?.profileImageUrl ? (
                                    <Image source={{ uri: item.otherUserData.profileImageUrl }} style={styles.friendAvatar} />
                                ) : (
                                    <Users size={20} color={theme.icon} />
                                )}
                            </View>
                            <View style={{ flex: 1 }}>
                                <AppText style={[styles.friendName, { color: theme.text, fontWeight: showUnread ? 'bold' : '600' }]}>
                                    @{displayName} {showUnread ? `(${unreadCount})` : ''}
                                </AppText>
                                {item.lastMessage && (
                                    <AppText style={{ fontSize: 13, color: theme.icon, marginTop: 4 }} numberOfLines={1}>
                                        {item.lastMessage}
                                    </AppText>
                                )}
                            </View>
                        </TouchableOpacity>
                    );
                }}
            />
        </View>
    );

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <View style={[styles.header, { paddingTop: Math.max(insets.top, 16) }]}>
                <AppText style={[styles.headerTitle, { color: theme.text }]}>Profil</AppText>
                
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
                    <TouchableOpacity 
                        onPress={() => setIsNotificationModalVisible(true)} 
                        style={{ position: 'relative' }}
                    >
                        <Bell size={28} color={theme.text} />
                        {unreadNotificationsCount > 0 && (
                            <View style={[styles.badgeContainer, { backgroundColor: '#EF4444' }]}>
                                <AppText style={{ color: '#FFF', fontSize: 10, fontWeight: 'bold' }}>
                                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                                </AppText>
                            </View>
                        )}
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => router.push('/settings')} style={styles.settingsButton}>
                        <Settings size={28} color={theme.text} />
                    </TouchableOpacity>
                </View>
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
                    ref={friendsTabRef}
                    style={[styles.tab, activeTab === 'friends' && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
                    onPress={() => setActiveTab('friends')}
                >
                    <AppText style={[styles.tabText, { color: activeTab === 'friends' ? theme.text : theme.icon }]}>Arkadaşlarım ({friends.length})</AppText>
                </TouchableOpacity>
                <TouchableOpacity
                    ref={messagesTabRef}
                    style={[styles.tab, activeTab === 'messages' && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
                    onPress={() => setActiveTab('messages')}
                >
                    <AppText style={[styles.tabText, { color: activeTab === 'messages' ? theme.text : theme.icon }]}>Mesajlar{unreadUniqueUsers > 0 ? ` (${unreadUniqueUsers})` : ''}</AppText>
                </TouchableOpacity>
            </View>

            {activeTab === 'profile' && (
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
                                        <Camera color={theme.icon} size={32} />
                                    </>
                                )}
                            </View>
                        </TouchableOpacity>
                        <AppText style={[styles.userName, { color: theme.text }]}>
                            @{userDataLoading ? 'Yükleniyor...' : userData.username}
                        </AppText>
                    </View>

                    {/* Badges */}
                    <View ref={badgesRef} style={styles.section}>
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
                                            <View style={styles.fallbackBadge} />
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
                        {statsLoading ? (
                            <ActivityIndicator color={theme.primary} />
                        ) : (
                            <View style={[styles.statsContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
                                {weeklyStats.length > 0 ? weeklyStats.map((stat: any, index: number) => (
                                    <View key={index} style={[styles.statRow, { borderBottomColor: index === weeklyStats.length - 1 ? 'transparent' : theme.border }]}>
                                        <AppText style={[styles.statDay, { color: theme.text }]}>{stat.day}</AppText>
                                        <View style={styles.statHoursContainer}>
                                            <Flame size={16} color={theme.primary} style={{ marginRight: 6 }} />
                                            <AppText style={[styles.statHours, { color: theme.text }]}>{stat.hours}</AppText>
                                        </View>
                                    </View>
                                )) : (
                                    <AppText style={[styles.emptyText, { color: theme.icon, padding: 20 }]}>Henüz çalışma verisi bulunmuyor.</AppText>
                                )}
                            </View>
                        )}
                    </View>
                </ScrollView>
            )}

            {activeTab === 'friends' && renderFriendsList()}

            {activeTab === 'messages' && renderMessagesList()}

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
                                {selectedUser.avatarUrl ? (
                                    <Image source={{ uri: selectedUser.avatarUrl }} style={styles.profileImage} />
                                ) : (
                                    <Users color={theme.icon} size={40} />
                                )}
                            </View>
                            <AppText style={[styles.userName, { color: theme.text, marginBottom: 20 }]}>{selectedUser?.name}</AppText>

                            <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 20, width: '100%', justifyContent: 'center' }}>
                                <TouchableOpacity
                                    style={[styles.smallActionBtn, { backgroundColor: theme.primary, flex: 1 }]}
                                    onPress={() => {
                                        router.push(`/chat?uid=${selectedUser?.id}` as any);
                                        setSelectedUser(null);
                                    }}
                                >
                                    <MessageCircle size={18} color="#000" />
                                    <AppText style={{ fontWeight: 'bold', color: '#000', fontSize: 13, marginLeft: 2 }}>Mesaj</AppText>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.smallActionBtn, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1, flex: 1.2 }]} onPress={() => selectedUser && handleRemoveFriend(selectedUser)}>
                                    <UserPlus size={18} color={theme.text} />
                                    <AppText style={{ fontWeight: 'bold', color: theme.text, fontSize: 13, marginLeft: 2 }}>Çıkar</AppText>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.smallActionBtn, { backgroundColor: '#FEE2E2', borderColor: '#EF4444', borderWidth: 1, flex: 1 }]} onPress={() => selectedUser && handleBlockUser(selectedUser)}>
                                    <Ban size={18} color="#EF4444" />
                                    <AppText style={{ fontWeight: 'bold', color: '#EF4444', fontSize: 13, marginLeft: 2 }}>Engelle</AppText>
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                                style={[styles.actionBtn, { backgroundColor: theme.primary + '11', borderColor: theme.primary, borderWidth: 1, marginBottom: 30, width: '90%', alignSelf: 'center', justifyContent: 'center' }]}
                                onPress={() => selectedUser && handleColabRequest(selectedUser)}
                            >
                                <Clock size={20} color={theme.primary} />
                                <AppText style={{ fontWeight: 'bold', color: theme.primary }}>Birlikte Çalışma İsteği Gönder</AppText>
                            </TouchableOpacity>

                            {/* Sütun Grafik İstatistik Kartı */}
                            <View style={[styles.statsContainer, { backgroundColor: theme.card, borderColor: theme.border, width: '90%', alignSelf: 'center', padding: 20, elevation: 1 }]}>
                                <AppText style={{ fontSize: 16, fontWeight: 'bold', color: theme.text, marginBottom: 5 }}>Haftalık Çalışma Saatleri</AppText>

                                {statsLoadingSec ? (
                                    <ActivityIndicator style={{ padding: 20 }} color={theme.primary} />
                                ) : (
                                    <>
                                        {(() => {
                                            const todayObj = new Date();
                                            const dayOfWeek = todayObj.getDay();
                                            const distToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
                                            const monday = new Date(todayObj);
                                            monday.setDate(todayObj.getDate() + distToMonday);
                                            const getStr = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

                                            const weekDays = [
                                                { label: 'Pazartesi', dateStr: getStr(new Date(monday.getTime() + 0 * 86400000)) },
                                                { label: 'Salı', dateStr: getStr(new Date(monday.getTime() + 1 * 86400000)) },
                                                { label: 'Çarşamba', dateStr: getStr(new Date(monday.getTime() + 2 * 86400000)) },
                                                { label: 'Perşembe', dateStr: getStr(new Date(monday.getTime() + 3 * 86400000)) },
                                                { label: 'Cuma', dateStr: getStr(new Date(monday.getTime() + 4 * 86400000)) },
                                                { label: 'Cumartesi', dateStr: getStr(new Date(monday.getTime() + 5 * 86400000)) },
                                                { label: 'Pazar', dateStr: getStr(new Date(monday.getTime() + 6 * 86400000)) }
                                            ];

                                            const listData = weekDays.map(dayInfo => {
                                                const record = selectedUserStats.find(s => s.id === dayInfo.dateStr);
                                                let totalMins = 0;
                                                if (record && record.totalMinutes) {
                                                    totalMins = record.totalMinutes;
                                                }
                                                return { ...dayInfo, totalMins };
                                            });

                                            return (
                                                <View style={{ marginTop: 15, paddingHorizontal: 5 }}>
                                                    {listData.map((d, index) => {
                                                        const h = Math.floor(d.totalMins / 60);
                                                        const m = d.totalMins % 60;
                                                        const isToday = getStr(todayObj) === d.dateStr;

                                                        return (
                                                            <View key={index} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: index === listData.length - 1 ? 0 : 1, borderBottomColor: theme.border }}>
                                                                <AppText style={{ fontSize: 16, color: isToday ? theme.primary : theme.text, fontWeight: isToday ? 'bold' : '500' }}>
                                                                    {d.label}:
                                                                </AppText>
                                                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                                    <AppText style={{ fontSize: 16, fontWeight: 'bold', color: theme.text }}>{h}</AppText>
                                                                    <AppText style={{ fontSize: 14, color: theme.icon, marginLeft: 4, marginRight: 8 }}>saat</AppText>
                                                                    <AppText style={{ fontSize: 16, fontWeight: 'bold', color: theme.text }}>{m}</AppText>
                                                                    <AppText style={{ fontSize: 14, color: theme.icon, marginLeft: 4 }}>dakika</AppText>
                                                                </View>
                                                            </View>
                                                        );
                                                    })}
                                                </View>
                                            );
                                        })()}
                                    </>
                                )}
                            </View>
                        </ScrollView>
                    </View>
                )
            }

            {/* Bildirimler Modalı */}
            <Modal
                visible={isNotificationModalVisible}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setIsNotificationModalVisible(false)}
            >
                <TouchableOpacity 
                    style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}
                    activeOpacity={1}
                    onPress={() => setIsNotificationModalVisible(false)}
                >
                    <TouchableOpacity 
                        activeOpacity={1} 
                        style={{ backgroundColor: theme.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, height: '70%', padding: 20 }}
                        onPress={() => {}} // İçeriye tıklanınca kapanmasını önler
                    >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                            <AppText style={{ fontSize: 20, fontWeight: 'bold', color: theme.text }}>Bildirimler</AppText>
                            <TouchableOpacity onPress={() => setIsNotificationModalVisible(false)}>
                                <X size={24} color={theme.icon} />
                            </TouchableOpacity>
                        </View>

                        <FlatList
                            data={notifications}
                            keyExtractor={item => item.id}
                            ListEmptyComponent={() => (
                                <AppText style={{ color: theme.icon, textAlign: 'center', marginTop: 40 }}>Henüz bir bildiriminiz yok.</AppText>
                            )}
                            renderItem={({ item }) => {
                                const isUnread = item.status === 'unread';
                                
                                return (
                                    <View style={[styles.notificationCard, { backgroundColor: isUnread ? theme.primary + '11' : theme.background, borderColor: theme.border }]}>
                                        <View style={{ flex: 1 }}>
                                            {item.type === 'request' && (
                                                <>
                                                    <AppText style={{ color: theme.text, fontSize: 15 }}>
                                                        <AppText style={{ fontWeight: 'bold' }}>@{item.senderName}</AppText> size arkadaşlık isteği gönderdi.
                                                    </AppText>
                                                    {isUnread && (
                                                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                                                            <TouchableOpacity 
                                                                style={[styles.actionBtnSmall, { backgroundColor: theme.primary, width: 90 }]}
                                                                onPress={() => handleAcceptFriend(item.requestId, item.senderId, item.id)}
                                                            >
                                                                <Check size={16} color="#000" />
                                                                <AppText style={{ color: '#000', fontWeight: 'bold', fontSize: 13 }}>Kabul Et</AppText>
                                                            </TouchableOpacity>
                                                            <TouchableOpacity 
                                                                style={[styles.actionBtnSmall, { backgroundColor: '#FEE2E2', borderColor: '#EF4444', borderWidth: 1, width: 90 }]}
                                                                onPress={() => handleRejectFriend(item.requestId, item.id)}
                                                            >
                                                                <X size={16} color="#EF4444" />
                                                                <AppText style={{ color: '#EF4444', fontSize: 13, fontWeight: 'bold' }}>Reddet</AppText>
                                                            </TouchableOpacity>
                                                        </View>
                                                    )}
                                                </>
                                            )}

                                            {item.type === 'accepted' && (
                                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <AppText style={{ color: theme.text, fontSize: 15, flex: 1 }}>
                                                        <AppText style={{ fontWeight: 'bold' }}>@{item.senderName}</AppText> arkadaşlık isteğinizi kabul etti.
                                                    </AppText>
                                                    {isUnread && (
                                                        <TouchableOpacity onPress={() => socialService.markNotificationAsRead(item.id)} style={{ padding: 8 }}>
                                                            <Check size={20} color={theme.primary} />
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            )}
                                        </View>
                                        {isUnread && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444', alignSelf: 'center', marginLeft: 10 }} />}
                                    </View>
                                );
                            }}
                        />
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>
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
    friendAvatarPlaceholder: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginRight: 12, overflow: 'hidden' },
    friendAvatar: { width: '100%', height: '100%' },
    friendName: { fontSize: 16, fontWeight: '600', flex: 1 },
    iconButton: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
    actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, gap: 8 },
    searchContainer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 12, borderWidth: 1, marginBottom: 20, gap: 10 },
    searchInput: { flex: 1, fontSize: 16 },
    actionBtnSmall: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, gap: 4 },
    smallActionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, paddingVertical: 12, borderRadius: 12 },
    requestActionBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
    badgeContainer: { position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
    notificationCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 12, flexDirection: 'row' }
});
