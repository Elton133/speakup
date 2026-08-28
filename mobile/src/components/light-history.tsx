import { useMemo } from "react";
import { View } from "react-native";
import type { LightDay } from "@/api/community";
import { AppText as Text } from "@/components/app-text";
import { radius, spacing, type, useTheme } from "@/theme";

const CELL = 13;
const GAP = 3;
const ROWS = 7; // one row per weekday

/**
 * Sequential single-hue scale: more light on a day means a deeper ember.
 * Light mode runs darker with activity (a pale ember is invisible on warm paper);
 * dark mode runs brighter. Steps were chosen so each is >= 1.4:1 from its neighbour.
 */
function scale(scheme: "light" | "dark") {
  return scheme === "dark"
    ? ["#1C1916", "#5A431B", "#A87A2B", "#F6B65C"]
    : ["#DCD7CB", "#F0A43A", "#B9721C", "#7A4310"];
}

function step(count: number) {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  return 3;
}

export function LightHistory({ days }: { days: LightDay[] }) {
  const { colors: c, scheme } = useTheme();
  const steps = scale(scheme);

  // Lay the trail out in weekday rows so each column is one week.
  const columns = useMemo(() => {
    const out: LightDay[][] = [];
    for (let i = 0; i < days.length; i += ROWS) out.push(days.slice(i, i + ROWS));
    return out;
  }, [days]);

  const lit = days.filter((d) => d.count > 0).length;

  return (
    <View
      style={{
        backgroundColor: c.white,
        borderWidth: 1,
        borderColor: c.line,
        borderRadius: radius.md,
        borderCurve: "continuous",
        padding: spacing.md,
        gap: spacing.md,
      }}
    >
      <View>
        <Text selectable style={{ color: c.ink, fontWeight: "800" }}>
          Light history
        </Text>
        <Text selectable style={[type.caption, { color: c.grey }]}>
          {lit} {lit === 1 ? "day" : "days"} lit in the last 12 weeks
        </Text>
      </View>

      <View
        accessibilityRole="image"
        accessibilityLabel={`Light history: ${lit} days lit out of the last ${days.length}`}
        style={{ flexDirection: "row", gap: GAP }}
      >
        {columns.map((week) => (
          <View key={week[0]?.date} style={{ gap: GAP }}>
            {week.map((day) => (
              <View
                key={day.date}
                style={{
                  width: CELL,
                  height: CELL,
                  borderRadius: 3,
                  backgroundColor: steps[step(day.count)],
                }}
              />
            ))}
          </View>
        ))}
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={[type.caption, { color: c.grey }]}>Less</Text>
        {steps.map((tone) => (
          <View
            key={tone}
            style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: tone }}
          />
        ))}
        <Text style={[type.caption, { color: c.grey }]}>More</Text>
      </View>
    </View>
  );
}
