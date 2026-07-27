import React from 'react';
import { StyleSheet, View, ViewStyle, ViewProps, Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from './ThemeProvider';

interface GlassCardProps extends ViewProps {
  children: React.ReactNode;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  intensity?: number;
  borderRadius?: number;
  borderWidth?: number;
  isHighlighted?: boolean;
}

/**
 * A premium Glassmorphism card component.
 * Uses tiered gradients and blur to simulate realistic glass.
 */
export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  style,
  contentStyle,
  intensity,
  borderRadius = 24,
  borderWidth = 1.5,
  isHighlighted = false,
  ...props
}) => {
  const { colors, isDarkMode } = useTheme();

  return (
    <View
      style={[
        styles.container,
        { 
          borderRadius,
          backgroundColor: 'transparent',
          padding: 1.5, // Space for the border to sit on top correctly
        },
        style
      ]}
      {...props}
    >
      {/* Visual Border Layer - positioned absolutely to never let content bleed */}
      <View 
        style={[
          StyleSheet.absoluteFill, 
          { 
            borderRadius,
            borderWidth: isHighlighted ? 2 : borderWidth,
            borderColor: isHighlighted ? colors.primary : colors.primary + '90',
            zIndex: 10, // Keep border on top of everything
          }
        ]} 
        pointerEvents="none"
      />

      <View style={{ flex: 1, borderRadius: borderRadius - 1.5, overflow: 'hidden' }}>
        <BlurView
          intensity={100}
          tint={isDarkMode ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
        
        <View style={[styles.content, contentStyle]}>
          {children}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
      },
      android: {
        elevation: 0,
      },
    }),
  },
  content: {
    padding: 16,
  },
});

export default GlassCard;
