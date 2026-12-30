import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/app-text";
import { Icon } from "@/components/icon";
import { isDarkColor } from "@/theme/social";
import { pin } from "@/theme/pin";

/**
 * The "stage" of a circle or room, after a Clubhouse room (IMG_9299): people
 * as rounded squares in a thin ring, three to a row, with a dashed "invite
 * friend" tile; a nudge card for whoever runs it; and a line to bring people
 * in. Measurements are taken from the reference at 3x.
 */

export type StagePerson = {
  id: string;
  displayName: string;
  avatarColor: string;
  avatarUrl?: string | null;
  /** Runs it (owner, admin, host): the ✱ before the name. */
  runs?: boolean;
  /** 🎉 on the photo, for a brand-new space's founder. */
  party?: boolean;
  /** Not here right now. */
  away?: boolean;
};

const TILE = 76;

export function StageFace({ person, size = TILE, party }: { person: Omit<StagePerson, "id">; size?: number; party?: boolean }) {
  const radius = size * 0.36;
  return (
    <View style={[styles.ring, { width: size + 10, height: size + 10, borderRadius: radius + 5 }, person.away && { opacity: 0.5 }]}>
      {person.avatarUrl ? (
        <Image source={{ uri: person.avatarUrl }} alt="" contentFit="cover" style={{ width: size, height: size, borderRadius: radius }} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: person.avatarColor, alignItems: "center", justifyContent: "center" }}>
          <Text maxFontSizeMultiplier={1} style={{ color: isDarkColor(person.avatarColor) ? "#FFFFFF" : "#111111", fontSize: size * 0.42 }}>
            {person.displayName.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
      )}
      {party ? (
        <View style={[styles.party, { width: size * 0.4, height: size * 0.4, borderRadius: size * 0.2 }]}>
          <Text maxFontSizeMultiplier={1} style={{ fontSize: size * 0.22 }}>
            🎉
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The ✱ by the name of whoever runs it. */
export function RunsMark({ size = 18 }: { size?: number }) {
  return (
    <View style={[styles.runs, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text maxFontSizeMultiplier={1} style={[styles.runsText, { fontSize: size * 0.78, lineHeight: size * 1.05 }]}>
        ✱
      </Text>
    </View>
  );
}

export function PeopleGrid({
  people,
  onPerson,
  onInvite,
}: {
  people: StagePerson[];
  onPerson: (id: string) => void;
  onInvite?: () => void;
}) {
  return (
    <View style={styles.grid}>
      {people.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          accessibilityLabel={`${p.displayName}${p.runs ? ", runs this" : ""}${p.away ? ", away" : ""}`}
          onPress={() => onPerson(p.id)}
          style={styles.cell}
        >
          <StageFace person={p} party={p.party} />
          <View style={styles.nameRow}>
            {p.runs ? <RunsMark /> : null}
            <Text numberOfLines={1} style={styles.name}>
              {p.displayName.split(" ")[0]}
            </Text>
          </View>
        </Pressable>
      ))}
      {onInvite ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Invite a friend" onPress={onInvite} style={styles.cell}>
          <View style={styles.invite}>
            <Icon icon={Add01Icon} size={30} color={pin.text} strokeWidth={1.6} />
          </View>
          <Text numberOfLines={1} style={[styles.name, { color: pin.muted }]}>
            invite friend
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "pin a host banner?"-style card: your photo with a ✱, two lines, an X. */
export function StageNudge({
  person,
  title,
  detail,
  onPress,
  onDismiss,
}: {
  person?: Omit<StagePerson, "id"> | null;
  title: string;
  detail: string;
  onPress: () => void;
  onDismiss: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.nudge, pressed && { opacity: 0.85 }]}>
      <View>
        {person ? <StageFace person={person} size={40} /> : null}
        <View style={styles.nudgeBadge}>
          <RunsMark size={22} />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.nudgeTitle}>{title}</Text>
        <Text style={styles.nudgeText}>{detail}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={12} onPress={onDismiss} style={{ alignSelf: "flex-start" }}>
        <Icon icon={Cancel01Icon} size={22} color={pin.text} strokeWidth={2} />
      </Pressable>
    </Pressable>
  );
}

export function StagePrompt() {
  return (
    <View style={styles.prompt}>
      <Text style={styles.promptTitle}>invite friends in{"\n"}whenever you&apos;re ready!</Text>
      <Text style={styles.promptText}>bring a few friends in to{"\n"}get things going.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 18, paddingHorizontal: 8 },
  cell: { width: "33.33%", alignItems: "center", gap: 8 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "92%" },
  name: { color: pin.text, fontSize: 17, fontWeight: "800", flexShrink: 1 },
  ring: { alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#3A3A3A", borderCurve: "continuous" },
  party: { position: "absolute", left: -4, bottom: -4, alignItems: "center", justifyContent: "center", backgroundColor: "#141414" },
  runs: { alignItems: "center", justifyContent: "center", backgroundColor: "#EC5800" },
  runsText: { color: "#FFFFFF", fontWeight: "900", textAlign: "center" },
  invite: {
    width: TILE + 10,
    height: TILE + 10,
    borderRadius: TILE * 0.36 + 5,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#6A6A66",
  },
  nudge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    paddingLeft: 12,
    paddingRight: 14,
    marginHorizontal: 24,
    marginBottom: 16,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "#262626",
  },
  nudgeBadge: { position: "absolute", right: -8, bottom: 2 },
  nudgeTitle: { color: pin.text, fontSize: 18, fontWeight: "800" },
  nudgeText: { color: pin.muted, fontSize: 15, marginTop: 2 },
  prompt: { alignItems: "center", paddingHorizontal: 24, marginTop: 44, gap: 10 },
  promptTitle: { color: pin.text, fontSize: 22, fontWeight: "800", textAlign: "center", lineHeight: 30 },
  promptText: { color: pin.muted, fontSize: 18, textAlign: "center", lineHeight: 26 },
});
