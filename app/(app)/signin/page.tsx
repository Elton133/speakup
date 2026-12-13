"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "../../lib/forooms-api";
import { useAuthPrompt } from "../_ui/providers";
import Home from "../page";

/** /signin: the feed, with the Log in modal open over it (shareable link). */
export default function Page() {
  const session = useSession();
  const prompt = useAuthPrompt();
  const router = useRouter();
  useEffect(() => {
    if (session.status === "signedIn") router.replace("/");
    else if (session.status === "signedOut") prompt(undefined, "login");
  }, [session.status, prompt, router]);
  return <Home />;
}
