"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "../../lib/forooms-api";
import { useAuthPrompt } from "../_ui/providers";
import Home from "../page";

/** /signup: the feed, with the Sign up modal open over it (shareable link). */
export default function Page() {
  const session = useSession();
  const prompt = useAuthPrompt();
  const router = useRouter();
  useEffect(() => {
    if (session.status === "signedIn") router.replace("/");
    else if (session.status === "signedOut") prompt(undefined, "signup");
  }, [session.status, prompt, router]);
  return <Home />;
}
