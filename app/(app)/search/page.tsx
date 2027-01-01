"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HugeiconsIcon } from "@hugeicons/react";
import { Clock01Icon } from "@hugeicons/core-free-icons";
import { useSession } from "../../lib/forooms-api";
import { useForums } from "../../lib/queries";
import {
  useJoinCircle,
  useJoinForoom,
  useSearchAll,
  useSuggestedPeople,
  type SearchCircle,
  type SearchForoom,
  type SearchPerson,
  type SuggestedPerson,
} from "../../lib/account";
import { Avatar } from "../_ui/post-bits";
import { PostGrid } from "../_ui/grid";
import { OfficialBadge } from "../_ui/official-badge";
import { ChevronRightIcon, CircleIcon, CloseIcon, SearchIcon } from "../_ui/icons";
import { softSpring } from "../_ui/motion";
import { useAuthPrompt } from "../_ui/providers";
import { useToast } from "../_ui/motion";
import { topicSlug } from "../../lib/explore";
import { FollowPill } from "./follow-pill";
import "./search.css";

const FILTERS = ["all", "forooms", "circles", "people", "posts"] as const;
type Filter = (typeof FILTERS)[number];
/** Starting points for people who don't know what to type yet (as in the app). */
const IDEAS = ["money", "relationships", "faith", "family", "politics", "career", "culture", "technology"];

/* ------------------------------------------------------ recent searches ---- */

const RECENT_KEY = "forooms.recentSearches";
const recentListeners = new Set<() => void>();
let recentCache: string[] | null = null;
function readRecent(): string[] {
  if (recentCache) return recentCache;
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    recentCache = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    recentCache = [];
  }
  return recentCache;
}
function writeRecent(next: string[]) {
  recentCache = next;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* private mode: kept for this visit only */
  }
  for (const l of recentListeners) l();
}
const NONE: string[] = [];

/** The last few searches, kept in this browser. */
function useRecentSearches() {
  const items = useSyncExternalStore(
    (l) => {
      recentListeners.add(l);
      return () => recentListeners.delete(l);
    },
    readRecent,
    () => NONE,
  );
  return {
    items,
    add: (q: string) => {
      const v = q.trim();
      if (v) writeRecent([v, ...items.filter((i) => i.toLowerCase() !== v.toLowerCase())].slice(0, 8));
    },
    remove: (q: string) => writeRecent(items.filter((i) => i !== q)),
    clear: () => writeRecent([]),
  };
}

/* ---------------------------------------------------------------- page ---- */

/**
 * Search: forooms, public circles, people and posts, like the app's
 * (mobile/src/app/search.tsx). Before you type: recent searches, ideas,
 * forooms to explore and people you might know. As you type, results come
 * in live, filterable by kind.
 */
function Search() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const [draft, setDraft] = useState(params.get("q") ?? "");
  const [filter, setFilter] = useState<Filter>("all");
  const term = useDebounced(draft.trim(), 250);
  const recents = useRecentSearches();

  // Keep the address in step so a search can be shared or revisited.
  useEffect(() => {
    router.replace(term ? `/search?q=${encodeURIComponent(term)}` : "/search", { scroll: false });
  }, [term, router]);

  const results = useSearchAll(term);
  const forums = useForums(null);
  const suggested = useSuggestedPeople(!term && session.status === "signedIn");
  const r = term ? results.data : undefined;

  const show = {
    forums: (filter === "all" || filter === "forooms") && Boolean(r?.forums.length),
    circles: (filter === "all" || filter === "circles") && Boolean(r?.circles.length),
    people: (filter === "all" || filter === "people") && Boolean(r?.people.length),
    topics: filter === "all" && Boolean(r?.topics.length),
    posts: (filter === "all" || filter === "posts") && Boolean(r?.posts.length),
  };
  const nothing = Boolean(r) && !Object.values(show).some(Boolean);
  const remember = () => recents.add(draft);
  const run = (q: string) => {
    setDraft(q);
    recents.add(q);
  };

  return (
    <div className="fx-page fx-page--narrow sr">
      <form
        className="sr-box"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          remember();
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <SearchIcon size={20} />
        <input
          autoFocus={!draft}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="forooms, people, and more"
          aria-label="Search forooms, people, and more"
          enterKeyHint="search"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        {draft ? (
          <button type="button" className="sr-box__clear" aria-label="Clear" onClick={() => setDraft("")}>
            <CloseIcon size={13} strokeWidth={2.6} />
          </button>
        ) : null}
      </form>

      {term ? (
        <>
          <div className="sr-filters" role="tablist" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f} role="tab" aria-selected={filter === f} className={`sr-filter ${filter === f ? "is-on" : ""}`} onClick={() => setFilter(f)}>
                {f}
              </button>
            ))}
          </div>

          {results.isPending ? <div className="fx-spinner" /> : null}
          {results.isError && !r ? (
            <div className="sr-empty">
              <strong>search didn&apos;t load</strong>
              <p>Check your connection and try again.</p>
              <button className="sr-pill" onClick={() => results.refetch()}>try again</button>
            </div>
          ) : null}
          {nothing ? (
            <div className="sr-empty">
              <strong>nothing for “{term}” yet</strong>
              <p>Try another word, a topic, or someone&apos;s name.</p>
            </div>
          ) : null}

          <AnimatePresence initial={false}>
            {show.forums && r ? (
              <Section key="forums" title="forooms">
                {r.forums.map((f) => (
                  <ForoomRow key={f.id} foroom={f} onOpen={remember} />
                ))}
              </Section>
            ) : null}
            {show.circles && r ? (
              <Section key="circles" title="circles">
                {r.circles.map((c) => (
                  <CircleRow key={c.id} circle={c} onOpen={remember} />
                ))}
              </Section>
            ) : null}
            {show.people && r ? (
              <Section key="people" title="people">
                {(filter === "people" ? r.people : r.people.slice(0, 5)).map((p) => (
                  <PersonRow key={p.id} person={p} onOpen={remember} />
                ))}
                {filter === "all" && r.people.length > 5 ? (
                  <button className="sr-more" onClick={() => setFilter("people")}>
                    see all {r.people.length} people
                  </button>
                ) : null}
              </Section>
            ) : null}
            {show.topics && r ? (
              <Section key="topics" title="topics">
                <div className="sr-ideas">
                  {r.topics.map((t) => (
                    <Link key={t.topic} className="sr-idea" href={`/topic/${topicSlug(t.topic)}`} onClick={remember}>
                      #{t.topic} <span className="sr-idea__count">{t.count}</span>
                    </Link>
                  ))}
                </div>
              </Section>
            ) : null}
            {show.posts && r ? (
              <Section key="posts" title="posts">
                <div onClickCapture={remember}>
                  <PostGrid posts={r.posts} />
                </div>
              </Section>
            ) : null}
          </AnimatePresence>
        </>
      ) : (
        <>
          {recents.items.length ? (
            <section>
              <div className="sr-head">
                <h2 className="sr-title">recent</h2>
                <button className="sr-link" onClick={recents.clear}>clear</button>
              </div>
              <ul className="sr-recent">
                {recents.items.map((q) => (
                  <li key={q}>
                    <button className="sr-recent__go" onClick={() => run(q)} aria-label={`Search ${q}`}>
                      <HugeiconsIcon icon={Clock01Icon} size={18} color="currentColor" strokeWidth={1.8} aria-hidden="true" />
                      <span>{q}</span>
                    </button>
                    <button className="sr-recent__x" aria-label={`Remove ${q}`} onClick={() => recents.remove(q)}>
                      <CloseIcon size={15} strokeWidth={2} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <h2 className="sr-title">try searching</h2>
          <div className="sr-ideas">
            {IDEAS.map((q) => (
              <button key={q} className="sr-idea" onClick={() => run(q)}>
                {q}
              </button>
            ))}
          </div>

          {forums.data?.length ? (
            <>
              <h2 className="sr-title">forooms to explore</h2>
              {forums.data.slice(0, 5).map((f) => (
                <ForoomRow
                  key={f.id}
                  foroom={{ id: f.id, name: f.name, description: f.description ?? "", avatarUrl: f.avatarUrl ?? null, coverUrl: f.coverUrl, memberCount: f.memberCount, joined: Boolean(f.viewerRole) }}
                />
              ))}
            </>
          ) : null}

          {suggested.data?.length ? (
            <>
              <h2 className="sr-title">people you might know</h2>
              <div className="sr-rail">
                {suggested.data.slice(0, 12).map((p) => (
                  <PersonCard key={p.id} person={p} />
                ))}
              </div>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={softSpring}>
      <h2 className="sr-title">{title}</h2>
      {children}
    </motion.section>
  );
}

const members = (n: number) => `${n} ${n === 1 ? "member" : "members"}`;

/* -------------------------------------------------------------- rows ---- */

/** Join from the row, signed in; the row itself opens the foroom. */
function JoinPill({ joined, name, onJoin }: { joined: boolean; name: string; onJoin: () => Promise<unknown> }) {
  const session = useSession();
  const prompt = useAuthPrompt();
  const toast = useToast();
  const [state, setState] = useState<"idle" | "busy" | "done">(joined ? "done" : "idle");
  if (state === "done") return <span className="sr-joined">joined</span>;
  return (
    <button
      className="sr-pill sr-pill--sm"
      disabled={state === "busy"}
      aria-label={`Join ${name}`}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (session.status !== "signedIn") return prompt(`Sign in to join ${name}.`);
        setState("busy");
        try {
          await onJoin();
          setState("done");
          toast(`You joined ${name}`);
        } catch (err) {
          setState("idle");
          toast(err instanceof Error ? err.message : "Couldn't join. Try again.");
        }
      }}
    >
      {state === "busy" ? "…" : "join"}
    </button>
  );
}

function ForoomRow({ foroom, onOpen }: { foroom: SearchForoom; onOpen?: () => void }) {
  const join = useJoinForoom();
  return (
    <Link href={`/forums/${foroom.id}`} className="sr-row" onClick={onOpen}>
      {foroom.avatarUrl || foroom.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- foroom art on our own CDN
        <img className="sr-mark" src={(foroom.avatarUrl ?? foroom.coverUrl)!} alt="" width={46} height={46} />
      ) : (
        <span className="sr-mark sr-mark--letter" aria-hidden="true">{foroom.name.trim().charAt(0).toLowerCase() || "f"}</span>
      )}
      <span className="sr-row__text">
        <strong>{foroom.name}</strong>
        <span>
          {members(foroom.memberCount)}
          {foroom.description ? ` · ${foroom.description}` : ""}
        </span>
      </span>
      {foroom.joined ? <ChevronRightIcon size={20} className="sr-chev" /> : <JoinPill joined={false} name={foroom.name} onJoin={() => join.mutateAsync(foroom.id)} />}
    </Link>
  );
}

/** A public circle: its colour with the circles mark, name, members, join. */
function CircleRow({ circle, onOpen }: { circle: SearchCircle; onOpen?: () => void }) {
  const join = useJoinCircle();
  return (
    <Link href={`/circles/${circle.id}`} className="sr-row" onClick={onOpen}>
      <span className="sr-mark sr-mark--circle" style={{ background: circle.color }} aria-hidden="true">
        <CircleIcon size={24} strokeWidth={1.8} />
      </span>
      <span className="sr-row__text">
        <strong>{circle.name}</strong>
        <span>
          public circle · {members(circle.memberCount)}
          {circle.description ? ` · ${circle.description}` : ""}
        </span>
      </span>
      {circle.joined ? <ChevronRightIcon size={20} className="sr-chev" /> : <JoinPill joined={false} name={circle.name} onJoin={() => join.mutateAsync(circle.id)} />}
    </Link>
  );
}

function PersonRow({ person, onOpen }: { person: SearchPerson; onOpen?: () => void }) {
  return (
    <Link href={`/@${person.handle}`} className="sr-row" onClick={onOpen}>
      <Avatar author={person} size={46} />
      <span className="sr-row__text">
        <strong>
          {person.displayName}
          <OfficialBadge size={15} show={person.official} />
        </strong>
        <span>
          @{person.handle}
          {person.bio ? ` · ${person.bio}` : ""}
        </span>
      </span>
      <FollowPill userId={person.id} name={person.displayName} following={person.viewerFollowing} />
    </Link>
  );
}

function PersonCard({ person }: { person: SuggestedPerson }) {
  return (
    <Link href={`/@${person.handle}`} className="sr-card">
      <Avatar author={person} size={60} />
      <strong>
        {person.displayName.split(" ")[0]}
        <OfficialBadge size={14} show={person.official} />
      </strong>
      <span>@{person.handle}</span>
      <FollowPill userId={person.id} name={person.displayName} following={false} />
    </Link>
  );
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="fx-spinner" />}>
      <Search />
    </Suspense>
  );
}
