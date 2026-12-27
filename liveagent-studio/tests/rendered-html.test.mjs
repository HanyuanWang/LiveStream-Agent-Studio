import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders LiveAgent Studio and all four agents", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>LiveAgent Studio · 直播智能工作台<\/title>/i);
  for (const label of ["主播发现", "直播拆解", "经营复盘", "短视频编导"]) {
    assert.match(html, new RegExp(label));
  }
  assert.ok(html.indexOf("经营复盘") < html.indexOf("短视频编导"));
  assert.doesNotMatch(html, /智能剪辑|ChatCut|Video Editor/);
});

test("homepage exposes each assistant and preserves the local scout entry", async () => {
  const html = await (await render()).text();
  for (const label of ["主播发现", "直播拆解", "经营复盘", "短视频编导"]) {
    assert.ok(html.includes('aria-label="打开' + label + '"'));
  }
  assert.match(html, /href="http:\/\/127\.0\.0\.1:8765\/"/);
  assert.match(html, /上传直播录屏/);
  assert.match(html, /查看历史任务/);
  const cards = html.match(/<button\b[^>]*class="launch-card"[^>]*>[\s\S]*?<\/button>/g) ?? [];
  assert.equal(cards.length, 4);
  for (const card of cards) {
    assert.doesNotMatch(card, /<img\b|<picture\b/);
    assert.match(card, /class="agent-state"/);
  }
  assert.equal(html.match(/进入工作台/g)?.length, 4);
  assert.doesNotMatch(html, /本周洞察|个高转化话术片段/);
});

test("hero includes four local assistant illustrations and carousel controls", async () => {
  const html = await (await render()).text();
  const currentCards = html.match(/<button\b[^>]*class="launch-card"[^>]*aria-current="true"[^>]*>/g) ?? [];
  assert.equal(currentCards.length, 1);
  assert.match(currentCards[0], /aria-label="打开主播发现"/);
  assert.match(html, /aria-label="展示主播发现助理" aria-pressed="true"/);
  for (const [label, file] of [
    ["主播发现", "assistant-scout.webp"],
    ["直播拆解", "assistant-breakdown.webp"],
    ["经营复盘", "assistant-review.webp"],
    ["短视频编导", "live-assistant.png"],
  ]) {
    assert.ok(html.includes(`aria-label="展示${label}助理"`));
    assert.ok(html.includes(`src="/${file}"`));
    const asset = await readFile(new URL(`../dist/client/${file}`, import.meta.url));
    assert.ok(asset.length > 0);
  }
  assert.ok(html.includes('aria-label="暂停轮播"'));
});

test("keeps the video director workflow wired to real local endpoints", async () => {
  const [page, gateway, layout] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../local_gateway.py", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(page, /type View = .*"director"/);
  assert.match(page, /label="短视频编导"/);
  assert.match(page, /\/api\/director\/sources/);
  assert.match(page, /\/api\/director\/douyin-login/);
  assert.match(page, /\/api\/director\/jobs/);
  assert.match(page, /每行一个链接或一条抖音分享文案/);
  assert.match(page, /登录抖音/);
  assert.match(gateway, /if path == "\/api\/director\/sources"/);
  assert.match(gateway, /if path == "\/api\/director\/douyin-login"/);
  assert.match(gateway, /if path == "\/api\/director\/jobs"/);
  assert.match(gateway, /def extract_source_url/);
  assert.match(gateway, /def write_douyin_cookie_file/);
  assert.match(gateway, /def write_director_outputs/);
  assert.match(layout, /视频编导/);
});
