import assert from "node:assert/strict";
import test from "node:test";

const { default: worker } = await import("../src/index.js");

test("tourism resources page stays on this domain and uses the shared list", async () => {
  const home = await worker.fetch(new Request("https://waltontourism.org/"), { EMAIL: { async send() {} } });
  const homeHtml = await home.text();
  assert.match(homeHtml, /href="\/resources">Resources<\/a>/);
  assert.match(homeHtml, /href="#issues">Issues<\/a>/);
  assert.match(homeHtml, /href="\/our-why">Our Why<\/a>/);

  const page = await worker.fetch(new Request("https://waltontourism.org/resources"), { EMAIL: { async send() {} } });
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<title>Resources · Walton County Tourism Network<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/waltontourism\.org\/resources">/);
  assert.match(html, /id="resources"/);
  assert.match(html, /Dan Curry/);
  assert.match(html, /Meetings and agendas/);
  assert.match(html, /County budget/);
  assert.match(html, /Boards and committees/);
  assert.equal(html.includes("Coming later"), false);
  assert.equal(html.includes('id="coming-later"'), false);
  assert.equal(html.includes("HOA documents"), false);
  assert.equal(html.includes("County staff contacts"), false);
  assert.match(html, /Zoning Board of Adjustments/);
  assert.equal(/[\u2013\u2014]/.test(html), false);
  assert.equal(html.includes("https://waltonleaders.org/resources"), false);

  const sitemap = await worker.fetch(new Request("https://waltontourism.org/sitemap.xml"), { EMAIL: { async send() {} } });
  assert.match(await sitemap.text(), /<loc>https:\/\/waltontourism\.org\/resources<\/loc>/);
});
