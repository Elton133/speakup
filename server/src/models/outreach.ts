import { Schema, model } from "mongoose";

/** "Beyond the walls": in-person service events run with partner organisations. */
const eventSchema = new Schema(
  {
    title: { type: String, required: true, maxlength: 100 },
    summary: { type: String, default: "", maxlength: 1000 },
    partnerName: { type: String, default: "", maxlength: 80 },
    // Only a public meeting point is stored here, never a private address.
    publicLocation: { type: String, default: "", maxlength: 120 },
    startsAt: { type: Date, default: null },
    capacity: { type: Number, default: 10, min: 1 },
    volunteerCount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["draft", "confirmed", "completed", "cancelled"], default: "draft" },
    needs: { type: [String], default: [] },
    safeguardingNote: { type: String, default: "", maxlength: 1000 },
    /** Youngest age that may volunteer; under-18s always need staff confirmation. */
    minAge: { type: Number, default: 16 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, versionKey: false },
);
eventSchema.index({ status: 1, startsAt: 1 });
export const OutreachEventModel = model("OutreachEvent", eventSchema);

const volunteerSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "OutreachEvent", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["requested", "confirmed", "waitlisted", "attended", "declined"], default: "requested" },
    // Sensitive: only ever returned to staff.
    emergencyContactName: { type: String, required: true, maxlength: 80 },
    emergencyContactPhone: { type: String, required: true, maxlength: 30 },
    safeguardingAcknowledgedAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);
volunteerSchema.index({ eventId: 1, userId: 1 }, { unique: true });
volunteerSchema.index({ userId: 1 });
export const OutreachVolunteerModel = model("OutreachVolunteer", volunteerSchema);
