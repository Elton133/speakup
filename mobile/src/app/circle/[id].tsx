import { Redirect } from "expo-router";

/** Circles became Forums. Old links land on the Forums tab. */
export default function CirclesRedirect() {
  return <Redirect href="/forums" />;
}
