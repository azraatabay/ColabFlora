import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { useColorScheme as useReactNativeColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ColorSchemeKey } from '@/constants/theme';

export type ThemeType = 'light' | 'dark' | 'system' | 'pastelGreen' | 'pastelBlue' | 'pastelPurple';

interface ThemeContextProps {
    theme: ThemeType;
    activeColorScheme: ColorSchemeKey;
    setTheme: (theme: ThemeType) => void;
    fontSizeMultiplier: number;
    setFontSizeMultiplier: (multiplier: number) => void;
}

const ThemeContext = createContext<ThemeContextProps>({
    theme: 'system',
    activeColorScheme: 'light',
    setTheme: () => { },
    fontSizeMultiplier: 1.0,
    setFontSizeMultiplier: () => { },
});

export const useThemeContext = () => useContext(ThemeContext);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
    // --- ALL HOOKS AT THE TOP, UNCONDITIONALLY ---
    const systemColorScheme = useReactNativeColorScheme();
    const [theme, setThemeState] = useState<ThemeType>('system');
    const [fontSizeMultiplier, setFontSizeMultiplierState] = useState<number>(1.0);
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        const loadSettings = async () => {
            try {
                const savedTheme = await AsyncStorage.getItem('appTheme') as ThemeType;
                if (savedTheme) {
                    setThemeState(savedTheme);
                }
                const savedFontSize = await AsyncStorage.getItem('appFontSize');
                if (savedFontSize) {
                    setFontSizeMultiplierState(parseFloat(savedFontSize));
                }
            } catch (e) {
                console.error('Failed to load settings from storage', e);
            } finally {
                setIsReady(true);
            }
        };
        loadSettings();
    }, []);

    const setTheme = useCallback(async (newTheme: ThemeType) => {
        setThemeState(newTheme);
        try {
            await AsyncStorage.setItem('appTheme', newTheme);
        } catch (e) {
            console.error('Failed to save theme to storage', e);
        }
    }, []);

    const setFontSizeMultiplier = useCallback(async (multiplier: number) => {
        setFontSizeMultiplierState(multiplier);
        try {
            await AsyncStorage.setItem('appFontSize', multiplier.toString());
        } catch (e) {
            console.error('Failed to save font size to storage', e);
        }
    }, []);

    // Resolve active color scheme: 'system' maps to device preference, others map directly.
    const activeColorScheme: ColorSchemeKey = useMemo(() => {
        if (theme === 'system') {
            return (systemColorScheme === 'dark' ? 'dark' : 'light');
        }
        return theme as ColorSchemeKey;
    }, [theme, systemColorScheme]);

    const value = useMemo(() => ({
        theme,
        activeColorScheme,
        setTheme,
        fontSizeMultiplier,
        setFontSizeMultiplier,
    }), [theme, activeColorScheme, setTheme, fontSizeMultiplier, setFontSizeMultiplier]);

    // --- EARLY RETURN AFTER ALL HOOKS ---
    if (!isReady) {
        return null;
    }

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
};
