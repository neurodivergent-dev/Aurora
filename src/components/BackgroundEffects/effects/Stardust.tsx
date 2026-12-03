import React, { useMemo } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import {
  Canvas,
  Picture,
  useClock,
  Skia,
  PaintStyle,
  StrokeCap,
  createPicture,
} from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';

const { width, height } = Dimensions.get('window');
const CX = width / 2;
const CY = height / 2;
const STAR_COUNT = 150;
const SPEED = 0.05; // Daha kontrol edilebilir hız
const FOCAL = 400;
const TRAIL = 0.95;

export const Stardust = React.memo(({ activeColor }: { activeColor: string }) => {
  // Statik yıldız verileri
  const starsArray = useMemo(() =>
    Array.from({ length: STAR_COUNT }, () => ({
      x: (Math.random() - 0.5) * width * 4,
      y: (Math.random() - 0.5) * height * 4,
      z: Math.random() * 1000,
    })),
    []);

  const clock = useClock();

  const picture = useDerivedValue(() => {
    'worklet';
    return createPicture((canvas) => {
      // Zamanı daha kontrollü saniye bazına çekiyoruz
      const time = (clock.value / 1000) * SPEED * 1000;

      const paint = Skia.Paint();
      paint.setAntiAlias(true);
      paint.setStyle(PaintStyle.Stroke);
      paint.setStrokeCap(StrokeCap.Round);
      paint.setColor(Skia.Color(activeColor));

      for (let i = 0; i < STAR_COUNT; i++) {
        const s = starsArray[i];
        // Z değerini 0-1000 arasında döngüye sokuyoruz (Modulo)
        let z = (s.z - time) % 1000;
        if (z < 0) z += 1000;
        if (z < 1) z = 1; // SIFIRA BÖLME HATASI ÖNLEMİ

        let zTail = (s.z - time * TRAIL) % 1000;
        if (zTail < 0) zTail += 1000;
        if (zTail < 1) zTail = 1;

        const scale = FOCAL / z;
        const scaleTail = FOCAL / zTail;

        const x2 = CX + s.x * scale;
        const y2 = CY + s.y * scale;
        const x1 = CX + s.x * scaleTail;
        const y1 = CY + s.y * scaleTail;

        // Ekranda kaba bir culling (sadece görünenler)
        if (x2 > -100 && x2 < width + 100 && y2 > -100 && y2 < height + 100) {
          const opacity = Math.max(0, Math.min(1, 1 - (z / 1000)));
          const strokeWidth = Math.max(0.4, (1 - (z / 1000)) * 3);

          paint.setAlphaf(opacity);
          paint.setStrokeWidth(strokeWidth);
          canvas.drawLine(x1, y1, x2, y2, paint);
        }
      }
    }, { width, height });
  }, [activeColor, starsArray]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
});

Stardust.displayName = 'Stardust';