import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { clientIp, handler, HttpError, json, parseBody } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

const Body = z.object({
  name: z.string().trim().min(1, "Bitte gib deinen Namen ein.").max(80, "Der Name ist zu lang."),
  email: z.string().trim().toLowerCase().email("Bitte gib eine gültige E-Mail-Adresse ein.").max(200),
  password: z.string().min(8, "Das Passwort muss mindestens 8 Zeichen lang sein.").max(200, "Das Passwort ist zu lang."),
});

export const POST = handler(async (req) => {
  const ip = clientIp(req);
  const rl = await rateLimit(`register:${ip}`, 60, 3600);
  if (!rl.ok) throw new HttpError(429, "Zu viele Registrierungen. Bitte versuche es später erneut.");
  const body = await parseBody(req, Body, 10_000);
  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, body.email)).limit(1);
  if (existing.length) throw new HttpError(409, "Für diese E-Mail-Adresse gibt es bereits ein Konto.", "email_taken");
  const passwordHash = await hashPassword(body.password);
  const [user] = await db.insert(schema.users).values({ name: body.name, email: body.email, passwordHash }).returning({ id: schema.users.id, name: schema.users.name, email: schema.users.email });
  await createSession(user.id);
  return json({ user }, 201);
});
