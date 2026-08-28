/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles static image assets. */
import { Image } from "expo-image";
import { View } from "react-native";
import { radius, useColors } from "@/theme";

export function UniversalAvatar({ size = 36 }: { size?: number }) {
  const c = useColors();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.full,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.surfaceMuted,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,.5)",
      }}
    >
      <Image
        alt=""
        source={require("@/assets/illustrations/universal-profile-3d.png")}
        contentFit="contain"
        style={{ width: size * 0.94, height: size * 0.94 }}
      />
    </View>
  );
}
