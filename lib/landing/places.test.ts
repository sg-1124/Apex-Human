import { describe, expect, it } from "vitest";
import { PLACES, placeLabel, placeOptions } from "./places";

describe("placeLabel", () => {
  it("says Global when nothing is picked", () => {
    expect(placeLabel([])).toBe("Global");
  });

  it("joins the path with arrows", () => {
    expect(placeLabel(["Asia", "Philippines", "Manila"])).toBe("Asia › Philippines › Manila");
  });
});

describe("placeOptions", () => {
  it("lists regions, then countries, then cities", () => {
    expect(placeOptions([])).toEqual(Object.keys(PLACES));
    expect(placeOptions(["Asia"])).toContain("Philippines");
    expect(placeOptions(["Asia", "Philippines"])).toEqual(["Manila", "Cebu", "Davao"]);
  });

  it("returns nothing past a city or for an unknown place", () => {
    expect(placeOptions(["Asia", "Philippines", "Manila"])).toEqual([]);
    expect(placeOptions(["Atlantis"])).toEqual([]);
  });
});
