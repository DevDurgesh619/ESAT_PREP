// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { ReadinessRangeBar } from "./readiness-range-bar";

describe("ReadinessRangeBar", () => {
  it("renders 'Not enough data yet' empty state when low is null", () => {
    const { container, getByText } = render(
      <ReadinessRangeBar
        module="m1"
        low={null}
        high={null}
        confidence={null}
        sampleSize={0}
      />,
    );
    expect(getByText("Not enough data yet")).toBeTruthy();
    expect(container.querySelector("svg")).toBeNull();
  });

  it("renders aria-label with module, range, confidence, sample size, and target", () => {
    const { container } = render(
      <ReadinessRangeBar
        module="phys"
        low={5.2}
        high={6.6}
        confidence="medium"
        sampleSize={14}
        target={7.0}
      />,
    );
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    const label = svg!.getAttribute("aria-label") ?? "";
    expect(label).toContain("Physics");
    expect(label).toContain("5.2");
    expect(label).toContain("6.6");
    expect(label).toContain("medium");
    expect(label).toContain("14");
    expect(label).toContain("7.0");
  });

  it("uses solid fill for high confidence (no hatch pattern url on range rect)", () => {
    const { container } = render(
      <ReadinessRangeBar
        module="m1"
        low={6.0}
        high={7.0}
        confidence="high"
        sampleSize={20}
      />,
    );
    const rangeRect = container.querySelector('svg rect[data-slot="range"]');
    expect(rangeRect).not.toBeNull();
    const fill = rangeRect!.getAttribute("fill") ?? "";
    expect(fill).not.toMatch(/^url\(/);
  });

  it("uses hatch pattern fill for low confidence", () => {
    const { container } = render(
      <ReadinessRangeBar
        module="m1"
        low={4.0}
        high={8.0}
        confidence="low"
        sampleSize={3}
      />,
    );
    const rangeRect = container.querySelector('svg rect[data-slot="range"]');
    expect(rangeRect).not.toBeNull();
    expect(rangeRect!.getAttribute("fill")).toMatch(/^url\(#hatch-/);
  });

  it("renders numeric range with tabular-nums class", () => {
    const { container } = render(
      <ReadinessRangeBar
        module="bio"
        low={5.0}
        high={6.5}
        confidence="high"
        sampleSize={10}
      />,
    );
    const numberSpan = container.querySelector(".tabular-nums");
    expect(numberSpan).not.toBeNull();
    expect(numberSpan!.textContent).toContain("5.0");
    expect(numberSpan!.textContent).toContain("6.5");
  });

  it("clamps values outside the 1.0–9.0 scale without throwing", () => {
    expect(() =>
      render(
        <ReadinessRangeBar
          module="m1"
          low={0.5}
          high={10}
          confidence="medium"
          sampleSize={5}
        />,
      ),
    ).not.toThrow();
  });
});
