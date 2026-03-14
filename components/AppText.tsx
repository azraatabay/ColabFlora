import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { useThemeContext } from '@/context/ThemeContext';

export interface AppTextProps extends TextProps {
    children: React.ReactNode;
}

export const AppText: React.FC<AppTextProps> = ({ style, children, ...props }) => {
    const { fontSizeMultiplier } = useThemeContext();

    // Recursive function to merge styles and scale font properties
    const scaleStyle = (st: any): any => {
        if (!st) return {};
        if (Array.isArray(st)) {
            return st.map(scaleStyle);
        }

        const scaledSt = { ...st };
        if (scaledSt.fontSize) {
            scaledSt.fontSize = scaledSt.fontSize * fontSizeMultiplier;
        }
        if (scaledSt.lineHeight) {
            scaledSt.lineHeight = scaledSt.lineHeight * fontSizeMultiplier;
        }
        return scaledSt;
    };

    const flattenedStyle = StyleSheet.flatten(style);
    const scaledStyle = scaleStyle(flattenedStyle);

    return (
        <Text style={scaledStyle} {...props}>
            {children}
        </Text>
    );
};
