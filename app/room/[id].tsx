import React, { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, FlatList, Alert, ImageBackground, Image, TextInput, KeyboardAvoidingView, Platform, LayoutAnimation, UIManager, ScrollView, Modal, Dimensions, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Users, Play, ChevronUp, ChevronDown, MessageSquare, Sprout, Award, Send, Lock, Plus, ShoppingBag, Package, Droplets, X, CheckCircle2, ChevronLeft, MoreVertical } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSocialStore, RoomUser, SharedPlant } from '@/store/useSocialStore';
import { doc, collection, onSnapshot, addDoc, updateDoc, increment, serverTimestamp, setDoc, deleteDoc, query, orderBy, where, arrayUnion, arrayRemove, getDocs } from 'firebase/firestore';
import { db, auth } from '@/firebaseConfig';
import { useEconomyStore } from '@/store/useEconomyStore';
import { AppText } from '@/components/AppText';
import { SocialFeed } from '@/components/SocialFeed';
import { socialService } from '@/services/socialService';
import { useOnboardingStore } from '@/store/useOnboardingStore';
import { OnboardingOverlay } from '@/components/OnboardingOverlay';
import { useOnboardingTarget } from '@/hooks/useOnboardingTarget';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// --- Plant image maps (same as personal garden) ---
const PLANT_IMAGES: Record<string, Record<number, any>> = {
    tulip: {
        1: require('../../assets/images/Lale_1.png'), 2: require('../../assets/images/Lale_2.png'),
        3: require('../../assets/images/Lale_3.png'), 4: require('../../assets/images/Lale_4.png'),
        5: require('../../assets/images/Lale_5.png'), 6: require('../../assets/images/Lale_5.png'),
    },
    rose: {
        1: require('../../assets/images/gül_1.png'), 2: require('../../assets/images/gül_2.png'),
        3: require('../../assets/images/gül_3.png'), 4: require('../../assets/images/gül_4.png'),
        5: require('../../assets/images/gül_5.png'), 6: require('../../assets/images/gül_5.png'),
    },
    daffodil: {
        1: require('../../assets/images/Nergis_1.png'), 2: require('../../assets/images/Nergis_2.png'),
        3: require('../../assets/images/Nergis_3.png'), 4: require('../../assets/images/Nergis_4.png'),
        5: require('../../assets/images/Nergis_5.png'), 6: require('../../assets/images/Nergis_5.png'),
    },
    hyacinth: {
        1: require('../../assets/images/Sümbül_1.png'), 2: require('../../assets/images/Sümbül_2.png'),
        3: require('../../assets/images/Sümbül_3.png'), 4: require('../../assets/images/Sümbül_4.png'),
        5: require('../../assets/images/Sümbül_5.png'), 6: require('../../assets/images/Sümbül_5.png'),
    },
    cactus: {
        1: require('../../assets/images/Kaktüs_1.png'), 2: require('../../assets/images/Kaktüs_2.png'),
        3: require('../../assets/images/Kaktüs_3.png'), 4: require('../../assets/images/Kaktüs_4.png'),
        5: require('../../assets/images/Kaktüs_5.png'), 6: require('../../assets/images/Kaktüs_5.png'),
    },
    daisy: {
        1: require('../../assets/images/Papatya_1.png'), 2: require('../../assets/images/Papatya_2.png'),
        3: require('../../assets/images/Papatya_3.png'), 4: require('../../assets/images/Papatya_4.png'),
        5: require('../../assets/images/Papatya_5.png'), 6: require('../../assets/images/Papatya_5.png'),
    },
    mushroom: {
        1: require('../../assets/images/Mantar_1.png'), 2: require('../../assets/images/Mantar_2.png'),
        3: require('../../assets/images/Mantar_3.png'), 4: require('../../assets/images/Mantar_4.png'),
        5: require('../../assets/images/Mantar_5.png'), 6: require('../../assets/images/Mantar_5.png'),
    },
};

const PLANT_NAMES: Record<string, string> = {
    tulip: 'Lale', rose: 'Gül', daffodil: 'Nergis', hyacinth: 'Sümbül',
    cactus: 'Kaktüs', daisy: 'Papatya', mushroom: 'Mantar',
};

// Slot positions for shared garden (scattered naturally)
const SLOT_POSITIONS = [
    { left: 30, bottom: 60 }, { left: '50%', bottom: 100 }, { right: 30, bottom: 50 },
    { left: 50, bottom: 180 }, { right: 60, bottom: 200 }, { left: '30%', bottom: 260 },
];

// --- Memoized Member Row Component ---
interface MemberRowProps {
    item: RoomUser;
    isExpanded: boolean;
    onToggle: (id: string) => void;
    onWorkTogether: (userId: string, userName: string) => void;
    currentUid: string;
    theme: typeof Colors.light;
    isMember: boolean;
    onProfilePress: (userId: string) => void;
    roomOwnerId: string;
    roomAdmins: string[];
    onOptionsPress: (item: RoomUser) => void;
}

const MemberRow = React.memo(({ item, isExpanded, onToggle, onWorkTogether, currentUid, theme, isMember, onProfilePress, roomOwnerId, roomAdmins, onOptionsPress }: MemberRowProps) => {
    // If privacy is not explicitly false, assume it is true (visible)
    const canViewGoals = item.privacyGoalsVisible !== false;
    const hasGoals = item.tasks && item.tasks.length > 0;

    const isRoomOwner = item.id === roomOwnerId;
    const isRoomAdmin = roomAdmins.includes(item.id);
    const iAmOwner = currentUid === roomOwnerId;
    const iAmAdmin = roomAdmins.includes(currentUid);

    const canKick = (iAmOwner && !isRoomOwner) || (iAmAdmin && !isRoomOwner && !isRoomAdmin && item.id !== currentUid);
    const canAssignAdmin = iAmOwner && !isRoomOwner && item.id !== currentUid;

    const showOptions = (canKick || canAssignAdmin) && item.id !== currentUid;

    const handleOptionsPress = () => {
        onOptionsPress(item);
    };

    return (
        <View style={[styles.userCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.userCardInner}>
                {showOptions && isMember && (
                    <TouchableOpacity onPress={handleOptionsPress} style={{ padding: 10, marginRight: 5 }}>
                        <MoreVertical size={20} color={theme.icon} />
                    </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.userInfo} onPress={() => onProfilePress(item.id)} activeOpacity={0.7}>
                    <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
                        <AppText style={styles.avatarText}>{item.name.charAt(0)}</AppText>
                    </View>
                    <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                            <AppText style={[styles.userName, { color: theme.text }]}>
                                {item.name} {item.id === currentUid && '(Sen)'}
                            </AppText>
                            {isRoomOwner && (
                                <View style={[styles.roleBadge, { backgroundColor: theme.primary + '30' }]}>
                                    <AppText style={[styles.roleText, { color: theme.primary }]}>Oda Sahibi</AppText>
                                </View>
                            )}
                            {isRoomAdmin && !isRoomOwner && (
                                <View style={[styles.roleBadge, { backgroundColor: theme.tint + '30' }]}>
                                    <AppText style={[styles.roleText, { color: theme.tint }]}>Yönetici</AppText>
                                </View>
                            )}
                        </View>
                        <AppText style={[styles.workMinutes, { color: theme.icon }]}>
                            Bugün: {item.workMinutes >= 60 ? `${Math.floor(item.workMinutes / 60)} saat ${item.workMinutes % 60} dk` : `${item.workMinutes || 0} dk`} {item.isFocusing ? ' · 🎯 Odaklanıyor' : ''}
                        </AppText>
                    </View>
                </TouchableOpacity>
                <View style={styles.userActions}>
                    {item.id !== currentUid && isMember && (
                        <TouchableOpacity style={[styles.actionButton, { backgroundColor: theme.primary }]} onPress={() => onWorkTogether(item.id, item.name)}>
                            <Play size={20} color="#000" />
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => onToggle(item.id)} style={{ padding: 10 }}>
                        {isExpanded ? <ChevronUp size={20} color={theme.icon} /> : <ChevronDown size={20} color={theme.icon} />}
                    </TouchableOpacity>
                </View>
            </View>
            {isExpanded && (
                <View style={[styles.goalsPanel, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
                    {canViewGoals ? (
                        hasGoals ? (
                            <>
                                <AppText style={[styles.goalsPanelTitle, { color: theme.tint }]}>Günün Hedefleri</AppText>
                                {item.tasks.map((task, idx) => (
                                    <View key={task.id} style={styles.goalItem}>
                                        {task.completed ? <CheckCircle2 size={18} color={theme.accent} /> : <View style={[styles.emptyCircle, { borderColor: theme.border }]} />}
                                        <AppText style={[styles.goalText, { color: task.completed ? theme.icon : theme.text }, task.completed && { textDecorationLine: 'line-through' }]}>
                                            {idx + 1}. {task.title}
                                        </AppText>
                                    </View>
                                ))}
                            </>
                        ) : (
                            <AppText style={[styles.privacyText, { color: theme.icon, fontStyle: 'italic', paddingVertical: 8 }]}>Henüz bir hedef eklenmemiş.</AppText>
                        )
                    ) : (
                        <View style={styles.privacyNotice}>
                            <Lock size={18} color={theme.icon} />
                            <AppText style={[styles.privacyText, { color: theme.icon }]}>Bu kişinin hedefleri gizli.</AppText>
                        </View>
                    )}
                </View>
            )}
        </View>
    );
});

const EMPTY_MESSAGES: any[] = [];

export default function RoomDetailScreen() {
    const gardenTabRef = useOnboardingTarget('onboarding-room-garden');
    const chatTabRef = useOnboardingTarget('onboarding-room-chat');
    const feedTabRef = useOnboardingTarget('onboarding-room-feed');

    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const insets = useSafeAreaInsets();

    const currentUser = auth.currentUser;
    const currentUid = currentUser?.uid || 'anonymous';
    const currentName = currentUser?.displayName || 'Kullanıcı';

    const [room, setRoom] = useState<any>(null);
    const [members, setMembers] = useState<any[]>([]);
    const [membersLoading, setMembersLoading] = useState(true);
    const [groupMessages, setGroupMessages] = useState<any[]>([]);

    const isMember = useMemo(() => {
        if (!room || !room.members || !currentUid) return false;
        return room.members.includes(currentUid);
    }, [room?.members, currentUid]);

    // Handle Session Join/Leave
    useEffect(() => {
        if (!isMember || !id || !currentUid) return;

        const roomId = id as string;
        let isSessionJoined = false;

        const joinSession = async () => {
            try {
                const privacyVisible = useSocialStore.getState().privacyGoalsVisible;
                const myMemberRef = doc(db, 'rooms', roomId, 'members', currentUid);
                await setDoc(myMemberRef, {
                    name: currentName,
                    workMinutes: 0,
                    tasks: useSocialStore.getState().tasks || [],
                    isFocusing: false,
                    privacyGoalsVisible: privacyVisible,
                    joinedAt: serverTimestamp()
                }, { merge: true });

                isSessionJoined = true;
                useSocialStore.setState({ activeRoomId: roomId });
            } catch(e) { console.error("Error joining session:", e); }
        };

        joinSession();

        return () => {
            const leaveSession = async () => {
                if (!isSessionJoined) return;
                try {
                    useSocialStore.setState({ activeRoomId: null });
                    await deleteDoc(doc(db, 'rooms', roomId, 'members', currentUid));
                } catch(e) { console.error("Error leaving session:", e); }
            };
            leaveSession();
        };
    }, [isMember, id, currentUid, currentName]);

    useEffect(() => {
        if (!id || !auth.currentUser) return;

        const roomId = id as string;

        // 1. Room Data
        const roomRef = doc(db, 'rooms', roomId);
        const unsubRoom = onSnapshot(roomRef, (docSnap) => {
            if (docSnap.exists()) {
                setRoom({ id: docSnap.id, ...docSnap.data() });
            }
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        // 3. Messages
        const messagesRef = collection(db, 'rooms', roomId, 'messages');
        const qMessages = query(messagesRef, orderBy('timestamp', 'asc'));
        const unsubMessages = onSnapshot(qMessages, (snapshot) => {
            const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            setGroupMessages(msgs);
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        return () => {
            unsubRoom();
            unsubMessages();
        };
    }, [id, currentUser]);

    // 2. Members from Global Users Collection
    useEffect(() => {
        if (!room?.members || room.members.length === 0) {
            setMembers([]);
            setMembersLoading(false);
            return;
        }

        const chunkArray = (arr: any[], size: number) => {
            return Array.from({ length: Math.ceil(arr.length / size) }, (v, i) =>
                arr.slice(i * size, i * size + size)
            );
        };

        const chunks = chunkArray(room.members, 10);
        const unsubs: (() => void)[] = [];
        let allMembersMap = new Map();

        setMembersLoading(true);

        try {
            chunks.forEach((chunk) => {
                const qUsers = query(collection(db, 'users'), where('__name__', 'in', chunk));
                const unsub = onSnapshot(qUsers, (snapshot) => {
                    snapshot.docs.forEach(docSnap => {
                        const data = docSnap.data();
                        allMembersMap.set(docSnap.id, {
                            id: docSnap.id,
                            name: data.username || data.displayName || 'Kullanıcı',
                            workMinutes: data.dailyFocusTime || 0,
                            isFocusing: false,
                            privacyGoalsVisible: data.privacyGoalsVisible !== false
                        });
                    });
                    setMembers(Array.from(allMembersMap.values()));
                    setMembersLoading(false);
                }, (error) => {
                    console.error("Üye profilleri çekme hatası:", error);
                    setMembersLoading(false);
                });
                unsubs.push(unsub);
            });
        } catch (error) {
            console.error("Üye profilleri çekme hatası:", error);
            setMembersLoading(false);
        }

        return () => {
            unsubs.forEach(unsub => unsub());
        };
    }, [room?.members]);

    // Enhanced Members State with real-time tasks
    const [enhancedMembers, setEnhancedMembers] = useState<any[]>([]);

    useEffect(() => {
        if (!members || members.length === 0) {
            setEnhancedMembers([]);
            return;
        }

        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const unsubs: (() => void)[] = [];
        let runningMembers = [...members];

        members.forEach((member, index) => {
            const todosRef = collection(db, 'users', member.id, 'todos');
            // Fetch completed and uncompleted tasks for today (since Date object or string used?)
            // We will fetch all and filter client side if date string format is unknown, or rely on active ones.
            const unsub = onSnapshot(todosRef, (todoSnap) => {
                const todayString = new Date().toISOString().split('T')[0];
                const memberTasks = todoSnap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .filter((task: any) => task.date === todayString || (task.createdAt && task.createdAt.toDate && task.createdAt.toDate() >= todayStart));
                
                // Update the specific member in the running array
                runningMembers = runningMembers.map(m => m.id === member.id ? { ...m, tasks: memberTasks } : m);
                setEnhancedMembers([...runningMembers]);
            }, (error) => {
                console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
            });
            unsubs.push(unsub);
        });

        return () => unsubs.forEach(fn => fn());
    }, [members]);

    const ownedSeeds = useEconomyStore((state) => state.ownedSeeds);
    const userWater = useEconomyStore((state) => state.water);

    const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'main' | 'garden' | 'chat' | 'feed'>('main');
    const [chatText, setChatText] = useState('');
    const [selectedPlant, setSelectedPlant] = useState<SharedPlant | null>(null);
    const [showInventoryModal, setShowInventoryModal] = useState(false);
    const flatListRef = useRef<FlatList>(null);

    // Room Onboarding
    const hasSeenRoomOnboarding = useOnboardingStore((s) => s.hasSeenRoomOnboarding);
    const isRoomOnboardingActive = useOnboardingStore((s) => s.isRoomOnboardingActive);
    const startRoomOnboarding = useOnboardingStore((s) => s.startRoomOnboarding);
    const loadOnboardingState = useOnboardingStore((s) => s.loadOnboardingState);

    // Oda verisi yüklendikten sonra, daha önce görmediyse tanıtımı başlat.
    // loadOnboardingState async tamamlanırsa ve hasSeenRoomOnboarding true olursa
    // cleanup otomatik timer'ı iptal eder → eski kullanıcılar tanıtımı görmez.
    useEffect(() => {
        loadOnboardingState();
    }, []);

    useEffect(() => {
        if (!isMember || hasSeenRoomOnboarding) return;
        const timer = setTimeout(() => {
            setIsMenuOpen(true);
            startRoomOnboarding();
        }, 800);
        return () => clearTimeout(timer);
    }, [isMember, hasSeenRoomOnboarding]);
    
    // Room Management State
    const [isEditingDesc, setIsEditingDesc] = useState(false);
    const [tempDesc, setTempDesc] = useState('');
    const [optionsModalVisible, setOptionsModalVisible] = useState(false);
    const [selectedMemberOpts, setSelectedMemberOpts] = useState<any>(null);

    const iAmOwner = currentUid === room?.createdBy;
    const iAmAdmin = room?.admins?.includes(currentUid);
    const canEditDesc = iAmOwner || iAmAdmin;

    const handleSaveDesc = async () => {
        if (!id) return;
        try {
            await socialService.updateRoomDescription(id as string, tempDesc.trim());
            setIsEditingDesc(false);
        } catch (e) {
            Alert.alert('Hata', 'Açıklama güncellenemedi.');
        }
    };

    const handleAssignAdmin = useCallback(async (userId: string) => {
        if (!id) return;
        await socialService.assignAdmin(id as string, userId);
    }, [id]);

    const handleRemoveAdmin = useCallback(async (userId: string) => {
        if (!id) return;
        await socialService.removeAdmin(id as string, userId);
    }, [id]);

    const handleKickUser = useCallback(async (userId: string) => {
        if (!id) return;
        await socialService.kickUserFromRoom(id as string, userId);
    }, [id]);

    const handleDeleteRoom = useCallback(async () => {
        if (!id) return;
        await socialService.deleteRoom(id as string);
        router.push('/(tabs)/groups');
    }, [id, router]);

    const handleOpenOptions = useCallback((member: any) => {
        setSelectedMemberOpts(member);
        setOptionsModalVisible(true);
    }, []);

    // Build leaderboard from waterContributions + planted seeds
    const leaderboard = useMemo(() => {
        if (!room || !room.sharedPlants) return [];
        const totals: Record<string, { name: string; water: number; seeds: number; seedTypes: string[] }> = {};
        room.sharedPlants.forEach((plant: any) => {
            // Track planter
            if (!totals[plant.plantedBy]) totals[plant.plantedBy] = { name: plant.plantedByName, water: 0, seeds: 0, seedTypes: [] };
            totals[plant.plantedBy].seeds += 1;
            const typeName = PLANT_NAMES[plant.type] || plant.type;
            if (!totals[plant.plantedBy].seedTypes.includes(typeName)) totals[plant.plantedBy].seedTypes.push(typeName);
            // Track waterers
            (plant.waterContributions || []).forEach((c: any) => {
                if (!totals[c.userId]) totals[c.userId] = { name: c.userName, water: 0, seeds: 0, seedTypes: [] };
                totals[c.userId].water += c.amount;
            });
        });
        return Object.entries(totals)
            .map(([userId, data]) => ({ userId, ...data }))
            .sort((a, b) => b.water - a.water)
            .slice(0, 5);
    }, [room?.sharedPlants]);

    const handleToggleExpand = useCallback((userId: string) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpandedUserId(prev => prev === userId ? null : userId);
    }, []);

    const handleWorkTogether = useCallback((userId: string, userName: string) => {
        if (userId === currentUid) return;
        Alert.alert("Birlikte Çalışma İsteği", `${userName} ile beraber çalışmak istiyor musunuz?`, [
            { text: "İptal", style: "cancel" },
            { text: "Evet", onPress: () => { Alert.alert("İstek Kabul Edildi!", "Senkronize Pomodoro başlatılıyor..."); router.navigate('/pomodoro'); } }
        ]);
    }, [router, currentUid]);

    const handleSendMessage = useCallback(async () => {
        if (chatText.trim() && id) {
            try {
                await addDoc(collection(db, 'rooms', id as string, 'messages'), {
                    text: chatText.trim(),
                    senderId: currentUid,
                    senderName: currentName,
                    timestamp: serverTimestamp()
                });
                setChatText('');
                setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
            } catch (e) { console.error("Error sending message:", e); }
        }
    }, [chatText, id, currentUid, currentName]);

    const handlePlantSlotPress = useCallback(() => {
        if (ownedSeeds.length > 0) {
            setShowInventoryModal(true);
        } else {
            Alert.alert("Tohum Yok", "Envanterinde ekilecek tohum yok. Market'e yönlendiriliyorsun.", [
                { text: "İptal", style: "cancel" },
                { text: "Market'e Git", onPress: () => router.push('/(tabs)/market') }
            ]);
        }
    }, [ownedSeeds, router]);

    const handlePlantSeed = useCallback(async (seedId: string) => {
        if (!id || !room) return;
        const seed = ownedSeeds.find((s: any) => s.id === seedId);
        if (!seed) return;

        // Remove seed from inventory
        useEconomyStore.setState((es) => ({
            ownedSeeds: es.ownedSeeds.filter(s => s.id !== seedId),
        }));

        const newPlant = {
            id: Math.random().toString(),
            type: seed.type,
            plantedBy: currentUid,
            plantedByName: currentName,
            waterAmount: 0,
            growthStage: 1,
            waterContributions: [],
        };

        const currentPlants = room.sharedPlants || [];
        await updateDoc(doc(db, 'rooms', id as string), {
            sharedPlants: [...currentPlants, newPlant]
        });

        setShowInventoryModal(false);
        Alert.alert("🌱 Dikildi!", "Tohumun ortak bahçeye ekildi.");
    }, [id, room, currentUid, currentName, ownedSeeds]);

    const handleWaterPlant = useCallback(async (plantId: string) => {
        if (!id || !room) return;
        if (userWater < 5) {
            Alert.alert("Yetersiz Su", "Sulama için en az 5 su gerekiyor.");
            return;
        }

        const plantIndex = (room.sharedPlants || []).findIndex((p: any) => p.id === plantId);
        if (plantIndex === -1) return;

        const plant = room.sharedPlants[plantIndex];
        if (plant.growthStage >= 6) return;

        // Deduct water
        useEconomyStore.setState((es) => ({ water: es.water - 5 }));

        const newWaterAmount = plant.waterAmount + 5;
        let newStage = 1;
        if (newWaterAmount >= 230) newStage = 6;
        else if (newWaterAmount >= 150) newStage = 5;
        else if (newWaterAmount >= 90) newStage = 4;
        else if (newWaterAmount >= 50) newStage = 3;
        else if (newWaterAmount >= 20) newStage = 2;

        let newContributions = [...(plant.waterContributions || [])];
        const existingContribIndex = newContributions.findIndex((c: any) => c.userId === currentUid);
        if (existingContribIndex >= 0) {
            newContributions[existingContribIndex].amount += 5;
        } else {
            newContributions.push({ userId: currentUid, userName: currentName, amount: 5 });
        }

        const updatedPlant = {
            ...plant,
            waterAmount: newWaterAmount,
            growthStage: newStage,
            waterContributions: newContributions
        };

        const newSharedPlants = [...room.sharedPlants];
        newSharedPlants[plantIndex] = updatedPlant;

        await updateDoc(doc(db, 'rooms', id as string), {
            sharedPlants: newSharedPlants,
            totalWater: increment(5)
        });

        if (plant.growthStage < 6 && newStage >= 6) {
           useEconomyStore.getState().addFlora(20);
           Alert.alert("🎉 Tam Büyüme!", "Bu bitki tamamen büyüdü! Odanın tüm üyelerine 20 Flora ödül verildi.", [{ text: "Harika!" }]);
        }

        setSelectedPlant(null);
    }, [id, room, userWater, currentUid, currentName]);

    const handleJoinRoom = useCallback(async () => {
        if (!auth.currentUser || !room || !id) return;
        
        const currentMembersCount = room.members?.length || 0;
        if (currentMembersCount >= 25) {
            Alert.alert('Kapasite Dolu', 'Bu oda maksimum 25 kişilik kapasiteye ulaşmıştır.');
            return;
        }

        try {
            const qMyRooms = query(
                collection(db, 'rooms'),
                where('members', 'array-contains', currentUid)
            );
            const snapshot = await getDocs(qMyRooms);
            if (snapshot.size >= 5) {
                Alert.alert('Hata', 'En fazla 5 odaya katılabilirsiniz.');
                return;
            }

            await updateDoc(doc(db, 'rooms', id as string), {
                members: arrayUnion(currentUid)
            });
            
            Alert.alert('Başarılı', 'Odaya başarıyla katıldınız!');
        } catch (error) {
            console.error('Error joining room manually:', error);
            Alert.alert('Hata', 'Odaya katılırken bir sorun oluştu.');
        }
    }, [room, id, currentUid]);

    if (!room) {
        return (
            <View style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center' }]}>
                <AppText style={{ color: theme.text, textAlign: 'center' }}>Oda bulunamadı.</AppText>
            </View>
        );
    }

    const renderMemberItem = ({ item }: { item: RoomUser }) => (
        <MemberRow 
            item={item} isExpanded={expandedUserId === item.id} onToggle={handleToggleExpand} 
            onWorkTogether={handleWorkTogether} currentUid={currentUid} theme={theme} isMember={isMember} 
            onProfilePress={(userId) => router.push(`/profile/${userId}` as any)} 
            roomOwnerId={room?.createdBy} roomAdmins={room?.admins || []}
            onOptionsPress={handleOpenOptions}
        />
    );

    // Number of empty slots available (max 6 total slots minus existing plants)
    const emptySlots = Math.max(0, SLOT_POSITIONS.length - (room.sharedPlants || []).length);

    return (
        <>
        <KeyboardAvoidingView style={[styles.container, { backgroundColor: theme.background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
            {activeTab !== 'garden' && (
                <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border, paddingTop: Math.max(insets.top, 16) + 10 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 10 }}>
                        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12, padding: 4 }}>
                            <ChevronLeft size={28} color={theme.text} />
                        </TouchableOpacity>
                        <AppText style={styles.emojiText}>{room.theme}</AppText>
                        <View style={{ marginLeft: 12, flex: 1 }}>
                            <AppText style={[styles.title, { color: theme.text }]} numberOfLines={1}>{room.name}</AppText>
                            {room.description && <AppText style={[styles.description, { color: theme.icon }]} numberOfLines={1}>{room.description}</AppText>}
                        </View>
                    </View>
                    <View style={styles.activeUsersBadge}>
                        <Users size={16} color={theme.primary} style={{ marginRight: 5 }} />
                        <AppText style={[styles.activeUsersText, { color: theme.text }]}>{room.members?.length || 0} Kişi</AppText>
                    </View>
                </View>
            )}

            {/* ===================== MEMBERS TAB ===================== */}
            {activeTab === 'main' && (
                membersLoading ? (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
                        <ActivityIndicator size="large" color={theme.primary} />
                        <AppText style={{ color: theme.icon, marginTop: 15 }}>Üyeler yükleniyor...</AppText>
                    </View>
                ) : (
                    <FlatList
                        data={enhancedMembers}
                        keyExtractor={item => item.id}
                        contentContainerStyle={styles.listContainer}
                        renderItem={renderMemberItem}
                        extraData={expandedUserId}
                        ListHeaderComponent={
                            <View style={[styles.descriptionBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                                    <AppText style={[styles.descriptionLabel, { color: theme.tint, marginBottom: 0 }]}>Açıklama</AppText>
                                    {canEditDesc && !isEditingDesc && isMember && (
                                        <TouchableOpacity onPress={() => { setTempDesc(room.description || ''); setIsEditingDesc(true); }}>
                                            <AppText style={{ color: theme.primary, fontSize: 13, fontWeight: 'bold' }}>Düzenle</AppText>
                                        </TouchableOpacity>
                                    )}
                                </View>
                                {isEditingDesc ? (
                                    <View>
                                        <TextInput
                                            style={[{ borderWidth: 1, borderColor: theme.border, marginBottom: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, color: theme.text, backgroundColor: theme.background }]}
                                            value={tempDesc}
                                            onChangeText={setTempDesc}
                                            multiline
                                        />
                                        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
                                            <TouchableOpacity onPress={() => setIsEditingDesc(false)} style={{ padding: 6 }}>
                                                <AppText style={{ color: theme.icon, fontWeight: 'bold' }}>İptal</AppText>
                                            </TouchableOpacity>
                                            <TouchableOpacity onPress={handleSaveDesc} style={{ backgroundColor: theme.primary, paddingVertical: 6, paddingHorizontal: 15, borderRadius: 8 }}>
                                                <AppText style={{ color: '#000', fontWeight: 'bold' }}>Kaydet</AppText>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ) : (
                                    <AppText style={[styles.descriptionText, { color: room.description ? theme.text : theme.icon }]}>
                                        {room.description || 'Bu odanın açıklaması bulunmuyor.'}
                                    </AppText>
                                )}
                            </View>
                        }
                        ListEmptyComponent={
                            <View style={[styles.emptyMembersBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
                                <AppText style={styles.emptyMembersIcon}>👥</AppText>
                                <AppText style={[styles.emptyMembersText, { color: theme.icon }]}>Bu odada henüz kimse yok.</AppText>
                            </View>
                        }
                    />
                )
            )}

            {/* ===================== GARDEN TAB ===================== */}
            {activeTab === 'garden' && (
                <View style={styles.container}>
                    <ImageBackground source={require('@/assets/images/bahce_zemin.png')} style={StyleSheet.absoluteFillObject} resizeMode="cover" />

                    {/* Clean Header — text directly on sky */}
                    <View style={[styles.cleanHeader, { paddingTop: Math.max(insets.top, 16) + 10 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'center' }}>
                            <TouchableOpacity onPress={() => router.back()} style={{ position: 'absolute', left: 0, padding: 5 }}>
                                <ChevronLeft size={28} color="#2d3a28" />
                            </TouchableOpacity>
                            <View style={{ alignItems: 'center' }}>
                                <AppText style={styles.cleanHeaderTitle} numberOfLines={1}>{room.name} Bahçesi</AppText>
                                <AppText style={styles.cleanHeaderStats} numberOfLines={1}>
                                    {enhancedMembers.length} Üye  |  {room.totalWater || 0} L Su  |  {(room.sharedPlants || []).length} Tohum
                                </AppText>
                            </View>
                        </View>
                    </View>

                    {/* Market & Envanter Buttons */}
                    <View style={styles.gardenTopButtons}>
                        <TouchableOpacity style={styles.gardenActionBtn} onPress={() => router.push('/(tabs)/market')} activeOpacity={0.8}>
                            <View style={styles.gardenActionBtnInner}>
                                <ShoppingBag size={18} color="#4a6741" />
                                <AppText style={styles.gardenActionBtnText}>Market</AppText>
                            </View>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.gardenActionBtn} onPress={handlePlantSlotPress} activeOpacity={0.8}>
                            <View style={styles.gardenActionBtnInner}>
                                <Package size={18} color="#4a6741" />
                                <AppText style={styles.gardenActionBtnText}>Envanter</AppText>
                            </View>
                        </TouchableOpacity>
                    </View>

                    {/* Leaderboard — top-left, compact, under Market */}
                    <View style={styles.leaderboardOverlay}>
                        <AppText style={styles.leaderboardTitle}>🏆 Oda Liderlik Tablosu</AppText>
                        {leaderboard.length === 0 ? (
                            <AppText style={{ fontSize: 11, color: '#888', textAlign: 'center' }}>Henüz katkı yok</AppText>
                        ) : (
                            leaderboard.map((entry, idx) => (
                                <View key={entry.userId} style={styles.leaderboardRow}>
                                    <View style={styles.leaderboardRank}>
                                        <AppText style={styles.leaderboardRankText}>{idx + 1}</AppText>
                                    </View>
                                    <AppText style={styles.leaderboardName} numberOfLines={1}>{entry.name}</AppText>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <AppText style={styles.leaderboardScoreText}>{entry.water}L 💧</AppText>
                                        <AppText style={styles.leaderboardSeedText}>
                                            {entry.seeds > 0 ? `${entry.seeds} Tohum (${entry.seedTypes.join(', ')})` : '0 Tohum'}
                                        </AppText>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>

                    {/* Garden Elements: Dynamic Plants + Empty Slots */}
                    <View style={styles.gardenElements}>
                        {(room.sharedPlants || []).map((plant: any, idx: number) => {
                            const pos = SLOT_POSITIONS[idx % SLOT_POSITIONS.length];
                            const plantImages = PLANT_IMAGES[plant.type];
                            const stage = Math.min(plant.growthStage, 6);
                            const imageSource = plantImages ? plantImages[stage] || plantImages[1] : null;
                            return (
                                <TouchableOpacity key={plant.id} style={[styles.plantNode, pos as any]} onPress={() => setSelectedPlant(plant)} activeOpacity={0.8}>
                                    {imageSource && <Image source={imageSource} style={styles.sharedPlantImage} resizeMode="contain" />}
                                    <AppText style={styles.plantLabel}>{PLANT_NAMES[plant.type] || plant.type}</AppText>
                                </TouchableOpacity>
                            );
                        })}

                        {Array.from({ length: Math.min(emptySlots, 3) }).map((_, idx) => {
                            const posIdx = (room.sharedPlants || []).length + idx;
                            const pos = SLOT_POSITIONS[posIdx % SLOT_POSITIONS.length];
                            return (
                                <TouchableOpacity key={`slot-${idx}`} style={[styles.plantNode, pos as any]} onPress={handlePlantSlotPress} activeOpacity={0.7}>
                                    <View style={styles.emptySlot}>
                                        <Plus size={24} color="rgba(74, 103, 65, 0.5)" />
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            )}

            {/* ===================== CHAT TAB ===================== */}
            {activeTab === 'chat' && (
                <View style={styles.chatContainer}>
                    <FlatList
                        ref={flatListRef} data={groupMessages} keyExtractor={item => item.id}
                        contentContainerStyle={styles.chatList}
                        renderItem={({ item }) => {
                            const isMe = item.senderId === currentUid;
                            return (
                                <View style={[styles.messageBubble, isMe ? [styles.myMessage, { backgroundColor: theme.accent }] : [styles.otherMessage, { backgroundColor: theme.card }]]}>
                                    {!isMe && <AppText style={[styles.messageSender, { color: theme.primary }]}>{enhancedMembers.find(m => m.id === item.senderId)?.name || item.senderName || 'Kullanıcı'}</AppText>}
                                    <AppText style={[styles.messageText, { color: isMe ? '#FFF' : theme.text }]}>{item.text}</AppText>
                                </View>
                            );
                        }}
                    />
                    <View style={[styles.chatInputContainer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
                        <TextInput style={[styles.chatInput, { color: theme.text, backgroundColor: theme.background }]} placeholder="Mesaj yaz..." placeholderTextColor={theme.icon} value={chatText} onChangeText={setChatText} onSubmitEditing={handleSendMessage} />
                        <TouchableOpacity style={[styles.sendButton, { backgroundColor: theme.primary }]} onPress={handleSendMessage}>
                            <Send size={20} color="#000" />
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {activeTab === 'feed' && <SocialFeed roomId={id as string} />}

            {/* ===================== PLANT DETAIL MODAL ===================== */}
            <Modal visible={selectedPlant !== null} transparent animationType="slide" onRequestClose={() => setSelectedPlant(null)}>
                {selectedPlant && (
                    <TouchableOpacity 
                        style={styles.modalOverlay}
                        activeOpacity={1}
                        onPress={() => setSelectedPlant(null)}
                    >
                        <TouchableOpacity 
                            activeOpacity={1}
                            style={[styles.modalSheet, { backgroundColor: theme.card }]}
                            onPress={() => {}}
                        >
                            <TouchableOpacity style={styles.modalClose} onPress={() => setSelectedPlant(null)}>
                                <X size={22} color={theme.text} />
                            </TouchableOpacity>

                            {/* Plant image */}
                            {PLANT_IMAGES[selectedPlant.type] && (
                                <Image
                                    source={PLANT_IMAGES[selectedPlant.type][Math.min(selectedPlant.growthStage, 6)] || PLANT_IMAGES[selectedPlant.type][1]}
                                    style={{ width: 100, height: 120, alignSelf: 'center', marginBottom: 15 }}
                                    resizeMode="contain"
                                />
                            )}

                            <AppText style={[styles.modalTitle, { color: theme.text }]}>{PLANT_NAMES[selectedPlant.type] || selectedPlant.type}</AppText>
                            <AppText style={[styles.modalSubtitle, { color: theme.icon }]}>Seviye {selectedPlant.growthStage}/6 · {selectedPlant.waterAmount} 💧</AppText>

                            {/* Progress bar */}
                            <View style={[styles.progressBarBg, { backgroundColor: theme.border }]}>
                                <View style={[styles.progressBarFill, { width: `${Math.min((selectedPlant.waterAmount / 230) * 100, 100)}%`, backgroundColor: theme.accent }]} />
                            </View>

                            {/* Planter info */}
                            <View style={[styles.infoRow, { borderColor: theme.border }]}>
                                <AppText style={[styles.infoLabel, { color: theme.icon }]}>Eken</AppText>
                                <AppText style={[styles.infoValue, { color: theme.text }]}>{selectedPlant.plantedByName}</AppText>
                            </View>

                            {/* Contributors */}
                            <AppText style={[styles.contribTitle, { color: theme.text }]}>Katkıda Bulunanlar</AppText>
                            {selectedPlant.waterContributions.length === 0 ? (
                                <AppText style={{ color: theme.icon, fontSize: 13, fontStyle: 'italic' }}>Henüz kimse sulamadı.</AppText>
                            ) : (
                                selectedPlant.waterContributions.map((c, idx) => (
                                    <View key={idx} style={styles.contribRow}>
                                        <AppText style={[styles.contribName, { color: theme.text }]}>{c.userName}</AppText>
                                        <AppText style={[styles.contribAmount, { color: theme.accent }]}>{c.amount} 💧</AppText>
                                    </View>
                                ))
                            )}

                            {/* Water button */}
                            {selectedPlant.growthStage < 6 && (
                                <TouchableOpacity style={[styles.waterButton, { backgroundColor: theme.accent }]} onPress={() => handleWaterPlant(selectedPlant.id)}>
                                    <Droplets size={20} color="#FFF" />
                                    <AppText style={styles.waterButtonText}>Sula (5 💧)</AppText>
                                </TouchableOpacity>
                            )}
                            {selectedPlant.growthStage >= 6 && (
                                <View style={[styles.fullyGrownBadge, { backgroundColor: `${theme.primary}20` }]}>
                                    <AppText style={[styles.fullyGrownText, { color: theme.primary }]}>🌸 Tam Büyümüş!</AppText>
                                </View>
                            )}
                        </TouchableOpacity>
                    </TouchableOpacity>
                )}
            </Modal>

            {/* ===================== INVENTORY MODAL ===================== */}
            <Modal visible={showInventoryModal} transparent animationType="slide" onRequestClose={() => setShowInventoryModal(false)}>
                <TouchableOpacity 
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setShowInventoryModal(false)}
                >
                    <TouchableOpacity 
                        activeOpacity={1}
                        style={[styles.modalSheet, { backgroundColor: theme.card }]}
                        onPress={() => {}}
                    >
                        <TouchableOpacity style={styles.modalClose} onPress={() => setShowInventoryModal(false)}>
                            <X size={22} color={theme.text} />
                        </TouchableOpacity>
                        <AppText style={[styles.modalTitle, { color: theme.text }]}>Envanter — Tohum Seç</AppText>
                        <AppText style={[styles.modalSubtitle, { color: theme.icon, marginBottom: 15 }]}>Ortak bahçeye ekmek istediğin tohumu seç</AppText>

                        {ownedSeeds.length === 0 ? (
                            <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                                <AppText style={{ color: theme.icon }}>Envanteriniz boş.</AppText>
                                <TouchableOpacity style={[styles.waterButton, { backgroundColor: theme.primary, marginTop: 15 }]} onPress={() => { setShowInventoryModal(false); router.push('/(tabs)/market'); }}>
                                    <ShoppingBag size={18} color="#FFF" />
                                    <AppText style={styles.waterButtonText}>Market'e Git</AppText>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <ScrollView style={{ maxHeight: 300 }}>
                                {ownedSeeds.map(seed => (
                                    <TouchableOpacity key={seed.id} style={[styles.seedRow, { borderColor: theme.border }]} onPress={() => handlePlantSeed(seed.id)}>
                                        {PLANT_IMAGES[seed.type] && (
                                            <Image source={PLANT_IMAGES[seed.type][1]} style={{ width: 40, height: 50 }} resizeMode="contain" />
                                        )}
                                        <AppText style={[styles.seedName, { color: theme.text }]}>{PLANT_NAMES[seed.type] || seed.type}</AppText>
                                        <View style={[styles.plantBtn, { backgroundColor: theme.accent }]}>
                                            <AppText style={{ color: '#FFF', fontWeight: 'bold', fontSize: 13 }}>Dik</AppText>
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        )}
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>

            {/* ===================== MEMBER OPTIONS MODAL ===================== */}
            {selectedMemberOpts && (
                <Modal visible={optionsModalVisible} transparent animationType="fade" onRequestClose={() => setOptionsModalVisible(false)}>
                    <TouchableOpacity 
                        style={styles.modalOverlay}
                        activeOpacity={1}
                        onPress={() => setOptionsModalVisible(false)}
                    >
                        <TouchableOpacity 
                            activeOpacity={1}
                            style={[styles.modalSheet, { backgroundColor: theme.card, minHeight: 'auto', paddingBottom: 30 }]}
                            onPress={() => {}}
                        >
                            <TouchableOpacity style={styles.modalClose} onPress={() => setOptionsModalVisible(false)}>
                                <X size={22} color={theme.text} />
                            </TouchableOpacity>
                            <AppText style={[styles.modalTitle, { color: theme.text }]}>{selectedMemberOpts.name}</AppText>
                            <AppText style={[styles.modalSubtitle, { color: theme.icon, marginBottom: 20 }]}>Lütfen bir işlem seçin</AppText>
                            
                            {(() => {
                                const isRoomOwner = selectedMemberOpts.id === room?.createdBy;
                                const isRoomAdmin = room?.admins?.includes(selectedMemberOpts.id);
                                const canKick = (iAmOwner && !isRoomOwner) || (iAmAdmin && !isRoomOwner && !isRoomAdmin && selectedMemberOpts.id !== currentUid);
                                const canAssignAdmin = iAmOwner && !isRoomOwner && selectedMemberOpts.id !== currentUid;

                                return (
                                    <>
                                        {canKick && (
                                            <TouchableOpacity 
                                                style={[styles.menuItem, { borderBottomColor: theme.border, paddingVertical: 16 }]} 
                                                onPress={() => {
                                                    handleKickUser(selectedMemberOpts.id);
                                                    setOptionsModalVisible(false);
                                                }}
                                            >
                                                <AppText style={[styles.menuItemText, { color: '#EF4444', marginLeft: 0 }]}>Odadan Çıkar</AppText>
                                            </TouchableOpacity>
                                        )}
                                        {canAssignAdmin && (
                                            <TouchableOpacity 
                                                style={[styles.menuItem, { borderBottomColor: theme.border, paddingVertical: 16 }]} 
                                                onPress={() => {
                                                    if (isRoomAdmin) handleRemoveAdmin(selectedMemberOpts.id);
                                                    else handleAssignAdmin(selectedMemberOpts.id);
                                                    setOptionsModalVisible(false);
                                                }}
                                            >
                                                <AppText style={[styles.menuItemText, { color: theme.text, marginLeft: 0 }]}>
                                                    {isRoomAdmin ? 'Yöneticilikten Al' : 'Yönetici Yap'}
                                                </AppText>
                                            </TouchableOpacity>
                                        )}
                                    </>
                                );
                            })()}
                        </TouchableOpacity>
                    </TouchableOpacity>
                </Modal>
            )}

            {/* ===================== GUEST MODE BUTTON ===================== */}
            {!isMember && (
                <View style={{ position: 'absolute', bottom: 30, left: 0, right: 0, alignItems: 'center' }}>
                    <TouchableOpacity 
                        style={{ backgroundColor: '#22c55e', paddingHorizontal: 40, paddingVertical: 18, borderRadius: 30, flexDirection: 'row', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 8 }}
                        onPress={handleJoinRoom}
                    >
                        <Users size={22} color="#FFF" style={{ marginRight: 10 }} />
                        <AppText style={{ color: '#FFF', fontWeight: 'bold', fontSize: 18 }}>Odaya Katıl</AppText>
                    </TouchableOpacity>
                </View>
            )}

            {/* Bottom Menu Trigger */}
            {isMember && (
                <TouchableOpacity style={[styles.menuToggle, { backgroundColor: theme.primary, elevation: isMenuOpen ? 0 : 5 }]} onPress={() => { if (isRoomOnboardingActive) return; setIsMenuOpen(!isMenuOpen); }}>
                    {isMenuOpen ? <ChevronDown color="#000" size={24} /> : <ChevronUp color="#000" size={24} />}
                    <AppText style={{ color: '#000', fontWeight: 'bold', marginLeft: 8 }}>Oda Menüsü</AppText>
                </TouchableOpacity>
            )}

            {isMember && isMenuOpen && (
                <View style={[styles.bottomSheet, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <TouchableOpacity style={styles.menuItem} onPress={() => { if (isRoomOnboardingActive) return; setActiveTab('main'); setIsMenuOpen(false); }}>
                        <Users size={20} color={theme.text} />
                        <AppText style={[styles.menuItemText, { color: theme.text }]}>Üyeler ({enhancedMembers.length})</AppText>
                    </TouchableOpacity>
                    <TouchableOpacity ref={gardenTabRef} collapsable={false} style={styles.menuItem} onPress={() => { if (isRoomOnboardingActive) return; setActiveTab('garden'); setIsMenuOpen(false); }}>
                        <Sprout size={20} color={theme.primary} />
                        <AppText style={[styles.menuItemText, { color: theme.text }]}>Ortak Bahçe & Sıralama</AppText>
                    </TouchableOpacity>
                    <TouchableOpacity ref={chatTabRef} collapsable={false} style={styles.menuItem} onPress={() => { if (isRoomOnboardingActive) return; setActiveTab('chat'); setIsMenuOpen(false); }}>
                        <MessageSquare size={20} color={theme.tint} />
                        <AppText style={[styles.menuItemText, { color: theme.text }]}>Grup Mesajı</AppText>
                    </TouchableOpacity>
                    <TouchableOpacity ref={feedTabRef} collapsable={false} style={styles.menuItem} onPress={() => { if (isRoomOnboardingActive) return; setActiveTab('feed'); setIsMenuOpen(false); }}>
                        <AppText style={{ fontSize: 20 }}>📸</AppText>
                        <AppText style={[styles.menuItemText, { color: theme.text }]}>Paylaşım Alanı</AppText>
                    </TouchableOpacity>
                    {iAmOwner && (
                        <TouchableOpacity style={styles.menuItem} onPress={() => {
                            setIsMenuOpen(false);
                            Alert.alert("Odayı Sil", "Odayı silmek istediğinize emin misiniz?", [
                                { text: "İptal", style: "cancel" },
                                { text: "Evet, Sil", onPress: handleDeleteRoom, style: "destructive" }
                            ]);
                        }}>
                            <X size={20} color="#EF4444" />
                            <AppText style={[styles.menuItemText, { color: '#EF4444' }]}>Odayı Sil</AppText>
                        </TouchableOpacity>
                    )}
                </View>
            )}
        </KeyboardAvoidingView>
        {isRoomOnboardingActive && (
            <OnboardingOverlay
                flowType="room"
                onOpenRoomMenu={() => setIsMenuOpen(true)}
            />
        )}
        </>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { padding: 20, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    emojiText: { fontSize: 36 },
    title: { fontSize: 20, fontWeight: 'bold', marginBottom: 4 },
    description: { fontSize: 13, maxWidth: 200 },
    activeUsersBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(229, 196, 135, 0.2)' },
    activeUsersText: { fontWeight: 'bold' },
    listContainer: { padding: 15, paddingBottom: 100 },
    userCard: { marginBottom: 12, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
    userCardInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15 },
    userInfo: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 15 },
    avatarText: { fontSize: 18, fontWeight: 'bold', color: '#000' },
    userName: { fontSize: 16, fontWeight: 'bold' },
    workMinutes: { fontSize: 13, marginTop: 2 },
    userActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    actionButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    goalsPanel: { paddingHorizontal: 15, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
    goalsPanelTitle: { fontSize: 14, fontWeight: '600', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
    goalItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 10 },
    emptyCircle: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5 },
    goalText: { fontSize: 15, flex: 1 },
    privacyNotice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
    privacyText: { fontSize: 14, fontStyle: 'italic', flex: 1 },
    // Garden — clean header
    cleanHeader: { position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 55, paddingBottom: 10, paddingHorizontal: 20, zIndex: 10, alignItems: 'center' },
    cleanHeaderTitle: { fontSize: 22, fontWeight: 'bold', color: '#2d3a28', textAlign: 'center', textShadowColor: 'rgba(255,255,255,0.7)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
    cleanHeaderStats: { fontSize: 13, fontWeight: '600', color: '#4a6741', textAlign: 'center', marginTop: 3, textShadowColor: 'rgba(255,255,255,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
    gardenTopButtons: { position: 'absolute', top: 100, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between', zIndex: 10 },
    gardenActionBtn: { borderRadius: 20, overflow: 'hidden' },
    gardenActionBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.55)' },
    gardenActionBtnText: { color: '#4a6741', fontWeight: '600', fontSize: 14 },
    gardenElements: { flex: 1, position: 'relative', marginTop: 150 },
    plantNode: { position: 'absolute' },
    sharedPlantImage: { width: 70, height: 85 },
    plantLabel: { fontSize: 11, fontWeight: '600', color: '#4a6741', textAlign: 'center', marginTop: 2 },
    emptySlot: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.25)', borderWidth: 1.5, borderColor: 'rgba(74, 103, 65, 0.25)', borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center',
        shadowColor: '#81C784', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 3 },
    // Leaderboard — top-left, compact pastel card
    leaderboardOverlay: { position: 'absolute', top: 140, left: 15, width: 195, backgroundColor: 'rgba(241, 248, 233, 0.88)', borderRadius: 16, padding: 10, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4 },
    leaderboardTitle: { fontSize: 12, fontWeight: 'bold', marginBottom: 8, textAlign: 'center', color: '#333' },
    leaderboardRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5, gap: 6 },
    leaderboardRank: { width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.08)', justifyContent: 'center', alignItems: 'center' },
    leaderboardRankText: { fontSize: 10, fontWeight: 'bold', color: '#333' },
    leaderboardName: { flex: 1, fontSize: 11, fontWeight: '600', color: '#333' },
    leaderboardScoreText: { fontSize: 10, fontWeight: 'bold', color: '#3B82F6' },
    leaderboardSeedText: { fontSize: 9, color: '#666', marginTop: 1 },
    // Chat
    chatContainer: { flex: 1, paddingBottom: 80 },
    chatList: { padding: 15 },
    messageBubble: { padding: 12, borderRadius: 16, marginBottom: 10, maxWidth: '80%' },
    myMessage: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
    otherMessage: { alignSelf: 'flex-start', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: 'rgba(0,0,0,0.05)' },
    messageSender: { fontSize: 12, fontWeight: 'bold', marginBottom: 4 },
    messageText: { fontSize: 15, lineHeight: 22 },
    chatInputContainer: { flexDirection: 'row', alignItems: 'center', padding: 10, borderTopWidth: 1, paddingBottom: 20 },
    chatInput: { flex: 1, minHeight: 45, borderRadius: 24, paddingHorizontal: 15, fontSize: 15 },
    sendButton: { width: 45, height: 45, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
    // Menu
    menuToggle: { position: 'absolute', bottom: 30, right: 30, flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 30, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 3.84 },
    bottomSheet: { position: 'absolute', bottom: 85, right: 30, padding: 15, borderRadius: 20, borderWidth: 1, shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.1, shadowRadius: 5, elevation: 5, zIndex: 50 },
    menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(0,0,0,0.1)' },
    menuItemText: { marginLeft: 15, fontSize: 16, fontWeight: '500' },
    // Modals
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, minHeight: 350 },
    modalClose: { position: 'absolute', top: 18, right: 18, zIndex: 10, padding: 4 },
    modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 4 },
    modalSubtitle: { fontSize: 14, marginBottom: 8 },
    progressBarBg: { height: 8, borderRadius: 4, marginVertical: 12 },
    progressBarFill: { height: 8, borderRadius: 4 },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
    infoLabel: { fontSize: 14 },
    infoValue: { fontSize: 14, fontWeight: '600' },
    contribTitle: { fontSize: 15, fontWeight: '600', marginTop: 15, marginBottom: 8 },
    contribRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
    contribName: { fontSize: 14 },
    contribAmount: { fontSize: 14, fontWeight: 'bold' },
    waterButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 16, marginTop: 20 },
    waterButtonText: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },
    fullyGrownBadge: { paddingVertical: 14, borderRadius: 16, marginTop: 20, alignItems: 'center' },
    fullyGrownText: { fontSize: 16, fontWeight: 'bold' },
    seedRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
    seedName: { flex: 1, fontSize: 16, fontWeight: '500' },
    plantBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12 },
    // Description & Empty Members
    descriptionBox: { marginBottom: 16, padding: 16, borderRadius: 16, borderWidth: 1 },
    descriptionLabel: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
    descriptionText: { fontSize: 15, lineHeight: 22 },
    emptyMembersBox: { padding: 24, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    emptyMembersIcon: { fontSize: 36, marginBottom: 10 },
    emptyMembersText: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
    roleBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
    roleText: { fontSize: 10, fontWeight: 'bold' },
});
