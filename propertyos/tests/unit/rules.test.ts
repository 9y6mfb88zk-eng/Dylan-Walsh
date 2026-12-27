import { describe, expect, it } from "vitest";
import { readConsent } from "@/lib/consent";
import { toCsv } from "@/lib/csv";
import { isVatNumber, lineNet, totals } from "@/lib/invoice-math";
import { nextPath } from "@/lib/next-path";
import { can } from "@/server/permissions";
import * as inp from "@/server/input";

const line = (quantity: number, unitPrice: number, vatRate: number | null = null) => ({ description: "x", quantity, unitPrice, vatRate }) as Parameters<typeof totals>[0][number];

describe("invoice sums", () => {
  it("adds no VAT unless a rate is chosen", () => expect(totals([line(2, 45.5)])).toEqual({ net: 9100, vat: 0, total: 9100, breakdown: [] }));
  it("works out VAT once per rate, on the total at that rate", () => {
    const t = totals([line(1, 0.33, 20), line(1, 0.33, 20), line(1, 0.33, 20), line(1, 10, 5), line(1, 5, 0), line(1, 7, null)]);
    expect(t.breakdown).toEqual([{ rate: 20, net: 99, vat: 20 }, { rate: 5, net: 1000, vat: 50 }, { rate: 0, net: 500, vat: 0 }]);
    expect(t).toMatchObject({ net: 2299, vat: 70, total: 2369 });
  });
  it("has no floating point drift", () => {
    expect(lineNet({ quantity: 3, unitPrice: 0.1 })).toBe(30);
    expect(lineNet({ quantity: 1.115, unitPrice: 100 })).toBe(11150);
    expect(totals(Array.from({ length: 1000 }, () => line(1, 0.1))).total).toBe(10000);
  });
  it("checks the shape of VAT numbers", () => {
    for (const ok of ["GB123456789", "123 4567 89", "GB123456789012", "GBGD001"]) expect(isVatNumber(ok)).toBe(true);
    for (const bad of ["GB12345678", "FR123456789", "", "123456789X"]) expect(isVatNumber(bad)).toBe(false);
  });
});

describe("spreadsheets", () => {
  it("stops text running as a formula, and leaves negative numbers alone", () => expect(toCsv([["=1+1", "@x", "-2", -2, 'say "hi"', null]])).toBe(`\uFEFF"'=1+1","'@x","'-2","-2","say ""hi""",""`));
});

describe("cookie choices", () => {
  it("only counts an answer to the current question", () => {
    expect(readConsent(undefined, "1")).toBeUndefined();
    expect(readConsent("1.1", "1")).toEqual({ analytics: true });
    expect(readConsent("1.0", "1")).toEqual({ analytics: false });
    expect(readConsent("none.1", "1")).toBeUndefined();
    expect(readConsent("1.yes", "1")).toBeUndefined();
  });
});

describe("where to go after sign-in", () => {
  it("never leaves the site", () => {
    expect(nextPath("/app/properties?tab=a", "/go")).toBe("/app/properties?tab=a");
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/a/../../b", "/api/export", undefined, ["/app"], "/a\nb"]) expect(nextPath(bad, "/go")).toBe("/go");
  });
});

describe("roles", () => {
  it("gives each role the least it needs", () => {
    const table = (["owner", "manager", "coordinator", "viewer"] as const).map((r) => (["view", "work", "spend", "manage", "own"] as const).filter((p) => can(r, p)).join(" "));
    expect(table).toEqual(["view work spend manage own", "view work spend manage", "view work", "view"]);
  });
});

describe("input", () => {
  it("rejects impossible dates and amounts, and strips control characters", () => {
    expect(inp.date.safeParse("2026-02-30").success).toBe(false);
    expect(inp.pounds.safeParse(1.005).success).toBe(false);
    expect(inp.pounds.safeParse(Number.NaN).success).toBe(false);
    expect(inp.price.safeParse(0).success).toBe(false);
    expect(inp.line(20).parse("  a\u0000b\nc ")).toBe("a b c");
    expect(inp.phone.safeParse("<script>").success).toBe(false);
    expect(inp.invoice.safeParse({ issuedOn: "2026-01-01", dueOn: "2026-01-02", lines: [{ description: "x", quantity: 1, unitPrice: 1, vatRate: 17.5 }] }).success).toBe(false);
  });
});
