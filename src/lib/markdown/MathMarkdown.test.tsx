// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { MathMarkdown } from "./MathMarkdown";

describe("MathMarkdown", () => {
  it("renders inline LaTeX via KaTeX", () => {
    const { container } = render(<MathMarkdown source={"What is $x^2$?"} />);
    // KaTeX wraps math in spans with class 'katex'.
    const katexNodes = container.querySelectorAll(".katex");
    expect(katexNodes.length).toBeGreaterThan(0);
    expect(container.textContent).toContain("What is");
  });

  it("renders display LaTeX", () => {
    const { container } = render(
      <MathMarkdown source={"Consider this:\n\n$$\\dfrac{1}{2}$$\n"} />,
    );
    // KaTeX renders the math regardless of inline vs display layout class.
    expect(container.querySelectorAll(".katex").length).toBeGreaterThan(0);
  });

  it("renders plain prose without KaTeX nodes", () => {
    const { container } = render(<MathMarkdown source={"Just words, no math."} />);
    expect(container.querySelectorAll(".katex").length).toBe(0);
    expect(container.textContent).toContain("Just words, no math.");
  });
});
