import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import {
  initializeAuth,
  getAuth,
  // @ts-ignore — Firebase v12 runtime'da export eder, TS tip tanımları eksik olabilir
  getReactNativePersistence,
  Auth,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyCa6EqedrTTb62pW5xTGp4lCpERX906TiQ",
  authDomain: "colabflora.firebaseapp.com",
  projectId: "colabflora",
  storageBucket: "colabflora.firebasestorage.app",
  messagingSenderId: "591224258060",
  appId: "1:591224258060:web:1a52dfc525da761825b829",
  measurementId: "G-NLJ7EY4DD0",
};

// ── DEBUG: Runtime'da API key'in doğru geldiğini doğrula ──
console.log('[Firebase] apiKey ilk 10 karakter:', firebaseConfig.apiKey?.substring(0, 10));
console.log('[Firebase] projectId:', firebaseConfig.projectId);

// Firebase'i başlat — hot reload'da tekrar başlatılmasını önle
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Veritabanı referansını dışa aktar
export const db = getFirestore(app);

// Storage referansını dışa aktar
export const storage = getStorage(app);

// Firebase Auth — hot reload güvenli başlatma
// initializeAuth sadece 1 kez çağrılabilir; ikinci çağrıda hata fırlatır.
// Bu yüzden try-catch ile sarıp, hata durumunda getAuth(app) kullanıyoruz.
let auth: Auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
  console.log('[Firebase] initializeAuth başarılı');
} catch (e: any) {
  // "auth/already-initialized" veya benzeri hata → mevcut instance'ı al
  auth = getAuth(app);
  console.log('[Firebase] getAuth fallback kullanıldı:', e?.message?.substring(0, 50));
}

export { auth };