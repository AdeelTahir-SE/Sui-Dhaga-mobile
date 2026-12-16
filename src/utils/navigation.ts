import { router, type Href } from "expo-router";

/**
 * Opens `href` as the only screen on the stack.
 * Use after sign-in so the login screen doesn't stay mounted underneath:
 * its "already signed in, go home" effect would otherwise keep firing.
 */
export function resetTo(href: string) {
  if (router.canDismiss()) router.dismissAll();
  router.replace(href as Href);
}
