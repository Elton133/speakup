import { View, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/app-text";
import { MakeFriendsDeck } from "@/components/make-friends-deck";
import { PinHeader } from "@/components/pin-ui";
import { pin } from "@/theme/pin";

/** Make friends: interesting people, one card at a time. */
export default function MakeFriendsScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: pin.bg }}>
      <PinHeader />
      <View style={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <Text accessibilityRole="header" style={styles.title}>
          make friends
        </Text>
        <Text style={styles.sub}>add interesting people to bring your feed to life 🧡🎉</Text>
        <View style={{ marginTop: 28 }}>
          <MakeFriendsDeck />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 20 },
  title: { color: pin.text, fontSize: 30, fontWeight: "800", letterSpacing: -0.5 },
  sub: { color: pin.text, fontSize: 17, lineHeight: 24, marginTop: 6 },
});
