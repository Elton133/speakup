import { AccessToken, RoomServiceClient, TrackSource, type ParticipantPermission } from "livekit-server-sdk";
import { env } from "../config/env.ts";

/**
 * LiveKit: the media server behind live audio rooms. Each speaker's audio goes
 * up once and LiveKit forwards it to everyone listening (an SFU), so a room
 * can hold many listeners. Works the same against LiveKit Cloud or a
 * self-hosted server; only LIVEKIT_URL and the key pair change.
 */
export function liveConfigured() {
  return Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
}

/** The URL the app connects to (wss://…). */
export const liveUrl = () => env.LIVEKIT_URL;

let service: RoomServiceClient | null = null;
/** The server API (rooms, participants), reached over https at the same host. */
export function rooms() {
  service ??= new RoomServiceClient(env.LIVEKIT_URL.replace(/^ws/, "http"), env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET);
  return service;
}

export type LiveRole = "host" | "speaker" | "listener";

/**
 * What each role may do. Audio only: nobody can publish a camera or screen.
 * Nobody may change their own name or attributes either; roles and raised
 * hands are set by the server, so they can't be faked.
 */
export function permissionFor(role: LiveRole): Partial<ParticipantPermission> {
  const speaks = role !== "listener";
  return {
    canSubscribe: true,
    canPublish: speaks,
    canPublishSources: speaks ? [TrackSource.MICROPHONE] : [],
    canPublishData: false,
    canUpdateMetadata: false,
  };
}

/** A short-lived token to join one room as one person, with their role's permissions. */
export async function joinToken(input: {
  room: string;
  identity: string;
  name: string;
  role: LiveRole;
  /** Shown on their face in the room: photo, colour, handle. */
  profile: { avatarUrl: string | null; avatarColor: string; handle: string };
}) {
  const token = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity: input.identity,
    name: input.name,
    ttl: "6h",
    metadata: JSON.stringify(input.profile),
    attributes: { role: input.role, hand: "" },
  });
  const p = permissionFor(input.role);
  token.addGrant({
    room: input.room,
    roomJoin: true,
    canSubscribe: p.canSubscribe,
    canPublish: p.canPublish,
    canPublishSources: p.canPublishSources,
    canPublishData: false,
    canUpdateOwnMetadata: false,
  });
  return token.toJwt();
}
