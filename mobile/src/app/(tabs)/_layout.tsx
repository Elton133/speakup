/* eslint-disable @typescript-eslint/no-require-imports -- NativeTabs requires static image sources. */
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { DynamicColorIOS, Platform } from "react-native";

const tint =
  Platform.OS === "ios" ? DynamicColorIOS({ light: "#0B0B0B", dark: "#FFFFFF" }) : "#0B0B0B";

export default function TabsLayout() {
  return (
    <NativeTabs tintColor={tint} minimizeBehavior="onScrollDown">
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
