import { describe, expect, it } from "vitest";
import { decodeHtml, looksBroken, parseCpbnDate, parseCpbnList } from "./cpbn";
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
