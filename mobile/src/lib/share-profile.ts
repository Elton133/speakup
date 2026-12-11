import { Share } from "react-native";

/** Opens the system share sheet with a pointer to someone's profile. */
export function shareProfile(handle: string) {
  Share.share({ message: `Find me on SpeakUp: @${handle}` }).catch(() => undefined);
}
