"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "../../lib/forooms-api";
import { useAuthPrompt } from "../_ui/providers";
import { useToast } from "../_ui/motion";
import "./follow-pill.css";

/**
 * The app's follow pill: white "follow", dark "following". Optimistic, and
 * a click inside a row link doesn't open the row. Shared by search, activity
 * and onboarding. `onChange` hears the new state once the API agrees.
 */
export function FollowPill({
  userId,
  name,
  following: initial,
  label,
  onChange,
}: {
  userId: string;
  name: string;
  following: boolean;
  /** Text for the "not following" state, e.g. "follow back". */
  label?: string;
  onChange?: (on: boolean) => void;
}) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const client = useQueryClient();
  const [on, setOn] = useState(initial);
  const mutate = useMutation({
    mutationFn: (next: boolean) => api<void>(`/users/${userId}/follow`, { method: next ? "POST" : "DELETE" }),
    onSuccess: (_r, next) => onChange?.(next),
    onError: (_e, next) => {
      setOn(!next);
      toast("That didn't work. Try again.");
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["profile"] });
      client.invalidateQueries({ queryKey: ["followers"] });
    },
  });
  if (session.user?.id === userId) return null;
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.94 }}
      className={`sr-follow ${on ? "is-on" : ""}`}
      aria-pressed={on}
      aria-label={`${on ? "Unfollow" : "Follow"} ${name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (session.status !== "signedIn") return prompt(`Sign in to follow ${name}.`);
        const next = !on;
        setOn(next);
        mutate.mutate(next);
      }}
    >
      {on ? "following" : (label ?? "follow")}
    </motion.button>
  );
}
