import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { renderMarkdown, renderWhyArticleBody } from "../src/index.js";

const { default: worker } = await import("../src/index.js");

const src = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const APEX = "https://waltontourism.org";
const DASH = /[\u2012\u2013\u2014\u2015]|&mdash;|&ndash;/;
const TITLE = "Millions come to experience Walton County. Thousands of local businesses and workers help make that experience possible. Who's looking out for them?";
const DOCUMENT_TITLE = "Our Why · Walton County Tourism Network";

const HOME_PARAGRAPHS = [
  "OUR WHY",
  "When people think about Walton County tourism, they picture beautiful beaches, Scenic 30A, restaurants, vacation homes, outdoor activities, and the unique communities that make our area special.",
  "But behind every memorable vacation are local people working hard to make it happen.",
  "And for many of them, their livelihoods depend directly on decisions made by local government.",
];

function get(path) {
  return worker.fetch(new Request(APEX + path), { EMAIL: { async send() {} } });
}

function sliceBetween(html, startMark, endMark) {
  const start = html.indexOf(startMark);
  assert.notEqual(start, -1, startMark);
  const end = html.indexOf(endMark, start);
  assert.notEqual(end, -1, endMark);
  return html.slice(start, end);
}

function paragraphs(html) {
  return [...html.matchAll(/<p(?: class="[^"]*")?>([\s\S]*?)<\/p>/g)].map((match) =>
    match[1]
      .replace(/<[^>]+>/g, "")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
  );
}

test("homepage places Our Why after the hero and before the about section", async () => {
  const html = await (await get("/")).text();
  const hero = html.indexOf('class="container hero"');
  const section = html.indexOf('<section class="why-exist" id="our-why" aria-labelledby="why-exist-heading">');
  const purpose = html.indexOf('<section class="purpose" id="about">');
  assert.ok(hero < section && section < purpose);
  assert.equal(html.indexOf('class="why-exist"'), html.lastIndexOf('class="why-exist"'));
  const block = sliceBetween(html, '<section class="why-exist"', '<section class="purpose"');
  assert.equal(block.includes('class="eyebrow">OUR WHY</p>'), true);
  assert.match(block, /<h2 id="why-exist-heading">Millions come to experience Walton County\. Thousands of local businesses and workers help make that experience possible\. Who's looking out for them\?<\/h2>/);
  assert.deepEqual(paragraphs(block), HOME_PARAGRAPHS);
  assert.match(block, /<a class="button" href="\/our-why">Read Our Why <span aria-hidden="true">→<\/span><\/a>/);
  assert.equal(DASH.test(block), false);
});

test("our why is a public article with the site chrome, meta tags, and exact copy", async () => {
  const page = await (await get("/our-why")).text();
  const join = await (await get("/join")).text();
  assert.equal(sliceBetween(page, "<header", "</header>"), sliceBetween(join, "<header", "</header>"));
  assert.equal(
    page.slice(page.lastIndexOf("<footer"), page.indexOf("</footer>", page.lastIndexOf("<footer")) + "</footer>".length),
    join.slice(join.lastIndexOf("<footer"), join.indexOf("</footer>", join.lastIndexOf("<footer")) + "</footer>".length)
  );
  assert.match(page, /<a class="skip-link" href="#our-why">/);
  assert.match(page, /<title>Our Why · Walton County Tourism Network<\/title>/);
  assert.match(page, /<meta name="description" content="Millions come to experience Walton County\. Thousands of local businesses and workers help make that experience possible\. Who's looking out for them\?">/);
  assert.match(page, /<meta name="robots" content="index, follow">/);
  assert.match(page, /<link rel="canonical" href="https:\/\/waltontourism\.org\/our-why">/);
  assert.match(page, /<meta property="og:site_name" content="Walton County Tourism Network">/);
  assert.match(page, /<meta property="og:title" content="Our Why · Walton County Tourism Network">/);
  assert.match(page, /<meta property="og:url" content="https:\/\/waltontourism\.org\/our-why">/);
  assert.match(page, /<meta property="og:image" content="https:\/\/waltontourism\.org\/assets\/walton-county-tourism-network-og\.jpg">/);
  assert.match(page, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(page, /<meta name="twitter:title" content="Our Why · Walton County Tourism Network">/);
  assert.equal(page.split("<h1>").length - 1, 1);
  assert.match(page, /<h1>Millions come to experience Walton County\. Thousands of local businesses and workers help make that experience possible\. Who's looking out for them\?<\/h1>/);
  const article = renderWhyArticleBody();
  assert.match(article, /<h2>Tourism Is More Than Visitors\. It's People's Livelihoods\.<\/h2>/);
  assert.match(article, /<p class="pull-quote"><strong>And for many of them, their livelihoods depend directly on decisions made by local government\.<\/strong><\/p>/);
  assert.match(article, /<h2>What We're Working Toward<\/h2>/);
  assert.match(article, /<ul>/);
  assert.match(article, /<li>Early communication about policies affecting tourism businesses\.<\/li>/);
  assert.match(article, /<li>Collaboration between businesses, residents, and local government\.<\/li>/);
  assert.match(page, /<h2>GET INVOLVED<\/h2>/);
  assert.match(page, /<p class="cta-tagline"><strong>A Stronger Voice for the People Behind Walton County Tourism\.<\/strong><\/p>/);
  assert.match(page, /<a class="button" href="\/join">Join the Network<\/a>/);
  assert.equal(page.includes("www.waltontourism.org"), false);
  assert.equal(page.includes("fbevents"), false);
  assert.equal(page.includes("googletagmanager"), true);
  assert.equal(DASH.test(page), false);
  assert.equal(DASH.test(article), false);
  assert.equal(DOCUMENT_TITLE, "Our Why · Walton County Tourism Network");
  assert.ok(page.includes(TITLE) || page.includes("Who's looking out for them?"));
});

test("article rendering escapes html and supports lists", () => {
  const html = renderMarkdown('See <script>alert(1)</script> & "quotes"\n\n- One\n- Two\n');
  assert.equal(html.includes("<script>"), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&amp;/);
  assert.match(html, /&quot;quotes&quot;/);
  assert.match(html, /<ul><li>One<\/li><li>Two<\/li><\/ul>/);
  const unsafe = renderWhyArticleBody("**Walton County Tourism Network**\n\n<script>alert(1)</script>");
  assert.equal(unsafe.includes("<script>"), false);
  assert.match(unsafe, /<p class="pull-quote"><strong>Walton County Tourism Network<\/strong><\/p>/);
});

test("the public route, sitemap, and content security policy include the article", async () => {
  assert.match(src, /if \(path === "\/our-why" \|\| path === "\/our-why\.html"\) return html\(head \? null : whyWeExistPage\(\)\);/);
  assert.match(src, /if \(path === "\/why-we-exist" \|\| path === "\/why-we-exist\.html"\) \{/);
  assert.equal(src.split("Content-Security-Policy").length - 1, 1);

  const join = await get("/join");
  const response = await get("/our-why");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  assert.equal(response.headers.get("content-security-policy"), join.headers.get("content-security-policy"));
  const html = await response.text();
  assert.match(html, /<h1>Millions come to experience Walton County\. Thousands of local businesses and workers help make that experience possible\. Who's looking out for them\?<\/h1>/);
  assert.match(html, /href="\/"/);
  assert.match(html, /waltontourism\.org/);
  assert.match(html, /<a class="button" href="\/join">Join the Network<\/a>/);

  const alias = await get("/our-why.html");
  assert.equal(alias.status, 200);
  assert.match(await alias.text(), /<h1>Millions come to experience Walton County/);

  const head = await worker.fetch(new Request(APEX + "/our-why", { method: "HEAD" }), { EMAIL: { async send() {} } });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");

  const slash = await get("/our-why/");
  assert.equal(slash.status, 301);
  assert.equal(slash.headers.get("location"), APEX + "/our-why");

  const legacy = await get("/why-we-exist");
  assert.equal(legacy.status, 301);
  assert.equal(legacy.headers.get("location"), APEX + "/our-why");

  const sitemap = await get("/sitemap.xml");
  const xml = await sitemap.text();
  assert.match(xml, /<loc>https:\/\/waltontourism\.org\/our-why<\/loc>/);
  assert.equal(xml.includes("/why-we-exist"), false);
  assert.match(xml, /<loc>https:\/\/waltontourism\.org\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/waltontourism\.org\/join<\/loc>/);
});
