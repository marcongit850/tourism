import assert from "node:assert/strict";
import test from "node:test";
import { HELP_WAYS, sampleJoinFormFields } from "../src/join-questions.js";

const { default: worker } = await import("../src/index.js");
const APEX = "https://waltontourism.org";
const DASH = /[\u2013\u2014]/;

function mailbox() {
  const sent = [];
  return {
    sent,
    EMAIL: {
      async send(message) {
        sent.push(message);
      },
    },
    HUB_URL: "https://waltonleaders.org/api/hub/applications",
    HUB_INGEST_KEY: "test-hub-key",
  };
}

function get(path, env = mailbox()) {
  return worker.fetch(new Request(APEX + path), env);
}

function post(fields, env = mailbox(), ctx) {
  return worker.fetch(new Request(APEX + "/join", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  }), env, ctx);
}

function applyForm(html) {
  const start = html.indexOf('<form class="apply-form"');
  const end = html.indexOf("</form>", start);
  return html.slice(start, end + "</form>".length);
}

function navOf(html) {
  const start = html.indexOf("<nav");
  return html.slice(start, html.indexOf("</nav>", start) + "</nav>".length);
}

test("the join form adds the shared questions before submit and links the guidelines", async () => {
  const response = await get("/join");
  assert.equal(response.status, 200);
  const html = await response.text();
  const form = applyForm(html);
  assert.ok(form.indexOf('name="about"') < form.indexOf('name="involvement_why"'));
  assert.ok(form.indexOf('name="involvement_why"') < form.indexOf("Submit application"));
  assert.match(form, /<textarea name="involvement_why" rows="4" required>/);
  assert.match(form, /<textarea name="group_focus" rows="4" required>/);
  assert.match(form, /<input type="text" name="hear_about" required>/);
  assert.match(form, /name="holds_office" value="Yes"/);
  assert.match(form, /name="office_details"/);
  for (const option of HELP_WAYS) {
    assert.match(form, new RegExp(`name="help_ways" value="${option}"`));
  }
  assert.match(form, /<a href="\/member-guidelines" target="_blank" rel="noopener noreferrer">Member Guidelines<\/a>/);
  assert.equal(/Bed tax|Short-term rental|Destination marketing/.test(form), false);
  assert.equal(navOf(html).includes("/member-guidelines"), false);
});

test("member guidelines is a short public page, linked from the footer and sitemap", async () => {
  const response = await get("/member-guidelines");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Member Guidelines · Walton County Tourism Network<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/waltontourism\.org\/member-guidelines">/);
  assert.match(html, /free independent professional coalition/);
  assert.match(html, /support tourism businesses and the community/);
  assert.match(html, /we speak with one voice and only through agreed channels/);
  assert.equal(/\bnon-?profit\b/i.test(html), false);
  assert.equal(DASH.test(html), false);
  assert.match(html, /<a class="footer-guidelines" href="\/member-guidelines">Member Guidelines<\/a>/);
  assert.equal(navOf(html).includes("/member-guidelines"), false);
  const home = await (await get("/")).text();
  assert.match(home, /<a class="footer-guidelines" href="\/member-guidelines">Member Guidelines<\/a>/);
  const sitemap = await get("/sitemap.xml");
  assert.match(await sitemap.text(), /<loc>https:\/\/waltontourism\.org\/member-guidelines<\/loc>/);
});

test("join validation requires the new answers and forwards them to the hub", async () => {
  const incomplete = mailbox();
  const bad = await post({
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "850-555-0100",
    company: "Gulf Cafe",
    role: "Owner",
    industry: "Restaurant",
    years_in_walton: "12 years",
  }, incomplete);
  assert.equal(bad.status, 400);
  assert.equal(incomplete.sent.length, 0);

  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    calls.push({ input, init });
    return Promise.resolve(new Response(null, { status: 204 }));
  };
  try {
    const env = mailbox();
    const jobs = [];
    const fields = {
      name: "Ada Lovelace",
      email: "ada@example.com",
      phone: "850-555-0100",
      company: "Gulf Cafe",
      role: "Owner",
      industry: "Restaurant",
      years_in_walton: "12 years",
      about: "I want a group that will push back.",
      ...sampleJoinFormFields({
        involvement_why: "  Tourism businesses need a voice.\nStill true.  ",
      }),
    };
    const sent = await post(fields, env, { waitUntil(promise) { jobs.push(promise); } });
    assert.equal(sent.status, 303);
    assert.equal(env.sent.length, 1);
    assert.match(env.sent[0].raw, /Tourism businesses need a voice/);
    await Promise.all(jobs);
    const body = JSON.parse(calls[0].init.body);
    assert.equal(body.fields.involvement_why, "Tourism businesses need a voice.\nStill true.");
    assert.equal(body.fields.guidelines_agreed, "Yes");
    assert.match(body.fields.guidelines_agreed_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  } finally {
    globalThis.fetch = original;
  }
});

const PRIVATE_TEXT = "I understand this is a private, independent group and is not affiliated with Walton County government or any county agency.";

test("the private group checkbox is on the join form and required", async () => {
  const form = applyForm(await (await get("/join")).text());
  assert.ok(form.includes(PRIVATE_TEXT));
  assert.match(form, /<input type="checkbox" name="private_group_understood" value="Yes" required>/);
  assert.ok(form.indexOf('name="private_group_understood"') < form.indexOf("Submit application"));
  assert.equal(DASH.test(PRIVATE_TEXT), false);
});

test("a join without the private group checkbox is rejected and not forwarded", async () => {
  const env = mailbox();
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    calls.push({ input, init });
    return Promise.resolve(new Response(null, { status: 204 }));
  };
  const base = {
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "850-555-0100",
    company: "Gulf Cafe",
    role: "Owner",
    industry: "Restaurant",
    years_in_walton: "12 years",
    ...sampleJoinFormFields(),
  };
  try {
    const fields = { ...base };
    delete fields.private_group_understood;
    const rejected = await post(fields, env);
    assert.equal(rejected.status, 400);
    assert.match(await rejected.text(), /private, independent group and is not affiliated with Walton County government/);
    assert.equal(env.sent.length, 0);
    assert.equal(calls.length, 0);
    const jobs = [];
    const ok = await post(base, env, { waitUntil(promise) { jobs.push(promise); } });
    assert.equal(ok.status, 303);
    await Promise.all(jobs);
    assert.equal(JSON.parse(calls[0].init.body).fields.private_group_understood, "Yes");
    assert.match(env.sent[0].raw, /Private group acknowledgment: Yes/);
  } finally {
    globalThis.fetch = original;
  }
});
