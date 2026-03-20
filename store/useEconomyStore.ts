import { create } from 'zustand';
import { collection, doc, onSnapshot, query } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { economyService } from '../services/economyService';

export interface PlantedFlower {
    id: string; // Document ID
    type: string;
    waterAmount: number;
    growthStage: number; // 0: Tohum, 1: Filiz, vs (artık currentLevel olarak Firestore'dan geliyor)
    currentLevel?: number;
    currentExp: number;
    requiredExp: number;
    maxLevel?: number;
    isPlanted?: boolean;
}

export interface OwnedSeed {
    id: string; // Document ID (e.g. 'tulip', 'rose')
    type: string;
    quantity: number;
}

interface EconomyState {
    flora: number;
    seeds: Record<string, number>; // Geriye dönük uyumluluk için tutulabilir ama asıl ownedSeeds kullanılacak
    ownedSeeds: OwnedSeed[];
    water: number;
    plantedFlowers: PlantedFlower[];
    badges: any[];

    // Firebase Subscriptions
    subscribeToEconomy: (uid: string) => () => void; // Unsubscribe fonksiyonu döner

    // Actions (artık Firestore service'i çağırıyor)
    addFlora: (amount: number) => void; // Bu fonksiyon doğrudan state güncellediği için belki geçici kalabilir veya admin fonksiyonu olabilir
    spendFlora: (amount: number) => boolean;
    addSeed: (type: string, amount: number) => void;
    addWater: (amount: number) => void;
    spendWater: (amount: number) => boolean;

    // Firebase destekli asıl methodlar
    plantSeed: (uid: string, type: string) => Promise<boolean>;
    waterFlower: (uid: string, flowerId: string, amount: number) => Promise<{ success: boolean; newBadge?: string }>;
    uprootFlower: (uid: string, flowerId: string) => Promise<boolean>;
    buySeedToInventory: (uid: string, type: string, price: number, categoryType: 'seed' | 'water') => Promise<boolean>;
    buySeedAndPlant: (uid: string, type: string, price: number, categoryType: 'seed' | 'water') => Promise<boolean>;
    plantFromInventory: (uid: string, type: string) => Promise<boolean>;
    sellSeedFromInventory: (uid: string, type: string, originalPrice: number) => Promise<boolean>;
}

export const useEconomyStore = create<EconomyState>((set, get) => ({
    flora: 0,
    seeds: {},
    ownedSeeds: [],
    water: 10,
    plantedFlowers: [],
    badges: [],

    subscribeToEconomy: (uid: string) => {
        console.log(`[useEconomyStore] Subscribing to economy data for uid: ${uid}`);

        // 1. Flora Bakiye Dinleyicisi
        const userRef = doc(db, 'users', uid);
        const unsubUser = onSnapshot(userRef, (userDoc) => {
            if (userDoc.exists()) {
                const data = userDoc.data();
                set({ flora: data.totalFlora || 0 });
            }
        }, (error) => {
             console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        // 2. Envanter (Tohumlar ve Su vb.) Dinleyicisi
        const inventoryRef = collection(db, 'users', uid, 'inventory');
        const unsubInventory = onSnapshot(inventoryRef, (snapshot) => {
            const newOwnedSeeds: OwnedSeed[] = [];
            const newSeedsMap: Record<string, number> = {};
            let waterCount = 0;

            snapshot.forEach((docSnap) => {
                const data = docSnap.data();
                const id = docSnap.id;
                const quantity = data.quantity || 0;
                const type = data.type; // 'seed' veya 'water'

                if (quantity > 0) {
                     if (type === 'seed' || (id !== 'water' && !type)) { // Geriye dönük uyumluluk için type yoksa ama id water değilse seed say
                         newOwnedSeeds.push({
                             id: id,
                             type: id,
                             quantity: quantity
                         });
                         newSeedsMap[id] = quantity;
                     } else if (id === 'water' || type === 'water') {
                         waterCount = quantity;
                     }
                }
            });

            set({ ownedSeeds: newOwnedSeeds, seeds: newSeedsMap, water: waterCount });
        }, (error) => {
             console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        // 3. Bahçe (Ekilen Çiçekler) Dinleyicisi
        const gardenRef = collection(db, 'users', uid, 'garden');
        const unsubGarden = onSnapshot(gardenRef, (snapshot) => {
            const newPlantedFlowers: PlantedFlower[] = [];

            snapshot.forEach((docSnap) => {
                const data = docSnap.data();
                newPlantedFlowers.push({
                    id: docSnap.id,
                    type: data.type,
                    waterAmount: data.waterAmount || 0,
                    growthStage: data.currentLevel || 1, // `growthStage` yerine `currentLevel` eşleştirildi
                    currentLevel: data.currentLevel,
                    currentExp: data.currentExp || 0,
                    requiredExp: data.requiredExp || 2,
                    maxLevel: data.maxLevel,
                    isPlanted: data.isPlanted
                });
            });

            set({ plantedFlowers: newPlantedFlowers });
        }, (error) => {
             console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });
        
        // 4. Rozetler Dinleyicisi
        const badgesRef = collection(db, 'users', uid, 'badges');
        const unsubBadges = onSnapshot(badgesRef, (snapshot) => {
            const newBadges: any[] = [];
            snapshot.forEach((docSnap) => {
                newBadges.push({ id: docSnap.id, ...docSnap.data() });
            });
            set({ badges: newBadges });
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        // Component unmount olduğunda tüm listener'ları temizle
        return () => {
            console.log(`[useEconomyStore] Unsubscribing from economy data for uid: ${uid}`);
            unsubUser();
            unsubInventory();
            unsubGarden();
            unsubBadges();
        };
    },

    // Eski/Yerel geçici metotlar (istenirse backend'siz durumlar için korunabilir)
    addFlora: (amount) => set((state) => ({ flora: state.flora + amount })),
    spendFlora: (amount) => {
        const { flora } = get();
        if (flora >= amount) {
            set({ flora: flora - amount });
            return true;
        }
        return false;
    },
    addSeed: (type, amount) => set((state) => ({
        seeds: { ...state.seeds, [type]: (state.seeds[type] || 0) + amount }
    })),
    addWater: (amount) => set((state) => ({ water: state.water + amount })),
    spendWater: (amount) => {
        const { water } = get();
        if (water >= amount) {
            set({ water: water - amount });
            return true;
        }
        return false;
    },

    // ── FIREBASE BAĞLANTILI AKSİYONLAR ──

    buySeedToInventory: async (uid: string, type: string, price: number, categoryType: 'seed' | 'water') => {
        return await economyService.buyItem(uid, type, price, categoryType);
    },

    sellSeedFromInventory: async (uid: string, type: string, originalPrice: number) => {
        return await economyService.sellItem(uid, type, originalPrice);
    },

    plantFromInventory: async (uid: string, type: string) => {
        return await economyService.plantSeed(uid, type);
    },

    plantSeed: async (uid: string, type: string) => {
        // Eski plantSeed metodunun uyumluluğu için
         return await economyService.plantSeed(uid, type);
    },

    waterFlower: async (uid: string, flowerId: string, amount: number) => {
        // Not: Gerçek sulama işlemi doğrudan Firebase Transaction'a gönderilir
        return await economyService.waterFlower(uid, flowerId, amount);
    },

    uprootFlower: async (uid: string, flowerId: string) => {
        return await economyService.uprootFlower(uid, flowerId);
    },

    buySeedAndPlant: async (uid: string, type: string, price: number, categoryType: 'seed' | 'water') => {
        // 1. Önce envantere al (bakiye kontrolü vs. burada yapılır)
        const bought = await economyService.buyItem(uid, type, price, categoryType);
        if (bought) {
            // 2. Sonra envanterden ek
            if (categoryType === 'seed') {
                 return await economyService.plantSeed(uid, type);
            }
        }
        return false;
    }
}));
