import { describe, expect, it } from "vitest";

import {
  formatTermRemaining,
  reputationBarPercent,
  resolveReputationProfile,
} from "@/lib/game/social";

describe("resolveReputationProfile", () => {
  it("returns neutral for low total reputation", () => {
    expect(resolveReputationProfile(10, 10).lean).toBe("neutral");
  });

  it("detects legal operator", () => {
    expect(resolveReputationProfile(300, 50).lean).toBe("law");
  });

  it("detects underworld operator", () => {
    expect(resolveReputationProfile(40, 280).lean).toBe("underworld");
  });

  it("detects dual profile", () => {
    expect(resolveReputationProfile(120, 100).lean).toBe("dual");
  });
});

describe("reputationBarPercent", () => {
  it("caps at 100 percent", () => {
    expect(reputationBarPercent(15000)).toBe(100);
    expect(reputationBarPercent(2500)).toBe(25);
  });
});

describe("formatTermRemaining", () => {
  it("shows days left", () => {
    const endsAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    expect(formatTermRemaining(endsAt)).toBe("2 dias restantes");
  });
});
