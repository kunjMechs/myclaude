import { MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { ClaudeTheme } from "../theme";

interface Props {
  size?: number;
  streaming?: boolean;
}

const { orb } = ClaudeTheme;
const RIM_GRADIENT = `linear-gradient(135deg, ${orb.cyan} 0%, ${orb.violet} 38%, ${orb.pink} 68%, ${orb.amber} 100%)`;
const CORE_GRADIENT = `radial-gradient(circle at 50% 42%, ${orb.core} 52%, rgba(24, 22, 31, 0.35) 100%)`;
const HALO_GRADIENT = `radial-gradient(circle at center, ${orb.halo} 0%, rgba(0, 0, 0, 0) 70%)`;

/**
 * Iridescent glass orb: a rotating cyan→violet→pink→amber rim around a dark core,
 * with a violet halo on large sizes. Spins slowly when large, faster while streaming.
 */
export function AssistantOrb({ size = 20, streaming = false }: Props) {
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(0);
  const pulse = useSharedValue(1);
  const large = size >= 40;
  const spin = !reducedMotion && (streaming || large);

  useEffect(() => {
    if (spin) {
      rotation.value = 0;
      rotation.value = withRepeat(
        withTiming(360, {
          duration: streaming ? 2400 : 9000,
          easing: Easing.linear,
        }),
        -1,
        false
      );
    } else {
      cancelAnimation(rotation);
      rotation.value = withTiming(0, { duration: 200 });
    }

    if (streaming && !reducedMotion) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(0.86, { duration: 700, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(1, { duration: 150 });
    }
  }, [spin, streaming, reducedMotion, rotation, pulse]);

  const rimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const rim = Math.max(1.5, size * 0.05);
  const round = { width: size, height: size, borderRadius: size / 2 };
  const haloSize = size * 1.9;

  return (
    <Animated.View style={[round, pulseStyle]}>
      {large && (
        <View
          pointerEvents="none"
          style={[
            styles.abs,
            {
              width: haloSize,
              height: haloSize,
              borderRadius: haloSize / 2,
              left: (size - haloSize) / 2,
              top: (size - haloSize) / 2,
              backgroundImage: HALO_GRADIENT,
            },
          ]}
        />
      )}
      <Animated.View
        style={[round, styles.abs, { backgroundImage: RIM_GRADIENT }, rimStyle]}
      />
      <View
        style={[
          styles.abs,
          styles.center,
          {
            left: rim,
            top: rim,
            width: size - rim * 2,
            height: size - rim * 2,
            borderRadius: (size - rim * 2) / 2,
            backgroundImage: CORE_GRADIENT,
          },
        ]}
      >
        {large && (
          <MaterialCommunityIcons
            name="robot-happy-outline"
            size={size * 0.36}
            color={ClaudeTheme.colors.textPrimary}
          />
        )}
      </View>
      {large && (
        // Specular highlight that sells the "glass" look.
        <View
          pointerEvents="none"
          style={[
            styles.abs,
            styles.highlight,
            {
              left: size * 0.2,
              top: size * 0.12,
              width: size * 0.34,
              height: size * 0.16,
              borderRadius: size * 0.1,
            },
          ]}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  abs: { position: "absolute" },
  center: { alignItems: "center", justifyContent: "center" },
  highlight: {
    backgroundColor: "rgba(255, 255, 255, 0.10)",
    transform: [{ rotate: "-24deg" }],
  },
});
