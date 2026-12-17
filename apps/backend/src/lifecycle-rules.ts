import { Prisma } from "@prisma/client";

export class DomainError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
export function requireRecord<T>(value: T | null | undefined): T {
  if (value == null) throw new DomainError(404, "NOT_FOUND");
  return value;
}
export function ensure(
  condition: unknown,
  code: string,
  status = 409,
): asserts condition {
  if (!condition) throw new DomainError(status, code);
}
export function dateOnly(value: Date): Date {
  return new Date(value.toISOString().slice(0, 10));
}
export function monthFrom(anchor: Date, offset: number): Date {
  const first = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + offset, 1),
  );
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  first.setUTCDate(Math.min(anchor.getUTCDate(), lastDay));
  return first;
}
export function validTerm(start: Date, end: Date) {
  ensure(start < end && end <= monthFrom(start, 36), "INVALID_LEASE_TERM", 400);
}
export function rentRows(
  leaseId: string,
  start: Date,
  end: Date,
  monthlyRent: Prisma.Decimal,
  today: Date,
) {
  validTerm(start, end);
  const rows: Prisma.RentScheduleCreateManyInput[] = [];
  for (let k = 0; monthFrom(start, k) < end; k++) {
    const dueOn = monthFrom(start, k);
    const next = monthFrom(start, k + 1);
    const through = next < end ? next : end;
    const amount = monthlyRent
      .mul(through.getTime() - dueOn.getTime())
      .div(next.getTime() - dueOn.getTime())
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    // The existing schema requires strictly positive installment amounts.
    rows.push({
      leaseId,
      dueOn,
      amount: Prisma.Decimal.max(amount, new Prisma.Decimal("0.01")),
      status: dueOn < today ? "OVERDUE" : "PENDING",
    });
  }
  return rows;
}
