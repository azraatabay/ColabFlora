import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';

import { useColorScheme } from '@/hooks/use-color-scheme';
import LoadingScreen from '@/components/LoadingScreen';
import { ThemeProvider as AppThemeProvider } from '@/context/ThemeContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { useEconomyStore } from '@/store/useEconomyStore';
import { auth } from '@/firebaseConfig';

// Prevent native splash screen from auto-hiding
SplashScreen.preventAutoHideAsync().catch(() => { });

export const unstable_settings = {
    anchor: '(tabs)',
};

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
    const { isAuthenticated, loading: authLoading } = useAuth();
    const router = useRouter();
    const segments = useSegments();
    const [appIsReady, setAppIsReady] = useState(false);

    // Splash ekranı beklet
    useEffect(() => {
        async function prepare() {
            try {
                await new Promise(resolve => setTimeout(resolve, 4000));
            } catch (e) {
                console.warn(e);
            } finally {
                setAppIsReady(true);
            }
        }
        prepare();
    }, []);

    // Auth durumuna göre yönlendirme
    useEffect(() => {
        if (!appIsReady || authLoading) return;

        const inAuthGroup = segments[0] === '(auth)';

        if (isAuthenticated && inAuthGroup) {
            // Giriş yapmış kullanıcı auth sayfasındaysa → ana sayfaya
            router.replace('/(tabs)');
        } else if (!isAuthenticated && !inAuthGroup) {
            // Giriş yapmamış kullanıcı ana sayfadaysa → login'e
            router.replace('/(auth)/login');
        }
    }, [isAuthenticated, authLoading, appIsReady, segments]);

    const subscribeToEconomy = useEconomyStore((state) => state.subscribeToEconomy);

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

    if (!appIsReady || authLoading) {
        return <LoadingScreen onLayoutRootView={async () => { await SplashScreen.hideAsync(); }} />;
    }

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
                <Stack>
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                    <Stack.Screen name="(auth)" options={{ headerShown: false }} />
                    <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
                </Stack>
                <StatusBar style="auto" />
            </ThemeProvider>
        </GestureHandlerRootView>
    );
}
