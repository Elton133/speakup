import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { rememberReferral } from "@/lib/referral";

/**
 * forooms://join/<handle>: a friend's invite link. Remembers who sent it (so
 * they get the credit when this person signs up), then carries on as normal.
 */
export default function JoinLink() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  useEffect(() => {
    if (handle) void rememberReferral(handle);
  }, [handle]);
  return <Redirect href="/" />;
}
