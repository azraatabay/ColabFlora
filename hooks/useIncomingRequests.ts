import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';
import { socialActions } from '../services/socialActions';

export interface IncomingRequest {
    id: string;
    senderId: string;
    receiverId: string;
    status: string;
    timestamp: any;
    senderData?: {
        displayName: string;
        photoURL: string | null;
    };
}

/**
 * Gelen Arkadaşlık İsteklerini Dinleyen Hook
 * - pending durumundaki istekleri getirir.
 * - Her istek için gönderen kişinin bilgilerini çeker.
 */
export const useIncomingRequests = () => {
    const [requests, setRequests] = useState<IncomingRequest[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!auth.currentUser) {
            setRequests([]);
            setLoading(false);
            return;
        }

        const q = query(
            collection(db, 'friendships'),
            where('receiverId', '==', auth.currentUser.uid),
            where('status', '==', 'pending')
        );

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            const rawRequests = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as IncomingRequest));

            // Gönderenlerin bilgilerini çek (Paralel)
            const enrichedRequests = await Promise.all(
                rawRequests.map(async (req) => {
                    const userData = await socialActions.getUserPublicData(req.senderId);
                    return {
                        ...req,
                        senderData: userData ? {
                            displayName: userData.displayName,
                            photoURL: userData.photoURL
                        } : undefined
                    };
                })
            );

            setRequests(enrichedRequests);
            setLoading(false);
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [auth.currentUser]);

    return { requests, loading };
};
