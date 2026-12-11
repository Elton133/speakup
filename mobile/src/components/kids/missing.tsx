import { View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { goBack } from "@/lib/navigation";
import { Glim } from "./glim";
import { KidButton, KidsBackground, kidsText } from "./kids-ui";
import { kids } from "./kids-theme";

/** Loading, or an adventure that is not part of today any more. */
export function KidsMissing({ loading }: { loading: boolean }) {
  return (
    <View style={{ flex: 1, backgroundColor: kids.bg, alignItems: "center", justifyContent: "center", padding: 24, gap: 18 }}>
      <KidsBackground />
      <Glim size={140} mood={loading ? "happy" : "sleepy"} />
      <Text accessibilityLiveRegion="polite" style={[kidsText.h2, { textAlign: "center" }]}>
        {loading ? "Getting it ready…" : "This adventure has flown away. Today has new ones!"}
      </Text>
      {loading ? null : <KidButton label="Back home" onPress={goBack} />}
    </View>
  );
}
