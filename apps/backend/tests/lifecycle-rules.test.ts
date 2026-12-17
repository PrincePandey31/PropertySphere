import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { monthFrom, rentRows, validTerm } from "../src/lifecycle-rules.js";
const d = (s: string) => new Date(s);
const money = (amount: string) => new Prisma.Decimal(amount);

describe("Rental calendar calculations", () => {
  it("clamps a January 31 anchor across shorter months without drifting", () => {
    expect(monthFrom(d("2028-01-31"), 1).toISOString().slice(0, 10)).toBe(
      "2028-02-29",
    );
    expect(monthFrom(d("2028-01-31"), 2).toISOString().slice(0, 10)).toBe(
      "2028-03-31",
    );
  });
  it("uses exclusive end dates and deterministic partial-period proration", () => {
    const rows = rentRows(
      "lease",
      d("2027-01-01"),
      d("2027-02-15"),
      money("28000"),
      d("2027-01-02"),
    );
    expect(rows.map((r) => [r.dueOn, r.amount.toString(), r.status])).toEqual([
      [d("2027-01-01"), "28000", "OVERDUE"],
      [d("2027-02-01"), "14000", "PENDING"],
    ]);
  });
  it("does not create a schedule on the exclusive end date", () => {
    expect(
      rentRows(
        "lease",
        d("2027-01-01"),
        d("2027-02-01"),
        money("100"),
        d("2027-01-01"),
      ),
    ).toHaveLength(1);
  });
  it("rejects reversed dates and excessively long individual terms", () => {
    expect(() => validTerm(d("2027-01-01"), d("2027-01-01"))).toThrow(
      "INVALID_LEASE_TERM",
    );
    expect(() => validTerm(d("2027-01-01"), d("2030-01-02"))).toThrow(
      "INVALID_LEASE_TERM",
    );
  });
});
