import { 
    collection, 
    doc, 
    setDoc, 
    deleteDoc, 
    updateDoc, 
    arrayUnion, 
    query, 
    where, 
    orderBy, 
    onSnapshot, 
    addDoc, 
    serverTimestamp,
    getDoc,
    limit,
    getDocs
} from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';

export interface UserStats {
    totalMinutes: number;
    dayOfWeek: string;
}

export const socialService = {
    // Friendships
    async sendFriendRequest(targetUid: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;
        const combinedId = [currentUid, targetUid].sort().join('_');

        try {
            // Kontrol Mekanizması: Zaten bir arkadaşlık dokümanı var mı?
            const friendDoc = await getDoc(doc(db, 'friendships', combinedId));
            if (friendDoc.exists()) {
                const status = friendDoc.data().status;
                if (status === 'pending') {
                    throw new Error('Zaten bekleyen bir arkadaşlık isteği var.');
                } else if (status === 'accepted') {
                    throw new Error('Bu kullanıcı ile zaten arkadaşsınız.');
                }
            }

            // Benzersiz ID ve Veri Yapısı ile oluştur
            await setDoc(doc(db, 'friendships', combinedId), {
                users: [currentUid, targetUid],
                status: 'pending',
                senderId: currentUid,
                timestamp: serverTimestamp()
            });
        } catch (error) {
            // Hata Yönetimi: Konsola detaylıca yazdır
            console.error("sendFriendRequest Hatası:", error);
            throw error;
        }
    },

    async acceptFriend(friendshipId: string) {
        await updateDoc(doc(db, 'friendships', friendshipId), {
            status: 'accepted'
        });
    },

    async removeFriend(friendshipId: string) {
        await deleteDoc(doc(db, 'friendships', friendshipId));
    },

    // Blocking
    async blockUser(targetUid: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;

        // Add to blockedUsers list
        await updateDoc(doc(db, 'users', currentUid), {
            blockedUsers: arrayUnion(targetUid)
        });

        // Also remove friendship if exists
        const combinedId = [currentUid, targetUid].sort().join('_');
        await deleteDoc(doc(db, 'friendships', combinedId));
    },

    // Messaging
    async sendMessage(receiverUid: string, text: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;
        const chatId = [currentUid, receiverUid].sort().join('_');

        await addDoc(collection(db, 'messages', chatId, 'chats'), {
            senderId: currentUid,
            receiverId: receiverUid,
            text,
            timestamp: serverTimestamp(),
            isRead: false
        });
    },

    listenToMessages(otherUid: string, callback: (messages: any[]) => void) {
        if (!auth.currentUser) return () => {};
        const currentUid = auth.currentUser.uid;
        const chatId = [currentUid, otherUid].sort().join('_');

        const q = query(
            collection(db, 'messages', chatId, 'chats'),
            orderBy('timestamp', 'asc')
        );

        return onSnapshot(q, (snapshot) => {
            const messages = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            callback(messages);
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });
    },

    // Study Requests
    async sendStudyRequest(targetUid: string) {
        if (!auth.currentUser) return;
        await addDoc(collection(db, 'studyRequests'), {
            senderId: auth.currentUser.uid,
            receiverId: targetUid,
            status: 'pending',
            timestamp: serverTimestamp()
        });
    },

    // Weekly Study Data
    async getWeeklyStudySessions(uid: string): Promise<UserStats[]> {
        const sessionsRef = collection(db, 'studySessions', uid, 'sessions');
        // Get last 7 days (this is simplified, ideally would query specific range)
        const q = query(sessionsRef, orderBy('__name__', 'desc'), limit(7));
        const querySnapshot = await getDocs(q);
        
        return querySnapshot.docs.map(doc => ({
            totalMinutes: doc.data().totalMinutes,
            dayOfWeek: doc.data().dayOfWeek
        }));
    }
};
