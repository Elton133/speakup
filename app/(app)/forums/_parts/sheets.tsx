"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Sheet } from "../../_ui/live/live-bits";
import { Avatar } from "../../_ui/post-bits";
import { OfficialBadge } from "../../_ui/official-badge";
import { useToast } from "../../_ui/motion";
import { GlobeGlyph, LinkIcon, LockGlyph, SearchIcon } from "../../_ui/icons";
import type { ForumChannel, RoomPin } from "../../../lib/types";
import {
  inviteToRoom,
  normalizeLink,
  useCreateRoom,
  useForumMembers,
  useFriendsToInvite,
  useSetModerator,
  useUpdateRoom,
  type RoomAccess,
} from "../../../lib/forums";
import { PinGlyph, errorText, roleLabel } from "./bits";

type PinKind = "none" | "banner" | "link";

/* ------------------------------------------------------- room form ---- */

type RoomDraft = { name: string; topic: string; access: RoomAccess; pinKind: PinKind; pinText: string; pinUrl: string };

function draftOf(room?: ForumChannel): RoomDraft {
  return {
    name: room?.name ?? "",
    topic: room?.topic ?? "",
    access: room?.access ?? "everyone",
    pinKind: room?.pinned?.kind ?? "none",
    pinText: room?.pinned?.text ?? "",
    pinUrl: room?.pinned?.url ?? "",
  };
}

/** The pinned item a draft describes; a string when something's missing. */
function pinOf(d: RoomDraft): RoomPin | null | string {
  if (d.pinKind === "none") return null;
  if (d.pinKind === "banner") return d.pinText.trim() ? { kind: "banner", text: d.pinText.trim(), url: null } : "Write the banner, or pick “nothing”.";
  const url = normalizeLink(d.pinUrl);
  return url ? { kind: "link", text: d.pinText.trim(), url } : "Add a web link to pin.";
}

function RoomFields({ draft, set }: { draft: RoomDraft; set: (d: RoomDraft) => void }) {
  return (
    <>
      <label className="fr-field">
        <span className="fr-label">
          title <small>{draft.name.length}/60</small>
        </span>
        <input className="fr-input" value={draft.name} maxLength={60} onChange={(e) => set({ ...draft, name: e.target.value })} placeholder="what's the room about?" autoFocus />
      </label>
      <label className="fr-field">
        <span className="fr-label">
          topic <small>optional</small>
        </span>
        <input className="fr-input" value={draft.topic} maxLength={140} onChange={(e) => set({ ...draft, topic: e.target.value })} placeholder="a line under the title" />
      </label>
      <div className="fr-field">
        <span className="fr-label">who&apos;s it for?</span>
        <div className="fr-seg" role="radiogroup" aria-label="Who can read the room">
          <button type="button" role="radio" aria-checked={draft.access === "everyone"} className={draft.access === "everyone" ? "is-on" : ""} onClick={() => set({ ...draft, access: "everyone" })}>
            <GlobeGlyph size={15} /> everyone
          </button>
          <button type="button" role="radio" aria-checked={draft.access === "members"} className={draft.access === "members" ? "is-on" : ""} onClick={() => set({ ...draft, access: "members" })}>
            <LockGlyph size={15} /> members
          </button>
        </div>
        <p className="fr-hint">{draft.access === "everyone" ? "Anyone can read along; members talk." : "Only the foroom's members can read and talk."}</p>
      </div>
      <div className="fr-field">
        <span className="fr-label">pinned at the top</span>
        <div className="fr-seg" role="radiogroup" aria-label="Pinned item">
          {(["none", "banner", "link"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={draft.pinKind === k} className={draft.pinKind === k ? "is-on" : ""} onClick={() => set({ ...draft, pinKind: k })}>
              {k === "none" ? "nothing" : k}
            </button>
          ))}
        </div>
        {draft.pinKind === "banner" ? (
          <textarea className="fr-textarea" value={draft.pinText} maxLength={500} onChange={(e) => set({ ...draft, pinText: e.target.value })} placeholder={"Room rules:\nbe kind to each other!"} />
        ) : null}
        {draft.pinKind === "link" ? (
          <>
            <input className="fr-input" value={draft.pinUrl} inputMode="url" maxLength={2048} onChange={(e) => set({ ...draft, pinUrl: e.target.value })} placeholder="https://…" />
            <input className="fr-input" value={draft.pinText} maxLength={500} onChange={(e) => set({ ...draft, pinText: e.target.value })} placeholder="what it is (optional)" />
          </>
        ) : null}
      </div>
    </>
  );
}

/** Moderators open a new room: a title, a topic, who it's for, what's pinned. */
export function HostRoomSheet({ forumId, open, onClose, onCreated }: { forumId: string; open: boolean; onClose: () => void; onCreated: (roomId: string) => void }) {
  const create = useCreateRoom(forumId);
  const [draft, setDraft] = useState<RoomDraft>(() => draftOf());
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || create.isPending) return;
    const pinned = pinOf(draft);
    if (typeof pinned === "string") return setError(pinned);
    setError(null);
    create.mutate(
      { name: draft.name.trim(), topic: draft.topic.trim(), access: draft.access, pinned },
      {
        onSuccess: ({ channel }) => {
          setDraft(draftOf());
          onClose();
          onCreated(channel.id);
        },
        onError: (err) => setError(errorText(err, "The room wasn't opened.")),
      },
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="host a room">
      <form className="fr-sheet" onSubmit={submit}>
        <RoomFields draft={draft} set={setDraft} />
        {error ? <p className="fr-error">{error}</p> : null}
        <button type="submit" className="ck-pillbtn ck-pillbtn--orange fr-sheet__submit" disabled={!draft.name.trim() || create.isPending}>
          {create.isPending ? "opening…" : "open the room"}
        </button>
      </form>
    </Sheet>
  );
}

/** The host or a moderator changes the room: title, topic, who it's for, the pinned banner or link. */
export function EditRoomSheet({ forumId, room, open, onClose }: { forumId: string; room: ForumChannel; open: boolean; onClose: () => void }) {
  const update = useUpdateRoom(forumId, room.id);
  const toast = useToast();
  const [draft, setDraft] = useState<RoomDraft>(() => draftOf(room));
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || update.isPending) return;
    const pinned = pinOf(draft);
    if (typeof pinned === "string") return setError(pinned);
    setError(null);
    update.mutate(
      { name: draft.name.trim(), topic: draft.topic.trim(), access: draft.access, pinned },
      {
        onSuccess: () => {
          toast("Room updated");
          onClose();
        },
        onError: (err) => setError(errorText(err, "The room wasn't changed.")),
      },
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={`# ${room.name}`}>
      <form className="fr-sheet" onSubmit={submit}>
        <RoomFields draft={draft} set={setDraft} />
        {error ? <p className="fr-error">{error}</p> : null}
        <button type="submit" className="ck-pillbtn fr-sheet__submit" disabled={!draft.name.trim() || update.isPending}>
          {update.isPending ? "saving…" : "save"}
        </button>
      </form>
    </Sheet>
  );
}

/** Just the host banner, from the "pin a host banner?" prompt. */
export function PinBannerSheet({ forumId, room, open, onClose }: { forumId: string; room: ForumChannel; open: boolean; onClose: () => void }) {
  const update = useUpdateRoom(forumId, room.id);
  const toast = useToast();
  const [text, setText] = useState(room.pinned?.kind === "banner" ? room.pinned.text : "");

  function save(pinned: RoomPin | null) {
    update.mutate(
      { pinned },
      {
        onSuccess: () => {
          toast(pinned ? "Pinned" : "Unpinned");
          onClose();
        },
        onError: (e) => toast(errorText(e, "Couldn't pin that.")),
      },
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="host banner">
      <div className="fr-sheet">
        <textarea className="fr-textarea" style={{ minHeight: 140 }} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder={"Room rules:\nbe kind to each other!"} autoFocus />
        <button type="button" className="ck-pillbtn ck-pillbtn--orange fr-sheet__submit" disabled={!text.trim() || update.isPending} onClick={() => save({ kind: "banner", text: text.trim(), url: null })}>
          publish
        </button>
        {room.pinned ? (
          <button type="button" className="fr-danger" disabled={update.isPending} onClick={() => save(null)}>
            remove pinned item
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------- moderators ---- */

/** The owner (super moderator) picks moderators from the foroom's members. */
export function ModeratorsSheet({ forumId, open, onClose }: { forumId: string; open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim().toLowerCase().replace(/^@/, ""));
  const members = useForumMembers(forumId, query, open);
  const setModerator = useSetModerator(forumId);
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  function change(userId: string, name: string, on: boolean) {
    setBusy(userId);
    setModerator.mutate(
      { userId, on },
      {
        onSuccess: () => toast(on ? `${name} is now a moderator` : `${name} is no longer a moderator`),
        onError: (e) => toast(errorText(e)),
        onSettled: () => setBusy(null),
      },
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="moderators">
      <div className="fr-sheet">
        <p className="lv-sheet__lead">Moderators open rooms, pin banners, change the foroom&apos;s photos and remove messages.</p>
        <label className="fr-search">
          <SearchIcon size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="search members" aria-label="Search members" />
        </label>
        <div className="fr-list-scroll">
          {members.isPending ? <div className="fx-spinner" /> : null}
          {members.data && !members.data.length ? <p className="fr-hint">{query ? "No members by that name." : "No members yet."}</p> : null}
          <div className="fr-people">
            {members.data?.map((m) => (
              <div key={m.id} className="fr-person">
                <Avatar author={m} size={40} />
                <span className="fr-person__who">
                  <strong>
                    {m.displayName}
                    <OfficialBadge show={m.official} size={14} />
                  </strong>
                  <span>@{m.handle}{roleLabel(m.role) ? ` · ${roleLabel(m.role)}` : ""}</span>
                </span>
                {m.role === "owner" ? null : m.role === "moderator" ? (
                  <button type="button" className="ck-pillbtn ck-pillbtn--dark ck-pillbtn--sm" disabled={busy === m.id} onClick={() => change(m.id, m.displayName, false)}>
                    remove
                  </button>
                ) : (
                  <button type="button" className="ck-pillbtn ck-pillbtn--sm" disabled={busy === m.id} onClick={() => change(m.id, m.displayName, true)}>
                    make mod
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------- invites ---- */

/**
 * Bring friends (people who follow you back) into a room: they get a
 * notification that opens it. Like the app's RoomInviteSheet.
 */
export function InviteFriendsSheet({
  forumId,
  room,
  open,
  onClose,
  onCopyLink,
}: {
  forumId: string;
  room: ForumChannel;
  open: boolean;
  onClose: () => void;
  onCopyLink?: () => void;
}) {
  const people = useFriendsToInvite(open);
  const toast = useToast();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const needle = q.trim().toLowerCase().replace(/^@/, "");
  const list = (people.data ?? []).filter((p) => !needle || p.displayName.toLowerCase().includes(needle) || p.handle.toLowerCase().includes(needle));

  async function send(id: string) {
    setBusy(id);
    try {
      const r = await inviteToRoom(forumId, room.id, [id]);
      if (r.invited) setSent((s) => new Set(s).add(id));
      else toast("You can invite friends who follow you back.");
    } catch (e) {
      toast(errorText(e, "Couldn't invite them."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="invite friends">
      <div className="fr-sheet">
        <p className="lv-sheet__lead">
          Bring friends into <strong>#{room.name}</strong>. They get a notification that opens the room.
        </p>
        <label className="fr-search">
          <SearchIcon size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="search friends" aria-label="Search friends" />
        </label>
        <div className="fr-list-scroll">
          {people.isPending ? <div className="fx-spinner" /> : null}
          {people.data && !list.length ? (
            <p className="fr-hint">
              {needle ? "No friends by that name." : "Friends are people you follow who follow you back. Share the foroom's link instead."}
            </p>
          ) : null}
          <div className="fr-people">
            {list.map((p) => (
              <div key={p.id} className="fr-person">
                <Link href={`/@${p.handle}`} onClick={onClose} aria-label={p.displayName}>
                  <Avatar author={p} size={40} />
                </Link>
                <span className="fr-person__who">
                  <strong>
                    {p.displayName}
                    <OfficialBadge show={p.official} size={14} />
                  </strong>
                  <span>@{p.handle}</span>
                </span>
                {sent.has(p.id) ? (
                  <span className="fr-role">invited ✓</span>
                ) : (
                  <button type="button" className="ck-pillbtn ck-pillbtn--sm" disabled={busy === p.id} onClick={() => void send(p.id)}>
                    invite
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        {onCopyLink ? (
          <button type="button" className="ck-pillbtn ck-pillbtn--dark" onClick={onCopyLink}>
            <LinkIcon size={16} /> copy the foroom&apos;s invite link
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}

/* --------------------------------------------------------- the pin ---- */

/**
 * What's pinned at the top of a room: a host banner or a link. Hosts and
 * moderators see a nudge to pin a banner when there's nothing.
 */
export function RoomPinned({
  room,
  canManage,
  onEdit,
  dismissed,
  onDismiss,
}: {
  room: ForumChannel;
  canManage: boolean;
  onEdit: () => void;
  dismissed: boolean;
  onDismiss: () => void;
}) {
  const pinned = room.pinned ?? null;
  if (pinned?.kind === "link" && pinned.url) {
    return (
      <a className="fr-pin" href={pinned.url} target="_blank" rel="noopener noreferrer nofollow ugc">
        <LinkIcon size={18} />
        <span className="fr-pin__text">
          {pinned.text || pinned.url}
          {pinned.text ? <span className="fr-pin__url">{pinned.url.replace(/^https?:\/\//, "")}</span> : null}
        </span>
      </a>
    );
  }
  if (pinned) {
    return canManage ? (
      <button type="button" className="fr-pin" onClick={onEdit} title="Change the pinned banner">
        <PinGlyph size={18} />
        <span className="fr-pin__text">{pinned.text}</span>
      </button>
    ) : (
      <div className="fr-pin">
        <PinGlyph size={18} />
        <span className="fr-pin__text">{pinned.text}</span>
      </div>
    );
  }
  if (!canManage || dismissed) return null;
  return (
    <div className="fr-pin fr-pin--prompt">
      <PinGlyph size={20} />
      <button type="button" onClick={onEdit} style={{ flex: 1, textAlign: "left", border: 0, background: "none", color: "inherit", font: "inherit", cursor: "pointer", padding: 0 }}>
        <strong>pin a host banner?</strong>
        <small>room rules, the topic, a welcome</small>
      </button>
      <button type="button" className="fr-pin__x" aria-label="Not now" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
