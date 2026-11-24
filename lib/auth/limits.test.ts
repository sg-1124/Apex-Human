import { describe, expect, it } from "vitest";
import { AUTH_LIMITS, retryMinutes, tooManyMessage } from "./limits";

describe("auth limits", () => {
  it("match the spec", () => {
    expect(AUTH_LIMITS.signin.ip).toEqual({ max: 20, windowMs: 15 * 60_000 });
    expect(AUTH_LIMITS.signin.email.max).toBe(5);
    expect(AUTH_LIMITS.signup.ip.max).toBe(5);
    expect(AUTH_LIMITS.reset.email.max).toBe(3);
  });

  it("rounds the wait up to whole minutes, at least 1", () => {
    const start = new Date(0);
    expect(retryMinutes(start, 15 * 60_000, 0)).toBe(15);
    expect(retryMinutes(start, 15 * 60_000, 14 * 60_000 + 1)).toBe(1);
    expect(retryMinutes(start, 15 * 60_000, 20 * 60_000)).toBe(1);
  });

  it("words the message", () => {
    expect(tooManyMessage(1)).toBe("Too many attempts. Try again in 1 minute.");
    expect(tooManyMessage(12)).toBe("Too many attempts. Try again in 12 minutes.");
  });
});
