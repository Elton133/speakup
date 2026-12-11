import type { ApiAuthor } from "@/api/types";

type Reply = { status: number; data?: unknown };

/**
 * Sample data for the reactions endpoints (dev bypass only).
 *
 * POST /posts/:id/reactions { type } and DELETE /posts/:id/reactions both
 * answer 204. The mock posts carry no reaction counts — the client treats
 * missing counts as 0 and its optimistic patch keeps the UI in step.
 */
export function reactionsRoute(
  method: string,
  path: string,
  body: unknown,
  params: Record<string, unknown>,
  me: ApiAuthor,
  people: ApiAuthor[],
): Reply | null {
  void body;
  void params;
  void me;
  void people;
  if (!/^\/posts\/[^/]+\/reactions$/.test(path)) return null;
  const verb = method.toLowerCase();
  if (verb === "post" || verb === "delete") return { status: 204 };
  return null;
}
