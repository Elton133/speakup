import { Schema, model, type InferSchemaType } from "mongoose";

export const CRAFTS = ["music", "art", "film", "writing", "design", "photography"] as const;

/** A member who makes things. Each has an automatic broadcast channel. */
const creatorSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    crafts: { type: [String], enum: CRAFTS, default: [] },
    tagline: { type: String, default: "", maxlength: 140 },
    links: {
      type: [new Schema({ label: { type: String, maxlength: 30 }, url: { type: String, maxlength: 300 } }, { _id: false })],
      default: [],
    },
    channelId: { type: Schema.Types.ObjectId, ref: "Broadcast", required: true },
    verified: { type: Boolean, default: false },
    acceptedAt: { type: Date, default: () => new Date() },
    status: { type: String, enum: ["live", "held", "removed"], default: "live" },
  },
  { timestamps: true, versionKey: false },
);
creatorSchema.index({ userId: 1 }, { unique: true });
creatorSchema.index({ crafts: 1, status: 1 });
export type Creator = InferSchemaType<typeof creatorSchema>;
export const CreatorModel = model("Creator", creatorSchema);
