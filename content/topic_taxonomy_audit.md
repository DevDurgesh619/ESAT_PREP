# ESAT Topic Taxonomy — Methodology and Audit

Companion to `content/topic_taxonomy.json`.

## 1. Source confirmation

The taxonomy was extracted from the official UAT-UK ESAT Content Specification.

- **Document title (verbatim, cover page):** "© UAT-UK 2025 — ENGINEERING AND SCIENCE ADMISSIONS TEST (ESAT) — Content Specification — For assessment in October 2025 and January 2026"
- **Source URL:** https://uat-wp.s3.eu-west-2.amazonaws.com/wp-content/uploads/2025/04/30103004/ESAT_Content_Specification_April2025.pdf
- **Hosting context:** Linked from `esat-tmua.ac.uk` and `uat.ac.uk` ESAT documents/preparation pages. The S3 path includes `2025/04/30103004/` and the filename is `ESAT_Content_Specification_April2025.pdf`, both consistent with an April 2025 publication.
- **Length:** 46 pages.
- **Captured at:** 2026-05-10.
- **Coverage:** "For assessment in October 2025 and January 2026" — i.e., the current spec for the upcoming ESAT cycles at the time of capture.

The document's content area (Appendix 1: Knowledge Assumed) is structured as five top-level modules — Mathematics 1, Biology, Chemistry, Physics, Mathematics 2 — each broken into numbered topic groups (e.g., `M1`, `M2`, … `M7`; `B1` … `B11`; `C1` … `C17`; `P1` … `P7`; `MM1` … `MM8`), and each group contains numbered specific topics (e.g., `M2.3`, `B9.4`, `MM6.1`).

The taxonomy mirrors that three-level structure exactly: Module → Topic group → Specific topic. No intermediate level was introduced; no group was collapsed or split.

## 2. Module summary

| Module | Slug | Level 1 groups | Level 2 specific topics |
|---|---|---:|---:|
| Mathematics 1 | `m1` | 7 | 76 |
| Mathematics 2 | `m2` | 8 | 39 |
| Biology | `bio` | 11 | 34 |
| Chemistry | `chem` | 17 | 89 |
| Physics | `phys` | 7 | 32 |
| **Total** | | **50** | **270** |

Including the 5 Level 0 module entries, the file contains 325 rows.

Mathematics 1 group breakdown: Units (2), Number (14), Ratio and proportion (11), Algebra (19), Geometry (19), Statistics (4), Probability (7).

Mathematics 2 group breakdown: Algebra and functions (7), Sequences and series (4), Coordinate geometry (3), Trigonometry (6), Exponentials and logarithms (3), Differentiation (3), Integration (6), Graphs of functions (7).

Biology group breakdown: Cells (3), Movement across membranes (1), Cell division and sex determination (4), Inheritance (3), DNA (4), Gene technologies (3), Variation (2), Enzymes (4), Animal physiology (5), Ecosystems (3), Plant physiology (2).

Chemistry group breakdown: Atomic structure (6), Periodic Table (5), Chemical reactions/formulae/equations (5), Quantitative chemistry (11), Redox (6), Bonding/structure/properties (7), Group chemistry (3), Separation techniques (4), Acids/bases/salts (3), Rates of reaction (6), Energetics (5), Electrolysis (6), Carbon/Organic chemistry (6), Metals (5), Kinetic/Particle theory (2), Chemical tests (5), Air and water (4).

Physics group breakdown: Electricity (2), Magnetism (5), Mechanics (7), Thermal physics (4), Matter (5), Waves (5), Radioactivity (4).

## 3. Negative tests

The Mathematics 2 syllabus has known explicit exclusions that must NOT appear as examinable topics. I performed both a programmatic scan of the JSON and a textual scan of the source PDF.

**Result: PASS.** The taxonomy does not contain any of the excluded items, and the spec confirms each exclusion.

| Excluded item | In taxonomy? | Spec evidence |
|---|---|---|
| Differentiation from first principles | No | Spec MM6.1 states verbatim: "Differentiation from first principles is excluded." |
| Chain rule | No | Phrase does not appear anywhere in the spec (0 occurrences). |
| Product rule | No | Phrase does not appear anywhere in the spec (0 occurrences). |
| Quotient rule | No | Phrase does not appear anywhere in the spec (0 occurrences). |

The April 2025 spec is therefore consistent with prior research that those four items lie outside ESAT M2 — no spec change has occurred on this front.

A separate scan also confirms what IS in M2 differentiation (MM6):
- MM6.1 — derivative as gradient, rate of change, second-order derivatives, notation (with first principles explicitly excluded)
- MM6.2 — differentiation of x^n for rational n
- MM6.3 — applications: tangents, normals, stationary points (max/min only — points of inflexion are not examined, although qualitative understanding is expected), strictly increasing/decreasing functions

The "max/min only" constraint and the qualitative-only treatment of inflexion points are captured inside the MM6.3 entry rather than as a separate flag — they are scoping notes for the same examinable topic, not examinability switches.

## 4. Judgment calls

Each numbered subsection (`M2.3`, `MM6.1`, `B9.4`, etc.) became one Level 2 topic. Where the spec used sub-bullets (a, b, c …) within a subsection, those were treated as facets of a single topic rather than separate topics. The judgment calls below explain each non-mechanical choice.

**(1) `is_examinable` is `true` for every topic, including Mathematics 1 content used as "knowledge assumed" in other modules.**
- Ambiguity: Project instructions distinguish examinable content from "assumed prior knowledge" with a boolean flag. The April 2025 spec, however, uses a single block heading — Appendix 1: "Knowledge Assumed" — for ALL examinable content. Within that, the spec says: "Mathematics 1 topics labelled 'M' in Appendix 1" form the assumed knowledge for Biology, Chemistry, Physics, and (as the basis for) Mathematics 2. But those same M topics ARE the directly examined content of the Mathematics 1 module itself, and questions in other modules may also rely on them.
- Decision: every topic gets `is_examinable: true`.
- Reasoning: nothing in the spec sits in a "background only — never tested" bucket. The two flavours of "assumed" (a) M1 content as a foundation that other modules can draw on, and (b) the syllabus content that defines what each module tests, both reduce to "could appear in a test question". A boolean flag for examinability collapses correctly to `true` for everything in this spec. If the diagnostic feature later needs the cross-module dependency information ("M1 content is also assumed by Bio/Chem/Phys/M2"), that should be modelled as a separate field or relation, not as a per-topic examinability flag.

**(2) Level 2 granularity follows the spec's numbered subsections, not the spec's letter sub-bullets.**
- Ambiguity: Many spec subsections list sub-bullets (a, b, c …). For instance, B3.1 has bullets a–c (the cell cycle, importance of mitosis, cancer); MM6.1 has bullets a–c (rate of change, second-order, notation); P3.7 has bullets a–h (work, energy types, conservation, efficiency, etc.). These could each be split into multiple Level 2 entries.
- Decision: each numbered subsection (e.g., `B3.1`, `MM6.1`, `P3.7`) is one Level 2 entry. Sub-bullets are kept inside the same entry.
- Reasoning: the spec's own typographic convention is that subsections are the named topic units; sub-bullets are facets of the same topic. The CLAUDE.md instructions also say: "Use the specification's own grouping. Do NOT split groups the spec keeps together." Splitting at the bullet level would multiply the row count by ~2–3x and create entries like "Cancer as uncontrolled cell division" that the spec never names as a standalone topic. A future content-tagging pass can refine within a topic at the question-tag level without changing the taxonomy.

**(3) Naming convention: clean display labels, close to the spec wording, not verbatim.**
- Ambiguity: The spec uses prose phrasing ("Know and understand the structure and function of the main sub-cellular components of eukaryotic cells…", "Use index laws to simplify numerical expressions, and for multiplication and division of integer, fractional and negative powers"), not topic names.
- Decision: extracted clean, sentence-case topic names that stay close to the spec's noun phrases. For example: B1.1 → "Sub-cellular components of eukaryotic cells"; M2.7 → "Index laws"; MM6.3 → "Tangents, normals, stationary points, and increasing/decreasing functions".
- Reasoning: the spec is written for examiners, not for UI labels. Verbatim text is too long for a topic chip; loose paraphrase loses spec fidelity. The chosen middle ground keeps the spec's own vocabulary (e.g., "the discriminant", "the Factor Theorem", "homeostasis", "trigonometric identities") so the slug and label remain auditable against the spec.

**(4) Section title `M1. Units` was renamed to topic group `Units` to avoid a slug collision with the module slug `m1`.**
- Ambiguity: The spec's first Mathematics 1 group is literally numbered `M1`, but the project's module slug for Mathematics 1 is also `m1`.
- Decision: the Level 1 group keeps the human name "Units" with slug `m1.units` and `spec_reference: "M1"`; the module remains slug `m1` with name "Mathematics 1".
- Reasoning: slugs are namespaced by hierarchy (`m1` ≠ `m1.units`), so there's no actual collision. But it's worth flagging that `spec_reference` strings sometimes look identical to module slugs by coincidence (`M1` vs `m1`).

**(5) `Atomic structure` appears in two places — chemistry C1 and physics P7.1 — and both stayed.**
- Ambiguity: P7.1 ("Atomic structure" — protons/neutrons/electrons, atomic number, mass number, isotopes, nuclide notation, ionisation) overlaps significantly with C1 ("Atomic structure" — same content, plus electron configurations and Ar). Should P7.1 be a cross-reference to C1, or its own entry?
- Decision: kept as separate Level 2 entries under their parent groups. P7.1 was renamed in the display label to "Nuclear model of the atom and nuclide notation" (`phys.radioactivity.nuclear_model_of_atom`) to avoid the literal "Atomic structure" name clash; `spec_reference` remains `P7.1`.
- Reasoning: the spec lists the topic separately under each module because each module assumes that module's content. A student strong in the chemistry framing of atomic structure may still need it tested in a physics radioactivity context. The taxonomy must reflect the spec's own grouping; cross-module conceptual overlap is a separate mapping problem (e.g., a "concept" or "alias" relation) that does not belong in the taxonomy itself.

**(6) Chemistry `C2.3`: "common non-metals in Group 16" and the broader Group 16/17/18 metal-vs-non-metal split.**
- Ambiguity: the spec mentions "common non-metals in Group 16" alongside alkali metals, alkaline earth metals, halogens, noble gases, and transition metals — this is a single sentence describing where to find each category in the Periodic Table. Should each category be its own topic?
- Decision: kept as one Level 2 entry — `chem.periodic_table.position_of_metals_and_nonmetals` — referencing C2.3 in full.
- Reasoning: the spec's intent in C2.3 is "know where each labelled category sits in the table," not "know the chemistry of Group 16". The chemistry of specific groups is captured separately under C7 (`chem.group_chemistry`).

**(7) `M2.9` and `M2.10` were kept as two separate topics rather than merged.**
- Ambiguity: M2.9 ("Convert between terminating decimals, percentages and fractions; convert between recurring decimals and their corresponding fractions") and M2.10 ("Use fractions, decimals and percentages interchangeably in calculations; equivalent fractions") cover closely related skills.
- Decision: two distinct Level 2 entries — `m1.number.fractions_decimals_percentages` and `m1.number.equivalent_fractions_and_interchange`.
- Reasoning: the spec uses two separate numbered subsections; merging them would violate the "do not collapse" rule.

**(8) `Vectors` (M5.19) is placed under Geometry, not given its own group.**
- Ambiguity: Vectors are sometimes treated as a separate topic group in other syllabi (e.g., A-level), and M5.6 also discusses translations as 2D vectors.
- Decision: kept under `m1.geometry` because the spec lists vectors as `M5.19` (sub-section of M5 Geometry).
- Reasoning: defer to the spec's own structure. M5.6 (transformations) and M5.19 (vector arithmetic and proofs) are both inside Geometry; they have not been merged or split.

**(9) Mathematics 2 group "Coordinate geometry in the (x, y)-plane" got slug `m2.coordinate_geometry` rather than `m2.coordinate_geometry_in_xy_plane`.**
- Ambiguity: Slug shape vs full spec wording.
- Decision: shortened to `m2.coordinate_geometry`.
- Reasoning: the parenthetical "(x, y)-plane" is a clarifier, not a distinguishing tag. There's no other "coordinate geometry" group at this level in the M2 module to disambiguate against. The display name retains the full spec wording.

**(10) The Scientific Quantities and Units / SI prefix list in the spec front matter is NOT in the taxonomy.**
- Ambiguity: pages 4 of the spec define units and SI prefixes (nano-, micro-, milli-, etc.) as background expectations. Should these be a topic?
- Decision: not included as a standalone Level 2 topic.
- Reasoning: the spec separates this from Appendix 1 (the topic list). It's a global precondition that applies across modules, not an examinable topic with its own questions. M1.1–M1.2 already cover units and conversions as a Mathematics 1 topic group. Treating SI prefixes as a separate "topic" would invent a level the spec does not.

## 5. Gaps and unknowns

**Cross-module concept linking is not captured.** The taxonomy is a strict tree. Real concepts cross modules — e.g., atomic structure (C1 ↔ P7.1), surface area : volume ratio (B9 ↔ surface area in M5), graph interpretation (M4.13–M4.14 ↔ rate-of-reaction graphs in C10.3 ↔ kinematics graphs in P3.1). Per spec instructions, this is taxonomy work; the spec does not cross-reference these. If the future "concept" or "alias" relation needs this, it will need to be authored by hand.

**The spec uses ambiguous bullet structure in a few places.**
- C13.1 lists 8 sub-bullets (a–h) describing "general concepts" of organic chemistry — crude oil, cracking, structural isomerism, formula notation, complete/incomplete combustion, IUPAC naming, and homologous series/functional groups — under one numbered subsection. This is a denser-than-average entry. A finer-grained pass might split it into 4–6 entries; the current taxonomy keeps it as one per the "do not split groups the spec keeps together" rule.
- B9.2 lists 5 lettered sub-bullets (a–e) for the five organ systems. These were captured as a single Level 2 topic ("Organ systems: nervous, respiratory, circulatory, digestive and excretory") rather than five entries. This is the same judgment call as #2 above. If a future product feature needs per-organ-system tagging, splitting at the question-tag level is recommended over splitting at the topic level.
- P3.2 ("Forces") covers types of force, magnitudes/directions, force diagrams, and qualitative resultant force — kept as one entry.

**No question-style differentiation.** The spec describes content domains. It does not partition topics by question style ("application", "data interpretation", "creative reasoning"). Such tagging belongs on questions, not on the taxonomy.

**No difficulty or weighting metadata.** The spec lists topics without indicating how heavily each is examined. Empirically derived weights (from past papers / specimen sets) are out of scope here and should be added as a separate `topic_weights` table later, keyed by slug.

**No JEE / A-level overlap mapping.** Required by the broader product, but explicitly out of scope for this taxonomy. Should be a separate `topic_overlap` artefact, keyed by slug, with a separate authoritative-source pass.

**Spec change risk.** UAT-UK has historically published yearly spec updates (a 2024 version exists at a different URL on the same S3 host). When the next version is published — likely April 2026 — this taxonomy must be re-validated. The `version` field in the JSON, the `source` string, and `captured_at` date all support a clean diff against the next revision. A re-validation pass against the new spec should preserve every existing slug for content already authored against this taxonomy, and add or deprecate topics rather than rewrite them.
