import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;

type Db = ReturnType<typeof drizzle<typeof schema>>;
const g = globalThis as unknown as { __pultSql?: postgres.Sql; __pultDb?: Db };

function create(): Db {
  if (!url) throw new Error("DATABASE_URL ist nicht gesetzt.");
  const sql =
    g.__pultSql ??
    postgres(url, {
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
