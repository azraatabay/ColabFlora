import { create } from 'zustand';
import { useEconomyStore } from './useEconomyStore';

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

import { auth, db } from '../firebaseConfig';
import { doc, updateDoc } from 'firebase/firestore';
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
}

export interface DirectMessage {
    id: string;
    senderId: string;
    text: string;
    timestamp: number;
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

interface SocialState {
    tasks: Task[];
    friends: Friend[];
    blockedUsers: Friend[];
    feedPosts: FeedPost[];
    groupMessages: Record<string, DirectMessage[]>;
    rooms: Room[];
    privacyGoalsVisible: boolean;

    addTask: (date: string, title: string) => void;
    toggleTask: (id: string, completed?: boolean) => void;
    removeTask: (id: string) => void;

    addFriend: (name: string) => void;
    removeFriend: (id: string) => void;
    blockUser: (user: Friend) => void;
    unblockUser: (id: string) => void;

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

// Growth stage calculator (same as personal garden)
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
    tasks: [
        { id: '1', title: 'Matematik testi çöz', completed: false, date: getTodayString() },
        { id: '2', title: 'React Native Projesine başla', completed: true, date: getTodayString() },
    ],
    friends: [
        { id: 'f1', name: 'Ayşe' },
        { id: 'f2', name: 'Ali' },
        { id: 'f3', name: 'Zeynep' }
    ],
    blockedUsers: [],
    groupMessages: {
        '1': [
            { id: 'm1', senderId: 'u1', text: 'Bugün kimler kütüphaneye gidiyor?', timestamp: Date.now() - 5000000 },
            { id: 'm2', senderId: 'u2', text: 'Ben evde çalışacağım, deneme çözeceğim.', timestamp: Date.now() - 3000000 },
        ]
    },
    feedPosts: [
        { id: 'p1', userId: 'f1', userName: 'Ayşe', content: 'Bugün ColabFlora ile 5 saat odaklanma eşiğini geçtim!', likes: 12, isLiked: false, comments: ['Harikasın!'], timestamp: Date.now() - 3600000, template: 'focus' },
        { id: 'p2', userId: 'f2', userName: 'Ali', content: 'Ortak bahçeye 50 damla su ekledim, kurumasın :)', likes: 5, isLiked: true, comments: [], timestamp: Date.now() - 7200000, template: 'water' },
    ],
    rooms: [
        {
            id: '1', name: 'YKS 2026 Tayfa', activeUsers: 14, isPrivate: false, theme: '📚', description: 'Günde en az 3 pomodoro!', totalWater: 420,
            users: [
                { id: 'u1', name: 'Ahmet', workMinutes: 150, tasks: [
                    { id: 't1', title: 'Fizik Çöz', completed: false, date: getTodayString() },
                    { id: 't2', title: '5 sayfa kitap oku', completed: true, date: getTodayString() },
                    { id: 't3', title: '2 saat matematik çalış', completed: false, date: getTodayString() },
                ] },
                { id: 'u2', name: 'Ayşe', workMinutes: 300, tasks: [] }
            ],
            sharedPlants: [
                {
                    id: 'sp1', type: 'rose', plantedBy: 'u1', plantedByName: 'Ahmet',
                    waterAmount: 95, growthStage: 4,
                    waterContributions: [
                        { userId: 'u1', userName: 'Ahmet', amount: 55 },
                        { userId: 'u2', userName: 'Ayşe', amount: 40 },
                    ]
                },
                {
                    id: 'sp2', type: 'tulip', plantedBy: 'u2', plantedByName: 'Ayşe',
                    waterAmount: 25, growthStage: 2,
                    waterContributions: [
                        { userId: 'u2', userName: 'Ayşe', amount: 20 },
                        { userId: 'u1', userName: 'Ahmet', amount: 5 },
                    ]
                },
            ]
        },
        {
            id: '2', name: 'Yazılımcılar Odak', activeUsers: 8, isPrivate: false, theme: '💻', description: 'Sessiz çalışma.', totalWater: 150,
            users: [
                { id: 'u3', name: 'Ali', workMinutes: 45, tasks: [] }
            ],
            sharedPlants: []
        },
        {
            id: '3', name: 'Gizli Grup', activeUsers: 5, isPrivate: true, pin: '1234', theme: '🌸', description: 'Sadece davetiyeli.', totalWater: 50,
            users: [],
            sharedPlants: []
        },
    ],

    togglePrivacy: () => {
        set((state) => {
            const newValue = !state.privacyGoalsVisible;
            if (state.activeRoomId && auth.currentUser) {
                // If the user is currently in a room, update their member doc in Firestore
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
    addFriend: (name) =>
        set((state) => ({
            friends: [...state.friends, { id: Math.random().toString(), name }],
        })),
    removeFriend: (id) =>
        set((state) => ({
            friends: state.friends.filter((f) => f.id !== id),
        })),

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

    // Plant a seed from user's inventory into the shared garden
    plantInSharedGarden: (roomId, seedId) => {
        const economyStore = useEconomyStore.getState();
        const seed = economyStore.ownedSeeds.find(s => s.id === seedId);
        if (!seed) return false;

        // Remove seed from inventory (without planting in personal garden)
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

    // Water a specific plant in the shared garden
    waterSharedPlant: (roomId, plantId, amount) => {
        const economyStore = useEconomyStore.getState();
        if (economyStore.water < amount) return false;

        const room = get().rooms.find(r => r.id === roomId);
        if (!room) return false;
        const plant = room.sharedPlants.find(p => p.id === plantId);
        if (!plant || plant.growthStage >= 6) return false;

        // Deduct water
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
                        // Update water contributions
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

        // Reward: If plant just reached stage 6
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

    blockUser: (user) => set((state) => ({
        blockedUsers: [...state.blockedUsers, user],
        friends: state.friends.filter(f => f.id !== user.id)
    })),

    unblockUser: (id) => set((state) => ({
        blockedUsers: state.blockedUsers.filter(u => u.id !== id)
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
