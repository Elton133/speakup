"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "../../lib/forooms-api";

/** "Profile" in the nav: your own page, or sign in. */
export default function MyProfile() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.status === "signedIn" && session.user) router.replace(`/@${session.user.handle}`);
    if (session.status === "signedOut") router.replace("/signin");
  }, [session, router]);
  return <div className="fx-spinner" />;
}
