import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GrownUpsPanel } from "@/components/kids/grown-ups-panel";
import { KidButton } from "@/components/kids/kids-ui";
import { kids } from "@/components/kids/kids-theme";
import { goBack } from "@/lib/navigation";

/** Reached only through the 3-second hold on the kids home. */
export default function GrownUpsScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: kids.bgDeep }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 28, paddingBottom: insets.bottom + 32, gap: 20 }}>
        <GrownUpsPanel />
        <KidButton label="Back to SpeakUp Kids" color="sun" onPress={goBack} />
      </ScrollView>
    </View>
  );
}
