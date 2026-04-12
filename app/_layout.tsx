import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { TouchableOpacity, Platform } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { AppText } from '@/components/AppText';
import 'react-native-reanimated';
import { useEffect, useState, useCallback } from 'react';
import * as SplashScreen from 'expo-splash-screen';

import { useColorScheme } from '@/hooks/use-color-scheme';
import LoadingScreen from '@/components/LoadingScreen';
import { ThemeProvider as AppThemeProvider } from '@/context/ThemeContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { useEconomyStore } from '@/store/useEconomyStore';
import { auth } from '@/firebaseConfig';
import { OnboardingOverlay } from '@/components/OnboardingOverlay';
import { useOnboardingStore } from '@/store/useOnboardingStore';

// Prevent native splash screen from auto-hiding
SplashScreen.preventAutoHideAsync().catch(() => { });

export default function RootLayout() {
    return (
        <AppThemeProvider>
            <AuthProvider>
                <RootLayoutNav />
            </AuthProvider>
        </AppThemeProvider>
    );
}

function RootLayoutNav() {
    const colorScheme = useColorScheme();
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const segments = useSegments();

    const isMainOnboardingActive = useOnboardingStore((s) => s.isMainOnboardingActive);

    const handleNavigateTab = useCallback((tab: string) => {
        const tabRoutes: Record<string, string> = {
            index: '/(tabs)',
            groups: '/(tabs)/groups',
            pomodoro: '/(tabs)/pomodoro',
            garden: '/(tabs)/garden',
            profile: '/(tabs)/profile',
        };
        const route = tabRoutes[tab];
        if (route) {
            router.navigate(route as any);
        }
    }, [router]);

    // 1. Yüklenme Durumu ve Splash Screen
    const isAuthReady = !authLoading;

    // 2. Güvenli Yönlendirme (Safe Routing)
    useEffect(() => {
        if (!isAuthReady) return; // Auth henüz hazır değilse hiçbir şey yapma

        // Expo Router'ın tamamen hazır olması ve navigation'ın güvenli çalışması
        // için sıradaki microtask'ta çalışmasını sağlıyoruz (yönlendirme hatasını önler).
        setTimeout(() => {
            const inAuthGroup = segments[0] === '(auth)'; // Kullanıcı login/register sayfalarında mı?
            const isVerifyScreen = segments.join('/') === '(auth)/verify';

            // 3. Yönlendirme Koşulları
            if (!user && !inAuthGroup) {
                router.replace('/(auth)/login'); // Kullanıcı yoksa ve auth sayfalarında değilse logine at
            } else if (user && !user.emailVerified && !isVerifyScreen) {
                router.replace('/(auth)/verify'); // Kullanıcı var, onaysız ve verify sayfasında değilse oraya at
            } else if (user && user.emailVerified && (inAuthGroup || isVerifyScreen)) {
                router.replace('/(tabs)'); // Onaylıysa ve giriş/verify sayfasındaysa içeri al
            }
        }, 1);
    }, [user, isAuthReady, segments]);

    const subscribeToEconomy = useEconomyStore((state) => state.subscribeToEconomy);
    const isAuthenticated = !!user && !!user?.emailVerified;

    useEffect(() => {
        let unsubscribe: (() => void) | undefined;
        if (isAuthenticated && auth.currentUser) {
            unsubscribe = subscribeToEconomy(auth.currentUser.uid);
        }
        return () => {
            if (unsubscribe) {
                unsubscribe();
            }
        };
    }, [isAuthenticated, subscribeToEconomy]);

    useEffect(() => {
        // Yüklenme tamamlandığında Splash ekranını gizle
        if (isAuthReady) {
            SplashScreen.hideAsync().catch(() => {});
        }
    }, [isAuthReady]);

    // isAuthReady false olduğu sürüce bekleme/loading bileşenini göster, ana render'ı tut.
    if (!isAuthReady) {
        return <LoadingScreen />;
    }

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
                <Stack
                    screenOptions={({ navigation }) => ({
                        headerShown: true,
                        headerTitleAlign: 'center',
                        headerBackVisible: false,
                        headerBackTitleVisible: false,
                        headerTitle: '',
                        headerShadowVisible: false,
                        headerLeft: (props) => (
                            props.canGoBack ? (
                                <TouchableOpacity 
                                    onPress={() => navigation.goBack()} 
                                    style={{ flexDirection: 'row', alignItems: 'center', marginLeft: Platform.OS === 'ios' ? -8 : 0, padding: 8 }}
                                    activeOpacity={0.7}
                                >
                                    <ChevronLeft size={28} color={colorScheme === 'dark' ? '#FFF' : '#000'} />
                                    <AppText style={{ fontSize: 17, color: colorScheme === 'dark' ? '#FFF' : '#000', marginLeft: -4, fontWeight: '500' }}>
                                        Geri
                                    </AppText>
                                </TouchableOpacity>
                            ) : null
                        ),
                    })}
                >
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                    <Stack.Screen name="(auth)" options={{ headerShown: false }} />
                    <Stack.Screen name="room/[id]" options={{ headerShown: false }} />
                    <Stack.Screen name="settings" options={{ headerShown: false }} />
                    <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
                    <Stack.Screen name="welcome" options={{ headerShown: false, animation: 'fade' }} />
                </Stack>
                {isMainOnboardingActive && (
                    <OnboardingOverlay
                        flowType="main"
                        onNavigateTab={handleNavigateTab}
                    />
                )}
                <StatusBar style="auto" />
            </ThemeProvider>
        </GestureHandlerRootView>
    );
}
