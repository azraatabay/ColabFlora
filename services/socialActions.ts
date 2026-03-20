import { 
    doc, 
    setDoc, 
    deleteDoc,
    updateDoc, 
    getDoc, 
    serverTimestamp, 
    increment,
    collection,
    query,
    where,
    onSnapshot
} from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';

export const socialActions = {
    /**
     * Arkadaşlık İsteğini Kabul Et
     * - Durumu 'accepted' yapar.
     * - Her iki kullanıcının friendCount değerini 1 artırır.
     */
    async acceptFriendRequest(requestId: string, senderId: string, receiverId: string) {
        try {
            // 1. Arkadaşlık durumunu güncelle
            const friendshipRef = doc(db, 'friendships', requestId);
            await updateDoc(friendshipRef, {
                status: 'accepted',
                acceptedAt: serverTimestamp()
            });

            // 2. friendCount değerlerini artır
            await updateDoc(doc(db, 'users', senderId), {
                friendCount: increment(1)
            });

            await updateDoc(doc(db, 'users', receiverId), {
                friendCount: increment(1)
            });

            console.log("Arkadaşlık kabul edildi ve sayaçlar artırıldı.");
        } catch (error) {
            console.error("acceptFriendRequest Hatası:", error);
            throw error;
        }
    },

    /**
     * Arkadaşlık İsteğini Reddet/Sil
     */
    async rejectFriendRequest(requestId: string) {
        try {
            await deleteDoc(doc(db, 'friendships', requestId));
            console.log("Arkadaşlık isteği reddedildi/silindi.");
        } catch (error) {
            console.error("rejectFriendRequest Hatası:", error);
            throw error;
        }
    },

    /**
     * Kullanıcı Bilgilerini Getir (displayName, photoURL vb.)
     */
    async getUserPublicData(uid: string) {
        try {
            const userSnap = await getDoc(doc(db, 'users', uid));
            if (userSnap.exists()) {
                const data = userSnap.data();
                return {
                    uid,
                    displayName: data.displayName || 'İsimsiz Kullanıcı',
                    photoURL: data.photoURL || null,
                    username: data.username || ''
                };
            }
            return null;
        } catch (error) {
            console.error("getUserPublicData Hatası:", error);
            return null;
        }
    },

    /**
     * Mesajlaşma Odasını Al veya Oluştur
     * - Alfabetik chatId oluşturur (uid1_uid2).
     * - Gerekirse mesaj dokümanını başlatır.
     */
    async getOrCreateChatRoom(uid1: string, uid2: string) {
        const chatId = [uid1, uid2].sort().join('_');
        const chatRef = doc(db, 'messages', chatId);

        try {
            const chatSnap = await getDoc(chatRef);
            if (!chatSnap.exists()) {
                await setDoc(chatRef, {
                    participants: [uid1, uid2],
                    createdAt: serverTimestamp(),
                    lastMessage: ""
                });
                console.log("Yeni sohbet odası oluşturuldu:", chatId);
            }
            return chatId;
        } catch (error) {
            console.error("getOrCreateChatRoom Hatası:", error);
            throw error;
        }
    },

    /**
     * Gelen Arkadaşlık İsteklerini Dinle (Realtime)
     */
    listenToIncomingRequests(callback: (requests: any[]) => void) {
        if (!auth.currentUser) return () => {};
        
        const q = query(
            collection(db, 'friendships'),
            where('receiverId', '==', auth.currentUser.uid),
            where('status', '==', 'pending')
        );

        return onSnapshot(q, (snapshot) => {
            const requests = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            callback(requests);
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });
    }
};
