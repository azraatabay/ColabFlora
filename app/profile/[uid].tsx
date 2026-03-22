import React, { useState, useEffect } from 'react';
import { StyleSheet, View, ScrollView, Image, ActivityIndicator, TouchableOpacity, Dimensions } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { AppText } from '@/components/AppText';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { ChevronLeft, Users, Flame, UserPlus, Ban } from 'lucide-react-native';
import { doc, getDoc, collection, query, orderBy, limit, getDocs, where } from 'firebase/firestore';
import { db, auth } from '@/firebaseConfig';
import { useSocialStore } from '@/store/useSocialStore';
import { Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
const ALL_POSSIBLE_BADGES = Object.keys(badgeAssetMap);

export default function PublicProfileScreen() {
    const { uid } = useLocalSearchParams<{ uid: string }>();
    const router = useRouter();
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const insets = useSafeAreaInsets();

    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [earnedBadgeTypes, setEarnedBadgeTypes] = useState<string[]>([]);
    const [weeklyStats, setWeeklyStats] = useState<any[]>([]);

    const { sendFriendRequest, blockUser } = useSocialStore();
    const [friendshipStatus, setFriendshipStatus] = useState<'none'|'pending'|'accepted'>('none');
    const [isRequesting, setIsRequesting] = useState(false);

    useEffect(() => {
        const fetchPublicProfile = async () => {
            if (!uid) return;
            try {
                // 1. Get Basic User Info
                const userDoc = await getDoc(doc(db, 'users', uid));
                if (userDoc.exists()) {
                    setUser(userDoc.data());
                }

                // 2. Fetch Badges
                const badgesSnap = await getDocs(collection(db, 'users', uid, 'badges'));
                const unlockedTypes = badgesSnap.docs.map(b => b.data().type || b.id.replace('_rozet', '').toLowerCase());
                setEarnedBadgeTypes(unlockedTypes);

                // 3. Get Weekly Stats (assuming last 7 days)
                const sessionsSnap = await getDocs(query(collection(db, 'studySessions', uid, 'sessions'), orderBy('__name__', 'desc'), limit(7)));
                setWeeklyStats(sessionsSnap.docs.map(s => s.data()));

                // 4. Get Friendship Status
                if (auth.currentUser && auth.currentUser.uid !== uid) {
                    const q1 = query(collection(db, 'friendships'), where('senderId', '==', auth.currentUser.uid), where('receiverId', '==', uid));
                    const snap1 = await getDocs(q1);
                    if (!snap1.empty) {
                        setFriendshipStatus(snap1.docs[0].data().status);
                    } else {
                        const q2 = query(collection(db, 'friendships'), where('senderId', '==', uid), where('receiverId', '==', auth.currentUser.uid));
                        const snap2 = await getDocs(q2);
                        if (!snap2.empty) {
                            setFriendshipStatus(snap2.docs[0].data().status);
                        }
                    }
                }
            } catch (error) {
                console.error("Public profile fetch error:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchPublicProfile();
    }, [uid]);

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }]}>
                <ActivityIndicator size="large" color={theme.primary} />
            </View>
        );
    }

    if (!user) {
        return (
            <View style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }]}>
                <AppText style={{ color: theme.text }}>Kullanıcı bulunamadı.</AppText>
                <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 20 }}>
                     <AppText style={{ color: theme.primary, fontWeight: 'bold' }}>Geri Dön</AppText>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <Stack.Screen options={{ headerShown: false }} />
            
            {/* Floating Clean Header */}
            <View style={[styles.floatingHeader, { backgroundColor: theme.card, top: Math.max(insets.top, 20) + 10 }]}>
                <TouchableOpacity onPress={() => router.back()} style={{ padding: 5 }}>
                    <ChevronLeft size={26} color={theme.text} />
                </TouchableOpacity>
                <AppText style={[styles.headerTitle, { color: theme.text, flex: 1, textAlign: 'center', marginRight: 31 }]}>Kullanıcı Profili</AppText>
            </View>

            <ScrollView contentContainerStyle={{ paddingTop: Math.max(insets.top, 20) + 80, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
                {/* Profile Header */}
                <View style={styles.profileSection}>
                    <View style={[styles.avatarPlaceholder, { borderColor: theme.border, backgroundColor: theme.card }]}>
                        {user.profileImageUrl ? (
                            <Image source={{ uri: user.profileImageUrl }} style={styles.profileImage} />
                        ) : (
                            <Users color={theme.icon} size={40} />
                        )}
                    </View>
                    <AppText style={[styles.userName, { color: theme.text }]}>@{user.username || user.displayName || 'Kullanıcı'}</AppText>

                    {/* Social Action Buttons */}
                    {auth.currentUser?.uid !== uid && (
                        <View style={styles.socialButtonsContainer}>
                            {friendshipStatus === 'accepted' ? (
                                <View style={[styles.actionButton, { backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1 }]}>
                                    <AppText style={{ color: theme.icon, fontWeight: 'bold' }}>Arkadaşsınız</AppText>
                                </View>
                            ) : (
                                <TouchableOpacity 
                                    style={[styles.actionButton, { backgroundColor: friendshipStatus === 'pending' ? theme.card : theme.primary, borderColor: friendshipStatus === 'pending' ? theme.border : theme.primary, borderWidth: 1 }]}
                                    onPress={async () => {
                                        setIsRequesting(true);
                                        const success = await sendFriendRequest(uid);
                                        if (success) {
                                            setFriendshipStatus('pending');
                                            Alert.alert("Başarılı", "Arkadaşlık isteği gönderildi.");
                                        } else {
                                            Alert.alert("Bilgi", "Zaten bir işlem yapılmış olabilir.");
                                        }
                                        setIsRequesting(false);
                                    }}
                                    disabled={friendshipStatus === 'pending' || isRequesting}
                                >
                                    {isRequesting ? (
                                        <ActivityIndicator size="small" color="#000" />
                                    ) : (
                                        <>
                                            {friendshipStatus !== 'pending' && <UserPlus size={16} color="#000" style={{ marginRight: 6 }} />}
                                            <AppText style={{ color: friendshipStatus === 'pending' ? theme.icon : '#000', fontWeight: 'bold' }}>
                                                {friendshipStatus === 'pending' ? 'İstek Gönderildi' : 'Arkadaş Ekle'}
                                            </AppText>
                                        </>
                                    )}
                                </TouchableOpacity>
                            )}
                            
                            <TouchableOpacity 
                                style={[styles.actionButton, { backgroundColor: '#FEE2E2', borderColor: '#EF4444', borderWidth: 1 }]}
                                onPress={() => {
                                    Alert.alert("Emin Misiniz?", "Bu kullanıcıyı engellemek istediğinize emin misiniz?", [
                                        { text: "İptal", style: 'cancel' },
                                        { text: "Engelle", style: 'destructive', onPress: async () => {
                                            await blockUser(uid);
                                            Alert.alert("Engellendi", "Kullanıcı engellendi listesine eklendi.");
                                            router.back();
                                        }}
                                    ]);
                                }}
                            >
                                <Ban size={16} color="#EF4444" style={{ marginRight: 6 }} />
                                <AppText style={{ color: '#EF4444', fontWeight: 'bold' }}>Engelle</AppText>
                            </TouchableOpacity>
                        </View>
                    )}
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
                            const imageSource = badgeAssetMap[type];

                            return (
                                <View key={`${type}-${index}`} style={[styles.earnedBadgeContainer, { borderColor: isBadgeUnlocked ? '#ddd' : '#eee' }]}>
                                    {imageSource ? (
                                        <Image 
                                            source={imageSource} 
                                            style={[styles.earnedBadgeImage, !isBadgeUnlocked && { tintColor: 'gray', opacity: 0.6 }]} 
                                            resizeMode="cover" 
                                        />
                                    ) : (
                                        <View style={styles.fallbackBadge} />
                                    )}
                                </View>
                            );
                        })}
                    </ScrollView>
                </View>

                {/* Weekly Analysis */}
                <View style={styles.section}>
                    <AppText style={[styles.sectionTitle, { color: theme.text }]}>Haftalık Çalışma Saatleri</AppText>
                    <View style={[styles.statsContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
                        {weeklyStats.length > 0 ? weeklyStats.map((stat: any, index: number) => (
                            <View key={index} style={[styles.statRow, { borderBottomColor: index === weeklyStats.length - 1 ? 'transparent' : theme.border }]}>
                                <AppText style={[styles.statDay, { color: theme.text }]}>{stat.day || stat.dayOfWeek || 'Bugün'}</AppText>
                                <View style={styles.statHoursContainer}>
                                    <Flame size={16} color={theme.primary} style={{ marginRight: 6 }} />
                                    <AppText style={[styles.statHours, { color: theme.text }]}>{stat.hours || stat.totalMinutes || 0}</AppText>
                                </View>
                            </View>
                        )) : (
                            <AppText style={[styles.emptyText, { color: theme.icon, padding: 20 }]}>Kullanıcı istatistiği gizli veya henüz yok.</AppText>
                        )}
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    floatingHeader: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 12, borderRadius: 25, zIndex: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 15, elevation: 8 },
    headerTitle: { fontSize: 18, fontWeight: '700', letterSpacing: 0.5 },
    profileSection: { alignItems: 'center', marginBottom: 25 },
    avatarPlaceholder: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#FFF', overflow: 'hidden', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.12, shadowRadius: 20, elevation: 10 },
    profileImage: { width: '100%', height: '100%' },
    userName: { fontSize: 22, fontWeight: '800', marginTop: 15, letterSpacing: 0.5 },
    section: { paddingHorizontal: 20, marginBottom: 30 },
    sectionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 15, marginLeft: 5 },
    earnedBadgeContainer: { width: 74, height: 74, borderRadius: 37, backgroundColor: '#FFF', shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 15, elevation: 6, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#F5F5F5' },
    earnedBadgeImage: { width: '80%', height: '80%' },
    fallbackBadge: { width: '100%', height: '100%', backgroundColor: '#F8F9FA', borderRadius: 37 },
    statsContainer: { borderRadius: 24, padding: 20, backgroundColor: '#FFF', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.06, shadowRadius: 20, elevation: 8 },
    statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
    statDay: { fontSize: 15, fontWeight: '600', color: '#555' },
    statHoursContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0FDF4', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15 },
    statHours: { fontSize: 15, fontWeight: '800' },
    emptyText: { fontSize: 14, fontStyle: 'italic', textAlign: 'center', color: '#999' },
    socialButtonsContainer: { flexDirection: 'row', gap: 12, marginTop: 15 },
    actionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 25, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 4 }
});
