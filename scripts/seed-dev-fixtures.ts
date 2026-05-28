// Development-only synthetic question bank — realistic templated questions
// per level-1 topic group, with trap-classified distractors and tasteful
// explanations. Idempotent insert keyed on external_id.
//
//   pnpm tsx scripts/seed-dev-fixtures.ts
//
// MUST be deleted before any pilot user touches the system. See
// `scripts/clear-dev-fixtures.ts` and spec/01_decisions_log.md.
//
// Architecture:
//   • Each module owns a pool of `Generator` functions, each tagged with the
//     level-1 topic slug it targets. A generator takes a numeric variantIdx
//     and returns a fully-formed question (body, correct option, distractors
//     with trap classifications, explanations).
//   • At seed time we query the real level-1 topic rows, attach each
//     generator to its topic_id, then round-robin assign generators to items
//     so each item lands on a real (and content-appropriate) topic.
//   • Difficulty / JEE / option-count distributions are assigned by quota
//     and permuted with coprime strides so they don't correlate.
import "./load-env";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentItems, contentItemVersions } from "@/db/schema/content";
import { topics } from "@/db/schema/topics";
import type { Module, OVERLAP, DIFFICULTY_BANDS, TRAP_CLASSIFICATIONS } from "@/db/enums";

type Difficulty = (typeof DIFFICULTY_BANDS)[number];
type Overlap = (typeof OVERLAP)[number];
type Trap = (typeof TRAP_CLASSIFICATIONS)[number];

const SENTINEL_USER_ID = "00000000-0000-0000-0000-000000000000";

const PER_MODULE_COUNT: Record<Module, number> = {
  m1: 80,
  m2: 60,
  phys: 60,
  bio: 25,
  chem: 25,
};

// Per-module difficulty quotas. bio/chem skew easier per the spec.
const DIFFICULTY_QUOTAS: Record<Module, Record<Difficulty, number>> = {
  m1:   { easy: 24, medium: 40, hard: 16, unrated: 0 },
  m2:   { easy: 18, medium: 30, hard: 12, unrated: 0 },
  phys: { easy: 18, medium: 30, hard: 12, unrated: 0 },
  bio:  { easy: 12, medium: 11, hard:  2, unrated: 0 },
  chem: { easy: 12, medium: 11, hard:  2, unrated: 0 },
};

// Per-module jee_overlap quotas (rounded to integers summing to module total).
const JEE_QUOTAS: Record<Module, Record<Overlap, number>> = {
  m1:   { full: 48, partial: 24, none:  8, na: 0 },     // 60/30/10 of 80
  m2:   { full: 24, partial: 24, none: 12, na: 0 },     // 40/40/20 of 60
  phys: { full: 30, partial: 18, none: 12, na: 0 },     // 50/30/20 of 60
  bio:  { full:  3, partial:  7, none: 15, na: 0 },     // 10/30/60 of 25 (sums to 25)
  chem: { full: 13, partial:  7, none:  5, na: 0 },     // 50/30/20 of 25 (sums to 25)
};

// Option-count quotas: 50% with 4 / 30% with 5 / 20% with 6.
function optionCountQuotas(n: number): Record<4 | 5 | 6, number> {
  const o4 = Math.round(n * 0.5);
  const o5 = Math.round(n * 0.3);
  return { 4: o4, 5: o5, 6: n - o4 - o5 } as Record<4 | 5 | 6, number>;
}

const ANCHORS_PER_MODULE = 3;
const MODULES: Module[] = ["m1", "m2", "phys", "bio", "chem"];

// ── Generator types ────────────────────────────────────────────────────────

type GenOption = { body: string; trap: Trap };
type GeneratedQuestion = {
  body: string;
  correctIdx: number;
  options: GenOption[]; // generator returns 4 core options; seed pads to 5/6 if needed
  explanationFast: string;
  explanationFull: string;
  // index-aligned with options; "" for the correct entry.
  optionTrapExplanations: string[];
};

type Generator = (variantIdx: number) => GeneratedQuestion;
type GeneratorBinding = { topicSlug: string; gen: Generator };

// ── Generators: m1 (number/algebra/geometry/statistics/probability/ratio/units) ─

function m1_linearEquation(v: number): GeneratedQuestion {
  const a = 2 + (v % 4);          // 2..5
  const x = 3 + (v % 7);          // 3..9
  const b = 4 + (v % 6);          // 4..9
  const rhs = a * x + b;
  return {
    body: `If $${a}x + ${b} = ${rhs}$, what is the value of $x$?`,
    correctIdx: 0,
    options: [
      { body: `$${x}$`,         trap: "correct" },
      { body: `$${a * x}$`,     trap: "concept_error" },
      { body: `$${-x}$`,        trap: "sign_error" },
      { body: `$${x + 1}$`,     trap: "arithmetic_error" },
    ],
    explanationFast: `Subtract ${b}: $${a}x = ${rhs - b}$. Divide by ${a}: $x = ${x}$.`,
    explanationFull: `Isolate $x$ in two steps. (1) Move the constant: subtract ${b} from both sides to get $${a}x = ${rhs - b}$. (2) Divide by the coefficient: $x = ${rhs - b}/${a} = ${x}$. Verify by substituting back: $${a}(${x}) + ${b} = ${rhs}$. ✓`,
    optionTrapExplanations: [
      "",
      `$${a * x}$ is the value of $${a}x$ — you forgot to divide by the coefficient.`,
      `$-${x}$ is the result if you flip the sign during isolation; check by plugging back in.`,
      `$${x + 1}$ is an off-by-one slip in the final division.`,
    ],
  };
}

function m1_largestPrimeFactor(v: number): GeneratedQuestion {
  // Hand-picked numbers with known prime factorizations.
  const cases = [
    { n: 84,  factors: [2, 2, 3, 7],  largest: 7,  next: 3 },
    { n: 90,  factors: [2, 3, 3, 5],  largest: 5,  next: 3 },
    { n: 60,  factors: [2, 2, 3, 5],  largest: 5,  next: 3 },
    { n: 154, factors: [2, 7, 11],    largest: 11, next: 7 },
    { n: 105, factors: [3, 5, 7],     largest: 7,  next: 5 },
    { n: 99,  factors: [3, 3, 11],    largest: 11, next: 3 },
    { n: 78,  factors: [2, 3, 13],    largest: 13, next: 3 },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the largest prime factor of $${c.n}$?`,
    correctIdx: 0,
    options: [
      { body: `$${c.largest}$`,     trap: "correct" },
      { body: `$${c.next}$`,        trap: "concept_error" },
      { body: `$${c.n / c.largest}$`, trap: "concept_error" },
      { body: `$${c.largest * 2}$`, trap: "arithmetic_error" },
    ],
    explanationFast: `$${c.n} = ${c.factors.join(" \\times ")}$, so the largest prime factor is $${c.largest}$.`,
    explanationFull: `Factorise step by step. Start by dividing $${c.n}$ by the smallest primes (2, 3, 5, …) until the quotient is 1. You get $${c.n} = ${c.factors.join(" \\times ")}$. The largest prime among the factors is $${c.largest}$.`,
    optionTrapExplanations: [
      "",
      `$${c.next}$ is a factor of $${c.n}$ but not the largest one.`,
      `$${c.n / c.largest}$ is $${c.n} \\div ${c.largest}$ — not a prime, and definitely not the answer.`,
      `$${c.largest * 2}$ is double the correct value, an arithmetic slip.`,
    ],
  };
}

function m1_hcf(v: number): GeneratedQuestion {
  const cases = [
    { a: 24, b: 36, hcf: 12, lcm: 72 },
    { a: 18, b: 30, hcf: 6,  lcm: 90 },
    { a: 20, b: 50, hcf: 10, lcm: 100 },
    { a: 14, b: 35, hcf: 7,  lcm: 70 },
    { a: 16, b: 24, hcf: 8,  lcm: 48 },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the highest common factor (HCF) of $${c.a}$ and $${c.b}$?`,
    correctIdx: 0,
    options: [
      { body: `$${c.hcf}$`,            trap: "correct" },
      { body: `$${c.lcm}$`,            trap: "concept_error" },
      { body: `$${Math.floor(c.hcf / 2)}$`, trap: "arithmetic_error" },
      { body: `$${c.hcf * 2}$`,        trap: "arithmetic_error" },
    ],
    explanationFast: `HCF of $${c.a}$ and $${c.b}$ is the largest number dividing both: $${c.hcf}$.`,
    explanationFull: `List common factors of $${c.a}$ and $${c.b}$ (or use prime factorisation). The largest factor present in both is $${c.hcf}$. The product of the two numbers divided by their HCF gives the LCM ($${c.lcm}$), which is a different quantity.`,
    optionTrapExplanations: [
      "",
      `$${c.lcm}$ is the lowest common multiple, not the HCF — easy to swap.`,
      `Half the correct value — likely an arithmetic slip.`,
      `Double the correct value — picked an over-large common factor.`,
    ],
  };
}

function m1_circleArea(v: number): GeneratedQuestion {
  const r = 3 + (v % 8); // 3..10
  return {
    body: `A circle has radius $${r}$. What is its area in terms of $\\pi$?`,
    correctIdx: 0,
    options: [
      { body: `$${r * r}\\pi$`,     trap: "correct" },
      { body: `$${2 * r}\\pi$`,     trap: "concept_error" },
      { body: `$${r}\\pi$`,         trap: "concept_error" },
      { body: `$${4 * r * r}\\pi$`, trap: "arithmetic_error" },
    ],
    explanationFast: `Area $= \\pi r^2 = \\pi \\cdot ${r}^2 = ${r * r}\\pi$.`,
    explanationFull: `The area of a circle is $\\pi r^2$. With $r = ${r}$, that's $\\pi \\cdot ${r * r} = ${r * r}\\pi$. Don't confuse with circumference ($2\\pi r$), which is a linear quantity.`,
    optionTrapExplanations: [
      "",
      `$${2 * r}\\pi$ is the circumference $2\\pi r$, not the area.`,
      `$${r}\\pi$ would be the radius times $\\pi$ — neither area nor circumference.`,
      `$${4 * r * r}\\pi$ uses the diameter squared instead of the radius squared.`,
    ],
  };
}

function m1_rectanglePerimeter(v: number): GeneratedQuestion {
  const l = 5 + (v % 7);
  const w = 3 + (v % 5);
  return {
    body: `A rectangle has length $${l}$ and width $${w}$. What is its perimeter?`,
    correctIdx: 0,
    options: [
      { body: `$${2 * (l + w)}$`, trap: "correct" },
      { body: `$${l * w}$`,       trap: "concept_error" },
      { body: `$${l + w}$`,       trap: "concept_error" },
      { body: `$${2 * l + w}$`,   trap: "arithmetic_error" },
    ],
    explanationFast: `Perimeter $= 2(l + w) = 2(${l} + ${w}) = ${2 * (l + w)}$.`,
    explanationFull: `A rectangle has four sides: two of length $l$ and two of width $w$. Perimeter is the total: $2l + 2w = 2(l + w) = ${2 * (l + w)}$. Area $lw$ is a different quantity entirely.`,
    optionTrapExplanations: [
      "",
      `$${l * w}$ is the area, not the perimeter.`,
      `$${l + w}$ is half the perimeter — only adds one of each side.`,
      `Only the length was doubled — width should be doubled too.`,
    ],
  };
}

function m1_mean(v: number): GeneratedQuestion {
  const sets = [
    { nums: [4, 6, 8, 10, 12], mean: 8 },
    { nums: [2, 5, 8, 11, 14], mean: 8 },
    { nums: [3, 7, 9, 11, 15], mean: 9 },
    { nums: [10, 14, 16, 20, 30], mean: 18 },
    { nums: [1, 4, 9, 16, 25], mean: 11 },
  ];
  const s = sets[v % sets.length]!;
  const total = s.nums.reduce((a, b) => a + b, 0);
  return {
    body: `What is the mean of the numbers $${s.nums.join(", ")}$?`,
    correctIdx: 0,
    options: [
      { body: `$${s.mean}$`,                       trap: "correct" },
      { body: `$${total}$`,                        trap: "concept_error" },
      { body: `$${s.nums[Math.floor(s.nums.length / 2)]}$`, trap: "concept_error" },
      { body: `$${Math.round(total / (s.nums.length - 1))}$`, trap: "arithmetic_error" },
    ],
    explanationFast: `Mean $= ${total} / ${s.nums.length} = ${s.mean}$.`,
    explanationFull: `The mean of a list is the sum divided by the count. Sum $= ${s.nums.join(" + ")} = ${total}$. Divide by ${s.nums.length}: ${s.mean}. Median (middle value) and mode (most frequent) are different statistics.`,
    optionTrapExplanations: [
      "",
      `$${total}$ is the sum — you forgot to divide by the count.`,
      `That's the median (middle value), not the mean.`,
      `Divided by ${s.nums.length - 1} instead of ${s.nums.length}.`,
    ],
  };
}

function m1_probability(v: number): GeneratedQuestion {
  const cases = [
    { desc: "rolling an even number on a fair six-sided die", num: 3, den: 6, ans: "1/2" },
    { desc: "drawing a heart from a standard 52-card deck", num: 13, den: 52, ans: "1/4" },
    { desc: "rolling a number greater than 4 on a fair six-sided die", num: 2, den: 6, ans: "1/3" },
    { desc: "drawing a face card (J, Q, K) from a standard 52-card deck", num: 12, den: 52, ans: "3/13" },
    { desc: "flipping a fair coin and getting heads twice in a row", num: 1, den: 4, ans: "1/4" },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the probability of ${c.desc}?`,
    correctIdx: 0,
    options: [
      { body: `$${c.ans}$`,                     trap: "correct" },
      { body: `$${c.num}/${c.den + c.num}$`,   trap: "concept_error" },
      { body: `$1 - ${c.ans}$`,                trap: "concept_error" },
      { body: `$${c.den}/${c.num}$`,           trap: "concept_error" },
    ],
    explanationFast: `$${c.num}$ favourable outcomes out of $${c.den}$ equally-likely total: $${c.num}/${c.den} = ${c.ans}$.`,
    explanationFull: `Probability $= \\dfrac{\\text{favourable}}{\\text{total}}$. There are $${c.num}$ favourable outcomes and $${c.den}$ equally likely outcomes in total, giving $${c.ans}$.`,
    optionTrapExplanations: [
      "",
      `Denominator should be the total sample size, not the sum of favourable and unfavourable.`,
      `That's the probability of the complementary event.`,
      `Numerator and denominator are inverted.`,
    ],
  };
}

function m1_ratio(v: number): GeneratedQuestion {
  const cases = [
    { total: 30, r1: 2, r2: 3, smaller: 12 },
    { total: 50, r1: 2, r2: 3, smaller: 20 },
    { total: 21, r1: 3, r2: 4, smaller: 9 },
    { total: 48, r1: 1, r2: 5, smaller: 8 },
    { total: 35, r1: 2, r2: 5, smaller: 10 },
  ];
  const c = cases[v % cases.length]!;
  const larger = c.total - c.smaller;
  return {
    body: `Two children share $\\$${c.total}$ in the ratio $${c.r1}:${c.r2}$. How much does the child with the smaller share receive?`,
    correctIdx: 0,
    options: [
      { body: `$\\$${c.smaller}$`,       trap: "correct" },
      { body: `$\\$${larger}$`,          trap: "concept_error" },
      { body: `$\\$${c.total / 2}$`,     trap: "concept_error" },
      { body: `$\\$${c.r1 * c.r2}$`,     trap: "arithmetic_error" },
    ],
    explanationFast: `Total parts $= ${c.r1 + c.r2}$. Each part $= ${c.total}/${c.r1 + c.r2} = ${c.total / (c.r1 + c.r2)}$. Smaller share $= ${c.r1} \\times ${c.total / (c.r1 + c.r2)} = ${c.smaller}$.`,
    explanationFull: `Ratios split a total into parts. Total parts $= ${c.r1} + ${c.r2} = ${c.r1 + c.r2}$. Per-part value $= ${c.total} / ${c.r1 + c.r2} = ${c.total / (c.r1 + c.r2)}$. Smaller share $= ${c.r1}$ parts $= ${c.smaller}$. Larger share $= ${c.r2}$ parts $= ${larger}$.`,
    optionTrapExplanations: [
      "",
      `That's the larger share — answers the wrong question.`,
      `That would be an equal split, not a ratio split.`,
      `Multiplied the ratio numbers instead of splitting the total.`,
    ],
  };
}

function m1_unitConversion(v: number): GeneratedQuestion {
  const cases = [
    { body: "How many millimetres are in $4.5$ metres?", ans: "$4500$", traps: ["$0.45$", "$45$", "$45000$"] },
    { body: "How many grams are in $2.5$ kilograms?",    ans: "$2500$", traps: ["$0.25$", "$25$", "$25000$"] },
    { body: "How many seconds are in $3$ minutes?",       ans: "$180$",  traps: ["$30$", "$60$", "$300$"] },
    { body: "How many centimetres are in $1.2$ metres?",  ans: "$120$",  traps: ["$12$", "$1200$", "$12000$"] },
    { body: "How many millilitres are in $0.75$ litres?", ans: "$750$",  traps: ["$75$", "$7.5$", "$7500$"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: c.body,
    correctIdx: 0,
    options: [
      { body: c.ans,        trap: "correct" },
      { body: c.traps[0]!,  trap: "unit_error" },
      { body: c.traps[1]!,  trap: "unit_error" },
      { body: c.traps[2]!,  trap: "unit_error" },
    ],
    explanationFast: `Apply the conversion factor carefully — count the zeroes. Answer: ${c.ans}.`,
    explanationFull: `Unit conversions multiply or divide by a power of 10 (or 60 for time). Track the direction — converting a larger unit to a smaller unit multiplies. The traps here are wrong powers of 10 in either direction.`,
    optionTrapExplanations: [
      "",
      `Off by a factor of 10 — wrong conversion factor.`,
      `Off by a factor of 100 — likely divided instead of multiplied.`,
      `Off by a factor of 1000 — multiplied too aggressively.`,
    ],
  };
}

function m1_percentage(v: number): GeneratedQuestion {
  const cases = [
    { whole: 80, pct: 25, part: 20 },
    { whole: 60, pct: 20, part: 12 },
    { whole: 150, pct: 30, part: 45 },
    { whole: 200, pct: 15, part: 30 },
    { whole: 40, pct: 75, part: 30 },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is $${c.pct}\\%$ of $${c.whole}$?`,
    correctIdx: 0,
    options: [
      { body: `$${c.part}$`,                                    trap: "correct" },
      { body: `$${(c.pct / 100) * (c.whole + c.pct)}$`,         trap: "concept_error" },
      { body: `$${c.pct + c.whole}$`,                           trap: "concept_error" },
      { body: `$${Math.round((c.whole / c.pct) * 100) / 100}$`, trap: "concept_error" },
    ],
    explanationFast: `$${c.pct}\\%$ of $${c.whole}$ = $${c.pct}/100 \\times ${c.whole} = ${c.part}$.`,
    explanationFull: `Percentage means "per hundred". $${c.pct}\\%$ means $${c.pct}/100 = ${c.pct / 100}$. Multiply by the whole: $${c.pct / 100} \\times ${c.whole} = ${c.part}$.`,
    optionTrapExplanations: [
      "",
      `Used the wrong base value in the percentage.`,
      `Added the percent and the whole rather than computing a proportion.`,
      `Reversed: this is "what percent is $${c.pct}$ of $${c.whole}$" inverted.`,
    ],
  };
}

// ── Generators: m2 ─────────────────────────────────────────────────────────

function m2_differentiate(v: number): GeneratedQuestion {
  const a = 2 + (v % 5);
  const b = 1 + (v % 4);
  const c = 3 + (v % 6);
  return {
    body: `If $f(x) = ${a}x^2 - ${b}x + ${c}$, what is $f'(x)$?`,
    correctIdx: 0,
    options: [
      { body: `$${2 * a}x - ${b}$`,                trap: "correct" },
      { body: `$${2 * a}x + ${b}$`,                trap: "sign_error" },
      { body: `$${2 * a}x - ${b} + ${c}$`,         trap: "concept_error" },
      { body: `$${a}x - ${b}$`,                    trap: "arithmetic_error" },
    ],
    explanationFast: `Power rule: $\\dfrac{d}{dx}(x^n) = nx^{n-1}$. So $f'(x) = ${2 * a}x - ${b}$.`,
    explanationFull: `Differentiate term-by-term using the power rule. $\\dfrac{d}{dx}(${a}x^2) = ${2 * a}x$. $\\dfrac{d}{dx}(-${b}x) = -${b}$. The constant $${c}$ differentiates to $0$. Sum: $${2 * a}x - ${b}$.`,
    optionTrapExplanations: [
      "",
      `Sign of the $-${b}x$ term was flipped.`,
      `Forgot that constants differentiate to $0$ — the $+${c}$ shouldn't be there.`,
      `Coefficient on the $x^2$ term was not doubled — power rule slip.`,
    ],
  };
}

function m2_integrate(v: number): GeneratedQuestion {
  const a = 2 + (v % 4);
  const ansCoeff = a / (v % 2 === 0 ? 2 : 3);
  // pick a power so the integral is clean
  const power = (v % 2 === 0) ? 1 : 2;
  const newPower = power + 1;
  const coeffOut = a / newPower;
  return {
    body: `What is $\\displaystyle\\int ${a}x^${power}\\,dx$?`,
    correctIdx: 0,
    options: [
      { body: `$${coeffOut}x^${newPower} + C$`,           trap: "correct" },
      { body: `$${a * newPower}x^${newPower} + C$`,       trap: "concept_error" },
      { body: `$${a}x^${newPower} + C$`,                  trap: "arithmetic_error" },
      { body: `$${coeffOut}x^${newPower}$`,                trap: "concept_error" },
    ],
    explanationFast: `$\\int x^n\\,dx = x^{n+1}/(n+1)$. Here: $${coeffOut}x^${newPower} + C$.`,
    explanationFull: `Apply the reverse power rule. Raise the power by 1 ($${power} \\to ${newPower}$), then divide by the new power ($${a}/${newPower} = ${coeffOut}$). Don't forget the constant of integration $C$ for indefinite integrals.`,
    optionTrapExplanations: [
      "",
      `Multiplied the coefficient by the new power instead of dividing — that's the differentiation pattern.`,
      `Forgot to divide by the new power.`,
      `Missing the constant of integration $C$.`,
    ],
  };
}

function m2_trigSpecial(v: number): GeneratedQuestion {
  const cases = [
    { body: "$\\sin(30^\\circ)$", correct: "$1/2$",        wrong: ["$\\sqrt{3}/2$", "$\\sqrt{2}/2$", "$1$"] },
    { body: "$\\cos(60^\\circ)$", correct: "$1/2$",        wrong: ["$\\sqrt{3}/2$", "$\\sqrt{2}/2$", "$0$"] },
    { body: "$\\tan(45^\\circ)$", correct: "$1$",          wrong: ["$\\sqrt{2}$", "$\\sqrt{3}$", "$0$"] },
    { body: "$\\sin(90^\\circ)$", correct: "$1$",          wrong: ["$0$", "$1/2$", "$\\sqrt{3}/2$"] },
    { body: "$\\cos(0^\\circ)$",  correct: "$1$",          wrong: ["$0$", "$1/2$", "$\\sqrt{2}/2$"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the value of ${c.body}?`,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: `Standard special-angle value: ${c.body} $= ${c.correct.replace(/\$/g, "")}$.`,
    explanationFull: `The special angles ($0^\\circ, 30^\\circ, 45^\\circ, 60^\\circ, 90^\\circ$) have exact values on the unit circle. Learning them by heart saves time — they appear in roughly half of ESAT M2 trig items.`,
    optionTrapExplanations: [
      "",
      `That's the value at a different special angle on the unit circle.`,
      `Common mix-up with a complementary or supplementary angle.`,
      `Boundary value (often $0$ or $1$) but for the wrong angle.`,
    ],
  };
}

function m2_logarithm(v: number): GeneratedQuestion {
  const cases = [
    { body: "$\\log_2(8)$",     correct: "$3$",  wrong: ["$2$", "$4$", "$8$"] },
    { body: "$\\log_3(27)$",    correct: "$3$",  wrong: ["$9$", "$27$", "$2$"] },
    { body: "$\\log_{10}(100)$", correct: "$2$",  wrong: ["$10$", "$100$", "$1$"] },
    { body: "$\\log_2(16)$",    correct: "$4$",  wrong: ["$2$", "$8$", "$16$"] },
    { body: "$\\log_5(125)$",   correct: "$3$",  wrong: ["$25$", "$5$", "$15$"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the value of ${c.body}?`,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: `$\\log_b(x) = y \\iff b^y = x$. Read off the answer: $${c.correct.replace(/\$/g, "")}$.`,
    explanationFull: `Logarithms ask "what power of the base gives this number?" Test by raising the base to the candidate exponent and checking it matches.`,
    optionTrapExplanations: [
      "",
      `That's the base raised to a different power.`,
      `That's the original argument — confused log with the function itself.`,
      `Off-by-one in the exponent.`,
    ],
  };
}

function m2_arithmeticSeq(v: number): GeneratedQuestion {
  const a = 2 + (v % 5);
  const d = 3 + (v % 4);
  const n = 10;
  const nth = a + (n - 1) * d;
  return {
    body: `An arithmetic sequence has first term $a = ${a}$ and common difference $d = ${d}$. What is the $${n}$th term?`,
    correctIdx: 0,
    options: [
      { body: `$${nth}$`,                  trap: "correct" },
      { body: `$${a + n * d}$`,           trap: "concept_error" },
      { body: `$${a * n + d}$`,           trap: "concept_error" },
      { body: `$${nth + d}$`,              trap: "arithmetic_error" },
    ],
    explanationFast: `$u_n = a + (n-1)d = ${a} + ${n - 1} \\times ${d} = ${nth}$.`,
    explanationFull: `For an arithmetic sequence, the $n$th term is $u_n = a + (n-1)d$. The classic mistake is using $n$ instead of $n-1$. Plug in: $u_{${n}} = ${a} + ${n - 1}(${d}) = ${nth}$.`,
    optionTrapExplanations: [
      "",
      `Used $n$ in place of $(n-1)$ — adds one extra step of the difference.`,
      `Multiplied first term by $n$ — that's a geometric-sequence pattern.`,
      `Off-by-one slip in the multiplication.`,
    ],
  };
}

function m2_lineSlope(v: number): GeneratedQuestion {
  const cases = [
    { p1: [1, 2], p2: [3, 8],   slope: "3" },
    { p1: [0, 1], p2: [4, 9],   slope: "2" },
    { p1: [2, 3], p2: [5, 12],  slope: "3" },
    { p1: [-1, 0], p2: [1, 4],  slope: "2" },
    { p1: [0, 5], p2: [10, 0],  slope: "-1/2" },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the slope of the line through $(${c.p1[0]}, ${c.p1[1]})$ and $(${c.p2[0]}, ${c.p2[1]})$?`,
    correctIdx: 0,
    options: [
      { body: `$${c.slope}$`,            trap: "correct" },
      { body: `$-${c.slope}$`,           trap: "sign_error" },
      { body: `$1/${c.slope}$`,          trap: "concept_error" },
      { body: `$${(c.p2[1]! - c.p1[1]!)}$`, trap: "concept_error" },
    ],
    explanationFast: `Slope $= \\dfrac{y_2 - y_1}{x_2 - x_1} = \\dfrac{${c.p2[1]! - c.p1[1]!}}{${c.p2[0]! - c.p1[0]!}} = ${c.slope}$.`,
    explanationFull: `Slope = "rise over run" = $(y_2 - y_1)/(x_2 - x_1)$. Order the subtraction the same way in numerator and denominator — that's how the sign comes out right.`,
    optionTrapExplanations: [
      "",
      `Sign flipped because the subtractions were ordered inconsistently.`,
      `Reciprocal — confused with "run over rise".`,
      `That's just $\\Delta y$ without dividing by $\\Delta x$.`,
    ],
  };
}

function m2_quadraticRoots(v: number): GeneratedQuestion {
  const cases = [
    { body: "$x^2 - 5x + 6 = 0$",  ans: "$x = 2$ or $x = 3$",  wrong: ["$x = -2$ or $x = -3$", "$x = 1$ or $x = 6$", "$x = 5$ or $x = 6$"] },
    { body: "$x^2 - 7x + 12 = 0$", ans: "$x = 3$ or $x = 4$",  wrong: ["$x = -3$ or $x = -4$", "$x = 7$ or $x = 12$", "$x = 1$ or $x = 12$"] },
    { body: "$x^2 + 5x + 6 = 0$",  ans: "$x = -2$ or $x = -3$", wrong: ["$x = 2$ or $x = 3$", "$x = -1$ or $x = -6$", "$x = 5$ or $x = 6$"] },
    { body: "$x^2 - x - 6 = 0$",   ans: "$x = -2$ or $x = 3$", wrong: ["$x = 2$ or $x = -3$", "$x = -1$ or $x = 6$", "$x = 1$ or $x = -6$"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `Solve ${c.body}.`,
    correctIdx: 0,
    options: [
      { body: c.ans,       trap: "correct" },
      { body: c.wrong[0]!, trap: "sign_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: `Factorise and read off the roots.`,
    explanationFull: `Quadratics of the form $x^2 + bx + c$ factor as $(x + p)(x + q)$ where $p + q = b$ and $pq = c$. Find $p, q$ by trial. The roots are $-p$ and $-q$. Watch the signs — they flip going from factor to root.`,
    optionTrapExplanations: [
      "",
      `Signs flipped — used the factor values directly instead of negating.`,
      `Picked numbers that multiply to $c$ but don't sum to $b$.`,
      `Picked $b$ and $c$ themselves as the roots.`,
    ],
  };
}

// ── Generators: phys ───────────────────────────────────────────────────────

function phys_kinematicsV(v: number): GeneratedQuestion {
  const a = 2 + (v % 4);
  const t = 3 + (v % 6);
  const vAns = a * t;
  return {
    body: `A stationary object accelerates uniformly at $${a}\\,\\text{m/s}^2$. What is its velocity after $${t}\\,\\text{s}$?`,
    correctIdx: 0,
    options: [
      { body: `$${vAns}\\,\\text{m/s}$`,                                  trap: "correct" },
      { body: `$${(a * t * t) / 2}\\,\\text{m/s}$`,                       trap: "concept_error" },
      { body: `$${a + t}\\,\\text{m/s}$`,                                 trap: "arithmetic_error" },
      { body: `$${vAns}\\,\\text{m}$`,                                    trap: "unit_error" },
    ],
    explanationFast: `From rest, $v = u + at = 0 + ${a}(${t}) = ${vAns}\\,\\text{m/s}$.`,
    explanationFull: `One of the SUVAT equations: $v = u + at$. Initial velocity $u = 0$ (from rest). So $v = ${a} \\times ${t} = ${vAns}\\,\\text{m/s}$. Check units — acceleration ($\\text{m/s}^2$) times time ($\\text{s}$) gives velocity ($\\text{m/s}$).`,
    optionTrapExplanations: [
      "",
      `That's the displacement $s = \\tfrac{1}{2}at^2$, not the velocity.`,
      `Added when the formula multiplies.`,
      `Wrong units — distance, not velocity.`,
    ],
  };
}

function phys_kineticEnergy(v: number): GeneratedQuestion {
  const m = 2 + (v % 5);
  const speed = 2 + (v % 4);
  const ke = 0.5 * m * speed * speed;
  return {
    body: `An object of mass $${m}\\,\\text{kg}$ moves at $${speed}\\,\\text{m/s}$. What is its kinetic energy?`,
    correctIdx: 0,
    options: [
      { body: `$${ke}\\,\\text{J}$`,                  trap: "correct" },
      { body: `$${m * speed}\\,\\text{J}$`,           trap: "concept_error" },
      { body: `$${m * speed * speed}\\,\\text{J}$`,   trap: "arithmetic_error" },
      { body: `$${ke}\\,\\text{N}$`,                  trap: "unit_error" },
    ],
    explanationFast: `$E_k = \\tfrac{1}{2}mv^2 = \\tfrac{1}{2}(${m})(${speed})^2 = ${ke}\\,\\text{J}$.`,
    explanationFull: `Kinetic energy is $\\tfrac{1}{2}mv^2$. Square the velocity first ($${speed}^2 = ${speed * speed}$), multiply by mass, then halve. Energy is measured in joules (J), not newtons (N — that's force).`,
    optionTrapExplanations: [
      "",
      `That's momentum $p = mv$, not kinetic energy.`,
      `Forgot the factor of $\\tfrac{1}{2}$.`,
      `Wrong units — joules, not newtons.`,
    ],
  };
}

function phys_momentum(v: number): GeneratedQuestion {
  const m = 2 + (v % 5);
  const speed = 3 + (v % 5);
  const p = m * speed;
  return {
    body: `What is the momentum of an object of mass $${m}\\,\\text{kg}$ moving at $${speed}\\,\\text{m/s}$?`,
    correctIdx: 0,
    options: [
      { body: `$${p}\\,\\text{kg·m/s}$`,            trap: "correct" },
      { body: `$${0.5 * m * speed * speed}\\,\\text{kg·m/s}$`, trap: "concept_error" },
      { body: `$${m + speed}\\,\\text{kg·m/s}$`,    trap: "arithmetic_error" },
      { body: `$${p}\\,\\text{N}$`,                  trap: "unit_error" },
    ],
    explanationFast: `$p = mv = ${m} \\times ${speed} = ${p}\\,\\text{kg·m/s}$.`,
    explanationFull: `Momentum is $p = mv$. Units of $\\text{kg·m/s}$ follow directly. Don't confuse with kinetic energy ($\\tfrac{1}{2}mv^2$, joules) or force ($ma$, newtons).`,
    optionTrapExplanations: [
      "",
      `That's kinetic energy, not momentum.`,
      `Added when the formula multiplies.`,
      `Wrong units — momentum is $\\text{kg·m/s}$, not newtons.`,
    ],
  };
}

function phys_force(v: number): GeneratedQuestion {
  const m = 3 + (v % 6);
  const a = 2 + (v % 5);
  const F = m * a;
  return {
    body: `What force is needed to accelerate a mass of $${m}\\,\\text{kg}$ at $${a}\\,\\text{m/s}^2$?`,
    correctIdx: 0,
    options: [
      { body: `$${F}\\,\\text{N}$`,           trap: "correct" },
      { body: `$${m + a}\\,\\text{N}$`,       trap: "arithmetic_error" },
      { body: `$${m / a}\\,\\text{N}$`,       trap: "concept_error" },
      { body: `$${F}\\,\\text{J}$`,           trap: "unit_error" },
    ],
    explanationFast: `Newton's second law: $F = ma = ${m} \\times ${a} = ${F}\\,\\text{N}$.`,
    explanationFull: `$F = ma$ is the workhorse of Newtonian mechanics. Mass in kg, acceleration in m/s², force in newtons. Always multiply — never add or divide unless the question gives force first and asks for acceleration.`,
    optionTrapExplanations: [
      "",
      `Added instead of multiplied.`,
      `Divided when you should multiply.`,
      `Wrong units — joules are energy, not force.`,
    ],
  };
}

function phys_ohmsLaw(v: number): GeneratedQuestion {
  const i = 1 + (v % 5);
  const r = 4 + (v % 6);
  const V = i * r;
  return {
    body: `A current of $${i}\\,\\text{A}$ flows through a $${r}\\,\\Omega$ resistor. What is the voltage across it?`,
    correctIdx: 0,
    options: [
      { body: `$${V}\\,\\text{V}$`,            trap: "correct" },
      { body: `$${i + r}\\,\\text{V}$`,        trap: "arithmetic_error" },
      { body: `$${r / i}\\,\\text{V}$`,        trap: "concept_error" },
      { body: `$${V}\\,\\text{W}$`,            trap: "unit_error" },
    ],
    explanationFast: `Ohm's law: $V = IR = ${i} \\times ${r} = ${V}\\,\\text{V}$.`,
    explanationFull: `Ohm's law in three forms: $V = IR$, $I = V/R$, $R = V/I$. Voltage is in volts, current in amps, resistance in ohms. Power $P = VI$ would give watts — different quantity.`,
    optionTrapExplanations: [
      "",
      `Added instead of multiplied.`,
      `Wrong rearrangement of Ohm's law.`,
      `Wrong units — watts are power, not voltage.`,
    ],
  };
}

function phys_parallelResistors(v: number): GeneratedQuestion {
  const cases = [
    { a: 6, b: 6, eq: 3 },
    { a: 4, b: 4, eq: 2 },
    { a: 12, b: 6, eq: 4 },
    { a: 10, b: 10, eq: 5 },
    { a: 8, b: 8, eq: 4 },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `Two resistors, $${c.a}\\,\\Omega$ and $${c.b}\\,\\Omega$, are connected in parallel. What is the equivalent resistance?`,
    correctIdx: 0,
    options: [
      { body: `$${c.eq}\\,\\Omega$`,         trap: "correct" },
      { body: `$${c.a + c.b}\\,\\Omega$`,    trap: "concept_error" },
      { body: `$${(c.a + c.b) / 2}\\,\\Omega$`, trap: "concept_error" },
      { body: `$${c.a * c.b}\\,\\Omega$`,    trap: "concept_error" },
    ],
    explanationFast: `$1/R_\\text{eq} = 1/${c.a} + 1/${c.b}$, so $R_\\text{eq} = ${c.eq}\\,\\Omega$.`,
    explanationFull: `Parallel resistance: $1/R_\\text{eq} = 1/R_1 + 1/R_2$. The equivalent is always less than the smallest individual resistance. Two equal resistors in parallel give half. Series adds; parallel uses reciprocals.`,
    optionTrapExplanations: [
      "",
      `That's the series sum, not parallel.`,
      `Average — a common confusion when the two values differ.`,
      `Product — close to a "product-over-sum" attempt that forgot the sum.`,
    ],
  };
}

function phys_wave(v: number): GeneratedQuestion {
  const cases = [
    { speed: 340, freq: 170, lambda: 2 },
    { speed: 300, freq: 150, lambda: 2 },
    { speed: 200, freq: 50,  lambda: 4 },
    { speed: 1500, freq: 500, lambda: 3 },
    { speed: 600, freq: 200, lambda: 3 },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `A wave travels at $${c.speed}\\,\\text{m/s}$ with a frequency of $${c.freq}\\,\\text{Hz}$. What is its wavelength?`,
    correctIdx: 0,
    options: [
      { body: `$${c.lambda}\\,\\text{m}$`,         trap: "correct" },
      { body: `$${c.speed * c.freq}\\,\\text{m}$`, trap: "concept_error" },
      { body: `$${c.speed + c.freq}\\,\\text{m}$`, trap: "arithmetic_error" },
      { body: `$${c.lambda}\\,\\text{Hz}$`,        trap: "unit_error" },
    ],
    explanationFast: `$v = f\\lambda$, so $\\lambda = v/f = ${c.speed}/${c.freq} = ${c.lambda}\\,\\text{m}$.`,
    explanationFull: `The wave equation $v = f\\lambda$ relates speed, frequency, and wavelength. Rearrange for the unknown — here $\\lambda = v/f$. Wavelength is a distance, measured in metres.`,
    optionTrapExplanations: [
      "",
      `Multiplied when you should divide.`,
      `Added when the relationship is multiplicative.`,
      `Wrong units — wavelength is length, not frequency.`,
    ],
  };
}

function phys_thermalQ(v: number): GeneratedQuestion {
  const m = 2 + (v % 4);
  const dT = 10 + (v % 5) * 5;
  const c = 4200;
  const Q = m * c * dT;
  return {
    body: `How much heat is needed to raise the temperature of $${m}\\,\\text{kg}$ of water by $${dT}\\,°\\text{C}$? (Specific heat capacity of water $= 4200\\,\\text{J/kg·°C}$)`,
    correctIdx: 0,
    options: [
      { body: `$${Q}\\,\\text{J}$`,                trap: "correct" },
      { body: `$${m * dT}\\,\\text{J}$`,           trap: "concept_error" },
      { body: `$${c * dT}\\,\\text{J}$`,           trap: "concept_error" },
      { body: `$${Q}\\,\\text{W}$`,                trap: "unit_error" },
    ],
    explanationFast: `$Q = mc\\Delta T = ${m} \\times ${c} \\times ${dT} = ${Q}\\,\\text{J}$.`,
    explanationFull: `Heat to change temperature: $Q = mc\\Delta T$. Mass $\\times$ specific heat capacity $\\times$ temperature change. Joules out, not watts (which is energy per unit time).`,
    optionTrapExplanations: [
      "",
      `Forgot the specific heat capacity term.`,
      `Forgot the mass term.`,
      `Wrong units — joules for energy, watts for power.`,
    ],
  };
}

function phys_density(v: number): GeneratedQuestion {
  const cases = [
    { mass: 200, volume: 100, density: 2.0 },
    { mass: 540, volume: 200, density: 2.7 },
    { mass: 100, volume: 50,  density: 2.0 },
    { mass: 800, volume: 400, density: 2.0 },
    { mass: 750, volume: 250, density: 3.0 },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `A block has mass $${c.mass}\\,\\text{g}$ and volume $${c.volume}\\,\\text{cm}^3$. What is its density?`,
    correctIdx: 0,
    options: [
      { body: `$${c.density}\\,\\text{g/cm}^3$`,                trap: "correct" },
      { body: `$${c.mass * c.volume}\\,\\text{g/cm}^3$`,        trap: "concept_error" },
      { body: `$${(c.volume / c.mass).toFixed(2)}\\,\\text{g/cm}^3$`, trap: "concept_error" },
      { body: `$${c.density}\\,\\text{kg/m}^3$`,                trap: "unit_error" },
    ],
    explanationFast: `Density $= \\dfrac{\\text{mass}}{\\text{volume}} = ${c.mass}/${c.volume} = ${c.density}\\,\\text{g/cm}^3$.`,
    explanationFull: `Density is mass per unit volume: $\\rho = m/V$. Always divide mass by volume (in that order). Units depend on input units — $\\text{g/cm}^3$ here, but SI uses $\\text{kg/m}^3$ ($1\\,\\text{g/cm}^3 = 1000\\,\\text{kg/m}^3$).`,
    optionTrapExplanations: [
      "",
      `Multiplied instead of dividing.`,
      `Inverted — that's $V/m$, not $m/V$.`,
      `Right value, wrong units for the given inputs.`,
    ],
  };
}

function phys_magnetism(_v: number): GeneratedQuestion {
  return {
    body: `A current-carrying wire is placed in a magnetic field at right angles to the field. The force on the wire is given by $F = BIL$. If $B = 0.5\\,\\text{T}$, $I = 2\\,\\text{A}$, and $L = 0.4\\,\\text{m}$, what is the force?`,
    correctIdx: 0,
    options: [
      { body: `$0.4\\,\\text{N}$`,   trap: "correct" },
      { body: `$2.9\\,\\text{N}$`,   trap: "arithmetic_error" },
      { body: `$0.04\\,\\text{N}$`,  trap: "unit_error" },
      { body: `$1.0\\,\\text{N}$`,   trap: "arithmetic_error" },
    ],
    explanationFast: `$F = BIL = 0.5 \\times 2 \\times 0.4 = 0.4\\,\\text{N}$.`,
    explanationFull: `The force on a current-carrying conductor in a magnetic field is $F = BIL\\sin\\theta$. At right angles ($\\theta = 90^\\circ$), $\\sin\\theta = 1$, simplifying to $F = BIL$. Multiply through carefully.`,
    optionTrapExplanations: [
      "",
      `Added instead of multiplied.`,
      `Off by a factor of 10 — wrong decimal placement.`,
      `Likely dropped one of the three factors.`,
    ],
  };
}

function phys_halfLife(v: number): GeneratedQuestion {
  const halfLives = 2 + (v % 3); // 2, 3, 4
  const initial = 1600;
  const remaining = initial / Math.pow(2, halfLives);
  return {
    body: `A radioactive sample has an initial activity of $${initial}\\,\\text{Bq}$. After $${halfLives}$ half-lives, what is its activity?`,
    correctIdx: 0,
    options: [
      { body: `$${remaining}\\,\\text{Bq}$`,                 trap: "correct" },
      { body: `$${initial / (halfLives + 1)}\\,\\text{Bq}$`, trap: "concept_error" },
      { body: `$${initial - halfLives * 100}\\,\\text{Bq}$`, trap: "concept_error" },
      { body: `$${remaining * 2}\\,\\text{Bq}$`,             trap: "arithmetic_error" },
    ],
    explanationFast: `Each half-life halves the activity: $${initial} \\to ${initial / 2} \\to … \\to ${remaining}$.`,
    explanationFull: `Activity after $n$ half-lives is $A_0 / 2^n$. Halve repeatedly: ${Array.from({ length: halfLives }, (_, i) => initial / Math.pow(2, i + 1)).join(" \\to ")}.`,
    optionTrapExplanations: [
      "",
      `Divided by $(n+1)$ instead of $2^n$ — exponential decay isn't linear.`,
      `Subtracted a fixed amount per half-life — that's a linear model, not exponential.`,
      `One halving short.`,
    ],
  };
}

// ── Generators: bio ────────────────────────────────────────────────────────

function bio_organelle(v: number): GeneratedQuestion {
  const cases = [
    { fn: "ATP synthesis",                  correct: "Mitochondrion", wrong: ["Ribosome", "Nucleus", "Golgi apparatus"] },
    { fn: "protein synthesis",              correct: "Ribosome",      wrong: ["Mitochondrion", "Lysosome", "Smooth ER"] },
    { fn: "storing genetic information",    correct: "Nucleus",       wrong: ["Ribosome", "Mitochondrion", "Chloroplast"] },
    { fn: "photosynthesis (in plant cells)", correct: "Chloroplast",   wrong: ["Mitochondrion", "Nucleus", "Vacuole"] },
    { fn: "intracellular digestion",        correct: "Lysosome",      wrong: ["Ribosome", "Nucleus", "Mitochondrion"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `Which organelle is primarily responsible for ${c.fn}?`,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: `${c.correct} is the organelle dedicated to ${c.fn}.`,
    explanationFull: `Cell biology pairs organelles to specific functions. ${c.correct} performs ${c.fn}; mitochondria handle respiration; ribosomes assemble proteins; the nucleus stores DNA; chloroplasts photosynthesise (in plants only); lysosomes digest cellular waste.`,
    optionTrapExplanations: [
      "",
      `Confused with a different organelle's primary function.`,
      `Wrong function — this organelle does something else.`,
      `Plausible if you've mixed up function pairs.`,
    ],
  };
}

function bio_dnaBasePair(v: number): GeneratedQuestion {
  const cases = [
    { given: "A", correct: "T", wrong: ["G", "C", "U"] },
    { given: "T", correct: "A", wrong: ["G", "C", "U"] },
    { given: "G", correct: "C", wrong: ["A", "T", "U"] },
    { given: "C", correct: "G", wrong: ["A", "T", "U"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `In DNA, which base pairs with ${c.given}?`,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: `In DNA: A–T, G–C. So ${c.given} pairs with ${c.correct}.`,
    explanationFull: `DNA bases pair by complementary hydrogen bonding: adenine with thymine (A–T, two bonds) and guanine with cytosine (G–C, three bonds). In RNA, uracil (U) replaces thymine, so A pairs with U there — a common ESAT trap.`,
    optionTrapExplanations: [
      "",
      `Wrong base pair — A pairs only with T (not G or C).`,
      `Wrong base pair — G pairs only with C.`,
      `Uracil is in RNA, not DNA.`,
    ],
  };
}

function bio_enzyme(v: number): GeneratedQuestion {
  const cases = [
    { fact: "Enzymes are best described as",     correct: "biological catalysts that lower activation energy", wrong: ["consumed in the reactions they catalyse", "broken down by the substrate", "permanently changed by the reaction"] },
    { fact: "At very high temperatures, enzymes", correct: "denature and lose function",                       wrong: ["work faster indefinitely", "become substrates themselves", "are reversibly inactivated immediately"] },
    { fact: "The active site of an enzyme",       correct: "binds a specific substrate by shape complementarity", wrong: ["can bind any substrate", "is unchanged by inhibitors", "stores genetic information"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `${c.fact} ...`,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: c.correct.charAt(0).toUpperCase() + c.correct.slice(1) + ".",
    explanationFull: `Enzymes are protein catalysts that speed up reactions by lowering activation energy. They are not consumed, have specific active sites, and denature when temperature or pH stray too far from their optimum.`,
    optionTrapExplanations: [
      "",
      `Catalysts are not consumed — that's the definition.`,
      `Substrates don't degrade the enzyme; the enzyme acts on the substrate.`,
      `Reversibly inactivated is too weak — denaturation is permanent loss of structure.`,
    ],
  };
}

function bio_inheritance(v: number): GeneratedQuestion {
  const cases = [
    { body: "Two heterozygous parents (Aa × Aa) cross. What proportion of offspring are expected to show the recessive phenotype?", correct: "1/4", wrong: ["1/2", "3/4", "0"] },
    { body: "In a monohybrid cross, the F1 generation from two homozygous parents (AA × aa) is", correct: "all heterozygous (Aa)", wrong: ["all homozygous dominant", "all homozygous recessive", "1:1 Aa : aa"] },
    { body: "If brown eyes (B) is dominant over blue (b), a Bb × bb cross gives what proportion of brown-eyed offspring?", correct: "1/2", wrong: ["1/4", "3/4", "All"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: c.body,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: `Use a Punnett square.`,
    explanationFull: `Punnett squares enumerate possible offspring genotypes. Aa × Aa gives 1 AA : 2 Aa : 1 aa — so 3/4 dominant phenotype, 1/4 recessive. AA × aa gives all Aa. Bb × bb gives 1 Bb : 1 bb — half show dominance.`,
    optionTrapExplanations: [
      "",
      `That's the proportion of a different genotype or phenotype.`,
      `That's the dominant proportion, not recessive.`,
      `That ignores the heterozygous parent's recessive allele.`,
    ],
  };
}

function bio_circulation(v: number): GeneratedQuestion {
  const cases = [
    { body: "Which blood vessel carries oxygenated blood from the lungs to the heart?", correct: "Pulmonary vein", wrong: ["Pulmonary artery", "Aorta", "Vena cava"] },
    { body: "Which chamber of the heart pumps oxygenated blood to the body?", correct: "Left ventricle", wrong: ["Right ventricle", "Left atrium", "Right atrium"] },
    { body: "Capillaries are characterised by", correct: "very thin walls (one cell thick) for diffusion", wrong: ["thick muscular walls", "valves preventing backflow", "carrying blood under high pressure"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: c.body,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: c.correct + ".",
    explanationFull: `Mammalian circulation has two loops. Pulmonary: right ventricle → pulmonary artery → lungs → pulmonary vein → left atrium. Systemic: left ventricle → aorta → body → vena cava → right atrium. Arteries carry blood AWAY from the heart; veins carry blood TO the heart. The pulmonary artery is the famous exception — it carries deoxygenated blood (away from the heart, to the lungs).`,
    optionTrapExplanations: [
      "",
      `Mixed up artery vs vein — the pulmonary artery carries deoxygenated blood.`,
      `Wrong chamber — only one chamber pumps to the body.`,
      `Confused capillaries with arteries (high pressure) or veins (valves).`,
    ],
  };
}

function bio_division(v: number): GeneratedQuestion {
  const cases = [
    { body: "Mitosis produces", correct: "two diploid daughter cells, genetically identical to the parent", wrong: ["four haploid daughter cells", "two haploid daughter cells", "four diploid daughter cells"] },
    { body: "Meiosis produces", correct: "four haploid daughter cells, genetically variable", wrong: ["two diploid daughter cells", "two haploid daughter cells", "four diploid daughter cells"] },
    { body: "In a human somatic cell with 46 chromosomes, mitosis produces daughter cells with how many chromosomes?", correct: "46", wrong: ["23", "92", "22"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: c.body,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: c.correct + ".",
    explanationFull: `Mitosis: 1 diploid → 2 diploid (identical, for growth/repair). Meiosis: 1 diploid → 4 haploid (variable, for gametes). Number of chromosomes after mitosis = unchanged from parent.`,
    optionTrapExplanations: [
      "",
      `Confused mitosis with meiosis.`,
      `Wrong number of daughter cells.`,
      `Wrong ploidy.`,
    ],
  };
}

function bio_osmosis(_v: number): GeneratedQuestion {
  return {
    body: `A plant cell is placed in a solution with a HIGHER solute concentration than the cell's cytoplasm. What happens?`,
    correctIdx: 0,
    options: [
      { body: "Water moves out of the cell; the cell becomes flaccid (plasmolysis).", trap: "correct" },
      { body: "Water moves into the cell; the cell becomes turgid.",                  trap: "concept_error" },
      { body: "Solutes move from the cell into the solution.",                        trap: "concept_error" },
      { body: "No net movement of water or solute occurs.",                            trap: "concept_error" },
    ],
    explanationFast: `Water moves from low solute to high solute concentration (high water potential to low). Out of the cell.`,
    explanationFull: `Osmosis: water moves down its potential gradient through a partially permeable membrane. Higher external solute = lower external water potential = water leaves the cell. The cell becomes flaccid (plasmolysed in extreme cases). Solutes themselves don't cross the membrane during osmosis.`,
    optionTrapExplanations: [
      "",
      `Direction of water movement is reversed — you confused hypertonic with hypotonic.`,
      `Osmosis moves water, not solutes.`,
      `There IS a net movement — water leaves until equilibrium.`,
    ],
  };
}

function bio_ecosystem(v: number): GeneratedQuestion {
  const cases = [
    { body: "In a food chain: grass → rabbit → fox, what is the rabbit?", correct: "Primary consumer", wrong: ["Producer", "Secondary consumer", "Decomposer"] },
    { body: "Roughly what percentage of energy transfers between trophic levels?", correct: "10%", wrong: ["1%", "50%", "90%"] },
    { body: "An organism that breaks down dead matter is a", correct: "Decomposer", wrong: ["Producer", "Primary consumer", "Tertiary consumer"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: c.body,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: c.correct + ".",
    explanationFull: `Trophic levels: producers (photosynthesise) → primary consumers (eat producers) → secondary consumers (eat primary) → tertiary etc. Decomposers break down dead matter at all levels. Energy transfer is roughly 10% efficient between levels, which is why food chains rarely exceed 4–5 links.`,
    optionTrapExplanations: [
      "",
      `Wrong level — count from the producer side.`,
      `Off-by-one in trophic level.`,
      `Decomposers and consumers serve different roles.`,
    ],
  };
}

function bio_photosynthesis(_v: number): GeneratedQuestion {
  return {
    body: `Photosynthesis converts which inputs into glucose and oxygen?`,
    correctIdx: 0,
    options: [
      { body: "Carbon dioxide and water (using light energy)",     trap: "correct" },
      { body: "Oxygen and water (using light energy)",             trap: "concept_error" },
      { body: "Glucose and oxygen (using ATP)",                    trap: "concept_error" },
      { body: "Carbon dioxide and oxygen (using chlorophyll)",     trap: "concept_error" },
    ],
    explanationFast: `$6\\text{CO}_2 + 6\\text{H}_2\\text{O} \\xrightarrow{\\text{light}} \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$.`,
    explanationFull: `Photosynthesis takes CO₂ and water, uses light energy captured by chlorophyll, and produces glucose and oxygen. The balanced equation is $6\\text{CO}_2 + 6\\text{H}_2\\text{O} \\to \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$. Respiration is the reverse process.`,
    optionTrapExplanations: [
      "",
      `Oxygen is a product, not an input — that's reversed.`,
      `That's respiration, which uses glucose and oxygen.`,
      `Chlorophyll catalyses, but it's not consumed.`,
    ],
  };
}

function bio_variation(v: number): GeneratedQuestion {
  const cases = [
    { body: "Which of the following is an example of continuous variation?", correct: "Height in humans", wrong: ["Blood group (A, B, AB, O)", "Tongue rolling ability", "Eye colour categories"] },
    { body: "Which of the following is an example of discontinuous variation?", correct: "Blood group (A, B, AB, O)", wrong: ["Body mass", "Height", "Skin colour gradient"] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: c.body,
    correctIdx: 0,
    options: [
      { body: c.correct,   trap: "correct" },
      { body: c.wrong[0]!, trap: "concept_error" },
      { body: c.wrong[1]!, trap: "concept_error" },
      { body: c.wrong[2]!, trap: "concept_error" },
    ],
    explanationFast: c.correct + ".",
    explanationFull: `Continuous variation: characteristics that span a range (height, mass, skin colour) — controlled by many genes. Discontinuous: distinct categories (blood group, tongue rolling) — controlled by one or a few genes.`,
    optionTrapExplanations: [
      "",
      `Wrong category of variation.`,
      `Wrong category of variation.`,
      `Wrong category of variation.`,
    ],
  };
}

function bio_geneTech(_v: number): GeneratedQuestion {
  return {
    body: `Which enzyme is used to cut DNA at specific sequences during genetic engineering?`,
    correctIdx: 0,
    options: [
      { body: "Restriction enzyme",   trap: "correct" },
      { body: "DNA ligase",           trap: "concept_error" },
      { body: "DNA polymerase",       trap: "concept_error" },
      { body: "Helicase",             trap: "concept_error" },
    ],
    explanationFast: `Restriction enzymes recognise and cut specific DNA sequences.`,
    explanationFull: `Restriction enzymes (endonucleases) cut DNA at specific recognition sequences, often leaving "sticky ends". DNA ligase joins fragments. DNA polymerase copies. Helicase unwinds. Each plays a distinct role in molecular biology techniques.`,
    optionTrapExplanations: [
      "",
      `Ligase joins DNA fragments — opposite of cutting.`,
      `Polymerase copies DNA, doesn't cut.`,
      `Helicase unwinds DNA, doesn't cut.`,
    ],
  };
}

// ── Generators: chem ───────────────────────────────────────────────────────

function chem_molesFromMass(v: number): GeneratedQuestion {
  const cases = [
    { compound: "NaCl",         mr: 58.5, mass: 58.5, moles: 1.0 },
    { compound: "H_2O",        mr: 18,   mass: 36,   moles: 2.0 },
    { compound: "CO_2",        mr: 44,   mass: 22,   moles: 0.5 },
    { compound: "CaCO_3",      mr: 100,  mass: 50,   moles: 0.5 },
    { compound: "MgO",          mr: 40,   mass: 80,   moles: 2.0 },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `How many moles are in $${c.mass}\\,\\text{g}$ of $${c.compound}$? ($M_r(${c.compound}) = ${c.mr}$)`,
    correctIdx: 0,
    options: [
      { body: `$${c.moles}$`,                       trap: "correct" },
      { body: `$${c.mass * c.mr}$`,                 trap: "concept_error" },
      { body: `$${(c.mr / c.mass).toFixed(2)}$`,    trap: "concept_error" },
      { body: `$${(c.moles * 10).toFixed(2)}$`,     trap: "arithmetic_error" },
    ],
    explanationFast: `Moles $= \\dfrac{\\text{mass}}{M_r} = \\dfrac{${c.mass}}{${c.mr}} = ${c.moles}$.`,
    explanationFull: `Moles = mass / $M_r$. Mass in grams, $M_r$ in grams per mole. The result is a count of formula units (in moles). Multiplying by Avogadro's constant would give the actual number of molecules.`,
    optionTrapExplanations: [
      "",
      `Multiplied when you should divide.`,
      `Inverted — that's $M_r/\\text{mass}$.`,
      `Off by a decimal place.`,
    ],
  };
}

function chem_atomicNumber(v: number): GeneratedQuestion {
  const cases = [
    { element: "Carbon",   z: 6,  wrong: [4, 8, 12] },
    { element: "Oxygen",   z: 8,  wrong: [6, 10, 16] },
    { element: "Sodium",   z: 11, wrong: [10, 12, 23] },
    { element: "Iron",     z: 26, wrong: [24, 28, 56] },
    { element: "Hydrogen", z: 1,  wrong: [2, 0, 3] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the atomic number (number of protons) of ${c.element.toLowerCase()}?`,
    correctIdx: 0,
    options: [
      { body: `$${c.z}$`,           trap: "correct" },
      { body: `$${c.wrong[0]}$`,    trap: "concept_error" },
      { body: `$${c.wrong[1]}$`,    trap: "concept_error" },
      { body: `$${c.wrong[2]}$`,    trap: "concept_error" },
    ],
    explanationFast: `${c.element} has $Z = ${c.z}$ on the periodic table.`,
    explanationFull: `The atomic number $Z$ is the number of protons in the nucleus — this defines the element. Mass number $A$ (protons + neutrons) is different — for ${c.element} the mass number is roughly ${c.wrong[2]}, which is a common distractor.`,
    optionTrapExplanations: [
      "",
      `Atomic number of a nearby element.`,
      `Atomic number of a nearby element.`,
      `That's the mass number (or approximate $A$), not $Z$.`,
    ],
  };
}

function chem_groupNumber(v: number): GeneratedQuestion {
  const cases = [
    { element: "Magnesium",  group: 2, wrong: [1, 12, 7] },
    { element: "Chlorine",   group: 7, wrong: [6, 17, 1] },
    { element: "Sodium",     group: 1, wrong: [2, 11, 7] },
    { element: "Argon",      group: 0, wrong: [8, 1, 18] },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `In which group of the periodic table is ${c.element.toLowerCase()}?`,
    correctIdx: 0,
    options: [
      { body: `Group $${c.group}$`,            trap: "correct" },
      { body: `Group $${c.wrong[0]}$`,         trap: "concept_error" },
      { body: `Group $${c.wrong[1]}$`,         trap: "concept_error" },
      { body: `Group $${c.wrong[2]}$`,         trap: "concept_error" },
    ],
    explanationFast: `${c.element} is in group ${c.group}.`,
    explanationFull: `Group numbers (1, 2, 3–7, 0) classify elements by the number of valence electrons. The noble gases are group 0 (or 8/18 depending on notation). Group number predicts reactivity patterns.`,
    optionTrapExplanations: [
      "",
      `Adjacent group — off-by-one error.`,
      `That's the atomic number, not the group number.`,
      `Wrong group entirely.`,
    ],
  };
}

function chem_bondType(v: number): GeneratedQuestion {
  const cases = [
    { compound: "NaCl",  type: "Ionic",           why: "metal + non-metal" },
    { compound: "H_2O",  type: "Covalent",        why: "two non-metals" },
    { compound: "CO_2",  type: "Covalent",        why: "two non-metals" },
    { compound: "CaO",   type: "Ionic",           why: "metal + non-metal" },
    { compound: "Cu",    type: "Metallic",        why: "single metallic element" },
  ];
  const c = cases[v % cases.length]!;
  const otherTypes = ["Ionic", "Covalent", "Metallic", "Hydrogen"].filter((t) => t !== c.type);
  return {
    body: `What type of bonding holds $${c.compound}$ together?`,
    correctIdx: 0,
    options: [
      { body: c.type,           trap: "correct" },
      { body: otherTypes[0]!,   trap: "concept_error" },
      { body: otherTypes[1]!,   trap: "concept_error" },
      { body: otherTypes[2]!,   trap: "concept_error" },
    ],
    explanationFast: `${c.type} (${c.why}).`,
    explanationFull: `Bonding types: metal + non-metal = ionic; non-metal + non-metal = covalent; metal + metal = metallic. Hydrogen bonds are intermolecular, not chemical bonds within molecules.`,
    optionTrapExplanations: [
      "",
      `Wrong bonding category.`,
      `Wrong bonding category.`,
      `Hydrogen bonds are intermolecular, not the primary bond holding the molecule together.`,
    ],
  };
}

function chem_oxidationState(_v: number): GeneratedQuestion {
  return {
    body: `What is the oxidation state of sulfur in $\\text{H}_2\\text{SO}_4$?`,
    correctIdx: 0,
    options: [
      { body: `$+6$`,   trap: "correct" },
      { body: `$+4$`,   trap: "concept_error" },
      { body: `$-2$`,   trap: "sign_error" },
      { body: `$+2$`,   trap: "concept_error" },
    ],
    explanationFast: `H: $+1$ ($\\times 2$). O: $-2$ ($\\times 4$). Sum to 0: $S = +6$.`,
    explanationFull: `Sum of oxidation states equals the charge on the species (0 for neutral compounds). Assign known: H is $+1$, O is $-2$ in most compounds. Then $2(+1) + S + 4(-2) = 0$, giving $S = +6$.`,
    optionTrapExplanations: [
      "",
      `$+4$ is sulfur in $\\text{SO}_2$ or $\\text{H}_2\\text{SO}_3$ — different compound.`,
      `Sign error — sulfur is being oxidised in $\\text{H}_2\\text{SO}_4$, so positive.`,
      `Significant underestimate — didn't account for all four oxygens.`,
    ],
  };
}

function chem_ph(v: number): GeneratedQuestion {
  const cases = [
    { strength: "0.01 M HCl",            pH: 2,  type: "strong acid" },
    { strength: "0.001 M HCl",           pH: 3,  type: "strong acid" },
    { strength: "pure water at 25°C",   pH: 7,  type: "neutral" },
    { strength: "0.1 M NaOH",            pH: 13, type: "strong base" },
  ];
  const c = cases[v % cases.length]!;
  return {
    body: `What is the approximate pH of ${c.strength}?`,
    correctIdx: 0,
    options: [
      { body: `$${c.pH}$`,                trap: "correct" },
      { body: `$${14 - c.pH}$`,           trap: "concept_error" },
      { body: `$${Math.abs(7 - c.pH)}$`,  trap: "arithmetic_error" },
      { body: `$${c.pH + 2}$`,            trap: "arithmetic_error" },
    ],
    explanationFast: `Standard pH calculation for a ${c.type}: pH $= ${c.pH}$.`,
    explanationFull: `pH $= -\\log_{10}[\\text{H}^+]$ for acids; for strong bases use pOH and then pH $= 14 - \\text{pOH}$. Pure water is pH 7 at 25°C.`,
    optionTrapExplanations: [
      "",
      `That's pOH or the conjugate-scale pH — confused acid with base.`,
      `Off by the neutral-water reference.`,
      `Off-by-two arithmetic slip.`,
    ],
  };
}

function chem_rateFactor(_v: number): GeneratedQuestion {
  return {
    body: `Which of the following would NOT typically increase the rate of a chemical reaction?`,
    correctIdx: 0,
    options: [
      { body: "Decreasing the temperature",                     trap: "correct" },
      { body: "Increasing the surface area of a solid reactant", trap: "concept_error" },
      { body: "Adding a catalyst",                              trap: "concept_error" },
      { body: "Increasing the concentration of a reactant",     trap: "concept_error" },
    ],
    explanationFast: `Lower temperature means slower particle motion and fewer successful collisions.`,
    explanationFull: `Rate increases with temperature, concentration, surface area (for solids), and catalysts. Decreasing temperature reduces the kinetic energy of particles, so fewer collisions exceed the activation energy.`,
    optionTrapExplanations: [
      "",
      `Surface area increases rate by exposing more reactant.`,
      `Catalysts increase rate by lowering activation energy.`,
      `Higher concentration means more collisions per unit time.`,
    ],
  };
}

function chem_energetics(_v: number): GeneratedQuestion {
  return {
    body: `An exothermic reaction has...`,
    correctIdx: 0,
    options: [
      { body: "negative $\\Delta H$; energy released to surroundings",     trap: "correct" },
      { body: "positive $\\Delta H$; energy absorbed from surroundings",   trap: "concept_error" },
      { body: "$\\Delta H = 0$; no energy change",                          trap: "concept_error" },
      { body: "negative $\\Delta H$; energy absorbed from surroundings",   trap: "concept_error" },
    ],
    explanationFast: `Exothermic = energy out = negative $\\Delta H$.`,
    explanationFull: `By convention, $\\Delta H$ is the enthalpy of products minus reactants. Exothermic reactions release energy, so products have less enthalpy: $\\Delta H < 0$. Endothermic is the reverse: $\\Delta H > 0$. The sign is the most common ESAT trap on this topic.`,
    optionTrapExplanations: [
      "",
      `That's endothermic — positive $\\Delta H$ and energy in.`,
      `Equilibrium-like but not what "exothermic" means.`,
      `Sign right, direction of energy flow wrong — they must be consistent.`,
    ],
  };
}

function chem_reactivity(_v: number): GeneratedQuestion {
  return {
    body: `Which of the following metals is MOST reactive?`,
    correctIdx: 0,
    options: [
      { body: "Potassium", trap: "correct" },
      { body: "Iron",      trap: "concept_error" },
      { body: "Copper",    trap: "concept_error" },
      { body: "Gold",      trap: "concept_error" },
    ],
    explanationFast: `Reactivity series (most reactive first): K > Na > Ca > Mg > Al > Zn > Fe > Cu > Ag > Au.`,
    explanationFull: `The reactivity series orders metals by tendency to lose electrons. Group 1 alkali metals top the list; transition metals like Cu and noble metals like Au sit at the bottom. Potassium reacts vigorously with cold water; gold barely reacts with anything.`,
    optionTrapExplanations: [
      "",
      `Iron is in the middle of the series — moderate reactivity.`,
      `Copper is below hydrogen — doesn't react with dilute acids.`,
      `Gold is the least reactive metal listed.`,
    ],
  };
}

function chem_electrolysis(_v: number): GeneratedQuestion {
  return {
    body: `During the electrolysis of molten sodium chloride ($\\text{NaCl}$), what is produced at the cathode (negative electrode)?`,
    correctIdx: 0,
    options: [
      { body: "Sodium metal",          trap: "correct" },
      { body: "Chlorine gas",          trap: "concept_error" },
      { body: "Hydrogen gas",          trap: "concept_error" },
      { body: "Sodium hydroxide",      trap: "concept_error" },
    ],
    explanationFast: `Positive ions ($\\text{Na}^+$) are attracted to the negative electrode (cathode) and gain electrons.`,
    explanationFull: `In electrolysis, cations (positive ions) move to the cathode and are reduced. In molten NaCl: Na⁺ at cathode → Na metal; Cl⁻ at anode → Cl₂ gas. Aqueous solutions can give different products because water is involved.`,
    optionTrapExplanations: [
      "",
      `Chlorine is produced at the anode, not the cathode.`,
      `Hydrogen comes from aqueous solutions, not molten salts.`,
      `Sodium hydroxide is a product of aqueous electrolysis with water present.`,
    ],
  };
}

function chem_organic(_v: number): GeneratedQuestion {
  return {
    body: `Which of the following is an alkene?`,
    correctIdx: 0,
    options: [
      { body: "Ethene ($\\text{C}_2\\text{H}_4$)",         trap: "correct" },
      { body: "Ethane ($\\text{C}_2\\text{H}_6$)",         trap: "concept_error" },
      { body: "Methanol ($\\text{CH}_3\\text{OH}$)",       trap: "concept_error" },
      { body: "Ethyne ($\\text{C}_2\\text{H}_2$)",         trap: "concept_error" },
    ],
    explanationFast: `Alkenes have a $\\text{C}=\\text{C}$ double bond and general formula $\\text{C}_n\\text{H}_{2n}$.`,
    explanationFull: `Functional groups define organic families: alkanes (single C–C bonds, $\\text{C}_n\\text{H}_{2n+2}$), alkenes (one double bond, $\\text{C}_n\\text{H}_{2n}$), alkynes (triple bond), alcohols (–OH). Ethene fits $\\text{C}_n\\text{H}_{2n}$ for $n=2$.`,
    optionTrapExplanations: [
      "",
      `Ethane is an alkane (single bonds only).`,
      `Methanol is an alcohol — has –OH.`,
      `Ethyne is an alkyne (triple bond).`,
    ],
  };
}

function chem_kinetic(_v: number): GeneratedQuestion {
  return {
    body: `According to kinetic theory, when a solid melts...`,
    correctIdx: 0,
    options: [
      { body: "particles gain energy and begin to slide past each other", trap: "correct" },
      { body: "particles gain energy and move freely in all directions",  trap: "concept_error" },
      { body: "particles lose energy and arrange in a fixed lattice",      trap: "concept_error" },
      { body: "particles vibrate but stay in fixed positions",              trap: "concept_error" },
    ],
    explanationFast: `Melting: solid (fixed lattice) → liquid (sliding particles, fixed volume).`,
    explanationFull: `States of matter: solid (vibrating, fixed positions), liquid (sliding, fixed volume), gas (free motion, fills container). Melting absorbs energy (endothermic) and increases particle motion to "sliding" — but not yet free movement, which is the gas state.`,
    optionTrapExplanations: [
      "",
      `That describes boiling (liquid → gas), not melting.`,
      `That's freezing — the reverse of melting.`,
      `That's the solid state — describes the starting point, not the change.`,
    ],
  };
}

function chem_chemTest(_v: number): GeneratedQuestion {
  return {
    body: `A positive flame test for sodium produces what colour?`,
    correctIdx: 0,
    options: [
      { body: "Bright yellow / orange", trap: "correct" },
      { body: "Lilac",                  trap: "concept_error" },
      { body: "Brick red",              trap: "concept_error" },
      { body: "Green",                  trap: "concept_error" },
    ],
    explanationFast: `Sodium burns with a bright yellow flame.`,
    explanationFull: `Flame test colours: Li (crimson), Na (yellow), K (lilac), Ca (brick red), Ba (green), Cu (blue-green). Memorising the common ones is high-yield for ESAT chemistry.`,
    optionTrapExplanations: [
      "",
      `Lilac is potassium, not sodium.`,
      `Brick red is calcium.`,
      `Green is barium or copper.`,
    ],
  };
}

function chem_airComposition(_v: number): GeneratedQuestion {
  return {
    body: `Approximately what percentage of dry air is nitrogen?`,
    correctIdx: 0,
    options: [
      { body: "$78\\%$",  trap: "correct" },
      { body: "$21\\%$",  trap: "concept_error" },
      { body: "$50\\%$",  trap: "concept_error" },
      { body: "$0.04\\%$", trap: "concept_error" },
    ],
    explanationFast: `Air ≈ 78% N₂, 21% O₂, 1% other (mostly Ar, then CO₂ at 0.04%).`,
    explanationFull: `The atmosphere is overwhelmingly nitrogen and oxygen. Trace gases like argon (~1%) and carbon dioxide (0.04%) round out the rest. These percentages should be memorised.`,
    optionTrapExplanations: [
      "",
      `That's the oxygen percentage.`,
      `Air is not half-and-half — nitrogen dominates.`,
      `That's the CO₂ percentage.`,
    ],
  };
}

function chem_groupChem(_v: number): GeneratedQuestion {
  return {
    body: `Which observation is characteristic of alkali metals reacting with water?`,
    correctIdx: 0,
    options: [
      { body: "Fizzing (hydrogen gas) and the metal moves on the surface", trap: "correct" },
      { body: "A green precipitate forms",                                  trap: "concept_error" },
      { body: "The metal sinks and dissolves without reaction",             trap: "concept_error" },
      { body: "Oxygen gas is released",                                     trap: "concept_error" },
    ],
    explanationFast: `Alkali metal + water → metal hydroxide + hydrogen gas.`,
    explanationFull: `$2M + 2\\text{H}_2\\text{O} \\to 2M\\text{OH} + \\text{H}_2$. Reactivity increases down the group: Li (gentle fizz), Na (melts into a ball), K (lilac flame, often ignites). Hydrogen is produced — never oxygen.`,
    optionTrapExplanations: [
      "",
      `That's a precipitation test for transition-metal ions, not alkali-metal-water reactions.`,
      `These metals react vigorously, not silently.`,
      `Hydrogen is produced; oxygen would be the wrong gas.`,
    ],
  };
}

function chem_separation(_v: number): GeneratedQuestion {
  return {
    body: `Which technique would best separate a mixture of two miscible liquids with different boiling points?`,
    correctIdx: 0,
    options: [
      { body: "Fractional distillation", trap: "correct" },
      { body: "Filtration",              trap: "concept_error" },
      { body: "Evaporation",             trap: "concept_error" },
      { body: "Chromatography",          trap: "concept_error" },
    ],
    explanationFast: `Fractional distillation separates liquids by boiling point.`,
    explanationFull: `Separation techniques pick out a physical difference. Filtration: solid vs liquid. Evaporation: solute from solvent. Simple/fractional distillation: liquids by boiling point (fractional for close BPs). Chromatography: components by affinity to a stationary phase.`,
    optionTrapExplanations: [
      "",
      `Filtration only works for solid-liquid mixtures.`,
      `Evaporation gives you the solute, not separated liquids.`,
      `Chromatography is for soluble compounds, not bulk liquid mixtures.`,
    ],
  };
}

function chem_balancedEq(_v: number): GeneratedQuestion {
  return {
    body: `Which equation is correctly balanced? Reaction: hydrogen + oxygen $\\to$ water.`,
    correctIdx: 0,
    options: [
      { body: "$2\\text{H}_2 + \\text{O}_2 \\to 2\\text{H}_2\\text{O}$",  trap: "correct" },
      { body: "$\\text{H}_2 + \\text{O}_2 \\to \\text{H}_2\\text{O}$",      trap: "concept_error" },
      { body: "$\\text{H}_2 + \\text{O}_2 \\to \\text{H}_2\\text{O}_2$",    trap: "concept_error" },
      { body: "$2\\text{H} + \\text{O} \\to \\text{H}_2\\text{O}$",        trap: "concept_error" },
    ],
    explanationFast: `Balance atoms on both sides: 4 H + 2 O on each.`,
    explanationFull: `Balance by adjusting coefficients only — never change subscripts. Hydrogen and oxygen exist as diatomic molecules ($\\text{H}_2$, $\\text{O}_2$). The balanced equation $2\\text{H}_2 + \\text{O}_2 \\to 2\\text{H}_2\\text{O}$ has 4 H and 2 O on each side.`,
    optionTrapExplanations: [
      "",
      `Not balanced — only 2 H on the left, 2 H on the right but only 1 O on the right.`,
      `Wrong product — that's hydrogen peroxide, not water.`,
      `Hydrogen and oxygen are diatomic; should not appear as single atoms in the equation.`,
    ],
  };
}

// ── Generator dispatch tables ──────────────────────────────────────────────

const GENERATOR_BINDINGS: Record<Module, GeneratorBinding[]> = {
  m1: [
    { topicSlug: "m1.algebra",              gen: m1_linearEquation },
    { topicSlug: "m1.number",               gen: m1_largestPrimeFactor },
    { topicSlug: "m1.number",               gen: m1_hcf },
    { topicSlug: "m1.geometry",             gen: m1_circleArea },
    { topicSlug: "m1.geometry",             gen: m1_rectanglePerimeter },
    { topicSlug: "m1.statistics",           gen: m1_mean },
    { topicSlug: "m1.probability",          gen: m1_probability },
    { topicSlug: "m1.ratio_and_proportion", gen: m1_ratio },
    { topicSlug: "m1.units",                gen: m1_unitConversion },
    { topicSlug: "m1.ratio_and_proportion", gen: m1_percentage },
  ],
  m2: [
    { topicSlug: "m2.differentiation",            gen: m2_differentiate },
    { topicSlug: "m2.integration",                gen: m2_integrate },
    { topicSlug: "m2.trigonometry",               gen: m2_trigSpecial },
    { topicSlug: "m2.exponentials_and_logarithms", gen: m2_logarithm },
    { topicSlug: "m2.sequences_and_series",       gen: m2_arithmeticSeq },
    { topicSlug: "m2.coordinate_geometry",        gen: m2_lineSlope },
    { topicSlug: "m2.algebra_and_functions",      gen: m2_quadraticRoots },
    { topicSlug: "m2.graphs_of_functions",        gen: m2_lineSlope },
  ],
  phys: [
    { topicSlug: "phys.mechanics",        gen: phys_kinematicsV },
    { topicSlug: "phys.mechanics",        gen: phys_kineticEnergy },
    { topicSlug: "phys.mechanics",        gen: phys_momentum },
    { topicSlug: "phys.mechanics",        gen: phys_force },
    { topicSlug: "phys.electricity",      gen: phys_ohmsLaw },
    { topicSlug: "phys.electricity",      gen: phys_parallelResistors },
    { topicSlug: "phys.waves",            gen: phys_wave },
    { topicSlug: "phys.thermal_physics",  gen: phys_thermalQ },
    { topicSlug: "phys.matter",           gen: phys_density },
    { topicSlug: "phys.magnetism",        gen: phys_magnetism },
    { topicSlug: "phys.radioactivity",    gen: phys_halfLife },
  ],
  bio: [
    { topicSlug: "bio.cells",                               gen: bio_organelle },
    { topicSlug: "bio.dna",                                 gen: bio_dnaBasePair },
    { topicSlug: "bio.enzymes",                             gen: bio_enzyme },
    { topicSlug: "bio.inheritance",                         gen: bio_inheritance },
    { topicSlug: "bio.animal_physiology",                   gen: bio_circulation },
    { topicSlug: "bio.cell_division_and_sex_determination", gen: bio_division },
    { topicSlug: "bio.movement_across_membranes",           gen: bio_osmosis },
    { topicSlug: "bio.ecosystems",                          gen: bio_ecosystem },
    { topicSlug: "bio.plant_physiology",                    gen: bio_photosynthesis },
    { topicSlug: "bio.variation",                           gen: bio_variation },
    { topicSlug: "bio.gene_technologies",                   gen: bio_geneTech },
  ],
  chem: [
    { topicSlug: "chem.quantitative_chemistry",      gen: chem_molesFromMass },
    { topicSlug: "chem.atomic_structure",            gen: chem_atomicNumber },
    { topicSlug: "chem.periodic_table",              gen: chem_groupNumber },
    { topicSlug: "chem.bonding_structure_properties", gen: chem_bondType },
    { topicSlug: "chem.redox",                       gen: chem_oxidationState },
    { topicSlug: "chem.acids_bases_salts",           gen: chem_ph },
    { topicSlug: "chem.rates_of_reaction",           gen: chem_rateFactor },
    { topicSlug: "chem.energetics",                  gen: chem_energetics },
    { topicSlug: "chem.metals",                      gen: chem_reactivity },
    { topicSlug: "chem.electrolysis",                gen: chem_electrolysis },
    { topicSlug: "chem.organic_chemistry",           gen: chem_organic },
    { topicSlug: "chem.kinetic_theory",              gen: chem_kinetic },
    { topicSlug: "chem.chemical_tests",              gen: chem_chemTest },
    { topicSlug: "chem.air_and_water",               gen: chem_airComposition },
    { topicSlug: "chem.group_chemistry",             gen: chem_groupChem },
    { topicSlug: "chem.separation_techniques",       gen: chem_separation },
    { topicSlug: "chem.reactions_formulae_equations", gen: chem_balancedEq },
  ],
};

// ── Distribution helpers (kept from prior version) ─────────────────────────

function repeat<T>(specs: Array<[T, number]>): T[] {
  const out: T[] = [];
  for (const [v, n] of specs) for (let i = 0; i < n; i++) out.push(v);
  return out;
}

function permute<T>(arr: T[], stride: number): T[] {
  const n = arr.length;
  const out: T[] = new Array(n);
  for (let i = 0; i < n; i++) out[i] = arr[(i * stride) % n]!;
  return out;
}

type FixtureSpec = {
  externalId: string;
  module: Module;
  primaryTopicId: string;
  difficultyBand: Difficulty;
  jeeOverlap: Overlap;
  optionCount: 4 | 5 | 6;
  isAnchor: boolean;
  question: GeneratedQuestion;
};

async function buildSpecsForModule(module: Module): Promise<FixtureSpec[]> {
  const count = PER_MODULE_COUNT[module];

  const topicRows = await db
    .select({ id: topics.id, slug: topics.slug })
    .from(topics)
    .where(sql`${topics.module} = ${module} AND ${topics.level} = 1`);
  if (topicRows.length === 0) {
    throw new Error(`No level-1 topics for module ${module}; run pnpm db:seed:topics first.`);
  }
  const topicIdBySlug: Record<string, string> = {};
  for (const t of topicRows) topicIdBySlug[t.slug] = t.id;

  // Resolve each generator binding to (topicId, generator). Drop bindings
  // whose topic slug doesn't exist in the seeded taxonomy.
  const resolved = GENERATOR_BINDINGS[module]
    .map((b) => ({ topicId: topicIdBySlug[b.topicSlug], gen: b.gen }))
    .filter((r): r is { topicId: string; gen: Generator } => !!r.topicId);
  if (resolved.length === 0) {
    throw new Error(`No generator bindings resolved for module ${module}.`);
  }

  // Difficulty quotas → list of length=count.
  const dq = DIFFICULTY_QUOTAS[module];
  const difficulties = repeat<Difficulty>([
    ["easy", dq.easy],
    ["medium", dq.medium],
    ["hard", dq.hard],
  ]);

  // JEE quotas.
  const jq = JEE_QUOTAS[module];
  const overlapsBase = repeat<Overlap>([
    ["full", jq.full],
    ["partial", jq.partial],
    ["none", jq.none],
  ]);

  // Option-count quotas (50/30/20).
  const oq = optionCountQuotas(count);
  const optionCountsBase = repeat<4 | 5 | 6>([
    [4, oq[4]],
    [5, oq[5]],
    [6, oq[6]],
  ]);

  // Strides coprime to 80, 60, 25.
  const overlaps = permute(overlapsBase, 7);
  const optionCounts = permute(optionCountsBase, 11);

  const specs: FixtureSpec[] = [];
  // Track variantIdx per resolved binding so the same generator emits
  // distinct numerics across its repeated assignments.
  const variantCounter: number[] = new Array(resolved.length).fill(0);

  for (let i = 0; i < count; i++) {
    const externalId = `dev_fixture_${module}_${String(i + 1).padStart(3, "0")}`;
    const bindingIdx = i % resolved.length;
    const binding = resolved[bindingIdx]!;
    const variantIdx = variantCounter[bindingIdx]!;
    variantCounter[bindingIdx] = variantIdx + 1;
    const question = binding.gen(variantIdx);

    specs.push({
      externalId,
      module,
      primaryTopicId: binding.topicId,
      difficultyBand: difficulties[i]!,
      jeeOverlap: overlaps[i]!,
      optionCount: optionCounts[i]!,
      isAnchor: i < ANCHORS_PER_MODULE,
      question,
    });
  }
  return specs;
}

// ── Option assembly + DB insert ────────────────────────────────────────────

function padOptionsToCount(q: GeneratedQuestion, n: 4 | 5 | 6): {
  options: Array<{ index: number; body: string; trap_classification: Trap }>;
  correctOptionIndex: number;
  trapExplanations: string[];
} {
  // Generators emit 4 core options. Pad with generic distractors if n>4.
  const core = q.options.slice(0, 4);
  const extra: GenOption[] = [];
  if (n >= 5) extra.push({ body: "None of the above",   trap: "distractor" });
  if (n >= 6) extra.push({ body: "Cannot be determined", trap: "distractor" });
  const all = [...core, ...extra];
  const explanations = [
    ...q.optionTrapExplanations.slice(0, 4),
    ...extra.map(() => "Filler distractor — present to widen the option set."),
  ];
  return {
    options: all.map((opt, index) => ({
      index,
      body: opt.body,
      trap_classification: opt.trap,
    })),
    correctOptionIndex: q.correctIdx,
    trapExplanations: explanations,
  };
}

function joinTrapExplanations(opts: Array<{ index: number }>, expls: string[]): string {
  // Build "Option B (text): why it tempts." style lines for the wrong options.
  const lines: string[] = [];
  for (let i = 0; i < opts.length; i++) {
    const e = expls[i];
    if (!e) continue;
    const letter = String.fromCharCode(65 + i);
    lines.push(`${letter}: ${e}`);
  }
  return lines.join(" ");
}

async function insertOne(spec: FixtureSpec): Promise<"inserted" | "skipped"> {
  const existing = await db
    .select({ id: contentItems.id })
    .from(contentItems)
    .where(eq(contentItems.externalId, spec.externalId))
    .limit(1);
  if (existing[0]) return "skipped";

  const { options, correctOptionIndex, trapExplanations } = padOptionsToCount(
    spec.question,
    spec.optionCount,
  );
  const trapText = joinTrapExplanations(options, trapExplanations);

  await db.transaction(async (tx) => {
    const [item] = await tx
      .insert(contentItems)
      .values({
        externalId: spec.externalId,
        itemType: "exam_item",
        module: spec.module,
        primaryTopicId: spec.primaryTopicId,
        difficultyBand: spec.difficultyBand,
        calculatorRisk: "none",
        guessEliminability: "medium",
        jeeOverlap: spec.jeeOverlap,
        ibOverlap: "na",
        aLevelOverlap: "na",
        source: "wallick_original",
        sourcePaperRef: "DEV_FIXTURE",
        sourceLicenseStatus: "wallick_original",
        rightsReviewStatus: "cleared",
        defaultTargetSeconds: 89,
        status: "active",
        diagnosticAnchor: spec.isAnchor,
      })
      .returning({ id: contentItems.id });

    const [version] = await tx
      .insert(contentItemVersions)
      .values({
        contentItemId: item!.id,
        versionNumber: 1,
        questionBody: spec.question.body,
        options,
        correctOptionIndex,
        explanationFast: spec.question.explanationFast,
        explanationFull: spec.question.explanationFull,
        explanationTraps: trapText,
        targetSeconds: 89,
        createdBy: SENTINEL_USER_ID,
        changeSummary: "dev fixture v2 (realistic templates)",
        isCurrent: true,
      })
      .returning({ id: contentItemVersions.id });

    await tx
      .update(contentItems)
      .set({ currentVersionId: version!.id, updatedAt: sql`now()` })
      .where(eq(contentItems.id, item!.id));
  });

  return "inserted";
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "scripts/seed-dev-fixtures.ts refuses to run with NODE_ENV='production'.",
    );
  }

  const summary: Record<Module, { inserted: number; skipped: number }> = {
    m1: { inserted: 0, skipped: 0 },
    m2: { inserted: 0, skipped: 0 },
    phys: { inserted: 0, skipped: 0 },
    bio: { inserted: 0, skipped: 0 },
    chem: { inserted: 0, skipped: 0 },
  };

  for (const module of MODULES) {
    const specs = await buildSpecsForModule(module);
    for (const spec of specs) {
      const res = await insertOne(spec);
      summary[module][res] += 1;
    }
    const s = summary[module];
    console.log(`[${module}] inserted=${s.inserted} skipped=${s.skipped} (target=${PER_MODULE_COUNT[module]})`);
  }

  const totals = Object.values(summary).reduce(
    (acc, v) => ({ inserted: acc.inserted + v.inserted, skipped: acc.skipped + v.skipped }),
    { inserted: 0, skipped: 0 },
  );
  console.log(`\ntotal: inserted=${totals.inserted} skipped=${totals.skipped}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
