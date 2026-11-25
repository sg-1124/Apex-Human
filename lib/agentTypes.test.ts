import { describe, expect, it } from "vitest";
import {
  AGENT_TYPES,
  CAPABILITIES,
  TEAM_TEMPLATES,
  agentType,
  firstSentence,
  isEngineReady,
  parseMeetingMinutes,
} from "./agentTypes";

describe("catalog", () => {
  it("has 10 capabilities, 8 that run", () => {
    expect(CAPABILITIES).toHaveLength(10);
    expect(CAPABILITIES.filter((c) => c.runs)).toHaveLength(8);
    expect(isEngineReady("follow-up")).toBe(false);
    expect(isEngineReady("enrich")).toBe(false);
    expect(isEngineReady("scrape")).toBe(true);
    expect(isEngineReady("nope")).toBe(false);
  });

  it("has 16 agent types and 10 team templates", () => {
    expect(AGENT_TYPES).toHaveLength(16);
    expect(TEAM_TEMPLATES).toHaveLength(10);
    expect(agentType("closer")?.capabilities).toEqual(["research", "qualify", "proposal", "match"]);
    expect(agentType("manager")?.capabilities).toEqual([]);
  });

  it("only uses known capabilities", () => {
    const ids = new Set(CAPABILITIES.map((c) => c.id));
    for (const t of AGENT_TYPES) for (const c of t.capabilities) expect(ids.has(c)).toBe(true);
    for (const t of TEAM_TEMPLATES) for (const c of [...t.required, ...t.soon]) expect(ids.has(c)).toBe(true);
  });

  it("never requires a soon capability", () => {
    for (const t of TEAM_TEMPLATES) for (const c of t.required) expect(isEngineReady(c)).toBe(true);
  });
});

describe("parseMeetingMinutes", () => {
  it("reads common lengths", () => {
    expect(parseMeetingMinutes("30")).toBe(30);
    expect(parseMeetingMinutes("45 min")).toBe(45);
    expect(parseMeetingMinutes("1 hour")).toBe(60);
    expect(parseMeetingMinutes("1.5 hours")).toBe(90);
    expect(parseMeetingMinutes("1h 30m")).toBe(90);
    expect(parseMeetingMinutes("1 hour and 15 minutes")).toBe(75);
    expect(parseMeetingMinutes("8 hours")).toBe(480);
    expect(parseMeetingMinutes("5 minutes")).toBe(5);
  });

  it("refuses out-of-range or unreadable lengths", () => {
    expect(parseMeetingMinutes("3 min")).toBeNull();
    expect(parseMeetingMinutes("9 hours")).toBeNull();
    expect(parseMeetingMinutes("")).toBeNull();
    expect(parseMeetingMinutes("half an hour")).toBeNull();
    expect(parseMeetingMinutes("soon")).toBeNull();
  });
});

describe("firstSentence", () => {
  it("keeps only the first sentence", () => {
    expect(firstSentence("Book 5 meetings a week. Focus on clinics.")).toBe("Book 5 meetings a week.");
    expect(firstSentence("  Find hospital HR leads  ")).toBe("Find hospital HR leads");
    expect(firstSentence("")).toBe("");
  });
});
