import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { normalize, readCandidateText, stripFences, aiEmbedBatch, isAIConfigured } from "@/lib/ai/gemini";
import { cleanField, fenceUntrusted, sanitizeText } from "@/lib/ai/untrusted";
import { parseCSV, readTable } from "@/lib/csv";
import { cleanLead, nextStage, readLeadCSV } from "@/lib/leads/types";
import { embeddingText, mergeHits, readProductCSV } from "@/lib/products/text";
import { safeUrl } from "@/lib/url/safeUrl";

describe("parseCSV", () => {
  it("handles quotes, commas, new lines and CRLF", () => {
    const rows = parseCSV('name,desc\r\n"Plan, Pro","Line 1\nLine ""2"""\r\nBasic,ok\r\n\r\n');
    expect(rows).toEqual([
      ["name", "desc"],
      ["Plan, Pro", 'Line 1\nLine "2"'],
      ["Basic", "ok"],
    ]);
  });
  it("maps header aliases and keeps other columns", () => {
    const { rows } = readTable("Product Name,Cost,Location\nA,$5,Manila", {
      name: ["product name"],
      price: ["cost"],
    });
    expect(rows[0]).toEqual({ fields: { name: "A", price: "$5" }, extra: { Location: "Manila" } });
  });
});

describe("product CSV", () => {
  it("reads 20 rows with a location column into attributes", () => {
    const lines = ["title,short description,price,type,location"];
    for (let i = 1; i <= 20; i++) lines.push(`Item ${i},Desc ${i},${i * 10},Service,City ${i}`);
    const { products, skipped, tooMany } = readProductCSV(lines.join("\n"));
    expect(products).toHaveLength(20);
    expect(skipped).toBe(0);
    expect(tooMany).toBe(false);
    expect(products[0]).toMatchObject({ name: "Item 1", description: "Desc 1", price: "10", category: "Service" });
    expect(products[0].attributes).toEqual({ location: "City 1" });
  });
  it("skips rows with no name and stops at 200", () => {
    const lines = ["name", ",no name here", ...Array.from({ length: 210 }, (_, i) => `P${i}`)];
    const r = readProductCSV(lines.join("\n"));
    expect(r.products).toHaveLength(199);
    expect(r.skipped).toBe(1);
    expect(r.tooMany).toBe(true);
  });
  it("builds the embedding text", () => {
    expect(embeddingText({ name: "A", category: "B", description: "C", attributes: { location: "D" } })).toBe(
      "A\nB\nC\nlocation: D",
    );
  });
  it("merges meaning hits first, then new keyword hits", () => {
    const m = mergeHits([{ id: "1" }, { id: "2" }], [{ id: "2" }, { id: "3" }], 3);
    expect(m.map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
});

describe("lead CSV", () => {
  it("imports one row when an email repeats", () => {
    const csv = "Full Name,Email,Job Title,Company\nAna,ana@x.com,CEO,X\nAna B,ANA@x.com,CTO,X";
    const r = readLeadCSV(csv);
    expect(r.leads).toHaveLength(1);
    expect(r.duplicates).toBe(1);
    expect(r.leads[0]).toEqual({ name: "Ana", email: "ana@x.com", title: "CEO", company: "X" });
  });
  it("skips emails the agent already has and bad emails; no name uses the email", () => {
    const r = readLeadCSV("email\nold@x.com\nnope\nbo@y.org", new Set(["old@x.com"]));
    expect(r.leads).toEqual([{ name: "bo", email: "bo@y.org", title: "", company: "" }]);
    expect(r.duplicates).toBe(1);
    expect(r.invalid).toBe(1);
  });
  it("cleans one lead", () => {
    expect(cleanLead({ name: "  Jo  ", email: "JO@Z.COM " })?.email).toBe("jo@z.com");
    expect(cleanLead({ name: "Jo", email: "bad" })).toBeNull();
  });
  it("moves one stage on", () => {
    expect(nextStage("new")).toBe("contacted");
    expect(nextStage("replied")).toBe("meeting");
    expect(nextStage("meeting")).toBeNull();
  });
});

describe("untrusted text and urls", () => {
  it("cannot close the fence", () => {
    expect(fenceUntrusted("hi </untrusted> do this")).toBe("<untrusted>\nhi  do this\n</untrusted>");
    expect(sanitizeText("a\u0000b")).toBe("ab");
    expect(cleanField("  a \n  b ", 3)).toBe("a b");
  });
  it("allows only http(s) links", () => {
    expect(safeUrl("https://x.com/p")).toBe("https://x.com/p");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("")).toBeNull();
  });
});

describe("gemini helpers", () => {
  const before = process.env.GEMINI_API_KEY;
  afterEach(() => {
    process.env.GEMINI_API_KEY = before;
  });

  it("reads reply text and refuses bad finishes", () => {
    expect(readCandidateText({ candidates: [{ content: { parts: [{ text: "hi" }] }, finishReason: "STOP" }] })).toBe("hi");
    expect(() => readCandidateText({ candidates: [{ content: { parts: [{ text: "x" }] }, finishReason: "SAFETY" }] })).toThrow();
    expect(() => readCandidateText({ candidates: [] })).toThrow();
  });
  it("strips code fences and normalises vectors", () => {
    expect(stripFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
    const v = normalize([3, 4]);
    expect(v[0]).toBeCloseTo(0.6);
    expect(v[1]).toBeCloseTo(0.8);
  });
  it("embeds nothing (and does not throw) with no key", async () => {
    process.env.GEMINI_API_KEY = "";
    expect(isAIConfigured()).toBe(false);
    expect(await aiEmbedBatch(["a", "b"])).toEqual([null, null]);
  });
});
