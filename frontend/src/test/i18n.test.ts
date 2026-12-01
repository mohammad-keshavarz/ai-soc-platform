import { beforeEach, describe, expect, it } from "vitest";
import { directionFor, storedLocale } from "@/i18n";
import i18n from "@/i18n";
import en from "@/i18n/en";
import fa from "@/i18n/fa";

function flattenKeys(value: unknown, prefix = ""): string[] {
  const keys: string[] = [];
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const path = prefix ? `${prefix}.${key}` : key;
      keys.push(...flattenKeys(child, path));
    }
  }
  if (prefix) keys.push(prefix);
  return keys;
}

describe("localization", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("maps Persian to RTL and English to LTR", () => {
    expect(directionFor("fa")).toBe("rtl");
    expect(directionFor("en")).toBe("ltr");
  });

  it("Persian translation shape matches English keys", () => {
    expect(Object.keys(fa)).toEqual(Object.keys(en));
    expect(fa.nav.agents).toBeTruthy();
    expect(fa.agents.kinds.confirmed).toBeTruthy();
  });

  it("keeps English and Persian dictionaries structurally compatible", () => {
    const enKeys = flattenKeys(en).sort();
    const faKeys = flattenKeys(fa).sort();
    expect(faKeys).toEqual(enKeys);
  });

  it("has the APA Center branding subtitle in both dictionaries", () => {
    expect(en.app.subtitle).toBe("APA Center, Payame Noor University");
    expect(fa.app.subtitle).toBe("مرکز آپا دانشگاه پیام نور");
  });

  it("has the approved Persian product tagline", () => {
    expect(fa.app.name).toBe("سامانه هوشمند آگاهی؛ پشتیبانی؛ امداد مبتنی بر هوش مصنوعی");
  });

  it("no longer contains the removed Persian policy sentence", () => {
    expect(fa.about.aiPolicyText).toBe("");
  });

  it("switches the i18next language and returns localized strings", async () => {
    await i18n.changeLanguage("en");
    expect(i18n.language).toBe("en");
    expect(i18n.t("app.subtitle")).toBe("APA Center, Payame Noor University");

    await i18n.changeLanguage("fa");
    expect(i18n.language).toBe("fa");
    expect(i18n.t("app.subtitle")).toBe("مرکز آپا دانشگاه پیام نور");
  });

  it("restores the stored locale on initialization", () => {
    localStorage.setItem("soc.locale", "fa");
    expect(storedLocale()).toBe("fa");

    localStorage.setItem("soc.locale", "en");
    expect(storedLocale()).toBe("en");
  });
});
