import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!token || !url || !anonKey || !serviceKey)
    return NextResponse.json({ error: "Push delivery is not configured." }, { status: 503 });

  const caller = createSupabaseClient(url, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: auth } = await caller.auth.getUser(token);
  if (!auth.user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const input = (await request.json()) as { postId?: string; kind?: "like" | "comment" };
  if (!input.postId || !["like", "comment"].includes(input.kind || ""))
    return NextResponse.json({ error: "Invalid interaction." }, { status: 400 });

  const admin = createSupabaseClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: notice } = await admin
    .from("notifications")
    .select("id,recipient_id,message")
    .eq("actor_id", auth.user.id)
    .eq("post_id", input.postId)
    .eq("kind", input.kind!)
    .is("push_sent_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!notice) return NextResponse.json({ ok: true, pushed: 0 });

  const [{ data: preferences }, { data: subscriptions }] = await Promise.all([
    admin
      .from("notification_preferences")
      .select("push_enabled")
      .eq("user_id", notice.recipient_id)
      .maybeSingle(),
    admin
      .from("push_subscriptions")
      .select("id,endpoint")
      .eq("user_id", notice.recipient_id)
      .contains("subscription", { transport: "expo" }),
  ]);
  if (!preferences?.push_enabled || !subscriptions?.length)
    return NextResponse.json({ ok: true, pushed: 0 });

  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(
      subscriptions.map((subscription) => ({
        to: subscription.endpoint,
        title: input.kind === "comment" ? "New response" : "Your thought is travelling",
        body: notice.message,
        sound: "default",
        channelId: "community",
        data: { postId: input.postId },
      })),
    ),
  });
  if (!response.ok)
    return NextResponse.json({ error: "Expo rejected the push request." }, { status: 502 });
  const receipt = (await response.json()) as {
    data?: Array<{ status?: string; details?: { error?: string } }>;
  };
  const invalidIndexes = (receipt.data || [])
    .map((item, index) => (item.details?.error === "DeviceNotRegistered" ? index : -1))
    .filter((index) => index >= 0);
  if (invalidIndexes.length)
    await admin
      .from("push_subscriptions")
      .delete()
      .in(
        "id",
        invalidIndexes.map((index) => subscriptions[index].id),
      );
  await admin
    .from("notifications")
    .update({ push_sent_at: new Date().toISOString() })
    .eq("id", notice.id);
  return NextResponse.json({ ok: true, pushed: subscriptions.length - invalidIndexes.length });
}
