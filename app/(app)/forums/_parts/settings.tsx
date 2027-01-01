"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Sheet } from "../../_ui/live/live-bits";
import { Avatar } from "../../_ui/post-bits";
import { OfficialBadge } from "../../_ui/official-badge";
import { useToast } from "../../_ui/motion";
import { LockGlyph, SearchIcon } from "../../_ui/icons";
import type { ForumSettings } from "../../../lib/types";
import {
  ROOM_SIZES,
  settingsOf,
  useDeleteForum,
  useDeleteRoom,
  useForumBans,
  useForumMembers,
  useHandOverForum,
  useRemoveMember,
  useReorderRooms,
  useResetInvites,
  useSetModerator,
  useUnban,
  useUpdateForum,
  type ForumFull,
  type ForumMember,
} from "../../../lib/forums";
import { errorText, roleLabel } from "./bits";

/**
 * Foroom settings for its owner and moderators, like the app's settings
 * sheet (mobile/src/app/forum/[id]/settings.tsx): name and description, room
 * size, who can go live and open rooms, the rooms in order, the people
 * (moderators, remove, ban, hand over), who's banned, the invite link, and
 * (owner) deleting the foroom. Choices save as soon as they're picked.
 */
export function ForumSettingsSheet({
  forum: f,
  open,
  onClose,
  onRoomDeleted,
  onDeleted,
}: {
  forum: ForumFull;
  open: boolean;
  onClose: () => void;
  onRoomDeleted: (roomId: string) => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const update = useUpdateForum(f.id);
  const settings = settingsOf(f);
  const [name, setName] = useState<string | null>(null);
  const [about, setAbout] = useState<string | null>(null);
  const nameValue = name ?? f.name;
  const aboutValue = about ?? f.description;
  const dirty = nameValue.trim() !== f.name || aboutValue.trim() !== f.description;
  const nameOk = nameValue.trim().length >= 3;

  function set(change: Partial<ForumSettings>) {
    update.mutate({ settings: change }, { onError: (e) => toast(errorText(e, "Couldn't change that.")) });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!dirty || !nameOk || update.isPending) return;
    update.mutate(
      { name: nameValue.trim(), description: aboutValue.trim() },
      {
        onSuccess: () => {
          setName(null);
          setAbout(null);
          toast("Saved");
        },
        onError: (err) => toast(errorText(err, "Couldn't save.")),
      },
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title="foroom settings">
      <div className="fr-sheet fr-settings">
        <form className="fr-field" onSubmit={save}>
          <span className="fr-label">about</span>
          <input className="fr-input" value={nameValue} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="name" aria-label="Foroom name" />
          <textarea className="fr-textarea" value={aboutValue} maxLength={160} onChange={(e) => setAbout(e.target.value)} placeholder="what it's about" aria-label="Foroom description" />
          {dirty ? (
            <button type="submit" className="ck-pillbtn ck-pillbtn--orange fr-sheet__submit" disabled={!nameOk || update.isPending}>
              {update.isPending ? "saving…" : "save"}
            </button>
          ) : null}
        </form>

        <div className="fr-field">
          <span className="fr-label">room size</span>
          <p className="fr-hint">How many can listen in a live here. When it fills up, people can ask for a seat and the host can make room.</p>
          <div className="fr-seg" role="radiogroup" aria-label="Room size">
            {ROOM_SIZES.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={settings.roomSize === n} className={settings.roomSize === n ? "is-on" : ""} onClick={() => settings.roomSize !== n && set({ roomSize: n })}>
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="fr-field">
          <span className="fr-label">who can go live</span>
          <div className="fr-seg" role="radiogroup" aria-label="Who can go live">
            <button type="button" role="radio" aria-checked={settings.goLive === "members"} className={settings.goLive === "members" ? "is-on" : ""} onClick={() => settings.goLive !== "members" && set({ goLive: "members" })}>
              any member
            </button>
            <button type="button" role="radio" aria-checked={settings.goLive === "moderators"} className={settings.goLive === "moderators" ? "is-on" : ""} onClick={() => settings.goLive !== "moderators" && set({ goLive: "moderators" })}>
              moderators
            </button>
          </div>
        </div>

        <div className="fr-field">
          <span className="fr-label">who can open rooms</span>
          <div className="fr-seg" role="radiogroup" aria-label="Who can open rooms">
            <button type="button" role="radio" aria-checked={settings.openRooms === "moderators"} className={settings.openRooms === "moderators" ? "is-on" : ""} onClick={() => settings.openRooms !== "moderators" && set({ openRooms: "moderators" })}>
              moderators
            </button>
            <button type="button" role="radio" aria-checked={settings.openRooms === "members"} className={settings.openRooms === "members" ? "is-on" : ""} onClick={() => settings.openRooms !== "members" && set({ openRooms: "members" })}>
              any member
            </button>
          </div>
          <p className="fr-hint">A foroom can have up to 20 rooms. Changes apply to new lives; one that&apos;s on keeps its size.</p>
        </div>

        <Rooms forum={f} onRoomDeleted={onRoomDeleted} />
        <Members forum={f} />
        <Banned forumId={f.id} />
        <InviteReset forumId={f.id} />
        {f.viewerRole === "owner" ? <DeleteForum forum={f} onDeleted={onDeleted} /> : null}
      </div>
    </Sheet>
  );
}

/** The rooms, top first: move one up or down, or delete it. */
function Rooms({ forum: f, onRoomDeleted }: { forum: ForumFull; onRoomDeleted: (roomId: string) => void }) {
  const toast = useToast();
  const reorder = useReorderRooms(f.id);
  const remove = useDeleteRoom(f.id);
  const rooms = f.channels;

  function move(index: number, by: -1 | 1) {
    const to = index + by;
    if (to < 0 || to >= rooms.length) return;
    const ids = rooms.map((r) => r.id);
    [ids[index], ids[to]] = [ids[to]!, ids[index]!];
    reorder.mutate(ids, { onError: (e) => toast(errorText(e, "Couldn't move it.")) });
  }

  function drop(roomId: string, roomName: string) {
    if (!confirm(`Delete “${roomName}”? Its chat goes for everyone, and a live in it ends. This can't be undone.`)) return;
    remove.mutate(roomId, {
      onSuccess: () => {
        toast("Room deleted");
        onRoomDeleted(roomId);
      },
      onError: (e) => toast(errorText(e, "Couldn't delete it.")),
    });
  }

  return (
    <div className="fr-field">
      <span className="fr-label">rooms</span>
      <p className="fr-hint">The order people see them in.</p>
      <div className="fr-setlist">
        {rooms.map((r, i) => (
          <div key={r.id} className="fr-setrow">
            <span className="fr-setrow__name">
              {r.access === "members" ? <LockGlyph size={13} /> : "#"} {r.name}
            </span>
            <button type="button" className="fr-setbtn" aria-label={`Move ${r.name} up`} disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)}>
              ↑
            </button>
            <button type="button" className="fr-setbtn" aria-label={`Move ${r.name} down`} disabled={i === rooms.length - 1 || reorder.isPending} onClick={() => move(i, 1)}>
              ↓
            </button>
            <button type="button" className="fr-setbtn fr-setbtn--danger" aria-label={`Delete ${r.name}`} disabled={rooms.length <= 1 || remove.isPending} onClick={() => drop(r.id, r.name)}>
              delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Everyone in the foroom. Pick someone for what you can do about them. */
function Members({ forum: f }: { forum: ForumFull }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim().toLowerCase().replace(/^@/, ""));
  const members = useForumMembers(f.id, query, true);
  const setModerator = useSetModerator(f.id);
  const remove = useRemoveMember(f.id);
  const handOver = useHandOverForum(f.id);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const owner = f.viewerRole === "owner";
  const busy = setModerator.isPending || remove.isPending || handOver.isPending;

  function done(message: string) {
    return {
      onSuccess: () => {
        toast(message);
        setOpenFor(null);
      },
      onError: (e: unknown) => toast(errorText(e)),
    };
  }

  function actions(m: ForumMember) {
    // Moderators act on members; only the owner acts on moderators; nobody on the owner.
    const over = m.role !== "owner" && (owner || m.role === "member");
    return (
      <div className="fr-setactions">
        {owner && m.role !== "owner" ? (
          <>
            <button type="button" className="ck-pillbtn ck-pillbtn--sm ck-pillbtn--dark" disabled={busy} onClick={() => setModerator.mutate({ userId: m.id, on: m.role === "member" }, done(m.role === "member" ? `${m.displayName} is now a moderator` : `${m.displayName} is no longer a moderator`))}>
              {m.role === "member" ? "make moderator" : "remove as moderator"}
            </button>
            <button
              type="button"
              className="ck-pillbtn ck-pillbtn--sm ck-pillbtn--dark"
              disabled={busy}
              onClick={() => confirm(`Hand “${f.name}” to ${m.displayName}? They become the owner; you stay on as a moderator.`) && handOver.mutate(m.id, done(`${m.displayName} owns it now`))}
            >
              hand over foroom
            </button>
          </>
        ) : null}
        {over ? (
          <>
            <button type="button" className="ck-pillbtn ck-pillbtn--sm ck-pillbtn--dark fr-danger-pill" disabled={busy} onClick={() => confirm(`Remove ${m.displayName}? They can join again.`) && remove.mutate({ userId: m.id, ban: false }, done(`${m.displayName} was removed`))}>
              remove
            </button>
            <button type="button" className="ck-pillbtn ck-pillbtn--sm ck-pillbtn--dark fr-danger-pill" disabled={busy} onClick={() => confirm(`Ban ${m.displayName}? They leave and can't join again until the ban is lifted.`) && remove.mutate({ userId: m.id, ban: true }, done(`${m.displayName} was banned`))}>
              ban
            </button>
          </>
        ) : null}
        {!over && !(owner && m.role !== "owner") ? <p className="fr-hint">{m.role === "owner" ? "The owner hands the foroom over before anything else." : "Only the owner can change a moderator."}</p> : null}
      </div>
    );
  }

  return (
    <div className="fr-field">
      <span className="fr-label">members</span>
      <p className="fr-hint">Pick someone to {owner ? "make them a moderator, hand the foroom over, " : ""}remove or ban them.</p>
      <label className="fr-search">
        <SearchIcon size={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="search members" aria-label="Search members" />
      </label>
      <div className="fr-list-scroll">
        {members.isPending ? <div className="fx-spinner" /> : null}
        {members.data && !members.data.length ? <p className="fr-hint">{query ? "No members by that name." : "No members yet."}</p> : null}
        <div className="fr-people">
          {members.data?.map((m) => (
            <div key={m.id}>
              <button type="button" className="fr-person fr-person--btn" aria-expanded={openFor === m.id} onClick={() => setOpenFor(openFor === m.id ? null : m.id)}>
                <Avatar author={m} size={40} />
                <span className="fr-person__who">
                  <strong>
                    {m.displayName}
                    <OfficialBadge show={m.official} size={14} />
                  </strong>
                  <span>@{m.handle}</span>
                </span>
                {roleLabel(m.role) ? <span className="fr-role">{roleLabel(m.role)}</span> : null}
              </button>
              {openFor === m.id ? (
                <>
                  {actions(m)}
                  <Link href={`/@${m.handle}`} className="fr-linkbtn" style={{ marginLeft: 58 }}>
                    view profile
                  </Link>
                </>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Who's banned, with a way to lift it. Hidden when nobody is. */
function Banned({ forumId }: { forumId: string }) {
  const toast = useToast();
  const bans = useForumBans(forumId, true);
  const unban = useUnban(forumId);
  if (!bans.data?.length) return null;
  return (
    <div className="fr-field">
      <span className="fr-label">banned</span>
      <div className="fr-people">
        {bans.data.map((b) => (
          <div key={b.id} className="fr-person">
            <Avatar author={b} size={40} />
            <span className="fr-person__who">
              <strong>{b.displayName}</strong>
              <span>@{b.handle}</span>
            </span>
            <button
              type="button"
              className="ck-pillbtn ck-pillbtn--sm"
              disabled={unban.isPending}
              onClick={() => unban.mutate(b.id, { onSuccess: () => toast(`${b.displayName} can join again`), onError: (e) => toast(errorText(e)) })}
            >
              unban
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function InviteReset({ forumId }: { forumId: string }) {
  const toast = useToast();
  const reset = useResetInvites(forumId);
  return (
    <div className="fr-field">
      <span className="fr-label">invite link</span>
      <p className="fr-hint">If a link got somewhere it shouldn&apos;t, reset it. Every link shared so far stops working; sharing again makes a new one.</p>
      <button
        type="button"
        className="ck-pillbtn ck-pillbtn--dark"
        disabled={reset.isPending}
        onClick={() => confirm("Reset the invite links? Every invite link to this foroom stops working.") && reset.mutate(undefined, { onSuccess: () => toast("Invite links reset"), onError: (e) => toast(errorText(e)) })}
      >
        {reset.isPending ? "resetting…" : "reset invite link"}
      </button>
    </div>
  );
}

function DeleteForum({ forum: f, onDeleted }: { forum: ForumFull; onDeleted: () => void }) {
  const toast = useToast();
  const remove = useDeleteForum(f.id);
  return (
    <button
      type="button"
      className="fr-danger"
      disabled={remove.isPending}
      onClick={() =>
        confirm(`Delete “${f.name}” for everyone? Its rooms, chats and photos go for every member, and any live in it ends. This can't be undone.`) &&
        remove.mutate(undefined, {
          onSuccess: () => {
            toast("Foroom deleted");
            onDeleted();
          },
          onError: (e) => toast(errorText(e, "Couldn't delete it.")),
        })
      }
    >
      {remove.isPending ? "deleting…" : "delete foroom"}
    </button>
  );
}
