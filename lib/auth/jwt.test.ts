import { describe, expect, it } from "vitest";
import { signSession, verifySession } from "./jwt";

const payload = { userId: "11111111-1111-4111-8111-111111111111", email: "a@b.co", name: "Ana", sessionVersion: 2 };

describe("session tokens", () => {
  it("round-trips the payload", async () => {
    const token = await signSession(payload);
    expect(await verifySession(token)).toEqual(payload);
  });

  it("rejects missing or tampered tokens", async () => {
    const token = await signSession(payload);
    expect(await verifySession(undefined)).toBeNull();
    expect(await verifySession("nope")).toBeNull();
    expect(await verifySession(token.slice(0, -2) + "xx")).toBeNull();
  });
});
