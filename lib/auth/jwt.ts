/**
 * Session tokens. Edge-safe (used by middleware): only `jose`, no Node APIs.
 * HS256 JWT in the `session` cookie, 30 days.
 */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "session";
export const WS_COOKIE = "ws";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;

const DEV_SECRET = "dev-insecure-secret-change-me";

export type SessionPayload = {
  userId: string;
  email: string;
  name: string;
  sessionVersion: number;
};

function secretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
    return new TextEncoder().encode(DEV_SECRET);
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT({ userId: p.userId, email: p.email, name: p.name, sessionVersion: p.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_S}s`)
    .sign(secretKey());
}

/** Checks the signature and shape only. The session version is checked in getSession(). */
export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string" || typeof payload.email !== "string") return null;
    if (typeof payload.sessionVersion !== "number") return null;
    return {
      userId: payload.userId,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "",
      sessionVersion: payload.sessionVersion,
    };
  } catch {
    return null;
  }
}
