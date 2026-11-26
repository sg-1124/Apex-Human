import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type DB = NeonHttpDatabase<typeof schema>;

const url = process.env.DATABASE_URL;

/**
 * Drizzle client on the Neon HTTP driver (pooled URL).
 * `null` when DATABASE_URL is not set, so the app still boots.
 */
export const db: DB | null = url
  ? // no-store: Next.js must never reuse a cached database answer (GET route handlers cache fetches by default).
    drizzle({ client: neon(url, { fetchOptions: { cache: "no-store" } }), schema })
  : null;
