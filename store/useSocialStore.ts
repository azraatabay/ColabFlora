import { create } from 'zustand';
import { useEconomyStore } from './useEconomyStore';
import { auth, db } from '../firebaseConfig';
import { 
    doc, 
    updateDoc, 
    onSnapshot, 
    collection, 
    query, 
    where, 
    getDoc,
    addDoc,
    deleteDoc,
    Unsubscribe,
    serverTimestamp
} from 'firebase/firestore';
import { socialService } from '../services/socialService';

export interface Task {
    id: string;
    title: string;
    completed: boolean;
    date: string; // YYYY-MM-DD format
}

export interface Friend {
    id: string;
    name: string;
    avatarUrl?: string;
}

export interface RoomUser {
    id: string;
    name: string;
    workMinutes: number;
    tasks: Task[];
    isFocusing?: boolean;
    privacyGoalsVisible?: boolean;
}

// --- Shared Garden types ---
export interface WaterContribution {
    userId: string;
    userName: string;
    amount: number;
}

export interface SharedPlant {
    id: string;
    type: string;
    plantedBy: string;       // userId
    plantedByName: string;
    waterAmount: number;
    growthStage: number;     // 1-6
    waterContributions: WaterContribution[];
}

export interface Room {
    id: string;
    name: string;
    activeUsers: number;
    isPrivate: boolean;
    pin?: string;
    theme: string;
    description?: string;
    users: RoomUser[];
    totalWater: number;
    sharedPlants: SharedPlant[];
    createdBy: string;
    admins?: string[];
}

export interface DirectMessage {
    id: string;
    senderId: string;
    text: string;
    timestamp: any;
}

export interface FeedPost {
    id: string;
    userId: string;
    userName: string;
    content: string;
    imageUri?: string;
    likes: number;
    isLiked: boolean;
    comments: string[];
    timestamp: number;
    template?: 'focus' | 'water' | 'none';
}

export interface PomodoroRequest {
    id: string;
    senderId: string;
    receiverId: string;
    status: 'pending' | 'accepted' | 'declined';
    duration: number;
    startTime?: string;
    senderName?: string;
}

interface SocialState {
    tasks: Task[];
    friends: Friend[];
    blockedUsers: string[]; // UID list
    feedPosts: FeedPost[];
    groupMessages: Record<string, DirectMessage[]>;
    rooms: Room[];
    privacyGoalsVisible: boolean;
    isLoading: boolean;
    isRequesting: boolean; // Arkadaşlık isteği gönderilirken loading state

    incomingPomodoroRequest: PomodoroRequest | null;
    activePomodoroSession: PomodoroRequest | null;

    // Listeners
    socialSubscriptions: Unsubscribe[];
    initSocialListeners: () => void;
    cleanupListeners: () => void;

    addTask: (date: string, title: string) => void;
    toggleTask: (id: string, completed?: boolean) => void;
    removeTask: (id: string) => void;

    removeFriend: (friendshipId: string) => Promise<void>;
    sendFriendRequest: (targetUid: string) => Promise<boolean>;
    blockUser: (targetUid: string) => Promise<void>;
    unblockUser: (targetUid: string) => Promise<void>;

    sendPomodoroRequest: (targetUid: string, duration: number) => Promise<boolean>;
    acceptPomodoroRequest: (requestId: string) => Promise<void>;
    declinePomodoroRequest: (requestId: string) => Promise<void>;
    endPomodoroSession: (requestId: string) => Promise<void>;
    stopPomodoroSession: (requestId: string) => Promise<void>;
    sessionStoppedByPartner: boolean;
    clearPartnerStop: () => void;

    togglePrivacy: () => void;
    createRoom: (room: Omit<Room, 'id' | 'activeUsers' | 'users' | 'totalWater' | 'sharedPlants'>) => void;
    joinRoom: (id: string, pin?: string) => boolean;
    waterSharedGarden: (roomId: string, amount: number) => void;

    // Shared garden actions
    plantInSharedGarden: (roomId: string, seedId: string) => boolean;
    waterSharedPlant: (roomId: string, plantId: string, amount: number) => boolean;

    addFeedPost: (content: string, template?: 'focus' | 'water' | 'none', imageUri?: string) => void;
    toggleLikePost: (postId: string) => void;
    addCommentToPost: (postId: string, comment: string) => void;

    sendMessageToRoom: (roomId: string, text: string) => void;
    activeRoomId: string | null;
    setActiveRoomId: (id: string | null) => void;
}

const getTodayString = () => new Date().toISOString().split('T')[0];

function calculateGrowthStage(waterAmount: number): number {
    if (waterAmount >= 230) return 6;
    if (waterAmount >= 150) return 5;
    if (waterAmount >= 90) return 4;
    if (waterAmount >= 50) return 3;
    if (waterAmount >= 20) return 2;
    return 1;
}

export const useSocialStore = create<SocialState>((set, get) => ({
    activeRoomId: null,
    setActiveRoomId: (id) => set({ activeRoomId: id }),
    privacyGoalsVisible: true,
    isLoading: false,
    isRequesting: false,
    incomingPomodoroRequest: null,
    activePomodoroSession: null,
    sessionStoppedByPartner: false,
    tasks: [],
    friends: [],
    blockedUsers: [],
    groupMessages: {},
    feedPosts: [],
    rooms: [],
    socialSubscriptions: [],

    initSocialListeners: () => {
        if (!auth.currentUser) return;
        const uid = auth.currentUser.uid;

        get().cleanupListeners();

        // 1. Listen to Current User's Document for Blocked Users
        const userDocRef = doc(db, 'users', uid);
        const unsubUser = onSnapshot(userDocRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                set({ blockedUsers: data.blockedUsers || [] });
            }
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        // 2. Listen to friendships where user is sender
        const sentFriendsQuery = query(collection(db, 'friendships'), where('senderId', '==', uid), where('status', '==', 'accepted'));
        // 3. Listen to friendships where user is receiver
        const receivedFriendsQuery = query(collection(db, 'friendships'), where('receiverId', '==', uid), where('status', '==', 'accepted'));

        let sentIds: string[] = [];
        let receivedIds: string[] = [];

        const fetchFriendProfiles = async () => {
            const allFriendIds = Array.from(new Set([...sentIds, ...receivedIds]));
            const friendProfiles: Friend[] = [];
            for (const friendUid of allFriendIds) {
                const friendUserDoc = await getDoc(doc(db, 'users', friendUid));
                if (friendUserDoc.exists()) {
                    friendProfiles.push({
                        id: friendUid,
                        name: friendUserDoc.data().username || 'Kullanıcı',
                        avatarUrl: friendUserDoc.data().profileImageUrl
                    });
                }
            }
            set({ friends: friendProfiles });
        };

        const unsubSent = onSnapshot(sentFriendsQuery, (snap) => {
            sentIds = snap.docs.map(doc => doc.data().receiverId);
            fetchFriendProfiles();
        }, (error) => console.log(error.message));

        const unsubReceived = onSnapshot(receivedFriendsQuery, (snap) => {
            receivedIds = snap.docs.map(doc => doc.data().senderId);
            fetchFriendProfiles();
        }, (error) => console.log(error.message));

        // 4. Incoming Pomodoro Requests
        const incomingPomodoroQuery = query(collection(db, 'pomodoro_requests'), where('receiverId', '==', uid), where('status', '==', 'pending'));
        const unsubIncomingPomodoro = onSnapshot(incomingPomodoroQuery, async (snap) => {
            if (!snap.empty) {
                const req = snap.docs[0];
                const data = req.data();
                const senderDoc = await getDoc(doc(db, 'users', data.senderId));
                set({ 
                    incomingPomodoroRequest: { 
                        id: req.id, 
                        ...data, 
                        senderName: senderDoc.exists() ? senderDoc.data().username || 'Bir arkadaşın' : 'Bir arkadaşın'
                    } as PomodoroRequest 
                });
            } else {
                set({ incomingPomodoroRequest: null });
            }
        }, (error) => console.log(error.message));

        // 4b. Listen for 'rejected' requests sent BY this user → alert them
        const rejectedQuery = query(collection(db, 'pomodoro_requests'), where('senderId', '==', uid), where('status', '==', 'rejected'));
        const unsubRejected = onSnapshot(rejectedQuery, (snap) => {
            if (!snap.empty) {
                const req = snap.docs[0];
                // Clean up so the listener doesn't fire again
                deleteDoc(req.ref).catch(() => {});
                const { Alert } = require('react-native');
                Alert.alert('İstek Reddedildi', 'Çalışma isteğiniz reddedildi.');
            }
        }, (error) => console.log(error.message));

        // 5. Active Pomodoro Session (Accepted requests where user is sender or receiver)
        // Also watches for 'stopped' status to handle synchronized stop
        const sentPomodoroQuery = query(collection(db, 'pomodoro_requests'), where('senderId', '==', uid), where('status', '==', 'accepted'));
        const receivedPomodoroQuery = query(collection(db, 'pomodoro_requests'), where('receiverId', '==', uid), where('status', '==', 'accepted'));

        // Watch for partner stopping the session
        const sentStoppedQuery = query(collection(db, 'pomodoro_requests'), where('senderId', '==', uid), where('status', '==', 'stopped'));
        const receivedStoppedQuery = query(collection(db, 'pomodoro_requests'), where('receiverId', '==', uid), where('status', '==', 'stopped'));

        const handlePartnerStop = (snap: any) => {
            if (!snap.empty) {
                // Partner stopped the session
                const req = snap.docs[0];
                deleteDoc(req.ref).catch(() => {});
                set({ activePomodoroSession: null, sessionStoppedByPartner: true });
            }
        };

        const unsubSentStopped = onSnapshot(sentStoppedQuery, handlePartnerStop, (e) => console.log(e.message));
        const unsubReceivedStopped = onSnapshot(receivedStoppedQuery, handlePartnerStop, (e) => console.log(e.message));

        const handleActivePomodoro = (snap: any) => {
            if (!snap.empty) {
                const req = snap.docs[0];
                set({ activePomodoroSession: { id: req.id, ...req.data() } as PomodoroRequest });
            } else {
                // If the session was deleted or status changed, we should probably clear it out.
                // But we don't want to clear if the OTHER query is still active. 
                // However, since a user is either sender OR receiver, if their query is empty, it's empty.
            }
        };

        // We need a combined check to clear active session if both are empty
        let isSentEmpty = true;
        let isReceivedEmpty = true;

        const checkAndClearActivePomodoro = () => {
            if (isSentEmpty && isReceivedEmpty) {
                set({ activePomodoroSession: null });
            }
        };

        const unsubSentPomodoro = onSnapshot(sentPomodoroQuery, (snap) => {
            isSentEmpty = snap.empty;
            handleActivePomodoro(snap);
            checkAndClearActivePomodoro();
        }, (error) => console.log(error.message));

        const unsubReceivedPomodoro = onSnapshot(receivedPomodoroQuery, (snap) => {
            isReceivedEmpty = snap.empty;
            handleActivePomodoro(snap);
            checkAndClearActivePomodoro();
        }, (error) => console.log(error.message));

        set({ socialSubscriptions: [unsubUser, unsubSent, unsubReceived, unsubIncomingPomodoro, unsubRejected, unsubSentPomodoro, unsubReceivedPomodoro, unsubSentStopped, unsubReceivedStopped] });
    },

    cleanupListeners: () => {
        get().socialSubscriptions.forEach(unsub => unsub());
        set({ socialSubscriptions: [] });
    },

    togglePrivacy: () => {
        set((state) => {
            const newValue = !state.privacyGoalsVisible;
            if (state.activeRoomId && auth.currentUser) {
                const memberRef = doc(db, 'rooms', state.activeRoomId, 'members', auth.currentUser.uid);
                updateDoc(memberRef, { privacyGoalsVisible: newValue }).catch(e => console.error("Error updating privacy visibility in Firestore", e));
            }
            return { privacyGoalsVisible: newValue };
        });
    },

    addTask: (date, title) =>
        set((state) => ({
            tasks: [
                ...state.tasks,
                { id: Math.random().toString(), title, date, completed: false },
            ],
        })),
    toggleTask: (id, completed) =>
        set((state) => ({
            tasks: state.tasks.map((t) =>
                t.id === id ? { ...t, completed: completed ?? !t.completed } : t
            ),
        })),
    removeTask: (id) =>
        set((state) => ({
            tasks: state.tasks.filter((t) => t.id !== id),
        })),

    sendFriendRequest: async (targetUid) => {
        set({ isRequesting: true });
        try {
            await socialService.sendFriendRequest(targetUid);
            set({ isRequesting: false });
            return true;
        } catch (error) {
            set({ isRequesting: false });
            return false;
        }
    },

    removeFriend: async (friendshipId) => {
        await socialService.removeFriend(friendshipId);
    },

    blockUser: async (targetUid) => {
        await socialService.blockUser(targetUid);
    },

    sendPomodoroRequest: async (targetUid: string, duration: number) => {
        if (!auth.currentUser) return false;
        try {
            await addDoc(collection(db, 'pomodoro_requests'), {
                senderId: auth.currentUser.uid,
                receiverId: targetUid,
                status: 'pending',
                duration: duration
            });
            return true;
        } catch (error) {
            console.error("sendPomodoroRequest error:", error);
            return false;
        }
    },
    
    acceptPomodoroRequest: async (requestId: string) => {
        try {
            await updateDoc(doc(db, 'pomodoro_requests', requestId), {
                status: 'accepted',
                startTime: new Date().toISOString()
            });
        } catch (error) {
            console.error("acceptPomodoroRequest error:", error);
        }
    },

    declinePomodoroRequest: async (requestId: string) => {
        try {
            // Set status to 'rejected' so the sender gets notified before deletion
            await updateDoc(doc(db, 'pomodoro_requests', requestId), {
                status: 'rejected'
            });
        } catch (error) {
            console.error("declinePomodoroRequest error:", error);
        }
    },

    endPomodoroSession: async (requestId: string) => {
        try {
            await deleteDoc(doc(db, 'pomodoro_requests', requestId));
            set({ activePomodoroSession: null });
        } catch (error) {
            console.error("endPomodoroSession error:", error);
        }
    },

    stopPomodoroSession: async (requestId: string) => {
        // Set status to 'stopped' so the PARTNER gets notified via their listener
        try {
            await updateDoc(doc(db, 'pomodoro_requests', requestId), {
                status: 'stopped',
                stoppedAt: serverTimestamp()
            });
            set({ activePomodoroSession: null });
        } catch (error) {
            console.error("stopPomodoroSession error:", error);
        }
    },

    clearPartnerStop: () => set({ sessionStoppedByPartner: false }),

    unblockUser: async (targetUid) => {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;
        const currentBlocks = get().blockedUsers.filter(id => id !== targetUid);
        await updateDoc(doc(db, 'users', currentUid), {
            blockedUsers: currentBlocks
        });
    },

    createRoom: (roomData) =>
        set((state) => ({
            rooms: [
                {
                    id: Math.random().toString(),
                    activeUsers: 1,
                    users: [{ id: 'me', name: 'Ben', workMinutes: 0, tasks: [] }],
                    totalWater: 0,
                    sharedPlants: [],
                    ...roomData
                },
                ...state.rooms
            ]
        })),

    joinRoom: (id, pin) => {
        const room = get().rooms.find(r => r.id === id);
        if (!room) return false;
        if (room.isPrivate && room.pin !== pin) return false;
        return true;
    },

    waterSharedGarden: (roomId, amount) => set((state) => ({
        rooms: state.rooms.map(r => r.id === roomId ? { ...r, totalWater: r.totalWater + amount } : r)
    })),

    plantInSharedGarden: (roomId, seedId) => {
        const economyStore = useEconomyStore.getState();
        const seed = economyStore.ownedSeeds.find(s => s.id === seedId);
        if (!seed) return false;

        useEconomyStore.setState((es) => ({
            ownedSeeds: es.ownedSeeds.filter(s => s.id !== seedId),
        }));

        const newPlant: SharedPlant = {
            id: Math.random().toString(),
            type: seed.type,
            plantedBy: 'me',
            plantedByName: 'Ben',
            waterAmount: 0,
            growthStage: 1,
            waterContributions: [],
        };

        set((state) => ({
            rooms: state.rooms.map(r =>
                r.id === roomId ? { ...r, sharedPlants: [...r.sharedPlants, newPlant] } : r
            )
        }));
        return true;
    },

    waterSharedPlant: (roomId, plantId, amount) => {
        const economyStore = useEconomyStore.getState();
        if (economyStore.water < amount) return false;

        const room = get().rooms.find(r => r.id === roomId);
        if (!room) return false;
        const plant = room.sharedPlants.find(p => p.id === plantId);
        if (!plant || plant.growthStage >= 6) return false;

        useEconomyStore.setState((es) => ({ water: es.water - amount }));

        const newWaterAmount = plant.waterAmount + amount;
        const newStage = calculateGrowthStage(newWaterAmount);
        const wasFullyGrown = plant.growthStage >= 6;

        set((state) => ({
            rooms: state.rooms.map(r => {
                if (r.id !== roomId) return r;
                return {
                    ...r,
                    totalWater: r.totalWater + amount,
                    sharedPlants: r.sharedPlants.map(p => {
                        if (p.id !== plantId) return p;
                        const existingContrib = p.waterContributions.find(c => c.userId === 'me');
                        const newContributions = existingContrib
                            ? p.waterContributions.map(c => c.userId === 'me' ? { ...c, amount: c.amount + amount } : c)
                            : [...p.waterContributions, { userId: 'me', userName: 'Ben', amount }];
                        return {
                            ...p,
                            waterAmount: newWaterAmount,
                            growthStage: newStage,
                            waterContributions: newContributions,
                        };
                    })
                };
            })
        }));

        if (!wasFullyGrown && newStage >= 6) {
            useEconomyStore.getState().addFlora(20);
        }

        return true;
    },

    addFeedPost: (content, template = 'none', imageUri) => set((state) => ({
        feedPosts: [
            { id: Math.random().toString(), userId: 'me', userName: 'Ben', content, imageUri, likes: 0, isLiked: false, comments: [], timestamp: Date.now(), template },
            ...state.feedPosts
        ]
    })),

    toggleLikePost: (postId) => set((state) => ({
        feedPosts: state.feedPosts.map(p => {
            if (p.id === postId) {
                return { ...p, isLiked: !p.isLiked, likes: p.isLiked ? p.likes - 1 : p.likes + 1 };
            }
            return p;
        })
    })),

    addCommentToPost: (postId, comment) => set((state) => ({
        feedPosts: state.feedPosts.map(p =>
            p.id === postId ? { ...p, comments: [...p.comments, comment] } : p
        )
    })),

    sendMessageToRoom: (roomId, text) => set((state) => {
        const currentMessages = state.groupMessages[roomId] || [];
        const newMessage: DirectMessage = {
            id: Math.random().toString(),
            senderId: 'me',
            text,
            timestamp: Date.now()
        };
        return {
            groupMessages: {
                ...state.groupMessages,
                [roomId]: [...currentMessages, newMessage]
            }
        };
    })
}));
