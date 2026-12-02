import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createSession, getDummyHash, verifyPassword } from "@/lib/auth";
import { clientIp, handler, HttpError, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

const Body = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().max(200),
});

export const POST = handler(async (req) => {
  const body = await parseBody(req, Body, 10_000);
  const ip = clientIp(req);
  const [a, b] = await Promise.all([rateLimit(`login-ip:${ip}`, 200, 900), rateLimit(`login-email:${body.email}`, 10, 900)]);
  if (!a.ok || !b.ok) throw new HttpError(429, "Zu viele Anmeldeversuche. Bitte warte ein paar Minuten.");
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, body.email)).limit(1);
  const ok = user ? await verifyPassword(body.password, user.passwordHash) : (await verifyPassword(body.password, await getDummyHash()), false);
  if (!user || !ok) throw new HttpError(401, "E-Mail-Adresse oder Passwort ist falsch.", "invalid_credentials");
  await createSession(user.id);
  return json({ user: { id: user.id, name: user.name, email: user.email } });
});
