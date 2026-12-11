import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { theme } from '@/constants/theme';

const MIN_VISIBLE_MS = 1400;
const FADE_OUT_MS = 350;
const useNativeDriver = Platform.OS !== 'web';

type Props = {
  /** True once the app has finished loading; the splash then fades away. */
  ready: boolean;
  onFinished: () => void;
  /** Called when the first frame is drawn, so the native splash can be hidden without a flash. */
  onShown?: () => void;
};

/**
 * Animated continuation of the native splash. It uses the same wordmark image at the same size and
 * position, so the hand-off from the native splash is seamless.
 */
export function AnimatedSplash({ ready, onFinished, onShown }: Props) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [pulse] = useState(() => new Animated.Value(0));
  const [tagline] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(0));
  const [shownAt] = useState(() => Date.now());
  const finished = useRef(false);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver }),
      ]),
    );
    loop.start();
    Animated.timing(tagline, { toValue: 1, duration: 600, delay: 250, useNativeDriver }).start();
    Animated.timing(progress, {
      toValue: 1,
      duration: MIN_VISIBLE_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => loop.stop();
  }, [pulse, tagline, progress]);

  useEffect(() => {
    if (!ready || finished.current) return;
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - shownAt));
    const timer = setTimeout(() => {
      finished.current = true;
      Animated.timing(opacity, { toValue: 0, duration: FADE_OUT_MS, useNativeDriver }).start(onFinished);
    }, wait);
    return () => clearTimeout(timer);
  }, [ready, opacity, onFinished, shownAt]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] });
  const barWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Animated.View
      accessibilityLabel="VIBIN is loading"
      accessibilityRole="progressbar"
      pointerEvents="auto"
      style={[styles.root, { opacity }]}
      onLayout={onShown}
    >
      <View style={styles.center}>
        <Animated.View style={{ transform: [{ scale }] }}>
          <Image source={require('../assets/images/splash-icon.png')} style={styles.logo} resizeMode="contain" />
        </Animated.View>
        <Animated.Text style={[styles.tagline, { opacity: tagline }]}>Get out. Find your people.</Animated.Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, { width: barWidth }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  center: { alignItems: 'center' },
  logo: { width: 220, height: 220 },
  tagline: {
    position: 'absolute',
    top: 190,
    color: theme.primaryDark,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  track: {
    position: 'absolute',
    bottom: 64,
    width: 120,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(23,25,20,0.14)',
    overflow: 'hidden',
  },
  bar: { height: '100%', backgroundColor: theme.primaryDark },
});
