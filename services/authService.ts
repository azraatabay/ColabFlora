import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendEmailVerification,
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth } from '@/firebaseConfig';
import { getUsersRef } from './database';

/**
 * Kullanıcı girişi yapar.
 * Firebase Auth emailVerified kontrolünü yapar.
 */
export const loginUser = async (email: string, password: string) => {
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;

  // Firebase Auth e-posta doğrulaması kontrolü
  if (!user.emailVerified) {
    await signOut(auth);
    throw { code: 'auth/not-verified', message: 'E-posta adresiniz henüz doğrulanmamış. Lütfen e-posta kutunuzu kontrol edin.' };
  }

  return userCredential;
};

/**
 * Kullanıcı kaydı oluşturur, Firestore'a kaydeder ve doğrulama e-postası gönderir.
 */
export const registerUser = async (
  email: string,
  password: string,
  username: string,
  birthDate?: string,
  phone?: string,
) => {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;
  const uid = user.uid;

  // 1. Kullanıcı verisini Firestore'a yaz
  const usersRef = getUsersRef();
  const refinedDocRef = doc(usersRef, uid);
  
  await setDoc(refinedDocRef, {
    uid,
    username: username.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
    totalFlora: 0,
    totalWater: 0,
    isVerified: false,
    ...(birthDate ? { birthDate } : {}),
    ...(phone ? { phone: phone.trim() } : {}),
    // @ts-ignore
    createdAt: serverTimestamp(),
  });

  // 2. Firebase Auth doğrulama e-postası gönder
  await sendEmailVerification(user);
  console.log(`[AUTH] Doğrulama e-postası gönderildi: ${email}`);

  return { userCredential };
};

/**
 * Doğrulama e-postasını tekrar gönderir.
 */
export const resendVerificationEmail = async () => {
  const user = auth.currentUser;
  if (!user) throw new Error('Kullanıcı bulunamadı.');
  await sendEmailVerification(user);
  console.log(`[AUTH] Doğrulama e-postası tekrar gönderildi: ${user.email}`);
};

/**
 * Kullanıcı çıkışı yapar.
 */
export const logoutUser = async () => {
  return await signOut(auth);
};
