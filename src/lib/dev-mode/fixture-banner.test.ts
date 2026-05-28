import { describe, expect, test } from "vitest";
import { computeShouldShowBanner } from "./fixture-banner";

describe("computeShouldShowBanner", () => {
  test("production never shows", () => {
    expect(computeShouldShowBanner(100, 100, "production")).toBe(false);
  });
  test("zero total never shows", () => {
    expect(computeShouldShowBanner(0, 0, "development")).toBe(false);
  });
  test("50/100 is exactly threshold — does NOT show (strict >)", () => {
    expect(computeShouldShowBanner(50, 100, "development")).toBe(false);
  });
  test("51/100 shows", () => {
    expect(computeShouldShowBanner(51, 100, "development")).toBe(true);
  });
  test("1/1 shows", () => {
    expect(computeShouldShowBanner(1, 1, "development")).toBe(true);
  });
  test("test environment shows like dev", () => {
    expect(computeShouldShowBanner(80, 100, "test")).toBe(true);
  });
});
