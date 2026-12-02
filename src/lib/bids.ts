// Citizens bidding on work from public projects: quotes for subcontracts, applications for jobs.
// Pure helpers shared by the browser, the server and the tests.
import type { Ledger, Opening, Subcontract, Tender } from "./data";

export const QUOTE_STATUSES = ["submitted", "shortlisted", "awarded", "not_selected", "withdrawn"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
export const APPLICATION_STATUSES = ["submitted", "shortlisted", "hired", "not_selected", "withdrawn"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_LABEL: Record<QuoteStatus | ApplicationStatus, string> = {
  submitted: "Received",
  shortlisted: "Shortlisted",
  awarded: "Awarded to you",
  hired: "Hired",
  not_selected: "Not selected",
  withdrawn: "Withdrawn",
};
/** Once staff have decided, the bidder can no longer change or withdraw. */
export const isDecided = (s: QuoteStatus | ApplicationStatus) => s === "awarded" || s === "hired" || s === "not_selected";

/** Subcontract quotes close at the end of the closing day, Namibian time (UTC+2, no daylight saving). */
export function closesAt(closes: string) {
  return new Date(`${closes}T23:59:59+02:00`);
}
export const isClosed = (closes: string, now: Date) => !closes || now > closesAt(closes);

export function daysLeft(closes: string, now: Date) {
  return Math.ceil((closesAt(closes).getTime() - now.getTime()) / 86_400_000);
}

export function findSubcontract(L: Ledger, id: string): { tender: Tender; sub: Subcontract } | null {
  for (const j of L.jobs) {
    const sub = j.subcontracts.find((s) => s.id === id);
    const tender = sub && L.tenders.find((t) => t.tender_id === j.tender_id);
    if (sub && tender) return { tender, sub };
  }
  return null;
}

export function findOpening(L: Ledger, id: string): { tender: Tender; opening: Opening } | null {
  for (const j of L.jobs) {
    const opening = j.openings.find((o) => o.id === id);
    const tender = opening && L.tenders.find((t) => t.tender_id === j.tender_id);
    if (opening && tender) return { tender, opening };
  }
  return null;
}

/** Namibian or international phone numbers: digits with optional +, spaces, brackets and dashes. */
export const PHONE_RE = /^\+?[\d\s()-]{6,25}$/;
