import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

let instance: { db: Db; sql: postgres.Sql } | null = null;

function connect() {
  if (instance) return instance;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { max: 10 });
  instance = { db: drizzle(sql, { schema }), sql };
  return instance;
}

/** Lazily connected Drizzle client (reads DATABASE_URL on first use). */
export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = connect().db;
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export function getSql(): postgres.Sql {
  return connect().sql;
}

export async function closeDb(): Promise<void> {
  if (!instance) return;
  await instance.sql.end();
  instance = null;
}
