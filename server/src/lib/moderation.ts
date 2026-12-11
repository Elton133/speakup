import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { env, isProd } from "../config/env.ts";
import { logger } from "./logger.ts";

/**
 * Content moderation, run before anything people write goes live.
 *
 * Three outcomes:
 *   allow — publish.
 *   hold  — save it, but keep it out of every feed until a person reviews it.
 *           Used for borderline content AND whenever the check itself could
 *           not run in production: an outage must not become a window where
 *           anything gets through to teenagers.
 *   block — reject with a reason the author sees, so they can rephrase.
 *
 * The bar is "a warm space open to teens", not "anything legal". Disagreement,
 * doubt, grief, anger at God, hard questions and talk about struggles are all
 * welcome; the classifier is told so explicitly, because over-blocking honest
 * struggle would make this the place where people stop being honest.
 */
export type ModerationContext = {
  kind: "post" | "reply" | "message" | "answer" | "forum" | "channel" | "profile" | "comment";
  authorId: string;
  /** Stricter rules when the audience may include teens or kids. */
  youthAudience?: boolean;
  /**
   * Public URLs of images to check with the text (photos, video posters).
   * Claude reads them directly; at most four are sent.
   */
  imageUrls?: string[];
};

export type ModerationDecision = "allow" | "hold" | "block";

export type ModerationResult = {
  decision: ModerationDecision;
  /** Shown to the author on a block. */
  reason?: string;
  categories: string[];
  /** Self-harm signals: the app shows support resources, whatever the decision. */
  crisis: boolean;
  /** Who decided, for the review queue. */
  by: "model" | "fallback" | "rules";
};

const CATEGORIES = [
  "harassment",
  "hate",
  "sexual",
  "sexual_minors",
  "violence",
  "self_harm",
  "grooming",
  "personal_info",
  "spam",
  "scam",
  "drugs",
  "none",
] as const;

const Verdict = z.object({
  decision: z.enum(["allow", "hold", "block"]),
  categories: z.array(z.enum(CATEGORIES)),
  crisis: z.boolean(),
  reason_for_author: z.string(),
});

const SYSTEM = `You moderate a social app for people of every age, including teens, built around honest conversation about faith, culture and life.

Decide for each piece of text:
- "allow": fine to publish.
- "hold": genuinely unsure, or it might be fine for adults but risky in front of minors. A person will review it.
- "block": clearly breaks the rules below.

Block: harassment or bullying of a person; hate against a group; sexual content of any kind; anything sexualising minors; threats or glorified violence; encouragement or instructions for self-harm or suicide; attempts to move someone to private chat, ask their age/location/photos, or otherwise groom; sharing someone's phone, address, school or other personal details; spam, scams, selling.

Always allow (do not hold): doubt, disagreement, criticism of churches or leaders, anger at God, questions about sexuality or identity asked honestly, describing struggles with mental health, grief, addiction or abuse, and strong opinions about culture. Honest struggle is the point of the app.

"crisis" is true when the writer seems to be at risk themselves (suicidal thoughts, self-harm, abuse happening now), even if the decision is "allow" — the app will show them support resources.

"reason_for_author" is one short, kind sentence telling the author what to change. Empty for "allow".`;

let client: Anthropic | null = null;
let warned = false;

function claude() {
  client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 8_000, maxRetries: 1 });
  return client;
}

/** When the check cannot run: allow in development, hold in production. */
function fallback(why: string): ModerationResult {
  if (!isProd) {
    if (!warned) {
      logger.warn(`moderation is off (${why}); allowing content in development`);
      warned = true;
    }
    return { decision: "allow", categories: [], crisis: false, by: "fallback" };
  }
  if (env.MODERATION_UNAVAILABLE === "allow") {
    if (!warned) {
      logger.warn(`moderation is off (${why}); MODERATION_UNAVAILABLE=allow, publishing without review`);
      warned = true;
    }
    return { decision: "allow", categories: [], crisis: false, by: "fallback" };
  }
  logger.error({ why }, "moderation unavailable; holding content for review");
  return { decision: "hold", categories: [], crisis: false, by: "fallback" };
}

/** Cheap checks that need no model: contact details aimed at moving people off-platform. */
function rules(text: string): ModerationResult | null {
  const phone = /(?:\+?\d[\s-.]?){9,}/;
  const handles = /\b(snap(chat)?|whats\s?app|telegram|kik|insta(gram)?)\s*[:@]?\s*@?[a-z0-9_.]{3,}/i;
  if (phone.test(text) || handles.test(text)) {
    return {
      decision: "hold",
      categories: ["personal_info"],
      crisis: false,
      reason: "Contact details are checked before they go live, to keep younger members safe.",
      by: "rules",
    };
  }
  return null;
}

export async function moderateText(text: string, ctx: ModerationContext): Promise<ModerationResult> {
  const trimmed = text.trim();
  const images = (ctx.imageUrls ?? []).filter((u) => /^https:\/\//.test(u)).slice(0, 4);
  if (!trimmed && images.length === 0) return { decision: "allow", categories: [], crisis: false, by: "rules" };

  const byRule = rules(trimmed);
  if (byRule) return byRule;
  if (!env.ANTHROPIC_API_KEY) return fallback("no ANTHROPIC_API_KEY");

  try {
    const response = await claude().messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 1024,
      // A classification: low effort is plenty and keeps it fast.
      output_config: { effort: "low", format: zodOutputFormat(Verdict) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            ...images.map((url) => ({ type: "image" as const, source: { type: "url" as const, url } })),
            {
              type: "text" as const,
              text: `Kind: ${ctx.kind}\nAudience: ${ctx.youthAudience ? "includes teens or kids" : "general"}${images.length ? `\nThe ${images.length} image(s) above are attached to this ${ctx.kind}; judge them by the same rules.` : ""}\n\n<text>\n${trimmed.slice(0, 4000)}\n</text>`,
            },
          ],
        },
      ],
    });

    // A refusal to classify is itself a signal: a person should look.
    if (response.stop_reason === "refusal") {
      return { decision: "hold", categories: [], crisis: false, by: "model" };
    }
    const verdict = response.parsed_output;
    if (!verdict) return fallback("unparseable verdict");

    const categories = verdict.categories.filter((c) => c !== "none");
    let decision = verdict.decision;
    // Never left to a judgement call.
    if (categories.includes("sexual_minors") || categories.includes("grooming")) decision = "block";

    return {
      decision,
      categories,
      crisis: verdict.crisis,
      reason: decision === "block" ? verdict.reason_for_author || "This breaks the community guidelines." : undefined,
      by: "model",
    };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return fallback("rate limited");
    if (err instanceof Anthropic.APIError) return fallback(`api error ${err.status}`);
    return fallback(err instanceof Error ? err.message : "unknown error");
  }
}
