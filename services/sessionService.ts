import { collection, addDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig'; // Config dosyasının yolu

export const saveFocusSession = async (focusedMinutes: number, plantType: string) => {
    try {
        // "sessions" adlı koleksiyona yeni bir doküman (kayıt) ekliyoruz
        const docRef = await addDoc(collection(db, 'sessions'), {
            focusedMinutes: focusedMinutes,
            plantType: plantType,
            date: new Date().toISOString(), // Güncel tarih ve saat
            // İleride buraya userId: 'kullanıcı_idsi' eklenebilir
        });

        console.log("Seans başarıyla kaydedildi! ID: ", docRef.id);
        return true;
    } catch (error) {
        console.error("Seans kaydedilirken hata oluştu: ", error);
        return false;
    }
};
