import { redirect } from "next/navigation";

/** The old Supabase dashboard moved to /admin. */
export default function ModerationPage() {
  redirect("/admin");
}
