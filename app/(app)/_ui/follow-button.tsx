"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import { useAuthPrompt } from "./providers";
import { useToast } from "./motion";
import { CheckIcon } from "./icons";

/**
 * Follow / Follow back / Following / Friends, optimistic, usable anywhere a
 * person appears. `followsYou` turns on "follow back" and "friends" (the app's
 * labels); without it the button is plain Follow / Following. `look="pill"` is
 * the profile pages' rounded Titan One pill.
 */
export function FollowButton({
  userId,
  name,
  following: initial,
  followsYou = false,
  size = "md",
  look = "button",
  onChange,
}: {
  userId: string;
  name: string;
  following: boolean;
  followsYou?: boolean;
  size?: "sm" | "md";
  look?: "button" | "pill";
  onChange?: (following: boolean) => void;
}) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const client = useQueryClient();
  const [following, setFollowing] = useState(initial);
  const mutate = useMutation({
    mutationFn: (on: boolean) => api(`/users/${userId}/follow`, { method: on ? "POST" : "DELETE" }),
    onError: (_e, on) => {
      setFollowing(!on);
      onChange?.(!on);
      toast("That didn't work. Try again.");
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["profile"] }),
  });
  if (session.user?.id === userId) return null;

  const friends = following && followsYou;
  const label = friends ? "Friends" : following ? "Following" : followsYou ? "Follow back" : "Follow";
  const pill = look === "pill";
  const className = pill
    ? `pf-follow ${following ? "pf-follow--on" : followsYou ? "pf-follow--back" : ""} ${size === "sm" ? "pf-follow--sm" : ""}`
    : `fx-btn ${following ? "" : "fx-btn--primary"} ${size === "sm" ? "fx-btn--sm" : ""}`;

  return (
    <motion.button
      whileTap={{ scale: 0.94 }}
      className={className}
      style={pill ? undefined : { minWidth: size === "sm" ? 96 : 130 }}
      aria-label={following ? `Unfollow ${name}` : `${label} ${name}`}
      aria-pressed={following}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (session.status !== "signedIn") return prompt(`Sign in to follow ${name}.`);
        const next = !following;
        setFollowing(next);
        onChange?.(next);
        if (next) toast(followsYou ? `You and ${name} are friends now` : `You're following ${name}`);
        mutate.mutate(next);
      }}
    >
      {friends ? <CheckIcon size={size === "sm" ? 14 : 16} /> : null}
      {label}
    </motion.button>
  );
}
