import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, TextInput, Modal, Switch, Alert, TouchableWithoutFeedback, Keyboard, ScrollView, Dimensions } from 'react-native';
import { Users, Plus, ChevronRight, Lock, Globe, RefreshCcw } from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useRouter } from 'expo-router';
import { collection, onSnapshot, query, orderBy, addDoc, serverTimestamp, where, updateDoc, doc, arrayUnion, limit } from 'firebase/firestore';
import { db, auth } from '@/firebaseConfig';

const { width } = Dimensions.get('window');

const RoomCard = React.memo(({ item, theme, onPress }: any) => {
    const memberCount = item.members?.length || 0;

    return (
        <TouchableOpacity
            style={[styles.roomCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={onPress}
            activeOpacity={0.7}
        >
            <View style={[styles.roomThemeIcon, { backgroundColor: theme.background }]}>
                <Text style={styles.emojiText}>{item.theme || '🎓'}</Text>
            </View>

            <View style={styles.roomInfo}>
                <Text style={[styles.roomName, { color: theme.text }]} numberOfLines={1}>{item.name}</Text>
                <View style={styles.roomDetails}>
                    {item.isPrivate ?
                        <Lock size={12} color={theme.icon} style={{ marginRight: 4 }} /> :
                        <Globe size={12} color={theme.icon} style={{ marginRight: 4 }} />
                    }
                    <Text style={[styles.roomDetailText, { color: theme.icon }]} numberOfLines={1}>
                        {item.isPrivate ? "Özel" : "Herkese Açık"}
                    </Text>
                </View>
                <View style={[styles.roomDetails, { marginTop: 2 }]}>
                    <Users size={12} color={theme.icon} style={{ marginRight: 4 }} />
                    <Text style={[styles.roomDetailText, { color: theme.icon }]} numberOfLines={1}>
                        {memberCount} Kişi Çalışıyor
                    </Text>
                </View>
            </View>
        </TouchableOpacity>
    );
});

export default function GroupsScreen() {
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const router = useRouter();

    // Firebase Rooms State
    const [myRooms, setMyRooms] = useState<any[]>([]);
    const [allOtherRooms, setAllOtherRooms] = useState<any[]>([]); // To filter from
    const [exploreRooms, setExploreRooms] = useState<any[]>([]);
    const [exploreOffset, setExploreOffset] = useState(0);

    const checkLimit = () => {
        if (myRooms.length >= 5) {
            Alert.alert("Hata", "En fazla 5 odaya katılabilirsiniz.");
            return false;
        }
        return true;
    };

    useEffect(() => {
        let unsubscribeMyRooms: (() => void) | null = null;
        let unsubscribeAllRooms: (() => void) | null = null;

        const unsubscribeAuth = auth.onAuthStateChanged((user) => {
            if (unsubscribeMyRooms) unsubscribeMyRooms();
            if (unsubscribeAllRooms) unsubscribeAllRooms();

            if (user) {
                // 1. My Rooms
                const qMyRooms = query(
                    collection(db, 'rooms'),
                    where('members', 'array-contains', user.uid)
                );
                
                unsubscribeMyRooms = onSnapshot(qMyRooms, (snapshot) => {
                    const roomsData = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    }));
                    setMyRooms(roomsData);
                }, (error) => {
                    console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
                });

                // 2. All Rooms for explore (Limit to 50 to avoid huge reads, we'll shuffle/paginate locally)
                const qAllRooms = query(
                    collection(db, 'rooms'),
                    orderBy('createdAt', 'desc'),
                    limit(50)
                );

                unsubscribeAllRooms = onSnapshot(qAllRooms, (snapshot) => {
                    const roomsData = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    }));
                    setAllOtherRooms(roomsData);
                }, (error) => {
                    console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
                });

            } else {
                setMyRooms([]);
                setAllOtherRooms([]);
                setExploreRooms([]);
            }
        });

        return () => {
            unsubscribeAuth();
            if (unsubscribeMyRooms) unsubscribeMyRooms();
            if (unsubscribeAllRooms) unsubscribeAllRooms();
        };
    }, []);

    // Update derived explore rooms when offset or dependencies change
    useEffect(() => {
        if (!auth.currentUser) return;
        
        // Filter out rooms that are already in myRooms
        const myRoomIds = myRooms.map(r => r.id);
        const filtered = allOtherRooms.filter(r => !myRoomIds.includes(r.id));
        
        // Sort/Shuffle or just use createdAt ordering. We'll use the natural order.
        // Slice 8 rooms based on offset
        let sliced = filtered.slice(exploreOffset, exploreOffset + 8);
        
        // Loop back if we run out of rooms
        if (sliced.length === 0 && filtered.length > 0 && exploreOffset > 0) {
            setExploreOffset(0);
            sliced = filtered.slice(0, 8);
        }
        
        setExploreRooms(sliced);
    }, [allOtherRooms, myRooms, exploreOffset]);

    const handleRefreshExplore = () => {
        setExploreOffset(prev => prev + 8);
    };

    // Create Room State
    const [modalVisible, setModalVisible] = useState(false);
    const [newRoomName, setNewRoomName] = useState('');
    const [newRoomDescription, setNewRoomDescription] = useState('');
    const [isPrivate, setIsPrivate] = useState(false);
    const [pin, setPin] = useState('');

    // Join Room State
    const [joinModalVisible, setJoinModalVisible] = useState(false);
    const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
    const [joinPin, setJoinPin] = useState('');

    const handleCreateRoom = async () => {
        if (!checkLimit()) return;

        if (newRoomName.trim()) {
            try {
                if (!auth.currentUser?.uid) {
                    Alert.alert("Hata", "Oda kurmak için giriş yapmalısınız.");
                    return;
                }
                
                await addDoc(collection(db, 'rooms'), {
                    name: newRoomName.trim(),
                    description: newRoomDescription.trim() || null,
                    isPrivate,
                    pin: isPrivate ? pin : null,
                    theme: '🎓',
                    members: [auth.currentUser.uid], 
                    createdBy: auth.currentUser.uid, 
                    createdAt: serverTimestamp() 
                });
                
                setModalVisible(false);
                setNewRoomName(''); setNewRoomDescription(''); setIsPrivate(false); setPin('');
            } catch (error) {
                console.error("Error creating room:", error);
                Alert.alert("Hata", "Oda oluşturulamadı. Lütfen yetkilerinizi veya internetinizi kontrol edin.");
            }
        }
    };

    const handlePressRoom = async (room: any) => {
        const isMyRoom = myRooms.some(r => r.id === room.id);
        
        if (!isMyRoom) {
            if (!checkLimit()) return;
        }

        if (room.isPrivate && !isMyRoom) {
            setSelectedRoomId(room.id);
            setJoinPin('');
            setJoinModalVisible(true);
        } else {
            if (!isMyRoom) {
                try {
                    if (auth.currentUser?.uid) {
                        await updateDoc(doc(db, 'rooms', room.id), {
                            members: arrayUnion(auth.currentUser.uid)
                        });
                    }
                } catch (error) {
                    console.error("Error joining room:", error);
                }
            }
            router.push(`/room/${room.id}` as any);
        }
    };

    const handleJoinPrivateRoom = async () => {
        if (selectedRoomId) {
            const room = allOtherRooms.find(r => r.id === selectedRoomId);
            if (room && room.pin === joinPin) {
                if (!checkLimit()) {
                    setJoinModalVisible(false);
                    return;
                }

                try {
                    if (auth.currentUser?.uid) {
                        await updateDoc(doc(db, 'rooms', selectedRoomId), {
                            members: arrayUnion(auth.currentUser.uid)
                        });
                    }
                } catch (error) {
                    console.error("Error joining private room:", error);
                }
                setJoinModalVisible(false);
                router.push(`/room/${selectedRoomId}` as any);
            } else {
                Alert.alert("Hatalı PIN", "Gizli oda için girdiğiniz şifre yanlış.");
            }
        }
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
                <Text style={[styles.title, { color: theme.text }]}>Ortak Çalışma Odaları</Text>
                <TouchableOpacity
                    style={[styles.createButton, { backgroundColor: theme.primary }]}
                    onPress={() => {
                        if (checkLimit()) setModalVisible(true);
                    }}
                >
                    <Plus size={18} color="#000" />
                    <Text style={[styles.createButtonText, { color: '#000' }]}>Oda Kur</Text>
                </TouchableOpacity>
            </View>

            <ScrollView 
                contentContainerStyle={styles.scrollContainer}
                showsVerticalScrollIndicator={false}
            >
                {/* Katıldığım Odalar */}
                <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>Katıldığım Odalar</Text>
                </View>

                {myRooms.length === 0 ? (
                    <View style={[styles.emptyStateBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                        <Text style={[styles.emptyStateIcon]}>🌱</Text>
                        <Text style={[styles.emptyStateText, { color: theme.icon }]}>
                            Henüz bir odaya katılmadınız. Aşağıdan veya oda kurarak başlayın!
                        </Text>
                    </View>
                ) : (
                    <View style={styles.cardsGrid}>
                        {myRooms.map(room => (
                            <RoomCard key={room.id} item={room} theme={theme} onPress={() => handlePressRoom(room)} />
                        ))}
                    </View>
                )}

                {/* Tüm Odalar */}
                <View style={[styles.sectionHeader, { marginTop: 25 }]}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>Tüm Odalar</Text>
                </View>

                {exploreRooms.length === 0 ? (
                    <Text style={[styles.emptyStateText, { color: theme.icon, textAlign: 'center', marginTop: 10 }]}>
                        Keşfedilecek yeni oda bulunamadı.
                    </Text>
                ) : (
                    <View style={styles.cardsGrid}>
                        {exploreRooms.map(room => (
                            <RoomCard key={room.id} item={room} theme={theme} onPress={() => handlePressRoom(room)} />
                        ))}
                    </View>
                )}

                {/* Refresh Button */}
                {exploreRooms.length > 0 && (
                    <TouchableOpacity 
                        style={[styles.refreshButton, { backgroundColor: theme.primary }]} 
                        onPress={handleRefreshExplore}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.refreshButtonText, { color: '#000' }]}>Daha Fazla Oda Keşfet (Yenile)</Text>
                        <RefreshCcw size={16} color="#000" style={{ marginLeft: 6 }} />
                    </TouchableOpacity>
                )}
                
                <View style={{ height: 40 }} />
            </ScrollView>

            {/* Oda Kurma Modalı */}
            <Modal animationType="fade" transparent={true} visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
                <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalView, { backgroundColor: theme.card, borderColor: theme.border }]}>
                            <Text style={[styles.modalTitle, { color: theme.text }]}>Yeni Çalışma Odası</Text>

                            <TextInput
                                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
                                placeholder="Oda Adı (Örn: Matematik Çalıştay)"
                                placeholderTextColor={theme.icon}
                                value={newRoomName}
                                onChangeText={setNewRoomName}
                            />

                            <TextInput
                                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background, marginBottom: 25 }]}
                                placeholder="Açıklama (İsteğe bağlı)"
                                placeholderTextColor={theme.icon}
                                value={newRoomDescription}
                                onChangeText={setNewRoomDescription}
                            />

                            <View style={styles.switchRow}>
                                <Text style={[styles.switchLabel, { color: theme.text }]}>Gizli Kalsın (Davetiyeli/PIN)</Text>
                                <Switch value={isPrivate} onValueChange={setIsPrivate} trackColor={{ false: theme.border, true: theme.accent }} />
                            </View>

                            {isPrivate && (
                                <TextInput
                                    style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
                                    placeholder="4 Haneli PIN Belirle"
                                    placeholderTextColor={theme.icon}
                                    value={pin}
                                    onChangeText={setPin}
                                    keyboardType="numeric"
                                    maxLength={4}
                                    secureTextEntry
                                />
                            )}

                            <View style={styles.modalButtons}>
                                <TouchableOpacity style={[styles.modalButton, { backgroundColor: theme.border }]} onPress={() => setModalVisible(false)}>
                                    <Text style={[styles.modalButtonText, { color: theme.text }]}>İptal</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.modalButton, { backgroundColor: theme.primary }]} onPress={handleCreateRoom}>
                                    <Text style={[styles.modalButtonText, { color: '#000' }]}>Oluştur</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>

            {/* PIN Giriş Modalı */}
            <Modal animationType="fade" transparent={true} visible={joinModalVisible} onRequestClose={() => setJoinModalVisible(false)}>
                <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                    <View style={styles.modalOverlay}>
                        <View style={[styles.modalView, { backgroundColor: theme.card, borderColor: theme.border }]}>
                            <Text style={[styles.modalTitle, { color: theme.text }]}>Özel Odaya Giriş</Text>
                            <Text style={{ color: theme.icon, marginBottom: 15, textAlign: 'center' }}>Lütfen oda sahibinden aldığınız 4 haneli PIN kodunu girin.</Text>

                            <TextInput
                                style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background, textAlign: 'center', fontSize: 24, letterSpacing: 5 }]}
                                placeholder="****"
                                placeholderTextColor={theme.icon}
                                value={joinPin}
                                onChangeText={setJoinPin}
                                keyboardType="numeric"
                                maxLength={4}
                                secureTextEntry
                            />

                            <View style={styles.modalButtons}>
                                <TouchableOpacity style={[styles.modalButton, { backgroundColor: theme.border }]} onPress={() => setJoinModalVisible(false)}>
                                    <Text style={[styles.modalButtonText, { color: theme.text }]}>İptal</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.modalButton, { backgroundColor: theme.primary }]} onPress={handleJoinPrivateRoom}>
                                    <Text style={[styles.modalButtonText, { color: '#000' }]}>Giriş</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { padding: 20, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    title: { fontSize: 20, fontWeight: 'bold' },
    createButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, gap: 5 },
    createButtonText: { fontWeight: 'bold', fontSize: 14 },
    scrollContainer: { padding: 15 },
    sectionHeader: { marginBottom: 12, marginLeft: 5 },
    sectionTitle: { fontSize: 18, fontWeight: '700' },
    cardsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    roomCard: { 
        width: '48%', 
        padding: 12, 
        marginBottom: 15, 
        borderRadius: 16, 
        borderWidth: 1, 
        shadowColor: '#000', 
        shadowOffset: { width: 0, height: 1 }, 
        shadowOpacity: 0.05, 
        shadowRadius: 5, 
        elevation: 1 
    },
    roomThemeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
    emojiText: { fontSize: 20 },
    roomInfo: { flex: 1 },
    roomName: { fontSize: 15, fontWeight: '700', marginBottom: 6 },
    roomDetails: { flexDirection: 'row', alignItems: 'center' },
    roomDetailText: { fontSize: 11, fontWeight: '500' },
    refreshButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 14, borderRadius: 20, marginTop: 10, alignSelf: 'center', paddingHorizontal: 20 },
    refreshButtonText: { fontSize: 15, fontWeight: 'bold' },
    emptyStateBox: { padding: 20, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    emptyStateIcon: { fontSize: 32, marginBottom: 10 },
    emptyStateText: { fontSize: 14, textAlign: 'center', lineHeight: 20, opacity: 0.8 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalView: { width: '85%', borderRadius: 20, padding: 20, borderWidth: 1 },
    modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
    input: { borderWidth: 1, borderRadius: 12, padding: 15, fontSize: 16, marginBottom: 15 },
    switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15, paddingHorizontal: 5 },
    switchLabel: { fontSize: 16, fontWeight: '500' },
    modalButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 15, marginTop: 10 },
    modalButton: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
    modalButtonText: { fontWeight: 'bold', fontSize: 16 },
});
