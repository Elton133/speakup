import { Tabs, TabList, TabSlot, TabTrigger } from "expo-router/ui";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TabPill, tabListStyle, type TabKind } from "@/components/tab-bar";
import { TabBarScrollProvider } from "@/components/tab-bar-scroll";
import { UndoToast } from "@/components/undo-toast";
import { pin } from "@/theme/pin";

/**
 * Four destinations. Home is the ranked feed (For You and topics in one);
 * Rooms, Circles and posting live in its top bar.
 */
const items: { name: string; href: "/" | "/discover" | "/forums" | "/profile"; label: string; kind: TabKind }[] = [
  { name: "index", href: "/", label: "Home", kind: "home" },
  { name: "discover", href: "/discover", label: "Discover", kind: "search" },
  { name: "forums", href: "/forums", label: "Forooms", kind: "forums" },
  { name: "profile", href: "/profile", label: "Profile", kind: "saved" },
];

/**
 * Floating pills over the content rather than a docked bar. A custom bar
 * (expo-router/ui) instead of native tabs because the design separates the
 * pills; each one is its own Liquid Glass surface on iOS 26, with a blur or a
 * solid fallback elsewhere (see GlassSurface).
 */
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <TabBarScrollProvider>
      <View style={{ flex: 1, backgroundColor: pin.bg }}>
        <Tabs>
          <TabSlot style={{ flex: 1 }} />
          <TabList style={{ ...tabListStyle, bottom: Math.max(insets.bottom, 12) }}>
            {items.map((item) => (
              <TabTrigger key={item.name} name={item.name} href={item.href} asChild>
                <TabPill kind={item.kind} label={item.label} />
              </TabTrigger>
            ))}
          </TabList>
        </Tabs>
        <UndoToast />
      </View>
    </TabBarScrollProvider>
  );
}
