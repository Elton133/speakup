import { Schema, model } from "mongoose";

/**
 * One Cloudflare Stream upload, from the moment its upload URL is issued.
 * Posts reference it by `uid`; the server fills in the playback URLs from this
 * record rather than trusting a client-sent URL, and the Stream webhook moves
 * it to "ready" or "failed".
 */
const videoSchema = new Schema(
  {
    uid: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["uploading", "ready", "failed"], default: "uploading" },
    durationMs: { type: Number, default: null },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    error: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);
videoSchema.index({ uid: 1 }, { unique: true });
videoSchema.index({ userId: 1, createdAt: -1 });
export const VideoModel = model("Video", videoSchema);
