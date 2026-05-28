#!/usr/bin/env python3
"""One-off — rewrite question bodies so they render cleanly with remark-gfm.

Two transforms:

  (a) Bare numbered statements (`1. foo` at line-start) in combinatorial-option
      questions get rewritten to bold-number prefix (`**1.** foo`). Reason:
      ReactMarkdown sees consecutive `1.` paragraph-starts as separate
      single-item `<ol>` blocks and re-numbers each as "1." — the student
      sees three identical "1." labels. Bold-number renders as plain text
      with the explicit digit preserved.

  (b) Lettered diagram markers (`[DIAGRAM A: ...]`, `[DIAGRAM B: ...]`,
      `[DIAGRAM C: ...]`) get a `**Diagram 1**` / `**Diagram 2**` /
      `**Diagram 3**` heading injected before them, so the student can
      tie the options ("1 only / 2 only / 1 and 3 only") to the diagrams.

Idempotent: a body already using `**N.**` or already containing
`**Diagram N**` headings is skipped.
"""
import csv
import io
import os
import re
import sys

ROOT = "All Years CSV(ENGAA and NSAA)/questions"

COMBO_RE = re.compile(
    r"^(\d+\s+only|\d+(\s*[,]\s*\d+)*\s+and\s+\d+(\s+only)?|none\s+of\s+them|all\s+of\s+them)\b",
    re.I,
)
BARE_NUMBERED_LINE = re.compile(r"(^|\n)(\s*)([1-4])\.\s+")
BOLD_NUMBERED = re.compile(r"\*\*[1-4]\.\*\*")
DIAGRAM_LETTER = re.compile(r"\[DIAGRAM\s+([A-D])(?::\s*[^\]]*)?\]")
DIAGRAM_LABEL_ALREADY = re.compile(r"\*\*Diagram\s+\d+\*\*", re.I)
LETTER_TO_NUMBER = {"A": 1, "B": 2, "C": 3, "D": 4}


def has_combo_options(row):
    opts = [(row.get(f"option_{i}") or "").strip() for i in range(8)]
    opts = [o for o in opts if o]
    n = sum(1 for o in opts if COMBO_RE.match(o.lower()))
    return n >= 3


def rewrite_bare_numbered(body: str) -> tuple[str, int]:
    """Convert `\n1. foo` → `\n**1.** foo` (preserves leading whitespace)."""
    if BOLD_NUMBERED.search(body):
        return body, 0
    count = 0

    def repl(m):
        nonlocal count
        count += 1
        return f"{m.group(1)}{m.group(2)}**{m.group(3)}.** "

    return BARE_NUMBERED_LINE.sub(repl, body), count


def inject_diagram_labels(body: str) -> tuple[str, int]:
    """Prepend `**Diagram N**\n\n` before each `[DIAGRAM <letter>: …]`.

    Only triggers when the body has 2+ lettered diagram markers and no
    existing `**Diagram N**` label.
    """
    if DIAGRAM_LABEL_ALREADY.search(body):
        return body, 0
    matches = list(DIAGRAM_LETTER.finditer(body))
    if len(matches) < 2:
        return body, 0

    out = []
    cursor = 0
    for m in matches:
        letter = m.group(1)
        n = LETTER_TO_NUMBER.get(letter)
        if n is None:
            continue
        preceding = body[cursor : m.start()]
        # Ensure a blank-line break before the heading so markdown treats it
        # as a separate block. If the preceding chunk doesn't already end
        # with `\n\n`, normalize trailing whitespace and add one.
        normalized = preceding.rstrip(" \t")
        if not normalized.endswith("\n\n"):
            normalized = normalized.rstrip("\n") + "\n\n"
        out.append(normalized)
        out.append(f"**Diagram {n}**\n\n{m.group(0)}")
        cursor = m.end()
    out.append(body[cursor:])
    return "".join(out), len(matches)


def process_file(path: str):
    with open(path) as f:
        rows = list(csv.DictReader(f))
        fieldnames = list(rows[0].keys())
    changed = 0
    detail = []
    for row in rows:
        if not has_combo_options(row):
            continue
        body = row["question_body"]
        new_body, n_num = rewrite_bare_numbered(body)
        new_body, n_dia = inject_diagram_labels(new_body)
        if new_body != body:
            row["question_body"] = new_body
            changed += 1
            detail.append((row["content_item_external_id"], n_num, n_dia))
    if changed == 0:
        return 0, []
    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=fieldnames, quoting=csv.QUOTE_ALL, lineterminator="\n")
    w.writeheader()
    w.writerows(rows)
    with open(path, "w") as f:
        f.write(out.getvalue())
    return changed, detail


def main():
    total = 0
    for fn in sorted(os.listdir(ROOT)):
        if not fn.endswith(".csv"):
            continue
        path = os.path.join(ROOT, fn)
        n, detail = process_file(path)
        if n == 0:
            continue
        total += n
        print(f"{fn}: rewrote {n} rows")
        for eid, n_num, n_dia in detail:
            parts = []
            if n_num:
                parts.append(f"{n_num} bare→bold")
            if n_dia:
                parts.append(f"{n_dia} diagram labels")
            print(f"  {eid}: {', '.join(parts)}")
    print(f"\nTotal rows rewritten: {total}")


if __name__ == "__main__":
    main()
