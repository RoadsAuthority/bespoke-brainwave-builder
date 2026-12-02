import { describe, expect, it } from "vitest";
import { decodeHtml, looksBroken, parseAmount, parseBidDocuments, parseCpbnDate, parseCpbnList, parseDownloadLink, pickAwardDocument, projectFromNotice, sameReference, summariseAward, wordsToAmount } from "./cpbn";
import { closesAt, isClosed } from "./bids";

// Trimmed copies of real cards from cpbn.com.na (open bids and award notices), December 2026.
const openCard = `<tr><td><div class="card" style="border-radius: 10px;"><div class="card-body"><h4 class="card-title" style="font-size: 1.2rem;"><a href="https://www.cpbn.com.na/index/bid/116" style="color: #fff">Supply, Delivery, and Commissioning of 68 new vehicles to Municipal Council of Windhoek.: G/ONB/CPBN-11/2026</a></h4></div><ul class="list-group list-group-flush"><li class="list-group-item"><strong>Reference number:</strong> G/ONB/CPBN-11/2026 | <strong>Closing Date and Time:</strong> 19th January, 2027 11:00 | <i><strong><a href="https://www.cpbn.com.na/index/bid/116">More Details</a></strong></i></li></ul><div class="card-body"><a href="javascript:void(0)" onclick="openModalRemoteContent('https://www.cpbn.com.na/ajax/download/535')" class="download-link all_bids_doc_download"><span><i class="fas fa-file-pdf"></i></span>&nbsp;Full advert - COW 68 Vehicles.pdf</a><a href="javascript:void(0)" class="download-link all_bids_doc_download">&nbsp;Addendum 01.pdf</a></div></div></div></td></tr>`;
const awardPdfCard = `<tr><td><div class="card"><div class="card-body"><h4 class="card-title"></h4></div><ul class="list-group list-group-flush"><li class="list-group-item"><strong>Date:</strong> 9th November, 2026</li></ul><div class="card-body"><a href="https://www.cpbn.com.na/uploads/files/bjw9zadlyn7rh5e.pdf" class="download-link all_bids_doc_download" target="_blank"><span></span>&nbsp;Appointment of a Consultant (Firm) to Support &amp; Maintain the IFMS.pdf</a></div></div></div></td></tr>`;
const foreignCard = `<div class="card"><h4 class="card-title"><a href="https://evil.example/index/bid/1">Fake</a></h4></div>`;

describe("parseCpbnDate", () => {
  it("reads CPBN dates as Namibian time", () => {
    expect(parseCpbnDate("19th January, 2027 11:00")?.toISOString()).toBe("2027-01-19T09:00:00.000Z");
    expect(parseCpbnDate("1st March, 2026")?.toISOString()).toBe("2026-02-28T22:00:00.000Z");
  });
  it("rejects nonsense", () => {
    expect(parseCpbnDate("31st June, 2026")).toBeNull();
    expect(parseCpbnDate("soon")).toBeNull();
  });
});

describe("parseCpbnList", () => {
  it("reads an open bid", () => {
    const [n] = parseCpbnList(`<table>${openCard}</table>`);
    expect(n).toEqual({
      source_key: "https://www.cpbn.com.na/index/bid/116",
      reference: "G/ONB/CPBN-11/2026",
      title: "Supply, Delivery, and Commissioning of 68 new vehicles to Municipal Council of Windhoek",
      closes_at: "2027-01-19T09:00:00.000Z",
      notice_date: null,
      documents: ["Full advert - COW 68 Vehicles.pdf", "Addendum 01.pdf"],
    });
  });
  it("reads an award notice that is only a dated PDF", () => {
    const [n] = parseCpbnList(awardPdfCard);
    expect(n).toMatchObject({ source_key: "https://www.cpbn.com.na/uploads/files/bjw9zadlyn7rh5e.pdf", reference: null,
      title: "Appointment of a Consultant (Firm) to Support & Maintain the IFMS", notice_date: "2026-11-09" });
  });
  it("ignores links to other sites and duplicate cards", () => {
    expect(parseCpbnList(foreignCard + openCard + openCard)).toHaveLength(1);
  });
  it("notices when the page layout has changed", () => {
    const changed = `<div class="tile"><b>Reference number:</b> X</div><a class="download-link">a.pdf</a>`;
    expect(looksBroken(changed, parseCpbnList(changed))).toBe(true);
    expect(looksBroken("<p>No open bids</p>", [])).toBe(false);
  });
  it("decodes entities and strips tags", () => {
    expect(decodeHtml("<span>A &amp; B&nbsp;&#8211; C</span>")).toBe("A & B – C");
  });
});

describe("subcontract closing dates", () => {
  it("close at the end of the day in Namibia", () => {
    expect(closesAt("2026-12-18").toISOString()).toBe("2026-12-18T21:59:59.000Z");
    expect(isClosed("2026-12-18", new Date("2026-12-18T21:00:00Z"))).toBe(false);
    expect(isClosed("2026-12-18", new Date("2026-12-18T22:00:01Z"))).toBe(true);
  });
});

describe("projectFromNotice", () => {
  const regions = ["//Kharas", "Khomas", "Oshikoto"];
  it("tidies the reference, reads the method and finds the region", () => {
    const p = projectFromNotice({ reference: "W/PQ/CPBN- 01/2025", title: "Upgrading of Onyaanya Health Centre in the Oshikoto Region" }, regions);
    expect(p).toMatchObject({ tender_id: "W/PQ/CPBN-01/2025", method: "Pre-qualification", region: "Oshikoto" });
    expect(projectFromNotice({ reference: "G/OIB/CPBN-02/2025", title: "Roads in the //Kharas Region" }, regions)).toMatchObject({ method: "Open International Bidding", region: "//Kharas" });
  });
  it("shortens long titles at a word and leaves unknowns empty", () => {
    const p = projectFromNotice({ reference: null, title: "word ".repeat(80).trim() }, regions);
    expect(p.title.length).toBeLessThanOrEqual(200);
    expect(p.title.endsWith("word…")).toBe(true);
    expect(p).toMatchObject({ tender_id: "", method: "", region: undefined });
  });
});

describe("award notices", () => {
  // Trimmed from https://www.cpbn.com.na/index/bid/106 (December 2026)
  const page = `<a href="javascript:void(0)" onclick="openModalRemoteContent('https://www.cpbn.com.na/ajax/download/485')" class="download-link"><div class="card border-light"><div class="card-body text-center"><h5 class="card-title">Opening Register - W/ONB/CPBN-02/2026.pdf</h5></div></div></a>
<a href="javascript:void(0)" onclick="openModalRemoteContent('https://www.cpbn.com.na/ajax/download/531')" class="download-link"><div class="card"><h5 class="card-title">Notice for Selection of Award - W/ONB/CPBN-02/2026 Notice of Selection of Award-Onyaanya.pdf</h5></div></a>
<a href="javascript:void(0)" onclick="openModalRemoteContent('https://www.cpbn.com.na/ajax/download/542')" class="download-link"><div class="card"><h5 class="card-title">Notice of Procurement Award.pdf</h5></div></a>`;
  it("finds the documents and picks the final notice of award", () => {
    const docs = parseBidDocuments(page);
    expect(docs.map((d) => d.id)).toEqual([485, 531, 542]);
    expect(pickAwardDocument(docs)?.id).toBe(542);
    expect(pickAwardDocument(docs.filter((d) => d.id !== 542))?.id).toBe(531);
    expect(pickAwardDocument(docs.filter((d) => d.id === 485))).toBeNull();
  });
  it("reads the file link from the download pop-up, only on CPBN", () => {
    expect(parseDownloadLink(`Your download will begin shortly.If it doesn't you can click <strong><a href='https://www.cpbn.com.na/uploads/files/lz5bcn820j3fq1_.pdf' target='_blank'>here</a>`))
      .toBe("https://www.cpbn.com.na/uploads/files/lz5bcn820j3fq1_.pdf");
    expect(parseDownloadLink(`<a href='https://evil.example/uploads/files/x.pdf'>here</a>`)).toBeNull();
  });
  it("reads amounts in figures and in words", () => {
    expect(parseAmount("60,869,844.05")).toBe(60869844.05);
    expect(parseAmount("N$ 1 250 000")).toBe(1250000);
    expect(parseAmount("about a million")).toBeNull();
    expect(wordsToAmount("Sixty million, Eight Hundred and Sixty-nine Thousand, Eight Hundred Forty-Four Namibia dollars and five Cents")).toBe(60869844.05);
    expect(wordsToAmount("One Hundred Thousand Namibia Dollars only")).toBe(100000);
    expect(wordsToAmount("Two billion three hundred million dollars and ninety nine cents")).toBe(2300000000.99);
    expect(wordsToAmount("lots of money")).toBeNull();
    // As printed on the Central Medical Stores award (no "dollars")
    expect(wordsToAmount("One Hundred Seventy-Seven Million, Nine Hundred and Ninety thousand, One Hundred and Seventeen and Thirty-Three Cents")).toBe(177990117.33);
  });
  it("compares references as printed", () => {
    expect(sameReference("W/ONB/CPBN-02/2026", "W/ONB/CPBN- 02/2026")).toBe(true);
    expect(sameReference("W/ONB/CPBN-02/2026", "W/ONB/CPBN-03/2026")).toBe(false);
    expect(sameReference(null, "x")).toBe(false);
  });
});

describe("summariseAward", () => {
  const base = { found: true, total_figures: "", amount_words: "", includes_vat: true, notice_date: "2026-08-11", reference: "G/OIB/CPBN-02/2025" };
  it("adds up each winner's rows and checks them against the printed total", () => {
    const s = summariseAward({ ...base, total_figures: "212,349,189.90", lines: [
      { winner_name: "Bidder no. 17 AfriPharm Investments (PTY) Ltd", amount_figures: "4,999,625.35" },
      { winner_name: "Emcure Pharmaceuticals Limited", amount_figures: "207,000,000.00" },
      { winner_name: "AfriPharm Investments (Pty) Ltd", amount_figures: "349,564.55" },
    ] }, "G/OIB/CPBN-02/2025");
    expect(s.winners).toEqual([
      { name: "Emcure Pharmaceuticals Limited", amount_nad: 207000000, lines: 1 },
      { name: "AfriPharm Investments (PTY) Ltd", amount_nad: 5349189.9, lines: 2 },
    ]);
    expect(s.total_nad).toBe(212349189.9);
    expect(s.checks).toEqual({ rows_add_up: true, amount_matches_words: null, reference_matches: true });
    expect(summariseAward({ ...base, total_figures: "212,349,189.91", lines: [{ winner_name: "A", amount_figures: "212,349,189.90" }] }, null).checks.rows_add_up).toBe(false);
  });
  it("checks a single award against the amount in words", () => {
    const s = summariseAward({ ...base, reference: "W/ONB/CPBN-02/2026", amount_words: "Sixty million, Eight Hundred and Sixty-nine Thousand, Eight Hundred Forty-Four Namibia dollars and five Cents",
      lines: [{ winner_name: "Landmark Projects (PTY) LTD JV Transact Investment CC", amount_figures: "60,869,844.05" }] }, "W/ONB/CPBN-02/2026");
    expect(s).toMatchObject({ found: true, total_nad: 60869844.05, total_text: "60,869,844.05", checks: { rows_add_up: null, amount_matches_words: true, reference_matches: true } });
  });
  it("finds nothing when no winner is named", () => {
    expect(summariseAward({ ...base, lines: [] }, null).found).toBe(false);
  });
});
