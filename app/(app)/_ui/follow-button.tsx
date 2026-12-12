"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import { useAuthPrompt } from "./providers";
import { useToast } from "./motion";

/** Follow / Following, optimistic, usable anywhere a person appears. */
export function FollowButton({ userId, name, following: initial, size = "md" }: { userId: string; name: string; following: boolean; size?: "sm" | "md" }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const client = useQueryClient();
  const [following, setFollowing] = useState(initial);
  const mutate = useMutation({
    mutationFn: (on: boolean) => api(`/users/${userId}/follow`, { method: on ? "POST" : "DELETE" }),
    onError: (_e, on) => {
      setFollowing(!on);
      toast("That didn't work. Try again.");
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["profile"] }),
  });
  if (session.user?.id === userId) return null;
  return (
    <motion.button
      whileTap={{ scale: 0.94 }}
      className={`fx-btn ${following ? "" : "fx-btn--primary"} ${size === "sm" ? "fx-btn--sm" : ""}`}
      style={{ minWidth: size === "sm" ? 96 : 130 }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (session.status !== "signedIn") return prompt(`Sign in to follow ${name}.`);
        const next = !following;
        setFollowing(next);
        if (next) toast(`You're following ${name}`);
        mutate.mutate(next);
      }}
    >
      {following ? "Following" : "Follow"}
    </motion.button>
  );
}
