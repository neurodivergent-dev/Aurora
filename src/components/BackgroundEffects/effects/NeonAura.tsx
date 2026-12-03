import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import {
  Canvas,
  Circle,
  Group,
  BlurMask,
  RadialGradient,
  vec,
  useClock,
  Fill,
} from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';

const { width, height } = Dimensions.get('window');

const BLOBS_BASE = [
  { r: 200, sx: 0.38, sy: 0.28, ox: 0.5, oy: 0.35, speed: 1.0, phase: 0.0, colorMix: 0 },
  { r: 180, sx: 0.32, sy: 0.40, ox: 0.55, oy: 0.65, speed: 1.35, phase: 1.1, colorMix: 0.2 },
  { r: 240, sx: 0.44, sy: 0.34, ox: 0.45, oy: 0.5, speed: 0.75, phase: 2.2, colorMix: -0.2 },
  { r: 155, sx: 0.24, sy: 0.30, ox: 0.28, oy: 0.72, speed: 1.70, phase: 3.3, colorMix: 0.1 },
  { r: 170, sx: 0.30, sy: 0.36, ox: 0.72, oy: 0.28, speed: 1.15, phase: 4.4, colorMix: -0.1 },
  { r: 190, sx: 0.40, sy: 0.22, ox: 0.60, oy: 0.55, speed: 0.88, phase: 5.5, colorMix: 0.3 },
];

function NeonBlob({
  clock,
  color,
  r,
  sx,
  sy,
  ox,
  oy,
  speed,
  phase,
}: (typeof BLOBS_BASE)[0] & { clock: ReturnType<typeof useClock>; color: string }) {
  const cx = useDerivedValue(() => {
    const t = (clock.value / 1000) * speed + phase;
    return width * ox + Math.sin(t) * width * sx;
  });

  const cy = useDerivedValue(() => {
    const t = (clock.value / 1000) * speed * 1.3 + phase;
    return height * oy + Math.cos(t * 0.71) * height * sy;
  });

  const c = useDerivedValue(() => vec(cx.value, cy.value));

  return (
    <Circle cx={cx} cy={cy} r={r}>
      <RadialGradient
        c={c}
        r={r}
        colors={[color + 'FF', color + '66', '#00000000']}
        positions={[0, 0.4, 1]}
      />
      <BlurMask blur={60} style="normal" />
    </Circle>
  );
}

export const NeonAura = React.memo(({ activeColor }: { activeColor: string }) => {
  const clock = useClock();

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Canvas style={StyleSheet.absoluteFill}>
        {/* Deep base fill */}
        <Fill color="#060609" />

        {/* Screen blend for that additive neon feel */}
        <Group blendMode="screen">
          {BLOBS_BASE.map((blob, i) => (
            <NeonBlob 
              key={i} 
              clock={clock} 
              {...blob} 
              color={activeColor} 
            />
          ))}
        </Group>
      </Canvas>
    </View>
  );
});

NeonAura.displayName = 'NeonAura';