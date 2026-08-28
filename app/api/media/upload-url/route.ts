import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { createClient as createTokenClient } from "@supabase/supabase-js";
import { createR2Client, getR2Config } from "../../../../lib/cloudflare/r2";
import { createClient } from "../../../../lib/supabase/server";

export const runtime = "nodejs";

const ALLOWED_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "audio/mpeg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/wav",
  "audio/webm",
  "audio/ogg",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/avif",
]);

function safeExtension(fileName: string, mimeType: string) {
  const fromName = fileName.toLowerCase().match(/\.([a-z0-9]{2,5})$/)?.[1];
  if (fromName) return fromName;
  if (mimeType.startsWith("video/")) return "mp4";
  if (mimeType.startsWith("audio/")) return "webm";
  return mimeType.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
}

export async function POST(request: Request) {
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const cookieClient = await createClient();
  const tokenClient =
    bearer && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ? createTokenClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
          {
            auth: { persistSession: false },
            global: { headers: { Authorization: `Bearer ${bearer}` } },
          },
        )
      : null;
  const { data: auth } = tokenClient
    ? await tokenClient.auth.getUser(bearer)
    : await cookieClient.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let body: { fileName?: string; mimeType?: string; size?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const fileName = body.fileName?.trim() || "recording.webm";
  const mimeType = body.mimeType?.toLowerCase().split(";")[0] || "";
  const size = Number(body.size);
  const kind = mimeType.startsWith("video/")
    ? "video"
    : mimeType.startsWith("audio/")
      ? "audio"
      : mimeType.startsWith("image/")
        ? "image"
        : null;
  const maxSize =
    kind === "video" ? 100 * 1024 * 1024 : kind === "audio" ? 25 * 1024 * 1024 : 15 * 1024 * 1024;

  if (!kind || !ALLOWED_TYPES.has(mimeType))
    return NextResponse.json(
      { error: "Use a supported image, MP4/WebM video, or MP3/M4A/WAV/WebM audio file." },
      { status: 415 },
    );
  if (!Number.isFinite(size) || size <= 0 || size > maxSize)
    return NextResponse.json(
      {
        error: `${kind === "video" ? "Videos" : kind === "audio" ? "Audio files" : "Images"} must be under ${kind === "video" ? "100 MB" : kind === "audio" ? "25 MB" : "15 MB"}.`,
      },
      { status: 413 },
    );

  try {
    const config = getR2Config();
    const extension = safeExtension(fileName, mimeType);
    const key = `community/${auth.user.id}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${extension}`;
    const uploadUrl = await getSignedUrl(
      createR2Client(),
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: mimeType,
        ContentLength: size,
      }),
      { expiresIn: 300 },
    );
    return NextResponse.json({
      uploadUrl,
      key,
      publicUrl: `${config.publicBaseUrl}/${key}`,
      kind,
      mimeType,
      size,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cloudflare R2 is unavailable.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
