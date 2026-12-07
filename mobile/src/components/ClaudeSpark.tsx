import { Ionicons } from "@expo/vector-icons";
import React, { useEffect } from "react";
import Animated, {
  Easing,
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

/**
 * Terracotta Claude spark emblem with UI-thread breathing & gentle rotation when streaming.
 */
export function ClaudeSpark({ size = 20, streaming = false }: Props) {
  const reducedMotion = useReducedMotion();
  const pulse = useSharedValue(1);
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (streaming && !reducedMotion) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(0.55, { duration: 650, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 650, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      );
      rotation.value = withRepeat(
        withTiming(360, { duration: 3600, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      pulse.value = withTiming(1, { duration: 150 });
      rotation.value = withTiming(0, { duration: 200 });
    }
  }, [streaming, reducedMotion, pulse, rotation]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Ionicons
        name="sparkles"
        size={size}
        color={ClaudeTheme.colors.accentTerracotta}
      />
    </Animated.View>
  );
}
