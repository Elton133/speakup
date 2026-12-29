import { AuthFlow } from "@/components/auth-flow";

/** Sign up: birthday, then a phone or email confirmed with a code, then a profile. */
export default function SignUpScreen() {
  return <AuthFlow initialMode="signup" />;
}
