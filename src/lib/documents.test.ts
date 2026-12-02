import { describe, expect, it } from "vitest";
import { checkPoint, checkSuggestion, documentFigures, documentForAI, figuresIn, findSection, unsupportedFigures, findQuote, normaliseForMatch, publishProblems, MAX_AI_CHARS } from "./documents";

const pages = [
  "Ministry of Agriculture, Water and Land Reform\nQuarterly Progress Report, Q2 2026/27",
  "During the quarter the Directorate equipped 14 bore-\nholes in Kunene, bringing the total to 22 against a target of 36.\nExpenditure stood at N$ 12 400 000 (41%) of the N$30,250,000 allocated.",
  "Delays were caused by late delivery of solar pumps. The contractor employed 31 workers, of whom 19 were youth aged 18–35.",
];

describe("normaliseForMatch", () => {
  it("ignores case, spacing, line-break hyphens, ligatures and curly quotes", () => {
    expect(normaliseForMatch("Bore-\nholes  in “Kunene”")).toBe(normaliseForMatch('boreholes in "kunene"'));
    expect(normaliseForMatch("ﬁnancial")).toBe("financial");
  });
});

describe("figuresIn", () => {
  it("finds figures and ignores labels and single digits", () => {
    expect(figuresIn("Q2: equipped 14 boreholes (V21), total 22 of 36, N$ 12 400 000 and N$30,250,000; 4.5 km; 3 sites")).toEqual(
      ["14", "22", "36", "12400000", "30250000", "4.5"]);
  });
});

describe("figures in budget tables", () => {
  // Real rows from the 2026/27 Budget Book (figures in N$ thousand).
  const row = "Programme Sub-Total 688,444 653,333 489,700 417,670 459,437";
  it("keeps side-by-side table columns apart", () => {
    expect(figuresIn(row)).toEqual(["688444", "653333", "489700", "417670", "459437"]);
    expect(figuresIn("Programme Sub-Total 0 0 1,036,000 2,000,000 2,000,000")).toEqual(["1036000", "2000000"]);
  });
  it("accepts a correct point about a table row, even with years from the column headings", () => {
    const tablePages = [`Total Allocation 2024/2025 Estimated 2025/2026\n${row}\nTOTAL VOTE EXPENDITURE 688,444 653,333 1,525,700 2,417,670 2,459,437`];
    const p = checkPoint(tablePages, { text: "The programme gets N$489,700 thousand in 2026/2027, down from N$653,333 thousand in 2025/2026.", quote: row, page: 1 });
    expect(p).toMatchObject({ verified: true, missing_figures: [] });
    expect(checkPoint(tablePages, { text: "The programme gets N$500,000 thousand.", quote: row, page: 1 }).missing_figures).toEqual(["500000"]);
  });
});

describe("findQuote", () => {
  it("finds a quote despite a word broken across lines", () => {
    expect(findQuote(pages, "equipped 14 boreholes in Kunene, bringing the total to 22", 2)).toBe(2);
  });
  it("finds the right page when the AI cites the wrong one", () => {
    expect(findQuote(pages, "Delays were caused by late delivery of solar pumps.", 1)).toBe(3);
  });
  it("rejects invented or reworded quotes", () => {
    expect(findQuote(pages, "The Directorate equipped 20 boreholes in Kunene.")).toBeNull();
    expect(findQuote(pages, "solar")).toBeNull(); // too short to prove anything
  });
  it("finds quotes that run over a page break", () => {
    expect(findQuote(["The total budget was", "N$5 million for the year."], "The total budget was N$5 million")).toBe(1);
  });
});

describe("checkPoint", () => {
  it("verifies a point whose figures are all in its quote", () => {
    const p = checkPoint(pages, { text: "22 of the 36 promised boreholes are equipped.", quote: "bringing the total to 22 against a target of 36", page: 2 });
    expect(p).toMatchObject({ verified: true, found_page: 2, missing_figures: [] });
  });
  it("flags figures the AI calculated itself", () => {
    const p = checkPoint(pages, { text: "Only 61% of boreholes are done.", quote: "bringing the total to 22 against a target of 36", page: 2 });
    expect(p.verified).toBe(false);
    expect(p.missing_figures).toEqual(["61"]);
  });
  it("matches money written with spaces as thousands separators", () => {
    const p = checkPoint(pages, { text: "N$12,400,000 has been spent.", quote: "Expenditure stood at N$ 12 400 000 (41%)", page: 2 });
    expect(p.verified).toBe(true);
  });
});

describe("checkSuggestion", () => {
  it("verifies the figure is in the quote", () => {
    expect(checkSuggestion(pages, { value: 22, quote: "bringing the total to 22 against a target of 36", page: 2 }).verified).toBe(true);
    expect(checkSuggestion(pages, { value: 25, quote: "bringing the total to 22 against a target of 36", page: 2 }).verified).toBe(false);
  });
});

describe("publishProblems", () => {
  it("blocks publishing with missing parts or unverified points", () => {
    expect(publishProblems({ headline: "", summary: "", youth_and_jobs: "", key_points: [] })).toHaveLength(3);
    const ok = checkPoint(pages, { text: "Pumps arrived late.", quote: "Delays were caused by late delivery of solar pumps.", page: 3 });
    const bad = checkPoint(pages, { text: "Made up.", quote: "This sentence is not in the document at all.", page: 1 });
    expect(publishProblems({ headline: "H", summary: "S", youth_and_jobs: "", key_points: [ok] })).toEqual([]);
    expect(publishProblems({ headline: "H", summary: "S", youth_and_jobs: "", key_points: [ok, bad] })[0]).toMatch(/1 key point could not be matched/);
  });
});

describe("figures in the summary", () => {
  it("flags figures in the headline or summary that the document never states", () => {
    const ok = checkPoint(pages, { text: "Pumps arrived late.", quote: "Delays were caused by late delivery of solar pumps.", page: 3 });
    const figs = documentFigures(pages);
    expect(unsupportedFigures(figs, "22 of 36 boreholes; N$12,400,000 spent (41%)")).toEqual([]);
    expect(unsupportedFigures(figs, "Only 61% done")).toEqual(["61"]);
    expect(publishProblems({ headline: "H", summary: "Only 61% of boreholes are done.", youth_and_jobs: "", key_points: [ok] }, figs)[0]).toMatch(/61/);
  });
});

describe("documentForAI", () => {
  it("adds page markers and stops at the size limit", () => {
    expect(documentForAI(pages).text).toContain("[Page 3]");
    const big = Array.from({ length: 10 }, () => "x".repeat(MAX_AI_CHARS / 4));
    const r = documentForAI(big);
    expect(r.to).toBe(3);
    expect(r.text.length).toBeLessThanOrEqual(MAX_AI_CHARS);
  });
  it("reads only the requested page range", () => {
    const r = documentForAI(pages, 2, 2);
    expect(r).toMatchObject({ from: 2, to: 2 });
    expect(r.text).toContain("[Page 2]");
    expect(r.text).not.toContain("[Page 1]");
    expect(r.text).not.toContain("[Page 3]");
  });
});

describe("findSection", () => {
  // A budget book: each vote has a run of pages headed "Vote NN: Ministry".
  const book = [
    "Estimates of Revenue and Expenditure 2026/27. Contents: Vote 13 Health and Social Services ... Vote 21 Agriculture",
    ...Array.from({ length: 20 }, (_, i) => `Vote 10: Education, Arts and Culture. Programme ${i}: N$ 1 000 000`),
    ...Array.from({ length: 15 }, (_, i) => `Vote 13: Health and Social Services. Programme ${i}: primary health care`),
    "Annex: summary table",
    ...Array.from({ length: 10 }, (_, i) => `Vote 21: Agriculture, Water and Land Reform. Programme ${i}`),
  ];
  it("finds the ministry's section, not its mention on the contents page", () => {
    expect(findSection(book, "Ministry of Health and Social Services", "V13")).toEqual({ from: 22, to: 36 });
    expect(findSection(book, "Agriculture, Water and Land Reform", "V21")).toEqual({ from: 38, to: 47 });
  });
  it("does not confuse vote 1 with vote 13", () => {
    expect(findSection(book, "Office of the President", "V01")).toBeNull();
  });
});
