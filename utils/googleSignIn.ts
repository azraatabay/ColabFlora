import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/firebaseConfig';
import { Alert, Platform } from 'react-native';

// ── Native modülü güvenli şekilde lazy yükle ──
let GoogleSignin: any = null;
let statusCodes: any = {};
let isNativeModuleAvailable = false;

try {
    const gsModule = require('@react-native-google-signin/google-signin');
    GoogleSignin = gsModule.GoogleSignin;
    statusCodes = gsModule.statusCodes;
    isNativeModuleAvailable = true;
} catch (e) {
    // Expo Go'da native modül bulunamaz — sorun değil
    isNativeModuleAvailable = false;
}

// ── Google Sign-In yapılandırması ──
if (isNativeModuleAvailable && GoogleSignin) {
    GoogleSignin.configure({
        webClientId: '591224258060-se4nbslpql4p9n9vph61sbuabrvdi2o2.apps.googleusercontent.com',
    });
}

/**
 * Google ile giriş/kayıt yap.
 * - Google modal açılır → kullanıcı hesap seçer
 * - idToken alınır → Firebase credential oluşturulur
 * - signInWithCredential ile Firebase'e giriş yapılır
 * - AuthContext otomatik olarak yönlendirme yapar
 */
export const signInWithGoogle = async () => {
    // Native modül kontrolü (Expo Go desteği)
    if (!isNativeModuleAvailable || !GoogleSignin) {
        Alert.alert(
            'Development Build Gerekli',
            'Google ile giriş özelliği Expo Go\'da çalışmaz.\n\n' +
            'Lütfen uygulamayı development build ile çalıştırın:\n\n' +
            (Platform.OS === 'ios'
                ? 'npx expo run:ios'
                : 'npx expo run:android'),
        );
        return null;
    }

    // Google Play Services kontrolü (Android)
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    // Google hesap seçim ekranını aç
    const response = await GoogleSignin.signIn();

    if (!response.data?.idToken) {
        throw new Error('Google Sign-In başarısız: idToken alınamadı.');
    }

    // Firebase credential oluştur ve giriş yap
    const credential = GoogleAuthProvider.credential(response.data.idToken);
    const userCredential = await signInWithCredential(auth, credential);

    // Initial user config check for Google login
    const userDocRef = doc(db, 'users', userCredential.user.uid);
    const userDocSnap = await getDoc(userDocRef);

    if (!userDocSnap.exists()) {
        await setDoc(userDocRef, {
            uid: userCredential.user.uid,
            email: userCredential.user.email,
            username: userCredential.user.displayName,
            displayName: userCredential.user.displayName,
            friends: [],
            blockedUsers: [],
            totalFlora: 100,
            totalFocusTime: 0,
            createdAt: serverTimestamp(),
        });
    } else {
        const userData = userDocSnap.data();
        if (userData?.totalFlora === undefined) {
             await setDoc(userDocRef, { 
                 totalFlora: 100, 
                 totalFocusTime: userData?.totalFocusTime ?? 0 
             }, { merge: true });
        }
    }

    return userCredential;
};

/**
 * Google Sign-In hata mesajlarını Türkçeleştir.
 */
export const getGoogleSignInErrorMessage = (error: any): string | null => {
    if (error?.code === statusCodes.SIGN_IN_CANCELLED) {
        // Kullanıcı iptal etti — hata göstermeye gerek yok
        return null;
    }
    if (error?.code === statusCodes.IN_PROGRESS) {
        return 'Google ile giriş işlemi zaten devam ediyor.';
    }
    if (error?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return 'Google Play Services kullanılamıyor. Lütfen cihazınızı güncelleyin.';
    }
    return 'Google ile giriş yapılırken bir hata oluştu. Lütfen tekrar deneyin.';
};
