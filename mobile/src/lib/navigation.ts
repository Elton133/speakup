import { router } from "expo-router";

/**
 * Back, or home when there is nothing to go back to.
 *
 * A screen opened with `replace` (sign-in ↔ sign-up), from a deep link or as
 * the first screen has no history, and a bare `router.back()` there throws
 * "The action 'GO_BACK' was not handled". Home redirects signed-out people to
 * the welcome screen, so this is safe in every state.
 */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
