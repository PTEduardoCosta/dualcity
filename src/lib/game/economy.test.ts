import { describe, expect, it } from "vitest";

import {
  canPurchaseBusiness,
  computeHourlyYield,
  computePendingIncome,
  computeTaxRate,
  filterAvailableBusinesses,
  rollSeizure,
  type BusinessTypeRow,
} from "@/lib/game/economy";

const business = (
  overrides: Partial<BusinessTypeRow> & Pick<BusinessTypeRow, "code">,
): BusinessTypeRow => ({
  id: "b1",
  name: "Test",
  description: null,
  alignment: "law",
  scale: "small",
  setup_cost: 200,
  hourly_profit: 10,
  risk_pct: 0,
  min_city_level: 1,
  ...overrides,
});

describe("computeTaxRate", () => {
  it("adds corruption tax in dangerous cities", () => {
    expect(computeTaxRate(80)).toBe(0.1);
    expect(computeTaxRate(30)).toBe(0.2);
  });
});

describe("filterAvailableBusinesses", () => {
  it("filters by city level", () => {
    const filtered = filterAvailableBusinesses(
      [
        business({ code: "small", min_city_level: 1 }),
        business({ code: "large", min_city_level: 3 }),
      ],
      2,
    );

    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.code).toBe("small");
  });
});

describe("computePendingIncome", () => {
  it("accrues hourly profit minus tax", () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();
    const pending = computePendingIncome(
      business({ code: "cafe", hourly_profit: 10 }),
      twoHoursAgo,
      1000,
      60,
    );

    expect(pending).toBeGreaterThan(0);
    expect(pending).toBeLessThan(25);
  });
});

describe("canPurchaseBusiness", () => {
  it("blocks when player already owns a business", () => {
    const result = canPurchaseBusiness(1000, 2, true, business({ code: "x" }));
    expect(result.ok).toBe(false);
  });
});

describe("computeHourlyYield", () => {
  it("boosts legal yield in high morality cities", () => {
    const high = computeHourlyYield(
      business({ code: "law", alignment: "law", hourly_profit: 10 }),
      1000,
      80,
    );
    const low = computeHourlyYield(
      business({ code: "law", alignment: "law", hourly_profit: 10 }),
      1000,
      20,
    );

    expect(high).toBeGreaterThan(low);
  });
});

describe("rollSeizure", () => {
  it("respects risk percentage", () => {
    expect(rollSeizure(30, 0.1)).toBe(true);
    expect(rollSeizure(30, 0.99)).toBe(false);
    expect(rollSeizure(0, 0)).toBe(false);
  });
});
