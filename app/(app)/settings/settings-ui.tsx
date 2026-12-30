"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { AuthButton } from "../_ui/auth-button";
import { ChevronLeftIcon, ChevronRightIcon } from "../_ui/icons";
import "./settings.css";

/**
 * The pieces every settings page is built from, like the app's settings
 * screens: a back bar with a Titan One title, rounded groups of rows with a
 * coloured icon tile, and switches.
 */

export function SubPage({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="fx-page fx-page--narrow st">
      <div className="st-bar">
        <button
          className="st-round"
          aria-label="Back"
          onClick={() => (history.length > 1 ? router.back() : router.push("/settings"))}
        >
          <ChevronLeftIcon size={22} strokeWidth={2} />
        </button>
        <h1 className="st-title">{title}</h1>
      </div>
      {intro ? <p className="st-intro">{intro}</p> : null}
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="st-section">{children}</h2>;
}

export function Group({ children }: { children: React.ReactNode }) {
  return <div className="st-group">{children}</div>;
}

type RowProps = {
  icon?: IconSvgElement;
  /** Tile colour behind the icon. */
  tint?: string;
  label: React.ReactNode;
  detail?: React.ReactNode;
  external?: boolean;
};

function RowInner({ icon, tint, label, detail, external, end }: RowProps & { end?: React.ReactNode }) {
  return (
    <>
      {icon ? (
        <span className="st-tile" style={{ background: tint ?? "#1f1f1f" }} aria-hidden="true">
          <HugeiconsIcon icon={icon} size={19} color="#fff" strokeWidth={1.9} />
        </span>
      ) : null}
      <span className="st-row__text">
        <span className="st-row__label">{label}</span>
        {detail ? <span className="st-row__detail">{detail}</span> : null}
      </span>
      {end ??
        (external ? (
          <HugeiconsIcon icon={ArrowUpRight01Icon} size={18} color="#8b8b8b" strokeWidth={1.9} aria-hidden="true" />
        ) : (
          <ChevronRightIcon size={18} className="st-chev" />
        ))}
    </>
  );
}

/** A row that opens another page. */
export function LinkRow({ href, ...rest }: RowProps & { href: string }) {
  return (
    <Link href={href} className="st-row" {...(rest.external ? { target: "_blank", rel: "noopener" } : {})}>
      <RowInner {...rest} />
    </Link>
  );
}

/** A row that does something here. */
export function ButtonRow({ onClick, danger, disabled, end, ...rest }: RowProps & { onClick: () => void; danger?: boolean; disabled?: boolean; end?: React.ReactNode }) {
  return (
    <button className={`st-row ${danger ? "is-danger" : ""}`} onClick={onClick} disabled={disabled}>
      <RowInner {...rest} end={end ?? <span />} />
    </button>
  );
}

/** A row with a switch; the whole row toggles it. */
export function SwitchRow({
  label,
  detail,
  icon,
  tint,
  checked,
  disabled,
  onChange,
}: RowProps & { checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={`st-row ${disabled ? "is-disabled" : ""}`}>
      <RowInner icon={icon} tint={tint} label={label} detail={detail} end={<Switch checked={checked} disabled={disabled} onChange={onChange} label={typeof label === "string" ? label : undefined} />} />
    </label>
  );
}

export function Switch({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; label?: string }) {
  return (
    <span className="st-switch">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
      <span className="st-switch__track" aria-hidden="true">
        <span className="st-switch__thumb" />
      </span>
    </span>
  );
}

/** Shown on account pages to a signed-out visitor. */
export function SignInFirst({ what }: { what: string }) {
  return (
    <div className="st-empty">
      <strong>sign in first</strong>
      <p>Sign in to see {what}.</p>
      <AuthButton className="st-pill">sign in</AuthButton>
    </div>
  );
}

export function LoadState({ loading, error, onRetry }: { loading: boolean; error: boolean; onRetry: () => void }) {
  if (loading) return <div className="fx-spinner" />;
  if (error) {
    return (
      <div className="st-empty">
        <strong>that didn&apos;t load</strong>
        <p>Check your connection and try again.</p>
        <button className="st-pill" onClick={onRetry}>try again</button>
      </div>
    );
  }
  return null;
}
