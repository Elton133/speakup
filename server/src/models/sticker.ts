import { Schema, model, type InferSchemaType } from "mongoose";

/**
 * Someone's sticker tray: stickers they made from their own photos, and ones
 * they saved from chats (GIPHY, animated emoji, or someone else's).
 */
const savedStickerSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    url: { type: String, required: true },
    source: { type: String, enum: ["custom", "giphy", "emoji"], required: true },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
  },
  { timestamps: true },
);
savedStickerSchema.index({ userId: 1, url: 1 }, { unique: true });
savedStickerSchema.index({ userId: 1, createdAt: -1 });
export type SavedSticker = InferSchemaType<typeof savedStickerSchema>;
export const SavedStickerModel = model("SavedSticker", savedStickerSchema);
