import { Flag02Icon, UserBlock01Icon } from "@hugeicons/core-free-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Alert, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { OptionList, type SheetOption } from "@/components/option-sheet";
import { PinSheet } from "@/components/pin-sheet";
import { ReportSheet } from "@/components/report-sheet";
import { errorText, useToast } from "@/components/toast";
import { useSetBlocked } from "@/api/account";
import type { ApiProfile } from "@/api/types";

type Person = Pick<ApiProfile, "id" | "displayName" | "handle" | "viewer">;

/**
 * The "…" on someone else's profile: report the account, block or unblock.
 * Blocking hides both of you from each other, so `onBlocked` should leave
 * the profile (it reads as gone from then on).
 */
export function useProfileActions(person: Person | null | undefined, onBlocked: () => void) {
  const toast = useToast();
  const client = useQueryClient();
  const setBlocked = useSetBlocked();
  const [menu, setMenu] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const blocked = Boolean(person?.viewer?.isBlocked);
  const first = person?.displayName.split(" ")[0] ?? "them";

  const options: SheetOption<"report" | "block">[] = [
    { key: "report", label: "Report account", description: "Tell our team what's wrong", icon: Flag02Icon },
    {
      key: "block",
      label: blocked ? `Unblock ${first}` : `Block ${first}`,
      description: blocked ? "They can find and message you again" : "They can't see your profile, posts or message you",
      icon: UserBlock01Icon,
    },
  ];

  function block() {
    if (!person) return;
    const on = !blocked;
    const run = () =>
      setBlocked.mutate(
        { userId: person.id, blocked: on },
        {
          onSuccess: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
            void client.invalidateQueries({ queryKey: ["users"] });
            toast({ title: on ? `${person.displayName} is blocked.` : `${person.displayName} is unblocked.`, tone: "success" });
            if (on) onBlocked();
          },
          onError: (e) => toast({ title: on ? "Couldn't block" : "Couldn't unblock", detail: errorText(e), tone: "error" }),
        },
      );
    if (!on) return run();
    Alert.alert(
      `Block @${person.handle}?`,
      "They won't be able to see your profile or posts, follow you or message you. You'll stop following each other. They aren't told. You can unblock them in Privacy & safety.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Block", style: "destructive", onPress: run },
      ],
    );
  }

  const sheets = person ? (
    <>
      <PinSheet visible={menu} onClose={() => setMenu(false)} title={`@${person.handle}`}>
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <OptionList
            options={options}
            trailing="none"
            onSelect={(key) => {
              setMenu(false);
              // One sheet at a time: this one slides away first.
              setTimeout(() => (key === "report" ? setReportOpen(true) : block()), 280);
            }}
          />
        </View>
      </PinSheet>
      <ReportSheet
        post={null}
        target={{ type: "user", id: person.id, noun: "account" }}
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
      />
    </>
  ) : null;

  return { open: () => setMenu(true), sheets };
}
