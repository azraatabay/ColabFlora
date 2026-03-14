/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#4A4A4A',
    background: '#FFFFFF',
    tint: '#FF9ECD',
    icon: '#A3D9A5',
    tabIconDefault: '#D4EBD0',
    tabIconSelected: '#FF9ECD',
    primary: '#FFDD94',
    secondary: '#A3D9A5',
    accent: '#A0CFD3',
    card: '#FFFFFF',
    border: '#FFE4E1',
  },
  dark: {
    text: '#FFFFFF',
    background: '#000000',
    tint: '#FFB6B9',
    icon: '#B39DDB',
    tabIconDefault: '#7E57C2',
    tabIconSelected: '#FFB6B9',
    primary: '#E5C487',
    secondary: '#9575CD',
    accent: '#7E57C2',
    card: '#222222',
    border: '#333333',
  },
  pastelGreen: {
    text: '#334D35',
    background: '#F1F8E9',
    tint: '#81C784',
    icon: '#A5D6A7',
    tabIconDefault: '#C8E6C9',
    tabIconSelected: '#66BB6A',
    primary: '#FFDD94',
    secondary: '#81C784',
    accent: '#81C784',
    card: '#FFFFFF',
    border: '#C8E6C9',
  },
  pastelBlue: {
    text: '#2C3E50',
    background: '#E3F2FD',
    tint: '#64B5F6',
    icon: '#90CAF9',
    tabIconDefault: '#BBDEFB',
    tabIconSelected: '#42A5F5',
    primary: '#FFDD94',
    secondary: '#90CAF9',
    accent: '#64B5F6',
    card: '#FFFFFF',
    border: '#BBDEFB',
  },
  pastelPurple: {
    text: '#3E2753',
    background: '#EDE7F6',
    tint: '#AB47BC',
    icon: '#BA68C8',
    tabIconDefault: '#CE93D8',
    tabIconSelected: '#8E24AA',
    primary: '#FFDD94',
    secondary: '#9575CD',
    accent: '#9575CD',
    card: '#F3E5F5',
    border: '#CE93D8',
  },
};

export type ColorSchemeKey = keyof typeof Colors;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
