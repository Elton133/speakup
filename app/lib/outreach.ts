"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useSession } from "./forooms-api";

/**
 * Outreach ("beyond the walls") for everyone, as in the app
 * (mobile/src/app/outreach.tsx, outreach/[id].tsx, api/account.ts):
 *
 *   GET    /outreach                  → { events }
 *   GET    /outreach/:id              → { event }
 *   POST   /outreach/:id/volunteer { emergencyContactName, emergencyContactPhone, safeguardingAcknowledged: true } → 201 { status }
 *   DELETE /outreach/:id/volunteer    → 204
 *
 * The admin dashboard has its own staff calls; these are the volunteer side.
 */
export type VolunteerStatus = "requested" | "confirmed" | "waitlisted" | "attended" | "declined";

export type OutreachEvent = {
  id: string;
  title: string;
  summary: string;
  partnerName: string;
  publicLocation: string;
  startsAt: string | null;
  capacity: number;
  status: "confirmed" | "completed";
  needs: string[];
  safeguardingNote: string;
  minAge: number;
  volunteerStatus: VolunteerStatus | null;
  volunteerCount: number;
};

function useWho() {
  const s = useSession();
  return { ready: s.status !== "loading", who: s.user?.id ?? "anon" };
}

export function useOutreachEvents() {
  const v = useWho();
  return useQuery({
    queryKey: ["outreach", "list", v.who],
    enabled: v.ready,
    queryFn: () => api<{ events: OutreachEvent[] }>("/outreach"),
    select: (d) => d.events,
  });
}

export function useOutreachEvent(id: string) {
  const v = useWho();
  return useQuery({
    queryKey: ["outreach", "one", id, v.who],
    enabled: v.ready && Boolean(id),
    queryFn: () => api<{ event: OutreachEvent }>(`/outreach/${encodeURIComponent(id)}`),
    select: (d) => d.event,
    retry: false,
  });
}

/** Request a place (with an emergency contact), or withdraw one with null. */
export function useVolunteer(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { emergencyContactName: string; emergencyContactPhone: string } | null) => {
      if (!input) {
        await api<void>(`/outreach/${eventId}/volunteer`, { method: "DELETE" });
        return null;
      }
      return api<{ status: "requested" | "waitlisted" }>(`/outreach/${eventId}/volunteer`, {
        method: "POST",
        json: { ...input, safeguardingAcknowledged: true },
      });
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["outreach"] }),
  });
}

export function eventDate(iso: string | null) {
  if (!iso) return "Date being confirmed";
  return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}
