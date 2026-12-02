import { describe, expect, it } from "vitest";
import { apiRequest, assetRequest, httpsUpgradeTarget, redirectFor, redirectTarget, withSecurityHeaders, withShareImageType } from "../worker/index";

describe("worker redirects", () => {
  it("sends the old workers.dev address and www. to kigyo-hyakka.com, keeping the path", () => {
    expect(redirectTarget("https://nihonkigyohyakka.yugenqjp.workers.dev/companies/toyota/?q=1")).toBe(
      "https://kigyo-hyakka.com/companies/toyota/?q=1",
    );
    expect(redirectTarget("https://www.kigyo-hyakka.com/")).toBe("https://kigyo-hyakka.com/");
  });

  it("serves the site's own address and local previews", () => {
    expect(redirectTarget("https://kigyo-hyakka.com/industries/")).toBeNull();
    expect(redirectTarget("http://localhost:8787/")).toBeNull();
  });
});

describe("redirectFor (JCE-176)", () => {
  it("keeps the page moves: the old hosts go to the canonical host, and plain HTTP goes up, both 301", () => {
    expect(redirectFor(new Request("https://www.kigyo-hyakka.com/account/"))).toEqual({ target: "https://kigyo-hyakka.com/account/", status: 301 });
    expect(redirectFor(new Request("https://nihonkigyohyakka.yugenqjp.workers.dev/companies/toyota/"))).toEqual({
      target: "https://kigyo-hyakka.com/companies/toyota/",
      status: 301,
    });
    expect(redirectFor(new Request("http://kigyo-hyakka.com/companies/toyota/"))).toEqual({ target: "https://kigyo-hyakka.com/companies/toyota/", status: 301 });
  });

  it("serves API calls on the old hosts over HTTPS instead of redirecting them", () => {
    expect(redirectFor(new Request("https://www.kigyo-hyakka.com/api/account/login", { method: "POST" }))).toBeNull();
    expect(redirectFor(new Request("https://nihonkigyohyakka.yugenqjp.workers.dev/api/plan", { method: "POST" }))).toBeNull();
    expect(redirectFor(new Request("https://www.kigyo-hyakka.com/api/account"))).toBeNull();
  });

  it("upgrades a plain-HTTP API call with a 308, so its method and body survive the hop", () => {
    expect(redirectFor(new Request("http://kigyo-hyakka.com/api/account/login", { method: "POST" }))).toEqual({
      target: "https://kigyo-hyakka.com/api/account/login",
      status: 308,
    });
    expect(redirectFor(new Request("http://www.kigyo-hyakka.com/api/account/login", { method: "POST" }))).toEqual({
      target: "https://www.kigyo-hyakka.com/api/account/login",
      status: 308,
    });
  });

  it("serves the canonical host and local previews as they are", () => {
    expect(redirectFor(new Request("https://kigyo-hyakka.com/api/account/login", { method: "POST" }))).toBeNull();
    expect(redirectFor(new Request("https://kigyo-hyakka.com/"))).toBeNull();
    expect(redirectFor(new Request("http://localhost:8787/api/account/login", { method: "POST" }))).toBeNull();
  });
});

describe("apiRequest (JCE-176)", () => {
  it("rewrites an Origin that names this same host over plain HTTP — what a browser keeps across the 308 upgrade", () => {
    const request = new Request("https://kigyo-hyakka.com/api/account/login", { method: "POST", headers: { origin: "http://kigyo-hyakka.com" } });
    const out = apiRequest(request);
    expect(out.headers.get("origin")).toBe("https://kigyo-hyakka.com");
    expect(out.method).toBe("POST");
    expect(out.url).toBe(request.url);
  });

  it("leaves a matching Origin, a foreign Origin and a missing one exactly as they were", () => {
    const same = new Request("https://kigyo-hyakka.com/api/account/login", { method: "POST", headers: { origin: "https://kigyo-hyakka.com" } });
    expect(apiRequest(same)).toBe(same);
    const foreign = new Request("https://kigyo-hyakka.com/api/account/login", { method: "POST", headers: { origin: "https://example.com" } });
    expect(apiRequest(foreign)).toBe(foreign);
    const foreignHttp = new Request("https://kigyo-hyakka.com/api/account/login", { method: "POST", headers: { origin: "http://example.com" } });
    expect(apiRequest(foreignHttp)).toBe(foreignHttp);
    const none = new Request("https://kigyo-hyakka.com/api/account/login", { method: "POST" });
    expect(apiRequest(none)).toBe(none);
  });
});

describe("assetRequest", () => {
  it("asks for a prefetch file of a dynamic route by its encoded name", () => {
    const request = new Request("https://kigyo-hyakka.com/companies/toyota/__next.companies.$d$company-id.__PAGE__.txt?_rsc=abc", { headers: { rsc: "1" } });
    const out = assetRequest(request);
    expect(out.url).toBe("https://kigyo-hyakka.com/companies/toyota/__next.companies.%24d%24company-id.__PAGE__.txt?_rsc=abc");
    expect(out.headers.get("rsc")).toBe("1");
  });
  it("leaves every other request as it is", () => {
    const request = new Request("https://kigyo-hyakka.com/companies/toyota/__next.companies.%24d%24company-id.__PAGE__.txt");
    expect(assetRequest(request)).toBe(request);
    const page = new Request("https://kigyo-hyakka.com/discover/");
    expect(assetRequest(page)).toBe(page);
  });
});

describe("httpsUpgradeTarget (audit 2026-11-18)", () => {
  it("upgrades plain HTTP to HTTPS, keeping path and query", () => {
    expect(httpsUpgradeTarget("http://kigyo-hyakka.com/companies/toyota/?q=1")).toBe("https://kigyo-hyakka.com/companies/toyota/?q=1");
    expect(httpsUpgradeTarget("http://www.kigyo-hyakka.com/")).toBe("https://www.kigyo-hyakka.com/");
  });
  it("leaves HTTPS and local previews alone", () => {
    expect(httpsUpgradeTarget("https://kigyo-hyakka.com/")).toBeNull();
    expect(httpsUpgradeTarget("http://localhost:8787/")).toBeNull();
    expect(httpsUpgradeTarget("http://127.0.0.1:3000/")).toBeNull();
  });
});

describe("withSecurityHeaders (audit 2026-11-18)", () => {
  it("adds the full header set to a page response", () => {
    const out = withSecurityHeaders("/companies/toyota/", new Response("ok"));
    expect(out.headers.get("strict-transport-security")).toContain("includeSubDomains");
    expect(out.headers.get("x-content-type-options")).toBe("nosniff");
    expect(out.headers.get("x-frame-options")).toBe("DENY");
    expect(out.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(out.headers.get("content-security-policy-report-only")).toContain("script-src");
  });
  it("gives /sw.js its own no-store rules instead of the generic policy", () => {
    const out = withSecurityHeaders("/sw.js", new Response("js", { headers: { "cache-control": "public, max-age=0" } }));
    expect(out.headers.get("cache-control")).toBe("no-cache, no-store, must-revalidate");
    expect(out.headers.get("content-security-policy")).toBe("default-src 'self'; script-src 'self'");
    expect(out.headers.get("content-type")).toContain("application/javascript");
  });
  it("covers API JSON answers too, without touching their cache rule", () => {
    const out = withSecurityHeaders("/api/push/key", new Response("{}", { headers: { "content-type": "application/json", "cache-control": "no-store" } }));
    expect(out.headers.get("x-content-type-options")).toBe("nosniff");
    expect(out.headers.get("cache-control")).toBe("no-store");
  });
});

describe("withShareImageType", () => {
  it("labels a ranking's share image as PNG, and nothing else", () => {
    const asset = () => new Response("png", { headers: { "content-type": "application/octet-stream", "cache-control": "x" } });
    const image = withShareImageType("/rankings/net-margin/opengraph-image", asset());
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(image.headers.get("cache-control")).toBe("x");
    expect(withShareImageType("/rankings/net-margin/", asset()).headers.get("content-type")).toBe("application/octet-stream");
    expect(withShareImageType("/x/opengraph-image", new Response("no", { status: 404 })).status).toBe(404);
  });
});
