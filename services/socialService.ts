import { 
    collection, 
    doc, 
    setDoc, 
    deleteDoc, 
    updateDoc, 
    arrayUnion,
    arrayRemove, 
    query, 
    where, 
    orderBy, 
    onSnapshot, 
    addDoc, 
    serverTimestamp,
    getDoc,
    limit,
    getDocs,
    increment
} from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';

export interface UserStats {
    totalMinutes: number;
    dayOfWeek: string;
}

export const socialService = {
    // Friend Requests
    async sendFriendRequest(targetUid: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;

        try {
            const q1 = query(collection(db, 'friendships'), where('senderId', '==', currentUid), where('receiverId', '==', targetUid));
            const q2 = query(collection(db, 'friendships'), where('senderId', '==', targetUid), where('receiverId', '==', currentUid));
            
            const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
            
            let existingDoc = null;
            if (!snap1.empty) existingDoc = snap1.docs[0];
            else if (!snap2.empty) existingDoc = snap2.docs[0];

            if (existingDoc) {
                const status = existingDoc.data().status;
                if (status === 'accepted') throw new Error('Bu kullanıcı ile zaten arkadaşsınız.');
                if (status === 'pending') throw new Error('Zaten bekleyen bir arkadaşlık isteği var.');
            }

            // İstek At
            const friendshipId = `${currentUid}_${targetUid}`;
            await setDoc(doc(db, 'friendships', friendshipId), {
                senderId: currentUid,
                receiverId: targetUid,
                status: 'pending',
                createdAt: serverTimestamp()
            });

            // Bildirim Oluştur (İstek Gönderildi)
            const currentUserDoc = await getDoc(doc(db, 'users', currentUid));
            const senderName = currentUserDoc.exists() ? (currentUserDoc.data()?.username || 'Kullanıcı') : 'Kullanıcı';
            
            await addDoc(collection(db, 'users', targetUid, 'notifications'), {
                type: 'request',
                senderId: currentUid,
                senderName: senderName,
                requestId: friendshipId,
                status: 'unread',
                timestamp: serverTimestamp()
            });
        } catch (error) {
            console.error("sendFriendRequest Hatası:", error);
            throw error;
        }
    },

    async acceptFriendRequest(requestId: string, senderId: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;
        
        // 1. Arkadaşlığı Kabul Et
        await updateDoc(doc(db, 'friendships', requestId), {
            status: 'accepted'
        });

        // 2. Kabul edildiğine dair bildirim gönder
        const currentUserDoc = await getDoc(doc(db, 'users', currentUid));
        const senderName = currentUserDoc.exists() ? (currentUserDoc.data()?.username || 'Kullanıcı') : 'Kullanıcı';
        
        await addDoc(collection(db, 'users', senderId, 'notifications'), {
            type: 'accepted',
            senderId: currentUid,
            senderName: senderName,
            status: 'unread',
            timestamp: serverTimestamp()
        });
    },

    async declineFriendRequest(requestId: string) {
        await deleteDoc(doc(db, 'friendships', requestId));
    },

    async markNotificationAsRead(notificationId: string) {
        if (!auth.currentUser) return;
        await updateDoc(doc(db, 'users', auth.currentUser.uid, 'notifications', notificationId), {
            status: 'read'
        });
    },

    async removeFriend(targetUid: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;
        
        const q1 = query(collection(db, 'friendships'), where('senderId', '==', currentUid), where('receiverId', '==', targetUid));
        const q2 = query(collection(db, 'friendships'), where('senderId', '==', targetUid), where('receiverId', '==', currentUid));
        
        const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
        snap1.docs.forEach(d => deleteDoc(d.ref));
        snap2.docs.forEach(d => deleteDoc(d.ref));
    },

    // Blocking
    async blockUser(targetUid: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;

        // Birlikteki aktif arkadaşlık bağlantılarını yok et
        const q1 = query(collection(db, 'friendships'), where('senderId', '==', currentUid), where('receiverId', '==', targetUid));
        const q2 = query(collection(db, 'friendships'), where('senderId', '==', targetUid), where('receiverId', '==', currentUid));
        
        const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
        snap1.docs.forEach(d => deleteDoc(d.ref));
        snap2.docs.forEach(d => deleteDoc(d.ref));

        // Sadece current kullanıcının blockedUsers dizisine ekle
        await updateDoc(doc(db, 'users', currentUid), {
            blockedUsers: arrayUnion(targetUid)
        });
    },

    // Messaging
    async sendMessage(receiverUid: string, text: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;
        const chatId = [currentUid, receiverUid].sort().join('_');

        // Update or create the main chat document with unreadCount and lastMessage
        // We use setDoc with merge: true so it creates it if it doesn't exist
        await setDoc(doc(db, 'chats', chatId), {
            participants: [currentUid, receiverUid],
            unreadCounts: {
                [receiverUid]: increment(1) // Increment unread count for the receiver
            },
            lastMessage: text,
            lastMessageTime: serverTimestamp(),
            lastSenderId: currentUid
        }, { merge: true });

        // Add the actual message to the subcollection
        await addDoc(collection(db, 'chats', chatId, 'messages'), {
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
            collection(db, 'chats', chatId, 'messages'),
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

    async markChatAsRead(otherUid: string) {
        if (!auth.currentUser) return;
        const currentUid = auth.currentUser.uid;
        const chatId = [currentUid, otherUid].sort().join('_');

        // Reset the unread count for the current user
        await setDoc(doc(db, 'chats', chatId), {
            unreadCounts: {
                [currentUid]: 0 // Reset to 0 when read
            }
        }, { merge: true });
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
    },

    // Room Management
    async updateRoomDescription(roomId: string, description: string) {
        if (!auth.currentUser) return;
        await updateDoc(doc(db, 'rooms', roomId), { description });
    },

    async assignAdmin(roomId: string, targetUid: string) {
        if (!auth.currentUser) return;
        await updateDoc(doc(db, 'rooms', roomId), {
            admins: arrayUnion(targetUid)
        });
    },

    async removeAdmin(roomId: string, targetUid: string) {
        if (!auth.currentUser) return;
        await updateDoc(doc(db, 'rooms', roomId), {
            admins: arrayRemove(targetUid)
        });
    },

    async kickUserFromRoom(roomId: string, targetUid: string) {
        if (!auth.currentUser) return;
        const roomRef = doc(db, 'rooms', roomId);
        
        await updateDoc(roomRef, { members: arrayRemove(targetUid) });
        
        const memberDocRef = doc(db, 'rooms', roomId, 'members', targetUid);
        await deleteDoc(memberDocRef).catch(e => console.log('Member already deleted from subcollection'));
    },

    async deleteRoom(roomId: string) {
        if (!auth.currentUser) return;
        await deleteDoc(doc(db, 'rooms', roomId));
    }
};
