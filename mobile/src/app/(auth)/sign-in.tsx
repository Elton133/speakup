import { AuthFlow } from "@/components/auth-flow";

/** Log in: phone (code or password) or email/username, Google or Apple. */
export default function SignInScreen() {
  return <AuthFlow initialMode="login" />;
}
