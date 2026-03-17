import { doc, setDoc, updateDoc, increment, serverTimestamp, runTransaction, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/firebaseConfig';

export const gardenService = {
  /**
   * Bitki (tohum) ekme işlemi. users/{uid}/plants altına yeni bitki ekleme.
   */
  plantSeed: async (uid: string, plantType: string) => {
    try {
      const plantRef = doc(collection(db, 'users', uid, 'plants'));
      
      await setDoc(plantRef, {
        id: plantRef.id,
        type: plantType,
        level: 1,
        lastWateredAt: null,
        plantedAt: serverTimestamp()
      });
      console.log(`[gardenService] User ${uid} planted ${plantType} seed (ID: ${plantRef.id}).`);
      return plantRef.id;
    } catch (e) {
      console.error('[gardenService] plantSeed error:', e);
      throw e;
    }
  },

  /**
   * Bitkini sulama işlemi. Kullanıcının toplam suyunu düşürüp bitkinin xp'sini/seviyesini artırır.
   */
  waterPlant: async (uid: string, plantId: string, waterAmountToUse: number) => {
    try {
      const userRef = doc(db, 'users', uid);
      const plantRef = doc(db, 'users', uid, 'plants', plantId);

      await runTransaction(db, async (transaction) => {
        const userDoc = await transaction.get(userRef);
        if (!userDoc.exists()) throw new Error('User document does not exist!');
        
        const currentWater = userDoc.data()?.totalWater || 0;
        if (currentWater < waterAmountToUse) {
          throw new Error('Not enough water!');
        }

        const plantDoc = await transaction.get(plantRef);
        if (!plantDoc.exists()) throw new Error('Plant document does not exist!');

        // 1. Kullanıcı suyunu düş
        transaction.update(userRef, { totalWater: increment(-Math.abs(waterAmountToUse)) });

        // 2. Bitkinin seviyesini güncelle (Basit varsayım, gerçeğe göre seviye xp hesabı konulabilir)
        // Her 1 su birimi ile x oran xp arttırılabilir. Şimdilik level increment örneği:
        const currentLevel = plantDoc.data()?.level || 1;
        const newLevel = currentLevel < 5 ? currentLevel + 1 : 5; // Max 5

        transaction.update(plantRef, {
          level: newLevel,
          lastWateredAt: serverTimestamp()
        });

      });
      console.log(`[gardenService] User ${uid} watered plant ${plantId} with ${waterAmountToUse} water.`);
      return true;
    } catch (e) {
      console.error('[gardenService] waterPlant error:', e);
      throw e;
    }
  },

  /**
   * 5. seviyeye ulaşan bitkileri kontrol edip eksik rozetleri ekler.
   */
  checkAndAwardBadges: async (uid: string) => {
    try {
      const plantsRef = collection(db, 'users', uid, 'plants');
      const q = query(plantsRef, where('level', '==', 5));
      const querySnapshot = await getDocs(q);
      const earnedBadges: string[] = [];

      const badgesRef = collection(db, 'users', uid, 'badges');

      for (const plantDoc of querySnapshot.docs) {
        const plantData = plantDoc.data();
        const badgeName = `${plantData.type.toUpperCase()}_MASTER`;

        // Mevcut rozet var mı diye kontrol et (basitçe doküman adı olarak kullanalım)
        const badgeDocRef = doc(badgesRef, badgeName);
        const badgeDocSnap = await getDoc(badgeDocRef);

        if (!badgeDocSnap.exists()) {
          // Rozeti ver
          await setDoc(badgeDocRef, {
            id: badgeName,
            name: badgeName,
            earnedAt: serverTimestamp()
          });
          earnedBadges.push(badgeName);
          console.log(`[gardenService] User ${uid} earned badge ${badgeName}.`);
        }
      }
      return earnedBadges;
    } catch (e) {
      console.error('[gardenService] checkAndAwardBadges error:', e);
      throw e;
    }
  }
};
