import React, { useEffect, useRef, useState, useMemo } from 'react';
import { StyleSheet, View, Text, Dimensions, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  withSequence,
  withSpring,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';
import Svg, { Path, Circle, Line, Defs, RadialGradient, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../src/components/ThemeProvider';
import { BackgroundEffects } from '../../src/components/BackgroundEffects';
import { useMusicStore } from '../../src/store/musicStore';
import { Activity, Disc, Radio, Waves } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

const { width } = Dimensions.get('window');
const BAR_COUNT = 48;
const BARS_AREA_WIDTH = width - 48;
const BAR_WIDTH = (BARS_AREA_WIDTH - (BAR_COUNT - 1) * 2) / BAR_COUNT;
const DISC_SIZE = 230;
const LABEL_SIZE = 72;
const WAVE_W = BARS_AREA_WIDTH;
const WAVE_H = 140;
const RADIAL_SIZE = 220;
const RADIAL_CX = RADIAL_SIZE / 2;
const RADIAL_CY = RADIAL_SIZE / 2;
const RADIAL_BASE_R = 40;
const RADIAL_MAX_ADD = 60;

type Mode = 'bars' | 'wave' | 'radial';

// ─── Stable per-bar config ────────────────────────────────────────────────────
const BAR_CONFIGS = Array.from({ length: BAR_COUNT }, (_, i) => {
  const x = i / (BAR_COUNT - 1);
  return {
    bellAmp: Math.sin(x * Math.PI),
    naturalFreq: 0.4 + Math.random() * 0.8,
    phase: (i / BAR_COUNT) * Math.PI * 2 + Math.random() * 0.5,
  };
});

// ─── Custom hook: shared oscillator array ────────────────────────────────────
// Returns a ref that holds current freq values [0..1], updated via requestAnimationFrame
function useFreqArray(isPlaying: boolean): React.MutableRefObject<Float32Array> {
  const freqs = useRef(new Float32Array(BAR_COUNT).fill(0.02));
  const targets = useRef(new Float32Array(BAR_COUNT).fill(0.02));
  const velocities = useRef(new Float32Array(BAR_COUNT).fill(0));
  const phases = useRef(new Float32Array(BAR_COUNT).map((_, i) => BAR_CONFIGS[i].phase));
  const rafRef = useRef<number | null>(null);
  const isPlayingRef = useRef(isPlaying);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const tick = () => {
      const f = freqs.current;
      const t = targets.current;
      const v = velocities.current;
      const p = phases.current;
      const playing = isPlayingRef.current;

      for (let i = 0; i < BAR_COUNT; i++) {
        if (playing) {
          p[i] += BAR_CONFIGS[i].naturalFreq * 0.022;
          const w1 = Math.sin(p[i]) * 0.5 + 0.5;
          const w2 = Math.sin(p[i] * 2.1 + i * 0.09) * 0.3 + 0.7;
          t[i] = Math.max(0.02, Math.min(1, BAR_CONFIGS[i].bellAmp * w1 * w2));
        } else {
          t[i] = t[i] * 0.88;
          if (t[i] < 0.02) t[i] = 0.02;
        }
        const diff = t[i] - f[i];
        v[i] = v[i] * 0.55 + diff * 0.38;
        f[i] = Math.max(0.01, Math.min(1.05, f[i] + v[i]));
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return freqs;
}

// ─── Bars mode ────────────────────────────────────────────────────────────────
const VisualizerBar = React.memo(
  ({
    index,
    isPlaying,
    primaryColor,
    accentColor,
  }: {
    index: number;
    isPlaying: boolean;
    primaryColor: string;
    accentColor: string;
  }) => {
    const cfg = BAR_CONFIGS[index];
    const tick = useSharedValue(cfg.phase);
    const dormant = useSharedValue(4);

    useEffect(() => {
      if (isPlaying) {
        tick.value = withRepeat(
          withTiming(cfg.phase + Math.PI * 2, {
            duration: Math.round(1000 / cfg.naturalFreq),
            easing: Easing.linear,
          }),
          -1,
          false,
        );
      } else {
        cancelAnimation(tick);
        dormant.value = withSpring(4, { damping: 12, stiffness: 80 });
      }
    }, [isPlaying]);

    const animStyle = useAnimatedStyle(() => {
      if (!isPlaying) return { height: Math.max(4, dormant.value), opacity: 0.2 };
      const wave = (Math.sin(tick.value) * 0.5 + 0.5);
      const wave2 = (Math.sin(tick.value * 2.1 + index * 0.08) * 0.3 + 0.7);
      const combined = wave * wave2;
      const h = 6 + combined * cfg.bellAmp * 148;
      return {
        height: Math.max(4, h),
        opacity: 0.3 + combined * cfg.bellAmp * 0.7,
        shadowOpacity: combined * 0.55,
        shadowRadius: combined * 10,
      };
    });

    const barColor = index % 3 === 0 ? accentColor : index % 3 === 1 ? primaryColor : accentColor + 'BB';

    return (
      <Animated.View
        style={[
          styles.bar,
          {
            backgroundColor: barColor,
            shadowColor: barColor,
            shadowOffset: { width: 0, height: 0 },
            elevation: 4,
          },
          animStyle,
        ]}
      />
    );
  },
);

VisualizerBar.displayName = 'VisualizerBar';

// ─── Wave mode ────────────────────────────────────────────────────────────────
function WaveVisualizer({
  freqs,
  primaryColor,
  accentColor,
  isPlaying,
}: {
  freqs: React.MutableRefObject<Float32Array>;
  primaryColor: string;
  accentColor: string;
  isPlaying: boolean;
}) {
  const [paths, setPaths] = useState({
    main: `M 0 ${WAVE_H / 2} L ${WAVE_W} ${WAVE_H / 2}`,
    mirror: `M 0 ${WAVE_H / 2} L ${WAVE_W} ${WAVE_H / 2}`,
    fill: `M 0 ${WAVE_H / 2} L ${WAVE_W} ${WAVE_H / 2} L ${WAVE_W} ${WAVE_H} L 0 ${WAVE_H} Z`
  });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const draw = () => {
      const f = freqs.current;
      if (!f || f.length < BAR_COUNT) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }

      const pts: [number, number][] = [];

      for (let i = 0; i < BAR_COUNT; i++) {
        const x = (i / (BAR_COUNT - 1)) * WAVE_W;
        const amplitude = (f[i] || 0) * (WAVE_H * 0.42);
        const y = WAVE_H / 2 - (i % 2 === 0 ? amplitude : -amplitude * 0.7);
        pts.push([x, y]);
      }

      // Smooth catmull-rom path
      let main = `M ${pts[0][0]} ${pts[0][1]}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const cpX = (pts[i][0] + pts[i + 1][0]) / 2;
        const cpY = (pts[i][1] + pts[i + 1][1]) / 2;
        main += ` Q ${pts[i][0]} ${pts[i][1]} ${cpX} ${cpY}`;
      }
      main += ` L ${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]}`;

      // Mirror (inverted, offset)
      const mPts: [number, number][] = pts.map(([x, y]) => [
        x,
        WAVE_H - y + (WAVE_H / 2 - y) * 0.3,
      ]);
      let mirror = `M ${mPts[0][0]} ${mPts[0][1]}`;
      for (let i = 1; i < mPts.length - 1; i++) {
        const cpX = (mPts[i][0] + mPts[i + 1][0]) / 2;
        const cpY = (mPts[i][1] + mPts[i + 1][1]) / 2;
        mirror += ` Q ${mPts[i][0]} ${mPts[i][1]} ${cpX} ${cpY}`;
      }
      mirror += ` L ${mPts[mPts.length - 1][0]} ${mPts[mPts.length - 1][1]}`;

      // Fill path (close main wave to bottom)
      const fill =
        main +
        ` L ${WAVE_W} ${WAVE_H} L 0 ${WAVE_H} Z`;

      setPaths({ main, mirror, fill });
      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [freqs]);

  return (
    <View style={styles.barsArea}>
      <Svg width={WAVE_W} height={WAVE_H}>
        <Defs>
          <RadialGradient id="waveFill" cx="50%" cy="0%" rx="50%" ry="100%">
            <Stop offset="0%" stopColor={primaryColor} stopOpacity="0.18" />
            <Stop offset="100%" stopColor={primaryColor} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {/* Fill under main wave */}
        <Path d={paths.fill} fill="url(#waveFill)" />
        {/* Mirror wave */}
        <Path
          d={paths.mirror}
          stroke={accentColor}
          strokeWidth={1.2}
          strokeOpacity={0.35}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Main wave */}
        <Path
          d={paths.main}
          stroke={primaryColor}
          strokeWidth={2.2}
          strokeOpacity={isPlaying ? 0.9 : 0.3}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Center axis */}
        <Line
          x1={0}
          y1={WAVE_H / 2}
          x2={WAVE_W}
          y2={WAVE_H / 2}
          stroke={primaryColor}
          strokeWidth={0.4}
          strokeOpacity={0.15}
        />
      </Svg>
    </View>
  );
}

// ─── Radial mode ──────────────────────────────────────────────────────────────
function RadialVisualizer({
  freqs,
  primaryColor,
  accentColor,
  isPlaying,
}: {
  freqs: React.MutableRefObject<Float32Array>;
  primaryColor: string;
  accentColor: string;
  isPlaying: boolean;
}) {
  const [paths, setPaths] = useState({
    outer: `M ${RADIAL_CX + RADIAL_BASE_R} ${RADIAL_CY} A ${RADIAL_BASE_R} ${RADIAL_BASE_R} 0 1 0 ${RADIAL_CX - RADIAL_BASE_R} ${RADIAL_CY} A ${RADIAL_BASE_R} ${RADIAL_BASE_R} 0 1 0 ${RADIAL_CX + RADIAL_BASE_R} ${RADIAL_CY} Z`,
    inner: `M ${RADIAL_CX + RADIAL_BASE_R - 8} ${RADIAL_CY} A ${RADIAL_BASE_R - 8} ${RADIAL_BASE_R - 8} 0 1 0 ${RADIAL_CX - RADIAL_BASE_R + 8} ${RADIAL_CY} A ${RADIAL_BASE_R - 8} ${RADIAL_BASE_R - 8} 0 1 0 ${RADIAL_CX + RADIAL_BASE_R - 8} ${RADIAL_CY} Z`
  });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const draw = () => {
      const f = freqs.current;
      if (!f || f.length < BAR_COUNT) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }

      const buildPolar = (scale: number, offset: number, flip: boolean): string => {
        const pts: [number, number][] = [];
        for (let i = 0; i < BAR_COUNT; i++) {
          const angle = (i / BAR_COUNT) * Math.PI * 2 - Math.PI / 2;
          const idx = flip ? (BAR_COUNT - 1 - i) % BAR_COUNT : i;
          const val = f[idx] || 0;
          const r = RADIAL_BASE_R + val * RADIAL_MAX_ADD * scale + offset;
          pts.push([
            RADIAL_CX + Math.cos(angle) * r,
            RADIAL_CY + Math.sin(angle) * r,
          ]);
        }

        if (pts.length === 0 || !pts[0]) return '';

        let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          const next = pts[(i + 1) % pts.length];
          const cpX = curr[0] + (next[0] - prev[0]) * 0.15;
          const cpY = curr[1] + (next[1] - prev[1]) * 0.15;
          d += ` Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${cpX.toFixed(2)} ${cpY.toFixed(2)}`;
        }
        d += ' Z';
        return d;
      };

      const newOuter = buildPolar(1, 0, false);
      const newInner = buildPolar(0.55, 8, true);

      if (newOuter && newInner) {
        setPaths({
          outer: newOuter,
          inner: newInner,
        });
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [freqs]);

  return (
    <View style={[styles.barsArea, { alignItems: 'center', justifyContent: 'center' }]}>
      <Svg width={RADIAL_SIZE} height={RADIAL_SIZE}>
        <Defs>
          <RadialGradient id="radialFill" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={primaryColor} stopOpacity="0.3" />
            <Stop offset="100%" stopColor={primaryColor} stopOpacity="0.03" />
          </RadialGradient>
        </Defs>
        {/* Guide circles */}
        {[RADIAL_BASE_R, RADIAL_BASE_R + RADIAL_MAX_ADD * 0.5, RADIAL_BASE_R + RADIAL_MAX_ADD].map(
          (r, i) => (
            <Circle
              key={i}
              cx={RADIAL_CX}
              cy={RADIAL_CY}
              r={r}
              stroke={primaryColor}
              strokeWidth={0.4}
              strokeOpacity={0.1}
              fill="none"
            />
          ),
        )}
        {/* Outer blob */}
        <Path
          d={paths.outer}
          fill="url(#radialFill)"
          stroke={primaryColor}
          strokeWidth={1.8}
          strokeOpacity={isPlaying ? 0.85 : 0.25}
          strokeLinejoin="round"
        />
        {/* Inner blob */}
        <Path
          d={paths.inner}
          fill="none"
          stroke={accentColor}
          strokeWidth={1}
          strokeOpacity={isPlaying ? 0.5 : 0.15}
          strokeLinejoin="round"
        />
        {/* Center dot */}
        <Circle cx={RADIAL_CX} cy={RADIAL_CY} r={3} fill={primaryColor} fillOpacity={0.6} />
      </Svg>
    </View>
  );
}

// ─── Vinyl disc (unchanged from previous) ─────────────────────────────────────
function VinylDisc({
  isPlaying,
  primaryColor,
  accentColor,
}: {
  isPlaying: boolean;
  primaryColor: string;
  accentColor: string;
}) {
  const rotation = useSharedValue(0);
  const glowScale = useSharedValue(1);
  const glowOpacity = useSharedValue(0);

  useEffect(() => {
    if (isPlaying) {
      rotation.value = withRepeat(
        withTiming(rotation.value + 360, { duration: 7000, easing: Easing.linear }),
        -1,
        false,
      );
      glowScale.value = withRepeat(
        withSequence(
          withTiming(1.08, { duration: 800 }),
          withTiming(1.0, { duration: 800 }),
        ),
        -1,
        true,
      );
      glowOpacity.value = withTiming(1, { duration: 600 });
    } else {
      cancelAnimation(rotation);
      cancelAnimation(glowScale);
      glowOpacity.value = withTiming(0, { duration: 400 });
      glowScale.value = withTiming(1, { duration: 400 });
    }
  }, [isPlaying]);

  const discStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
    transform: [{ scale: glowScale.value }],
  }));

  return (
    <View style={styles.discOuter}>
      <Animated.View
        style={[
          styles.glowRing,
          { backgroundColor: primaryColor + '20', borderColor: primaryColor + '50' },
          glowStyle,
        ]}
      />
      <Animated.View style={[styles.discWrapper, discStyle]}>
        <View style={[styles.vinylBody, { borderColor: primaryColor + '40' }]}>
          {Array.from({ length: 14 }, (_, i) => {
            const size = 220 - i * 13;
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  borderWidth: i % 3 === 0 ? 0.8 : 0.4,
                  borderColor: `rgba(255,255,255,${i % 3 === 0 ? 0.06 : 0.025})`,
                }}
              />
            );
          })}
          <LinearGradient
            colors={['transparent', primaryColor + '15', accentColor + '20', 'transparent']}
            start={{ x: 0.1, y: 0.1 }}
            end={{ x: 0.9, y: 0.9 }}
            style={StyleSheet.absoluteFillObject}
          />
          <LinearGradient
            colors={[primaryColor, accentColor]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.centerLabel}
          >
            <Disc size={28} color="rgba(255,255,255,0.9)" strokeWidth={1.5} />
            <View style={styles.recordHole} />
          </LinearGradient>
          <View style={styles.specular} />
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Mode button ──────────────────────────────────────────────────────────────
function ModeButton({
  label,
  active,
  primaryColor,
  onPress,
  icon,
}: {
  label: string;
  active: boolean;
  primaryColor: string;
  onPress: () => void;
  icon: React.ReactNode;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[
        styles.modeBtn,
        active && { borderColor: primaryColor, backgroundColor: primaryColor + '22' },
      ]}
    >
      {icon}
      <Text style={[styles.modeBtnText, active && { color: primaryColor }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function VisualizerScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { isPlaying, currentTrack } = useMusicStore();
  const [mode, setMode] = useState<Mode>('bars');

  const accentColor = colors.secondary ?? colors.primary;
  const freqs = useFreqArray(isPlaying);

  const bars = useMemo(
    () =>
      Array.from({ length: BAR_COUNT }, (_, i) => (
        <VisualizerBar
          key={i}
          index={i}
          isPlaying={isPlaying}
          primaryColor={colors.primary}
          accentColor={accentColor}
        />
      )),
    [isPlaying, colors.primary, accentColor],
  );

  const iconColor = (m: Mode) => (mode === m ? colors.primary : colors.subText);
  const iconSize = 17;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <BackgroundEffects />

      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Activity size={24} color={colors.primary} strokeWidth={2} />
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          {t('visualizer.title', 'Visualizer')}
        </Text>
      </View>

      <View style={styles.mainContent}>
        <VinylDisc isPlaying={isPlaying} primaryColor={colors.primary} accentColor={accentColor} />

        <View style={styles.infoContainer}>
          <Text style={[styles.trackTitle, { color: colors.text }]} numberOfLines={1}>
            {currentTrack?.title ?? t('music.unknownTrack')}
          </Text>
          <Text style={[styles.trackArtist, { color: colors.subText }]} numberOfLines={1}>
            {currentTrack?.artist ?? t('music.unknownArtist')}
          </Text>
        </View>

        {/* Mode toggle */}
        <View style={styles.modeRow}>
          <ModeButton
            label="Bars"
            active={mode === 'bars'}
            primaryColor={colors.primary}
            onPress={() => setMode('bars')}
            icon={<Activity size={iconSize} color={iconColor('bars')} />}
          />
          <ModeButton
            label="Wave"
            active={mode === 'wave'}
            primaryColor={colors.primary}
            onPress={() => setMode('wave')}
            icon={<Waves size={iconSize} color={iconColor('wave')} />}
          />
          <ModeButton
            label="Radial"
            active={mode === 'radial'}
            primaryColor={colors.primary}
            onPress={() => setMode('radial')}
            icon={<Radio size={iconSize} color={iconColor('radial')} />}
          />
        </View>

        {mode === 'bars' && (
          <View style={styles.barsArea}>
            <View style={styles.barsContainer}>{bars}</View>
          </View>
        )}

        {mode === 'wave' && (
          <WaveVisualizer
            freqs={freqs}
            primaryColor={colors.primary}
            accentColor={accentColor}
            isPlaying={isPlaying}
          />
        )}

        {mode === 'radial' && (
          <RadialVisualizer
            freqs={freqs}
            primaryColor={colors.primary}
            accentColor={accentColor}
            isPlaying={isPlaying}
          />
        )}
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    zIndex: 100,
    gap: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  mainContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
  },
  discOuter: {
    width: DISC_SIZE + 40,
    height: DISC_SIZE + 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  glowRing: {
    position: 'absolute',
    width: DISC_SIZE + 36,
    height: DISC_SIZE + 36,
    borderRadius: (DISC_SIZE + 36) / 2,
    borderWidth: 1,
  },
  discWrapper: {
    width: DISC_SIZE,
    height: DISC_SIZE,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.55,
        shadowRadius: 24,
      },
    }),
    elevation: 20,
  },
  vinylBody: {
    width: DISC_SIZE,
    height: DISC_SIZE,
    borderRadius: DISC_SIZE / 2,
    backgroundColor: '#060606',
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    width: LABEL_SIZE,
    height: LABEL_SIZE,
    borderRadius: LABEL_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  recordHole: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#000',
  },
  specular: {
    position: 'absolute',
    top: -DISC_SIZE * 0.2,
    left: -DISC_SIZE * 0.15,
    width: DISC_SIZE * 0.9,
    height: DISC_SIZE * 0.9,
    borderRadius: DISC_SIZE * 0.45,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  infoContainer: {
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 32,
    marginBottom: 18,
  },
  trackTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 5,
  },
  trackArtist: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 2,
    opacity: 0.45,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.4)',
  },
  barsArea: {
    height: 160,
    width: BARS_AREA_WIDTH,
    justifyContent: 'flex-end',
    marginBottom: 28,
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: '100%',
  },
  bar: {
    width: BAR_WIDTH,
    borderRadius: 3,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
});