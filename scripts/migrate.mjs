// Applies pending SQL migrations. Runs automatically before `next build`
// when DATABASE_URL is available (e.g. on Vercel), and can be run manually.
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] DATABASE_URL fehlt – Migration übersprungen.");
  process.exit(0);
}
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
  console.log("[migrate] Datenbank ist aktuell.");
} catch (e) {
  console.error("[migrate] Fehler:", e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
