import { useState, useEffect } from 'react';
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';

export interface WeeklyStat {
    day: string;
    hours: string;
}

const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

export const useWeeklyStudy = (userId: string | undefined) => {
    const [stats, setStats] = useState<WeeklyStat[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!userId) return;

        const sessionsRef = collection(db, 'studySessions', userId, 'sessions');
        // Ideally we'd filter by date range, but here we take last 7 docs
        const q = query(sessionsRef, orderBy('__name__', 'desc'), limit(7));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                date: doc.id,
                totalMinutes: doc.data().totalMinutes || 0,
                dayOfWeek: doc.data().dayOfWeek || ''
            }));

            // Map to the format expected by UI
            const formattedStats = data.reverse().map(item => {
                const hours = Math.floor(item.totalMinutes / 60);
                const minutes = item.totalMinutes % 60;
                let hourStr = hours > 0 ? `${hours}s ` : '';
                let minStr = `${minutes}dk`;
                
                return {
                    day: item.dayOfWeek,
                    hours: hourStr + minStr
                };
            });

            // Fill missing days if needed (optional, for now just show what we have)
            setStats(formattedStats);
            setLoading(false);
        }, (error) => {
            console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
        });

        return () => unsubscribe();
    }, [userId]);

    return { stats, loading };
};
