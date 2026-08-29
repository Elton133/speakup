import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";

async function moderatorClient() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: allowed } = await supabase.rpc("is_moderator");
  return allowed ? { supabase, user: auth.user } : null;
}

export async function GET() {
  const context = await moderatorClient();
  if (!context) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { data, error } = await context.supabase
    .from("outreach_events")
    .select(
      "id,title,partner_name,public_location,starts_at,capacity,volunteer_count,status,created_at,outreach_volunteers(user_id,status,emergency_contact_name,emergency_contact_phone,profiles!outreach_volunteers_user_id_fkey(display_name))",
    )
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ events: data });
}

export async function POST(request: Request) {
  const context = await moderatorClient();
  if (!context) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await request.json()) as {
    title?: string;
    summary?: string;
    partnerName?: string;
    publicLocation?: string;
    privateAddress?: string;
    startsAt?: string;
    capacity?: number;
    needs?: string[];
  };
  if (
    !body.title?.trim() ||
    !body.summary?.trim() ||
    !body.partnerName?.trim() ||
    !body.publicLocation?.trim()
  )
    return NextResponse.json(
      { error: "Title, summary, partner, and public location are required." },
      { status: 400 },
    );
  const { data, error } = await context.supabase
    .from("outreach_events")
    .insert({
      created_by: context.user.id,
      title: body.title.trim(),
      summary: body.summary.trim(),
      partner_name: body.partnerName.trim(),
      public_location: body.publicLocation.trim(),
      private_address: body.privateAddress?.trim() || null,
      starts_at: body.startsAt || null,
      capacity: Number(body.capacity) || 12,
      needs: (body.needs || []).map((item) => item.trim()).filter(Boolean),
      status: "planning",
    })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}

export async function PATCH(request: Request) {
  const context = await moderatorClient();
  if (!context) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await request.json()) as { id?: string; status?: string; volunteerUserId?: string };
  if (
    body.id &&
    body.volunteerUserId &&
    ["confirmed", "waitlisted", "attended", "declined"].includes(body.status || "")
  ) {
    const { error } = await context.supabase
      .from("outreach_volunteers")
      .update({ status: body.status, updated_at: new Date().toISOString() })
      .eq("event_id", body.id)
      .eq("user_id", body.volunteerUserId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }
  if (!body.id || !["planning", "confirmed", "completed", "cancelled"].includes(body.status || ""))
    return NextResponse.json({ error: "Invalid event update." }, { status: 400 });
  const { error } = await context.supabase
    .from("outreach_events")
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
