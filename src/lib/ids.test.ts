import { describe, it, expect } from "vitest";
import { formatCourseId, parseCourseId, isCourseId } from "./ids";

describe("composite course IDs", () => {
  it("formats canonical IDs", () => {
    expect(formatCourseId("imperial", "H600")).toBe("imperial:H600");
    expect(formatCourseId("ucl", "h600")).toBe("ucl:H600");
    expect(formatCourseId("cambridge", "BCF0")).toBe("cambridge:BCF0");
  });

  it("parses canonical IDs", () => {
    expect(parseCourseId("imperial:H600")).toEqual({
      university: "imperial",
      ucasCourseCode: "H600",
    });
    expect(parseCourseId("oxford:V500")).toEqual({
      university: "oxford",
      ucasCourseCode: "V500",
    });
  });

  it("disambiguates Imperial H600 from UCL H600 (the v1 collision)", () => {
    expect(formatCourseId("imperial", "H600")).not.toBe(formatCourseId("ucl", "H600"));
  });

  it("rejects unknown universities", () => {
    expect(() => parseCourseId("warwick:H600")).toThrow(/Unknown university/);
  });

  it("rejects malformed UCAS codes", () => {
    expect(() => parseCourseId("imperial:hello world")).toThrow();
    expect(() => parseCourseId("imperial:")).toThrow();
    expect(() => parseCourseId("imperial:H6")).toThrow();
  });

  it("rejects missing colon", () => {
    expect(() => parseCourseId("imperialH600")).toThrow(/missing/);
  });

  it("isCourseId is a non-throwing predicate", () => {
    expect(isCourseId("imperial:H600")).toBe(true);
    expect(isCourseId("not-a-course-id")).toBe(false);
  });
});
