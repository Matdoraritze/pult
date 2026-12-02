import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

/** Normalize hosted Postgres URLs (Neon, Supabase, …) for postgres.js. */
export function dbUrl(raw = process.env.DATABASE_URL || process.env.POSTGRES_URL): { url: string; ssl: false | "require" } | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    u.searchParams.delete("channel_binding"); // not a server parameter; postgres.js would forward it
    const local = ["localhost", "127.0.0.1", "::1"].includes(u.hostname);
    const mode = u.searchParams.get("sslmode");
    u.searchParams.delete("sslmode");
    return { url: u.toString(), ssl: local && mode !== "require" ? false : "require" };
  } catch {
    return { url: raw, ssl: false };
  }
}

type Db = ReturnType<typeof drizzle<typeof schema>>;
const g = globalThis as unknown as { __pultSql?: postgres.Sql; __pultDb?: Db };

function create(): Db {
  const conf = dbUrl();
  if (!conf) throw new Error("DATABASE_URL ist nicht gesetzt.");
  const sql =
    g.__pultSql ??
    postgres(conf.url, {
      ssl: conf.ssl,
      max: Number(process.env.DB_POOL_MAX ?? 5),
      idle_timeout: 20,
      connect_timeout: 15,
      prepare: false, // compatible with transaction poolers (Neon, Supabase, PgBouncer)
      onnotice: () => {},
    });
  g.__pultSql = sql;
  return drizzle(sql, { schema });
}

export const db: Db = new Proxy({} as Db, {
  get(_t, prop) {
    g.__pultDb ??= create();
    return Reflect.get(g.__pultDb, prop);
  },
});

export { schema };
