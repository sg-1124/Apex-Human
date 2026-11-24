import { describe, expect, it } from "vitest";
import { isValidEmail, normalizeEmail } from "./email";

describe("normalizeEmail", () => {
  it("trims and lower-cases", () => {
    expect(normalizeEmail("  Ana@Company.COM ")).toBe("ana@company.com");
  });
});

describe("isValidEmail", () => {
  it("accepts a normal work email", () => {
    expect(isValidEmail("you@company.com")).toBe(true);
    expect(isValidEmail(" you@company.co.uk ")).toBe(true);
  });

  it("rejects empty or broken input", () => {
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("you")).toBe(false);
    expect(isValidEmail("you@company")).toBe(false);
    expect(isValidEmail("you @company.com")).toBe(false);
    expect(isValidEmail("@company.com")).toBe(false);
  });
});
