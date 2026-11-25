import { describe, expect, it } from "vitest";
import { agentNow, capMode, effectiveAgent, liveAgentCount, meetingSettings } from "./derive";

const agent = { id: "x1", name: "Sam", role: "Lead Scout", goal: "Find leads.", type: "scout", capabilities: ["scrape"], char: 3 };

describe("effectiveAgent", () => {
  it("lets config edits win", () => {
    expect(effectiveAgent(agent, null).role).toBe("Lead Scout");
    const e = effectiveAgent(agent, { agentId: "x1", role: "SDR", goal: null, settings: { scrape: { mode: "auto" } } });
    expect(e.role).toBe("SDR");
    expect(e.goal).toBe("Find leads.");
    expect(e.settings.scrape.mode).toBe("auto");
  });
});

describe("capMode", () => {
  it("is Auto only for the exact value auto", () => {
    expect(capMode({ scrape: { mode: "auto" } }, "scrape")).toBe("auto");
    expect(capMode({ scrape: { mode: "ask" } }, "scrape")).toBe("ask");
    expect(capMode({ scrape: { mode: "AUTO" } }, "scrape")).toBe("ask");
    expect(capMode(null, "scrape")).toBe("ask");
  });
});

describe("agentNow", () => {
  it("derives working, paused and idle", () => {
    expect(agentNow("x1", false, [])).toEqual({ status: "idle", task: "Idle" });
    expect(agentNow("x1", true, [])).toEqual({ status: "waiting", task: "Paused" });
    expect(agentNow("x1", false, [{ agentId: "x1", kind: "research", status: "running", leadCount: 4 }])).toEqual({
      status: "working",
      task: "Lead research · 4 leads",
    });
    expect(agentNow("x1", false, [{ agentId: "x1", kind: "research", status: "done" }]).status).toBe("idle");
  });

  it("counts live agents", () => {
    expect(liveAgentCount(["x1", "x2"], [{ agentId: "x2", kind: "scrape", status: "queued" }])).toBe(1);
  });
});

describe("meetingSettings", () => {
  it("fills defaults and keeps weekdays on unless explicitly false", () => {
    expect(meetingSettings(undefined)).toEqual({
      type: "Meeting",
      duration: 30,
      windowStart: 9,
      windowEnd: 17,
      weekdaysOnly: true,
    });
    expect(meetingSettings({ weekdaysOnly: false, duration: 60 }).weekdaysOnly).toBe(false);
    expect(meetingSettings({ weekdaysOnly: "no" }).weekdaysOnly).toBe(true);
  });
});
