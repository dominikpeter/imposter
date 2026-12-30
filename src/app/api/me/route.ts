import { aiUser, emailLogin, providers } from "@/lib/auth";
import { aiEnabled } from "@/lib/rateLimit";
import { coffeeOn } from "@/lib/coffee";

// GET → who is signed in (for AI features) and which login providers are configured
export async function GET(req: Request) {
  const [user, ai] = await Promise.all([aiUser(req), aiEnabled()]);
  return Response.json({ user, providers, email: emailLogin, coffee: coffeeOn, ai }, { headers: { "Cache-Control": "no-store" } });
}
