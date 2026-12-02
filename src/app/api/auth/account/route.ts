import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { destroyAllSessions, destroySession, hashPassword, verifyPassword, createSession } from "@/lib/auth";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  currentPassword: z.string().max(200).optional(),
  newPassword: z.string().min(8, "Das neue Passwort muss mindestens 8 Zeichen lang sein.").max(200).optional(),
});

export const PATCH = handler(async (req) => {
  const me = await requireUser();
  const body = await parseBody(req, Patch, 10_000);
  const updates: Partial<typeof schema.users.$inferInsert> = { updatedAt: new Date() };
  if (body.name) updates.name = body.name;
  if (body.newPassword) {
    const rl = await rateLimit(`pwchange:${me.id}`, 10, 3600);
    if (!rl.ok) throw new HttpError(429, "Zu viele Versuche. Bitte später erneut versuchen.");
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, me.id));
    if (!body.currentPassword || !(await verifyPassword(body.currentPassword, u.passwordHash))) {
      throw new HttpError(400, "Das aktuelle Passwort ist nicht korrekt.");
    }
    updates.passwordHash = await hashPassword(body.newPassword);
  }
  await db.update(schema.users).set(updates).where(eq(schema.users.id, me.id));
  if (body.newPassword) {
    await destroyAllSessions(me.id);
    await createSession(me.id);
  }
  return json({ ok: true });
});

const Del = z.object({ password: z.string().max(200) });

export const DELETE = handler(async (req) => {
  const me = await requireUser();
  const body = await parseBody(req, Del, 10_000);
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, me.id));
  if (!(await verifyPassword(body.password, u.passwordHash))) throw new HttpError(400, "Das Passwort ist nicht korrekt.");
  await destroySession();
  await db.delete(schema.users).where(eq(schema.users.id, me.id)); // cascades to all user data
  return json({ ok: true });
});
