import { requireOptionalNativeModule } from "expo";

/**
 * Native modules added after the current development build was made. Each is
 * only loaded when the running binary actually contains it, so the app keeps
 * working on an older build — the features that need them just stay hidden
 * until the next `npx expo run:ios` / `run:android`.
 */
export const hasClipboard = requireOptionalNativeModule("ExpoClipboard") != null;
export const hasScreenCapture = requireOptionalNativeModule("ExpoScreenCapture") != null;

/* eslint-disable @typescript-eslint/no-require-imports -- loaded only when present */
export const Clipboard: typeof import("expo-clipboard") | null = hasClipboard
  ? require("expo-clipboard")
  : null;
export const ScreenCapture: typeof import("expo-screen-capture") | null = hasScreenCapture
  ? require("expo-screen-capture")
  : null;
/* eslint-enable @typescript-eslint/no-require-imports */
