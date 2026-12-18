import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

type DrizzleDatabase = ReturnType<typeof drizzle>;
const globalForDb = globalThis as typeof globalThis & {
  __donPostgresPool?: Pool;
  __donDrizzleDb?: DrizzleDatabase;
};

function getDatabase(): DrizzleDatabase {
  if (globalForDb.__donDrizzleDb) return globalForDb.__donDrizzleDb;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required. Configure it in the server environment.");
  const pool = globalForDb.__donPostgresPool ?? new Pool({ connectionString, max: 5, connectionTimeoutMillis: 8000 });
  if (process.env.NODE_ENV !== "production") globalForDb.__donPostgresPool = pool;
  globalForDb.__donDrizzleDb = drizzle(pool);
  return globalForDb.__donDrizzleDb;
}

// Delay opening the database until a request actually uses it. This allows a source build
// to complete without exposing credentials or requiring a live database during compilation.
export const db = new Proxy({} as DrizzleDatabase, {
  get(_target, property) {
    const instance = getDatabase();
    const value = Reflect.get(instance as object, property, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
