import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendEmailVerification,
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/firebaseConfig';
import { getUsersRef } from './database';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Kullan\u0131c\u0131 giri\u015fi yapar.
 * Firebase Auth emailVerified kontrol\u00fcn\u00fc yapar.
 */
export const loginUser = async (email: string, password: string) => {
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  
  // Güncel durumu çekmek için reload yapıyoruz
  await auth.currentUser?.reload();
  const user = auth.currentUser || userCredential.user;

  // Firebase Auth e-posta do\u011frulamas\u0131 kontrol\u00fc
  if (!user.emailVerified) {
    // Do\u011frulama e-postas\u0131n\u0131 tekrar g\u00f6nder
    try {
      await sendEmailVerification(user, getActionCodeSettings());
    } catch (e) {
      console.warn('[AUTH] Do\u011frulama e-postas\u0131 tekrar g\u00f6nderilemedi:', e);
    }
    await signOut(auth);
    throw { code: 'auth/not-verified', email: user.email, message: 'E-posta adresiniz hen\u00fcz do\u011frulanmam\u0131\u015f.' };
  }

  return userCredential;
};

/**
 * Kullan\u0131c\u0131 kayd\u0131 olu\u015fturur, Firestore'a kaydeder ve do\u011frulama e-postas\u0131 g\u00f6nderir.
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
  await setDoc(doc(db, 'users', uid), {
    uid,
    username: username.trim().toLowerCase(),
    email: email.trim().toLowerCase(),
    friends: [],
    blockedUsers: [],
    totalFlora: 0,
    totalWater: 0,
    isVerified: false,
    has_completed_onboarding: false,
    ...(birthDate ? { birthDate } : {}),
    ...(phone ? { phone: phone.trim() } : {}),
    createdAt: serverTimestamp(),
  });

  // 2. Firebase Auth do\u011frulama e-postas\u0131 g\u00f6nder (uygulamaya geri y\u00f6nlendirme ile)
  await sendEmailVerification(user, getActionCodeSettings());
  console.log(`[AUTH] Do\u011frulama e-postas\u0131 g\u00f6nderildi: ${email}`);

  return { userCredential };
};

/**
 * Do\u011frulama e-postas\u0131n\u0131 tekrar g\u00f6nderir.
 */
export const resendVerificationEmail = async () => {
  const user = auth.currentUser;
  if (!user) throw new Error('Kullan\u0131c\u0131 bulunamad\u0131.');
  await sendEmailVerification(user, getActionCodeSettings());
  console.log(`[AUTH] Do\u011frulama e-postas\u0131 tekrar g\u00f6nderildi: ${user.email}`);
};

/**
 * Firebase do\u011frulama e-postas\u0131 i\u00e7in ActionCodeSettings.
 * handleCodeInApp: true — do\u011frulama linki uygulamay\u0131 a\u00e7ar.
 */
const getActionCodeSettings = () => ({
  url: 'https://colabflora.firebaseapp.com',
  handleCodeInApp: true,
  iOS: {
    bundleId: 'com.azraatabay.ColabFloraApp',
  },
  android: {
    packageName: 'com.azraatabay.ColabFloraApp',
    installApp: true,
  },
});

/**
 * Kullan\u0131c\u0131 \u00e7\u0131k\u0131\u015f\u0131 yapar.
 */
export const logoutUser = async () => {
  try {
    await AsyncStorage.removeItem('@colabflora_main_onboarding_seen');
    await AsyncStorage.removeItem('@colabflora_room_onboarding_seen');
    await AsyncStorage.removeItem('@colabflora_trigger_onboarding');
  } catch(e) { console.error('Failed to clear onboarding cache on logout:', e) }
  return await signOut(auth);
};
