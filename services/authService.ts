import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { setDoc, serverTimestamp } from 'firebase/firestore';
import { auth } from '@/firebaseConfig';
import { getUsersRef } from './database';

/**
 * Kullanıcı girişi yapar.
 */
export const loginUser = async (email: string, password: string) => {
  return await signInWithEmailAndPassword(auth, email, password);
};

/**
 * Kullanıcı kaydı oluşturur ve başlangıç (totalFlora: 0, totalWater: 0) değerleriyle Firestore'a kaydeder.
 */
export const registerUser = async (email: string, password: string, username: string) => {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  const uid = userCredential.user.uid;

  // users koleksiyonuna ekle (converter destekli fonksiyonumuzla)
  const usersRef = getUsersRef();
  const newUserDocRef = usersRef.doc(uid); // tip güvenli ref, altını çizebilirse doc(usersRef, uid) kullanılır yeni versiyonda

  // Modular SDK için doc(collectionRef, id) doğru sentakstır, ondan emin olmak için:
  import { doc } from 'firebase/firestore';
  const refinedDocRef = doc(getUsersRef(), uid);
  
  await setDoc(refinedDocRef, {
    uid,
    username: username.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
    totalFlora: 0,
    totalWater: 0,
    // @ts-ignore (Field değerlerini tam karşılamak için, eklendiği an Timestamp'e dönüşür)
    createdAt: serverTimestamp(),
  });

  return userCredential;
};

/**
 * Kullanıcı çıkışı yapar.
 */
export const logoutUser = async () => {
  return await signOut(auth);
};
