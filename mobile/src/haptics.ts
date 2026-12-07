import * as Haptics from "expo-haptics";

// Mirrors the signed-in user's "haptics" preference; set from App on login/profile load.
let enabled = true;

export function setHapticsEnabled(value: boolean): void {
  enabled = value;
}

export function tapHaptic(): void {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function successHaptic(): void {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function errorHaptic(): void {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
