import { describe, expect, it } from "vitest";
import { directionFor } from "@/i18n";
import en from "@/i18n/en";
import fa from "@/i18n/fa";

describe("localization", () => {
  it("maps Persian to RTL and English to LTR", () => {
    expect(directionFor("fa")).toBe("rtl");
    expect(directionFor("en")).toBe("ltr");
  });

  it("Persian translation shape matches English keys", () => {
    expect(Object.keys(fa)).toEqual(Object.keys(en));
    expect(fa.nav.agents).toBeTruthy();
    expect(fa.agents.kinds.confirmed).toBeTruthy();
  });
});
