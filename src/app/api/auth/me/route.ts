import { getCurrentUser } from "@/lib/auth";
import { handler, json } from "@/lib/http";

export const GET = handler(async () => {
  const user = await getCurrentUser();
  return json({ user }, { headers: { "Cache-Control": "no-store" } });
});
