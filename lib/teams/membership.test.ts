import { describe, expect, it } from "vitest";
import { teamKpis } from "@/lib/agents/derive";
import {
  TEAM_ID_RE,
  coverageOf,
  gapsOf,
  leadPoolOf,
  membersOfTeam,
  newTeamId,
  quickCreateType,
  teamSubtitle,
  teammatesOf,
} from "./membership";

const teams = [
  { id: "t1", members: ["a", "b"] },
  { id: "t2", members: ["c"] },
];

describe("membersOfTeam", () => {
  it("uses the base list when there is no override", () => {
    expect(membersOfTeam(teams[0], [], [])).toEqual(["a", "b"]);
  });
  it("lets the override win, even when it is empty", () => {
    expect(membersOfTeam(teams[0], [{ teamId: "t1", members: ["c"] }], [])).toEqual(["c"]);
    expect(membersOfTeam(teams[0], [{ teamId: "t1", members: [] }], [])).toEqual([]);
  });
  it("leaves out deleted agents and duplicates", () => {
    expect(membersOfTeam({ id: "t", members: ["a", "a", "b"] }, [], ["b"])).toEqual(["a"]);
  });
});

describe("teammatesOf and leadPoolOf", () => {
  it("finds the other members", () => {
    expect(teammatesOf("a", teams, [], [])).toEqual(["b"]);
    expect(teammatesOf("z", teams, [], [])).toEqual([]);
  });
  it("keeps only the members' leads", () => {
    const leads = [{ agentId: "a" }, { agentId: "c" }, { agentId: "b" }];
    expect(leadPoolOf(["a", "b"], leads)).toHaveLength(2);
  });
});

describe("coverage", () => {
  it("Full-Cycle with only a Scout: scrape covered, outreach and booking missing", () => {
    const rows = coverageOf("fullcycle", [["scrape"]]);
    const req = rows.filter((r) => !r.soon);
    expect(req.map((r) => [r.cap, r.covered])).toEqual([
      ["scrape", true],
      ["outreach", false],
      ["book-meeting", false],
    ]);
    expect(rows.find((r) => r.cap === "follow-up")?.soon).toBe(true);
    expect(gapsOf("fullcycle", [["scrape"]])).toEqual(["outreach", "book-meeting"]);
  });
  it("adding a Writer fills the outreach gap", () => {
    expect(gapsOf("fullcycle", [["scrape"], ["outreach"]])).toEqual(["book-meeting"]);
  });
  it("custom and unknown templates need nothing", () => {
    expect(gapsOf("custom", [])).toEqual([]);
    expect(coverageOf("nope", [])).toEqual([]);
  });
});

describe("quickCreateType", () => {
  it("picks the single-job type for a gap", () => {
    expect(quickCreateType("outreach").type).toBe("writer");
    expect(quickCreateType("scrape").type).toBe("scout");
    expect(quickCreateType("book-meeting").type).toBe("meeting");
    expect(quickCreateType("qualify").type).toBe("qualifier");
  });
  it("falls back to a Custom agent when no single-job type exists", () => {
    expect(quickCreateType("proposal")).toMatchObject({ type: "custom", capabilities: ["proposal"] });
  });
});

describe("ids and labels", () => {
  it("makes valid team ids", () => {
    const id = newTeamId(1_700_000_000_000, () => 0.5);
    expect(id.startsWith("tx")).toBe(true);
    expect(TEAM_ID_RE.test(id)).toBe(true);
    expect(TEAM_ID_RE.test("x123456")).toBe(false);
  });
  it("writes the subtitle", () => {
    expect(teamSubtitle("fullcycle", 1)).toBe("Full-Cycle Pod team · 1 agent");
    expect(teamSubtitle("custom", 3)).toBe("Custom team · 3 agents");
  });
});

describe("teamKpis", () => {
  it("counts only accepted leads", () => {
    const k = teamKpis(
      [
        { status: "new", score: 80, review: "accepted" },
        { status: "contacted", score: 60, review: "accepted" },
        { status: "replied", score: 40, review: "accepted" },
        { status: "engaged", score: 99, review: "pending" },
      ],
      2,
    );
    expect(k).toEqual({ meetings: 2, pipeline: 2, leads: 3, avgScore: 60 });
  });
  it("has no average with no leads", () => {
    expect(teamKpis([], 0).avgScore).toBeNull();
  });
});
