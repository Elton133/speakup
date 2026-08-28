/* eslint-disable @typescript-eslint/no-require-imports -- NativeTabs requires static image sources. */
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useColors } from "@/theme";

export default function TabsLayout() {
  // Resolved from the stored preference rather than DynamicColorIOS, so a manual
  // Light/Dark override still tints the tab bar when it disagrees with the OS.
  const c = useColors();
  return (
    <NativeTabs tintColor={c.ink} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          src={require("@/assets/images/native-tabs/home.png")}
          renderingMode="template"
        />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Icon
          src={require("@/assets/images/native-tabs/explore.png")}
          renderingMode="template"
        />
        <NativeTabs.Trigger.Label>Explore</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="create">
        <NativeTabs.Trigger.Icon
          src={require("@/assets/images/native-tabs/create.png")}
          renderingMode="template"
        />
        <NativeTabs.Trigger.Label>Speak</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="notices">
        <NativeTabs.Trigger.Icon
          src={require("@/assets/images/native-tabs/notices.png")}
          renderingMode="template"
        />
        <NativeTabs.Trigger.Label>Notices</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon
          src={require("@/assets/images/native-tabs/profile.png")}
          renderingMode="template"
        />
        <NativeTabs.Trigger.Label>You</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
