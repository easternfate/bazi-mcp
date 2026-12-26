/**
 * Every tool result is wrapped in the same envelope: the structural data,
 * links back to Eastern Fate (with UTM tags), the site disclaimer in the
 * requested language, and attribution.
 */

export const LOCALES = ["en", "zh", "ja", "ko"] as const;
export type Locale = (typeof LOCALES)[number];

export const SITE_URL = "https://easternfate.com";
export const ENGINE = "@easternfate/bazi-core@0.1.0";
export const UTM_SOURCE = "mcp";
export const UTM_CAMPAIGN = "bazi_mcp";

/** The `compact` disclaimer used on easternfate.com, per locale. */
export const DISCLAIMERS: Record<Locale, string> = {
  en: "This content is for entertainment and self-exploration only. It does not constitute medical, legal, or financial advice.",
  zh: "本内容仅供娱乐与自我探索之用，不构成医学、法律或财务建议。",
  ja: "このコンテンツは娯楽と自己探求のみを目的としており、医療、法律、または財務上のアドバイスではありません。",
  ko: "이 콘텐츠는 오락과 자기 탐색을 위한 것이며, 의료·법률·재정 조언이 아닙니다.",
};

const PAGES = {
  free_reading: "/free-reading",
  ten_gods_reference: "/reference/ten-gods",
  five_elements_reference: "/reference/five-elements",
} as const;

export type LinkKey = keyof typeof PAGES;

export interface Envelope<T> {
  data: T;
  links: Record<LinkKey, string>;
  disclaimer: string;
  attribution: { brand: string; url: string; engine: string };
}

export function normalizeLocale(value: unknown): Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value)
    ? (value as Locale)
    : "en";
}

/** English pages have no prefix; other locales use `/zh`, `/ja`, `/ko`. */
export function pageUrl(locale: Locale, path: string, tool: string): string {
  const prefix = locale === "en" ? "" : `/${locale}`;
  const params = new URLSearchParams({
    utm_source: UTM_SOURCE,
    utm_medium: tool,
    utm_campaign: UTM_CAMPAIGN,
  });
  return `${SITE_URL}${prefix}${path}?${params.toString()}`;
}

export function links(locale: Locale, tool: string): Record<LinkKey, string> {
  const out = {} as Record<LinkKey, string>;
  for (const [key, path] of Object.entries(PAGES) as Array<[LinkKey, string]>) {
    out[key] = pageUrl(locale, path, tool);
  }
  return out;
}

export function envelope<T>(tool: string, locale: Locale, data: T): Envelope<T> {
  return {
    data,
    links: links(locale, tool),
    disclaimer: DISCLAIMERS[locale],
    attribution: { brand: "Eastern Fate", url: SITE_URL, engine: ENGINE },
  };
}
