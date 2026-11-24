import { describe, expect, it } from "vitest";
import { checkWorkspaceName, isUuid } from "./uuid";

describe("isUuid", () => {
  it("accepts uuids and rejects anything else", () => {
    expect(isUuid("3f2b8c1e-9a4d-4c2e-8b1a-0f6e5d4c3b2a")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
    expect(isUuid("3f2b8c1e-9a4d-4c2e-8b1a-0f6e5d4c3b2a; drop table")).toBe(false);
  });
});

describe("checkWorkspaceName", () => {
  it("trims and accepts a normal name", () => {
    expect(checkWorkspaceName("  Acme Clinics ")).toEqual({ name: "Acme Clinics" });
  });

  it("refuses empty and over-long names", () => {
    expect(checkWorkspaceName("   ").error).toBe("Enter a workspace name.");
    expect(checkWorkspaceName("x".repeat(81)).error).toBe("Keep the name under 80 characters.");
    expect(checkWorkspaceName("x".repeat(80)).error).toBeUndefined();
  });
});
