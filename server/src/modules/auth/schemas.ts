import { z } from "zod";

// Letters, numbers, underscore. No leading/trailing underscore, no doubles —
// handles are identity, so near-duplicates are an impersonation vector.
const handle = z
  .string()
  .trim()
  .min(3, "At least 3 characters.")
  .max(24, "At most 24 characters.")
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/, "Letters, numbers and underscores only.")
  .refine((v) => !v.includes("__"), "No double underscores.");

// Length beats composition rules: a 12-char passphrase is stronger than
// "P@ss1" and people actually remember it.
const password = z.string().min(12, "At least 12 characters.").max(200);

const thisYear = new Date().getFullYear();
export const birthYearSchema = z.coerce
  .number()
  .int()
  .min(thisYear - 120, "Enter your birth year.")
  .max(thisYear - 4, "Enter your birth year.");

/**
 * The server decides the age group from the birth year (see models/user.ts
 * ageGroupOf) — a client-sent group is never trusted. Under-13s must give a
 * parent's email, which must not be their own.
 */
export function withAgeRules<T extends z.ZodType<{ birthYear: number; parentEmail?: string | null; email?: string }>>(schema: T) {
  return schema.superRefine((v, ctx) => {
    const youngest = thisYear - v.birthYear - 1;
    if (youngest < 13) {
      if (!v.parentEmail) ctx.addIssue({ code: "custom", path: ["parentEmail"], message: "A parent or guardian's email is needed." });
      else if (v.email && v.parentEmail.toLowerCase() === v.email.toLowerCase()) {
        ctx.addIssue({ code: "custom", path: ["parentEmail"], message: "Use a grown-up's email, not your own." });
      }
    }
  });
}

export const registerSchema = withAgeRules(
  z.object({
    email: z.email("Enter a valid email."),
    password,
    handle,
    displayName: z.string().trim().min(1, "Enter a name.").max(40),
    birthYear: birthYearSchema,
    parentEmail: z.email("Enter a valid email.").nullish(),
  }),
);

/** For accounts made without one (social sign-in). Settable once. */
/**
 * The one-time setup after Apple or Google sign-up: the birth year, and the
 * name and username they choose (Apple often shares no name at all).
 */
export const setAgeSchema = withAgeRules(
  z.object({
    birthYear: birthYearSchema,
    parentEmail: z.email("Enter a valid email.").nullish(),
    displayName: z.string().trim().min(1, "Add your name.").max(40, "At most 40 characters.").optional(),
    handle: handle.optional(),
  }),
);

/**
 * Password log-in. `identifier` is an email, a phone number or an @handle;
 * `email` is still accepted from older app versions.
 */
export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1, "Enter your phone, email or username.").max(200).optional(),
    email: z.string().trim().max(200).optional(),
    password: z.string().min(1, "Enter your password."),
  })
  .transform((v) => ({ identifier: (v.identifier ?? v.email ?? "").trim(), password: v.password }))
  .refine((v) => v.identifier.length > 0, { message: "Enter your phone, email or username.", path: ["identifier"] });

/* ------------------------------------------------- one-time codes ---- */

const channel = z.enum(["sms", "email"]);

export const otpSendSchema = z.object({
  channel,
  /** A phone number (any common Ghana format) or an email address. */
  to: z.string().trim().min(3).max(200),
});

export const otpVerifySchema = z.object({
  channel,
  to: z.string().trim().min(3).max(200),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

/** YYYY-MM-DD, a real date, between 4 and 120 years ago. */
export const birthDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your birthday.")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    const year = Number(v.slice(0, 4));
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && year >= thisYear - 120 && year <= thisYear - 4;
  }, "Enter your birthday.");

/** Finishing a sign-up after a verified code. */
export const otpCompleteSchema = z
  .object({
    ticket: z.string().min(10),
    displayName: z.string().trim().min(1, "Enter a name.").max(40),
    handle,
    birthDate: birthDateSchema,
    parentEmail: z.email("Enter a valid email.").nullish(),
    /** Optional: people can always log in with a code instead. */
    password: password.optional(),
  })
  .superRefine((v, ctx) => {
    const youngest = thisYear - Number(v.birthDate.slice(0, 4)) - 1;
    if (youngest < 13 && !v.parentEmail) ctx.addIssue({ code: "custom", path: ["parentEmail"], message: "A parent or guardian's email is needed." });
  });

export const refreshSchema = z.object({ refreshToken: z.string().min(1) });

export const forgotPasswordSchema = z.object({
  email: z.email("Enter a valid email."),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, "That link is not complete."),
  // Reuses the same rule as registration: a reset must not be a way to set a
  // weaker password than sign-up would have allowed.
  password,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export const oauthSchema = z.object({
  /** The provider's OpenID Connect ID token, from the native SDK. */
  idToken: z.string().min(1),
  /**
   * Apple returns the user's name only on the very first authorization, and
   * only to the client — it is never in the token. The client forwards it here
   * so a first sign-in does not create an account called "Friend".
   */
  displayName: z.string().trim().max(40).optional(),
  /**
   * Apple only: the one-time authorization code. The server exchanges it for
   * a refresh token so deleting the account can revoke the Apple sign-in.
   */
  authorizationCode: z.string().min(1).max(2000).optional(),
});

/** Changing the password while signed in. `current` is left out by accounts that don't have one yet. */
export const changePasswordSchema = z.object({
  current: z.string().max(200).optional(),
  next: password,
  /** Setting a first password: the code emailed by POST /auth/password/code. */
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.").optional(),
});
