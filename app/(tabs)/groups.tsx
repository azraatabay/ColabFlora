import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, FlatList, TextInput, Modal, Switch, Alert, TouchableWithoutFeedback, Keyboard } from 'react-native';
import { Users, Plus, ChevronRight, Lock, Globe } from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useRouter } from 'expo-router';
import { useSocialStore } from '@/store/useSocialStore';
import { collection, onSnapshot, query, orderBy, addDoc, serverTimestamp, where, updateDoc, doc, arrayUnion } from 'firebase/firestore';
import { db, auth } from '@/firebaseConfig';

const RoomCard = React.memo(({ item, theme, onPress }: any) => {
    const memberCount = item.members?.length || 0;

    return (
        <TouchableOpacity
            style={[styles.roomCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={onPress}
            activeOpacity={0.7}
        >
            <View style={[styles.roomThemeIcon, { backgroundColor: '#F1F8E9' }]}>
                <Text style={styles.emojiText}>{item.theme}</Text>
            </View>

            <View style={styles.roomInfo}>
                <Text style={[styles.roomName, { color: theme.text }]} numberOfLines={1}>{item.name}</Text>
                <View style={styles.roomDetails}>
                    {item.isPrivate ?
                        <Lock size={12} color={theme.icon} style={{ marginRight: 4 }} /> :
                        <Globe size={12} color={theme.icon} style={{ marginRight: 4 }} />
                    }
                    <Text style={[styles.roomDetailText, { color: theme.icon, marginRight: 15 }]}>
                        {item.isPrivate ? "Özel" : "Herkese Açık"}
                    </Text>

                    <Users size={12} color={theme.icon} style={{ marginRight: 4 }} />
                    <Text style={[styles.roomDetailText, { color: theme.icon }]}>
                        {memberCount} Kişi Çalışıyor
                    </Text>
                </View>
                {item.description && <Text style={[styles.roomDesc, { color: theme.icon }]} numberOfLines={1}>{item.description}</Text>}
            </View>

            <ChevronRight size={20} color={theme.icon} />
        </TouchableOpacity>
    );
});

export default function GroupsScreen() {
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const router = useRouter();

    const { joinRoom } = useSocialStore();

    // Firebase Rooms State
    const [rooms, setRooms] = useState<any[]>([]);

    useEffect(() => {
        let unsubscribeRooms: (() => void) | null = null;

        // Auth state listener to ensure we have a user before starting room listener
        const unsubscribeAuth = auth.onAuthStateChanged((user) => {
            // Önceki oda dinleyicisini temizle
            if (unsubscribeRooms) {
                unsubscribeRooms();
                unsubscribeRooms = null;
            }

            if (user) {
                const q = query(
                    collection(db, 'rooms'),
                    orderBy('createdAt', 'desc')
                );
                
                unsubscribeRooms = onSnapshot(q, (snapshot) => {
                    const roomsData = snapshot.docs.map(doc => ({
                        id: doc.id,
                        ...doc.data()
                    }));
                    setRooms(roomsData);
                }, (error) => {
                    console.error("GroupsScreen rooms onSnapshot error:", error);
                    if (error.code === 'permission-denied') {
                        console.warn("Permission denied: Check if rules allow 'read' and 'list' on /rooms collection.");
                    } else {
                        console.error("Detailed Firestore Error:", JSON.stringify(error, null, 2));
                    }
                });
            } else {
                setRooms([]);
                console.log("GroupsScreen: No authenticated user, clearing rooms list.");
            }
        });

        return () => {
            unsubscribeAuth();
            if (unsubscribeRooms) unsubscribeRooms();
        };
    }, []);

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
        if (room.isPrivate) {
            setSelectedRoomId(room.id);
            setJoinPin('');
            setJoinModalVisible(true);
        } else {
            try {
                if (auth.currentUser?.uid) {
                    await updateDoc(doc(db, 'rooms', room.id), {
                        members: arrayUnion(auth.currentUser.uid)
                    });
                }
            } catch (error) {
                console.error("Error joining room:", error);
            }
            router.push(`/room/${room.id}` as any);
        }
    };

    const handleJoinPrivateRoom = async () => {
        if (selectedRoomId) {
            const room = rooms.find(r => r.id === selectedRoomId);
            if (room && room.pin === joinPin) {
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
        <View style={[styles.container, { backgroundColor: '#F1F8E9' }]}>
            <View style={[styles.header, { backgroundColor: theme.card }]}>
                <Text style={[styles.title, { color: theme.text }]}>Ortak Çalışma Odaları</Text>
                <TouchableOpacity
                    style={[styles.createButton, { backgroundColor: '#4a6741' }]}
                    onPress={() => setModalVisible(true)}
                >
                    <Plus size={18} color="#fff" />
                    <Text style={styles.createButtonText}>Oda Kur</Text>
                </TouchableOpacity>
            </View>

            {rooms.length === 0 ? (
                <View style={styles.emptyStateContainer}>
                    <Text style={[styles.emptyStateIcon, { fontSize: 64, marginBottom: 15 }]}>🌱</Text>
                    <Text style={[styles.emptyStateTitle, { color: theme.text }]}>Odaklanma Zamanı!</Text>
                    <Text style={[styles.emptyStateText, { color: theme.icon }]}>
                        Henüz bir odaya katılmadın. Hemen {'\n'}
                        <Text style={{ fontWeight: 'bold', color: '#4a6741' }}>+ Oda Kur</Text> butonuna tıklayarak ilk odanı oluştur!
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={rooms}
                    keyExtractor={item => item.id}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.listContainer}
                    renderItem={({ item }) => (
                        <RoomCard item={item} theme={theme} onPress={() => handlePressRoom(item)} />
                    )}
                />
            )}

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
    createButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
    listContainer: { padding: 15 },
    roomCard: { flexDirection: 'row', alignItems: 'center', padding: 15, marginBottom: 15, borderRadius: 16, backgroundColor: '#FFF', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
    roomThemeIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginRight: 15 },
    emojiText: { fontSize: 24 },
    roomInfo: { flex: 1 },
    roomName: { fontSize: 16, fontWeight: '700', marginBottom: 6, color: '#2d3a28' },
    roomDetails: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
    roomDetailText: { fontSize: 13, fontWeight: '500', color: '#888' },
    roomDesc: { fontSize: 12, marginTop: 4, color: '#aaa' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalView: { width: '85%', borderRadius: 20, padding: 20, borderWidth: 1 },
    modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
    input: { borderWidth: 1, borderRadius: 12, padding: 15, fontSize: 16, marginBottom: 15 },
    switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15, paddingHorizontal: 5 },
    switchLabel: { fontSize: 16, fontWeight: '500' },
    modalButtons: { flexDirection: 'row', justifyContent: 'space-between', gap: 15, marginTop: 10 },
    modalButton: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
    modalButtonText: { fontWeight: 'bold', fontSize: 16 },
    emptyStateContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, paddingBottom: 100 },
    emptyStateIcon: { fontSize: 72, marginBottom: 20 },
    emptyStateTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 10, textAlign: 'center' },
    emptyStateText: { fontSize: 16, textAlign: 'center', lineHeight: 24, opacity: 0.8 }
});
