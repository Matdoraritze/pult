// Applies pending SQL migrations. Runs automatically before `next build`
// when DATABASE_URL is available (e.g. on Vercel), and can be run manually.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.log("[migrate] DATABASE_URL fehlt – Migration übersprungen.");
  process.exit(0);
}
const u = new URL(url);
u.searchParams.delete("channel_binding");
const mode = u.searchParams.get("sslmode");
u.searchParams.delete("sslmode");
const local = ["localhost", "127.0.0.1", "::1"].includes(u.hostname);
const sql = postgres(u.toString(), { max: 1, prepare: false, ssl: local && mode !== "require" ? false : "require", onnotice: () => {} });
try {
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
  console.log("[migrate] Datenbank ist aktuell.");
} catch (e) {
  console.error("[migrate] Fehler:", e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
