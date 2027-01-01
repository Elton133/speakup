"use client";

import "../../circles.css";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "../../../../lib/forooms-api";
import { cardFor } from "../../../../lib/cards";
import {
  useCircle,
  useHandOverCircle,
  useLeaveCircle,
  useMuteCircle,
  useRemoveCircleMember,
  useSetCircleRole,
  useUpdateCircle,
  type Circle,
  type CircleMember,
} from "../../../../lib/circles";
import { Avatar } from "../../../_ui/post-bits";
import { OfficialBadge } from "../../../_ui/official-badge";
import { useToast } from "../../../_ui/motion";
import { AuthButton } from "../../../_ui/auth-button";
import { ChevronLeftIcon, MoreIcon, UserAddIcon } from "../../../_ui/icons";
import { InviteModal, KindChip, LinkCard, VisibilityPicker } from "../../circle-bits";
import { Switch } from "../../../settings/settings-ui";

/**
 * Circle settings, like the app's (mobile/src/app/circles/[id]/settings.tsx):
 * its name and welcome note, who can find it, the invite link, the people in
 * it and their roles, and at the bottom, on purpose, leaving or deleting it.
 * The owner and admins can change things; everyone else sees them.
 */
export default function CircleSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const session = useSession();
  const circle = useCircle(id, session.status === "signedIn");

  if (session.status === "signedOut") {
    return (
      <div className="cr-page cr-page--narrow">
        <h1 className="cr-title">circle settings</h1>
        <AuthButton className="ck-pillbtn">sign in</AuthButton>
      </div>
    );
  }
  if (circle.isPending) return <div className="fx-spinner" />;
  if (!circle.data || !circle.data.viewerRole) {
    return (
      <div className="cr-page cr-page--narrow">
        <h1 className="cr-title">circle settings</h1>
        <p className="cr-hint">Only people in this circle can see its settings.</p>
        <Link className="ck-pillbtn" href={circle.data ? `/circles/${id}` : "/circles"}>{circle.data ? "back to the circle" : "your circles"}</Link>
      </div>
    );
  }
  // Keyed so the form starts from the saved values again after a change elsewhere.
  return <Settings key={`${circle.data.name}\n${circle.data.description}`} circle={circle.data} meId={session.user?.id} />;
}

function Settings({ circle: c, meId }: { circle: Circle; meId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const role = c.viewerRole;
  const owner = role === "owner";
  const staff = owner || role === "admin";
  const update = useUpdateCircle(c.id);
  const setRole = useSetCircleRole(c.id);
  const remove = useRemoveCircleMember(c.id);
  const leave = useLeaveCircle(c.id, owner);
  const handOver = useHandOverCircle(c.id);
  const mute = useMuteCircle(c.id);
  const [name, setName] = useState(c.name);
  const [about, setAbout] = useState(c.description);
  const [inviting, setInviting] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const members = (c.members ?? []).filter((m) => m.status === "active");
  const invited = (c.members ?? []).filter((m) => m.status === "invited");
  const isPublic = c.visibility === "public";
  const canInvite = staff || isPublic;
  const dirty = name.trim() !== c.name || about.trim() !== c.description;
  const fail = (what: string) => (e: Error) => toast(e.message || what);

  function save() {
    if (!name.trim()) return toast("Give the circle a name.");
    update.mutate({ name: name.trim(), description: about.trim() }, { onSuccess: () => toast("Saved"), onError: fail("Couldn't save.") });
  }

  function optionsFor(m: CircleMember) {
    if (m.id === meId || m.role === "owner") return [];
    const out: { label: string; danger?: boolean; run: () => void }[] = [];
    if (owner) {
      out.push(
        m.role === "admin"
          ? { label: "Remove as admin", run: () => setRole.mutate({ userId: m.id, role: "member" }, { onSuccess: () => toast(`${m.displayName} is a member now`), onError: fail("Couldn't change that.") }) }
          : { label: "Make admin", run: () => setRole.mutate({ userId: m.id, role: "admin" }, { onSuccess: () => toast(`${m.displayName} is an admin now`), onError: fail("Couldn't change that.") }) },
      );
      if (m.status === "active") {
        out.push({
          label: "Make owner",
          run: () => {
            if (!confirm(`Hand “${c.name}” over to ${m.displayName}? They become the owner and you stay on as an admin. You can't undo this yourself.`)) return;
            handOver.mutate(m.id, { onSuccess: () => toast(`${m.displayName} owns “${c.name}” now`), onError: fail("Couldn't hand it over.") });
          },
        });
      }
    }
    if (owner || (role === "admin" && m.role === "member")) {
      out.push({
        label: m.status === "invited" ? "Cancel invitation" : "Remove from circle",
        danger: true,
        run: () => {
          if (m.status === "active" && !confirm(`Remove ${m.displayName} from “${c.name}”?`)) return;
          remove.mutate(m.id, { onSuccess: () => toast(m.status === "invited" ? "Invitation cancelled" : `${m.displayName} was removed`), onError: fail("Couldn't remove them.") });
        },
      });
    }
    return out;
  }

  function leaveOrDelete() {
    if (!confirm(owner ? `Delete “${c.name}” for everyone? The chat and everything in it goes. This can't be undone.` : `Leave “${c.name}”?`)) return;
    leave.mutate(undefined, {
      onSuccess: () => {
        toast(owner ? "Circle deleted" : "You left the circle");
        router.push("/circles");
      },
      onError: fail("That didn't work."),
    });
  }

  const person = (m: CircleMember) => {
    const options = m.status === "active" ? optionsFor(m) : owner || role === "admin" ? optionsFor(m).filter((o) => o.danger) : [];
    return (
      <div key={m.id} className="cr-member">
        <Link href={`/@${m.handle}`} className="cr-member__who">
          <Avatar author={m} size={40} />
          <span className="cr-person__text">
            <strong>
              {m.displayName}
              <OfficialBadge size={14} show={m.official} />
              {m.id === meId ? <span className="cr-you"> (you)</span> : null}
            </strong>
            <small>@{m.handle}</small>
          </span>
        </Link>
        {m.status === "invited" ? <span className="cr-role cr-role--invited">invited</span> : m.role !== "member" ? <span className={`cr-role ${m.role === "owner" ? "is-owner" : ""}`}>{m.role === "owner" ? "host" : "admin"}</span> : null}
        {options.length ? (
          <div className="ck-more-wrap">
            <button type="button" className="ck-iconbtn" aria-label={`Options for ${m.displayName}`} aria-expanded={menuFor === m.id} onClick={() => setMenuFor(menuFor === m.id ? null : m.id)}>
              <MoreIcon size={20} />
            </button>
            {menuFor === m.id ? (
              <>
                <div className="ck-backdrop" onClick={() => setMenuFor(null)} />
                <div className="ck-dropdown" role="menu">
                  {options.map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      role="menuitem"
                      className={`ck-dropdown__item ${o.danger ? "is-danger" : ""}`}
                      onClick={() => {
                        setMenuFor(null);
                        o.run();
                      }}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="cr-page cr-page--narrow">
      <div className="cr-settings-head">
        <Link href={`/circles/${c.id}`} className="ck-iconbtn" aria-label="Back to the circle">
          <ChevronLeftIcon size={26} />
        </Link>
        <h1 className="cr-title">circle settings</h1>
      </div>

      <div className="cr-hero-card" style={{ backgroundImage: `url(${cardFor({ id: c.id }).image})`, backgroundColor: cardFor({ id: c.id }).bg }}>
        <KindChip visibility={c.visibility} label />
        <strong>{c.name}</strong>
        <small>
          {members.length} {members.length === 1 ? "member" : "members"}
          {owner ? " · you started it" : staff ? " · you're an admin" : ""}
        </small>
      </div>

      <h2 className="cr-section">about</h2>
      <div className="cr-box">
        <input
          className="cr-box__name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          readOnly={!staff}
          maxLength={40}
          placeholder="circle name"
          aria-label="Circle name"
        />
        <div className="cr-rule" />
        <textarea
          className="cr-box__about"
          value={about}
          onChange={(e) => setAbout(e.target.value)}
          readOnly={!staff}
          maxLength={160}
          rows={3}
          placeholder={staff ? "a welcome note: what's this circle about? (optional)" : "no description"}
          aria-label="Circle description"
        />
      </div>
      {staff && dirty ? (
        <div className="cr-actions cr-actions--start">
          <button type="button" className="ck-pillbtn" disabled={update.isPending} onClick={save}>{update.isPending ? "saving…" : "save changes"}</button>
          <button type="button" className="ck-pillbtn ck-pillbtn--dark" onClick={() => (setName(c.name), setAbout(c.description))}>undo</button>
        </div>
      ) : null}

      <h2 className="cr-section">who can find it</h2>
      <VisibilityPicker
        value={c.visibility ?? "private"}
        disabled={!staff || update.isPending}
        onChange={(v) =>
          update.mutate({ visibility: v }, { onSuccess: () => toast(v === "public" ? "Anyone can find it now" : "It's private now"), onError: fail("Couldn't change it.") })
        }
      />
      {!staff ? <p className="cr-hint">Only the owner and admins can change this.</p> : null}

      <h2 className="cr-section">bring people in</h2>
      {canInvite ? (
        <button type="button" className="ck-pillbtn ck-pillbtn--orange cr-wide" onClick={() => setInviting(true)}>
          <UserAddIcon size={18} /> invite friends
        </button>
      ) : null}
      <LinkCard circle={c} canReset={staff} />

      <h2 className="cr-section">people · {members.length}</h2>
      <div className="cr-box cr-box--list">{members.map(person)}</div>
      {invited.length ? (
        <>
          <h2 className="cr-section">invited · {invited.length}</h2>
          <div className="cr-box cr-box--list">{invited.map(person)}</div>
        </>
      ) : null}
      {staff ? <p className="cr-hint">Use ••• next to someone to {owner ? "make them an admin, hand the circle over, or " : ""}remove them.</p> : null}

      <h2 className="cr-section">notifications</h2>
      <div className="cr-box">
        <label className="cr-toggle">
          <span>
            <strong>mute this circle</strong>
            <small>No pushes or chimes from it. New messages still show as unread.</small>
          </span>
          <Switch
            label="Mute this circle"
            checked={Boolean(c.muted)}
            disabled={mute.isPending}
            onChange={(on) => mute.mutate(on, { onSuccess: ({ muted }) => toast(muted ? "Circle muted" : "Circle unmuted"), onError: fail("Couldn't change that.") })}
          />
        </label>
      </div>

      <button type="button" className="cr-danger" disabled={leave.isPending} onClick={leaveOrDelete}>
        {owner ? "delete circle" : "leave circle"}
      </button>
      {owner && members.length > 1 ? <p className="cr-hint">Want to leave but keep it going? Make someone else the owner first (••• next to them).</p> : null}

      <InviteModal circle={c} open={inviting} onClose={() => setInviting(false)} canInvite={canInvite} />
    </div>
  );
}
