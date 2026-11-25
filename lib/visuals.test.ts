import { describe, expect, it } from "vitest";
import { AGENT_ID_RE, agentCharIndex, agentImage, newAgentId, statusPill } from "./visuals";

describe("agentCharIndex", () => {
  it("uses the explicit look mod 4", () => {
    expect(agentCharIndex({ id: "xabc", char: 2 })).toBe(2);
    expect(agentCharIndex({ id: "xabc", char: 5 })).toBe(1);
  });

  it("falls back to a stable hash of the id", () => {
    const a = agentCharIndex({ id: "xlmn123", char: null });
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(4);
    expect(agentCharIndex({ id: "xlmn123", char: null })).toBe(a);
  });

  it("maps to the picture", () => {
    expect(agentImage({ id: "x", char: 0 })).toBe("/agents/theo.jpg");
    expect(agentImage({ id: "x", char: 3 })).toBe("/agents/sam.jpg");
  });
});

describe("newAgentId", () => {
  it("is x + base-36 time + 3 characters", () => {
    const id = newAgentId(1_800_000_000_000, () => 0.5);
    expect(id).toBe(`x${(1_800_000_000_000).toString(36)}iii`);
    expect(AGENT_ID_RE.test(id)).toBe(true);
  });
});

describe("statusPill", () => {
  it("labels each status", () => {
    expect(statusPill("idle").label).toBe("Idle");
    expect(statusPill("waiting").label).toBe("Paused");
    expect(statusPill("working").label).toBe("Working");
  });
});
