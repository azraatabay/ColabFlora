import {
  collection,
  doc,
  runTransaction,
  increment,
  serverTimestamp,
  updateDoc,
  deleteDoc
} from 'firebase/firestore';
import { db } from '../firebaseConfig';

export const PLANT_LEVELS: Record<string, number[]> = {
    // Common: [Level 1 req, Level 2 req, Level 3 req, Level 4 req, Level 5 req (to max)]
    tulip: [1, 2, 4, 5, 6],
    daffodil: [1, 2, 4, 5, 6],
    daisy: [1, 2, 4, 5, 6],
    
    // Rare
    mushroom: [4, 10, 18, 22, 30],
    rose: [4, 10, 18, 22, 30],
    
    // Legendary
    hyacinth: [12, 25, 40, 50, 65],
    cactus: [12, 25, 40, 50, 65],
};

export const economyService = {

  /**
   * Pomodoro bitiminde veya floranın kazanıldığı diğer durumlarda flora miktarını artır.
   */
  addFlora: async (uid: string, amount: number): Promise<boolean> => {
    try {
      const userRef = doc(db, 'users', uid);
      await updateDoc(userRef, {
        totalFlora: increment(amount)
      });
      console.log(`[economyService] User ${uid} gained ${amount} Flora.`);
      return true;
    } catch (e: any) {
      console.error('[economyService] addFlora error:', e);
      return false;
    }
  },

  /**
   * Marketten su alma işlemi. Flora miktarını düşürüp Su miktarını artıran bu işlemi tek bir updateDoc ile yap.
   */
  buyWater: async (uid: string, floraCost: number, waterAmount: number): Promise<boolean> => {
    try {
      const userRef = doc(db, 'users', uid);
      
      // Tek seferde flora azalt, water arttır (Eski inventory sistemi yerine users dokümanındaki totalWater)
      await updateDoc(userRef, {
        totalFlora: increment(-Math.abs(floraCost)),
        totalWater: increment(waterAmount)
      });
      
      console.log(`[economyService] User ${uid} bought ${waterAmount} water for ${floraCost} Flora.`);
      return true;
    } catch (e: any) {
      console.error('[economyService] buyWater error:', e);
      return false;
    }
  },

  /**
   * Marketten ürün (tohum veya su) satın alma işlemi.
   */
  buyItem: async (uid: string, itemType: string, price: number, categoryType: 'seed' | 'water'): Promise<boolean> => {
    try {
      const userRef = doc(db, 'users', uid);
      const inventoryRef = doc(db, 'users', uid, 'inventory', itemType);

      await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userRef);

        if (!userDoc.exists()) {
          throw new Error('User document does not exist!');
        }

        const currentFlora = userDoc.data().totalFlora || 0;

        if (currentFlora < price) {
          throw new Error('Insufficient Flora!');
        }

        // 1. Bakiyeyi düş
        transaction.update(userRef, { totalFlora: increment(-Math.abs(price)) });

        // 2. Envantere ürünü ekle veya varsa miktarını 1 artır, ayrıca tipini kaydet
        transaction.set(inventoryRef, { quantity: increment(1), type: categoryType }, { merge: true });
      });

      console.log(`[economyService] User ${uid} bought ${itemType} for ${price} Flora.`);
      return true;
    } catch (e: any) {
      console.error('[economyService] buyItem error:', e);
      return false; 
    }
  },

  /**
   * Envanterdeki bir ürünü satma işlemi. (Alış fiyatının yarısına)
   */
  sellItem: async (uid: string, itemType: string, originalPrice: number): Promise<boolean> => {
    try {
      const userRef = doc(db, 'users', uid);
      const inventoryRef = doc(db, 'users', uid, 'inventory', itemType);

      const sellPrice = Math.floor(originalPrice / 2);

      await runTransaction(db, async (transaction) => {
        const inventoryDoc = await transaction.get(inventoryRef);

        if (!inventoryDoc.exists()) {
            throw new Error('Item not found in inventory!');
        }

        const currentQuantity = inventoryDoc.data().quantity || 0;

        if (currentQuantity <= 0) {
           throw new Error('Not enough items to sell!');
        }

        // 1. Envanterden düş
        transaction.update(inventoryRef, { quantity: increment(-1) });

        // 2. Bakiyeye satılan tutarı (alışın yarısı) ekle
        transaction.update(userRef, { totalFlora: increment(sellPrice) });
      });

      console.log(`[economyService] User ${uid} sold ${itemType} for ${sellPrice} Flora.`);
      return true;
    } catch (e: any) {
      console.error('[economyService] sellItem error:', e);
      return false;
    }
  },

  /**
   * Envanterden tohum ekme işlemi.
   */
  plantSeed: async (uid: string, itemType: string): Promise<boolean> => {
    try {
      const inventoryRef = doc(db, 'users', uid, 'inventory', itemType);
      const gardenCollectionRef = collection(db, 'users', uid, 'garden');
      const newFlowerRef = doc(gardenCollectionRef); // Rastgele ID ile bahçe dokümanı

      await runTransaction(db, async (transaction) => {
        const inventoryDoc = await transaction.get(inventoryRef);

        if (!inventoryDoc.exists()) {
           throw new Error('Item not found in inventory!');
        }

        const currentQuantity = inventoryDoc.data().quantity || 0;

        if (currentQuantity <= 0) {
           throw new Error('Not enough seeds to plant!');
        }

        // 1. Envanterden tohumu düş
        transaction.update(inventoryRef, { quantity: increment(-1) });

        // 2. Bahçeye ek (yeni flower dokümanı)
        const progression = PLANT_LEVELS[itemType] || [2, 4, 6, 8, 10]; // fallback
        transaction.set(newFlowerRef, {
            type: itemType,
            currentLevel: 1,
            currentExp: 0,
            requiredExp: progression[0],
            maxLevel: 5,
            plantedAt: serverTimestamp(),
            isPlanted: true
        });
      });

      console.log(`[economyService] User ${uid} planted ${itemType} seed.`);
      return true;
    } catch (e: any) {
      console.error('[economyService] plantSeed error:', e);
      return false;
    }
  },

  /**
   * Bahçedeki bir çiçeği sulama / seviye atlatma işlemi. (Belirtilen miktar kadar suyu tek seferde işler)
   * Eğer çiçek max levele ulaşırsa, rozet veritabanına eklenir.
   */
  waterFlower: async (uid: string, flowerId: string, amount: number = 1): Promise<{ success: boolean; newBadge?: string }> => {
      let newlyEarnedBadge: string | undefined = undefined;
      try {
        const flowerRef = doc(db, 'users', uid, 'garden', flowerId);
        const waterRef = doc(db, 'users', uid, 'inventory', 'water');

        await runTransaction(db, async (transaction) => {
            // ALL READS MUST HAPPEN FIRST
            const waterDoc = await transaction.get(waterRef);
            const flowerDoc = await transaction.get(flowerRef);

            if (!waterDoc.exists() || (waterDoc.data().quantity || 0) < amount) {
                throw new Error('Not enough water in inventory!');
            }
            if (!flowerDoc.exists()) {
                throw new Error('Flower not found!');
            }

            const flowerData = flowerDoc.data();
            let currentLevel = flowerData.currentLevel || 1;
            let currentExp = flowerData.currentExp || 0;
            let requiredExp = flowerData.requiredExp || 2;
            const maxLevel = 5;

            // Check badge status BEFORE any writes
            const badgeId = `${flowerData.type}_rozet`;
            const badgeRef = doc(db, 'users', uid, 'badges', badgeId);
            const badgeDoc = await transaction.get(badgeRef);

            // 5. Seviyenin barı tamamen dolmuşsa etkileşimi kilitle
            if (currentLevel === maxLevel && currentExp >= requiredExp) {
                throw new Error('Flower is already at max level!');
            }

            // Calculation logic
            let remainingWater = amount;
            const progression = PLANT_LEVELS[flowerData.type] || [2, 4, 6, 8, 10];

            while (remainingWater > 0) {
                if (currentLevel >= maxLevel) {
                    currentExp = requiredExp;
                    break;
                }
                const spaceLeft = requiredExp - currentExp;
                if (remainingWater >= spaceLeft) {
                    remainingWater -= spaceLeft;
                    currentLevel += 1;
                    currentExp = 0;
                    requiredExp = progression[currentLevel - 1] || (currentLevel * 2);
                } else {
                    currentExp += remainingWater;
                    remainingWater = 0;
                }
            }

            if (currentLevel >= maxLevel) {
                currentLevel = maxLevel;
                currentExp = requiredExp;
            }

            // ALL WRITES START HERE
            transaction.update(waterRef, { quantity: increment(-amount) });
            
            transaction.update(flowerRef, { 
                currentLevel: currentLevel,
                currentExp: currentExp,
                requiredExp: requiredExp 
            });

            if (currentLevel >= maxLevel && !badgeDoc.exists()) {
                transaction.set(badgeRef, {
                    badgeId: badgeId,
                    flowerType: flowerData.type,
                    earnedAt: serverTimestamp()
                });
                newlyEarnedBadge = badgeId;
                console.log('Rozet başarıyla kazanıldı: ', flowerData.type);
            }
            
            console.log(`[economyService] User ${uid} transaction complete. New level: ${currentLevel}`);
        });

        return { success: true, newBadge: newlyEarnedBadge };
      } catch (e) {
        console.error('[economyService] waterFlower error:', e);
        return { success: false };
      }
  },

  /**
   * Bahçedeki bir çiçeği tohum ve ilerleme iadesi olmadan tamamen siler.
   */
  uprootFlower: async (uid: string, flowerId: string): Promise<boolean> => {
      try {
          const flowerRef = doc(db, 'users', uid, 'garden', flowerId);
          await deleteDoc(flowerRef);
          console.log(`[economyService] User ${uid} uprooted flower ${flowerId}.`);
          return true;
      } catch (e) {
          console.error('[economyService] uprootFlower error:', e);
          return false;
      }
  }
};
