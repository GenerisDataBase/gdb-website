import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

const download = "https://generisdatabase.com/qwizzy/download/";
const token = "0123456789abcdef0123456789abcdef";
const code = "AB12CD34";
const inviteQuery = `?token=${token}`;
const joinQuery = `?code=${code}`;
const fallbackDelay = 2500;
const android = { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9)", platform: "Linux armv8l", maxTouchPoints: 5 };
const iphone = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", platform: "iPhone", maxTouchPoints: 5 };
const mac = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 0 };
const ipadDesktop = { ...mac, maxTouchPoints: 5 };
const unknown = { userAgent: "Unknown", platform: "Unknown", maxTouchPoints: 0 };

function readPublic(path) {
  return readFileSync(new URL(`../public/${path}`, import.meta.url), "utf8");
}

const helperPath = "assets/js/qwizzy-invitation-handoff.js";
const helper = readPublic(helperPath);
const pages = {
  invite: readPublic("qwizzy-invite.html"),
  join: readPublic("qwizzy-join.html"),
};

function eventTarget(properties = {}) {
  const listeners = new Map();
  return {
    ...properties,
    addEventListener(name, callback) {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(callback);
    },
    async emit(name) {
      for (const callback of listeners.get(name) || []) {
        await callback({ preventDefault() {} });
      }
    },
  };
}

function openPage(kind, { navigator = android, query, state = "pending", visibility = "visible" } = {}) {
  const html = pages[kind];
  const links = [...html.matchAll(/<a\b[^>]*\bid="([^"]+)"[^>]*\bhref="([^"]+)"/g)];
  const elements = new Map(links.map(([, id, href]) => [id, eventTarget({ href })]));
  const getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, eventTarget());
    return elements.get(id);
  };
  const document = eventTarget({ visibilityState: visibility, getElementById });
  const redirects = [];
  const deepLinks = [];
  const requests = [];
  const location = {
    search: query ?? (kind === "invite" ? inviteQuery : joinQuery),
    replace: (target) => redirects.push(target),
    get href() { return `https://invite-qwizzy.app/qwizzy-${kind}${this.search}`; },
    set href(target) { deepLinks.push(target); },
  };
  let now = 0;
  let nextTimer = 1;
  const timers = new Map();
  const context = createContext(eventTarget({
    document,
    navigator,
    location,
    URLSearchParams,
    setTimeout(callback, delay) {
      const id = nextTimer++;
      timers.set(id, { callback, at: now + delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    fetch: async (target, options) => {
      const name = target.split("/").at(-1);
      requests.push(name);
      assert.deepEqual(JSON.parse(options.body), { invite_token: token });
      if (name === "preview_qwizzy_share_invitation") {
        return { ok: true, json: async () => [{ status: state, inviter_name: "Tester", target_score: 3 }] };
      }
      assert.equal(name, "decline_qwizzy_share_invitation");
      return { ok: true, json: async () => [{ status: "declined" }] };
    },
    close() {},
  }));
  context.window = context;
  const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  runInContext(helper, context);
  runInContext(inlineScript, context);
  return {
    document, redirects, deepLinks, requests,
    event: (name) => context.emit(name),
    click: (id) => getElementById(id).emit("click"),
    async elapse(duration = fallbackDelay * 2) {
      // Let the invitation preview promise settle before advancing the browser clock.
      await new Promise(setImmediate);
      const end = now + duration;
      while (true) {
        const next = [...timers.entries()].sort(([, a], [, b]) => a.at - b.at)[0];
        if (!next || next[1].at > end) break;
        const [id, { at, callback }] = next;
        timers.delete(id);
        now = at;
        await callback();
      }
      now = end;
    },
  };
}

for (const [name, navigator, mobile] of [
  ["Android", android, true],
  ["iPhone", iphone, true],
  ["iPad in desktop mode", ipadDesktop, true],
  ["Mac", mac, false],
  ["unknown device", unknown, false],
]) {
  test(`${name}: valid invitations and QR links use the expected browser fallback`, async () => {
    for (const kind of ["invite", "join"]) {
      const page = openPage(kind, { navigator });
      await page.elapse(fallbackDelay - 1);
      assert.deepEqual(page.redirects, []);
      await page.elapse();
      assert.deepEqual(page.redirects, mobile ? [download] : []);
      assert.deepEqual(page.deepLinks, []);
    }
  });
}

test("claimed invites can open the download fallback; invalid and closed links do not", async () => {
  const claimed = openPage("invite", { state: "claimed" });
  await claimed.elapse();
  assert.deepEqual(claimed.redirects, [download]);

  for (const page of [
    openPage("invite", { query: "?token=invalid" }),
    openPage("invite", { state: "expired" }),
    openPage("invite", { state: "declined" }),
    openPage("invite", { state: "revoked" }),
    openPage("join", { query: "?code=invalid" }),
  ]) {
    await page.elapse();
    assert.deepEqual(page.redirects, []);
    assert.deepEqual(page.deepLinks, []);
  }
});

test("a hidden or interrupted handoff never redirects after returning", async () => {
  for (const kind of ["invite", "join"]) {
    const hidden = openPage(kind, { visibility: "hidden" });
    await hidden.elapse();
    assert.deepEqual(hidden.redirects, []);

    for (const event of ["visibilitychange", "blur", "pagehide"]) {
      const page = openPage(kind);
      await page.elapse(500);
      if (event === "visibilitychange") {
        page.document.visibilityState = "hidden";
        await page.document.emit(event);
        page.document.visibilityState = "visible";
        await page.document.emit(event);
      } else {
        await page.event(event);
      }
      await page.elapse();
      assert.deepEqual(page.redirects, []);
    }
  }
});

test("manual app open, browser stay and decline cancel the automatic download", async () => {
  for (const [kind, button, link] of [
    ["invite", "accept", `qwizzy://qwizzy-invite${inviteQuery}`],
    ["join", "open", `qwizzy://qwizzy-join${joinQuery}`],
    ["invite", "stay-browser", null],
    ["invite", "decline", null],
  ]) {
    const page = openPage(kind);
    await page.elapse(500);
    await page.click(button);
    await page.elapse();
    assert.deepEqual(page.deepLinks, link ? [link] : []);
    assert.deepEqual(page.redirects, []);
    if (button === "decline") {
      assert.deepEqual(page.requests, ["preview_qwizzy_share_invitation", "decline_qwizzy_share_invitation"]);
    }
  }
});

test("download anchors are literal, token-free and suppress the invitation referrer", () => {
  for (const html of Object.values(pages)) {
    assert.match(html, /<meta\b[^>]*\bname="referrer"[^>]*\bcontent="no-referrer"/i);
    assert.match(html, /<a\b[^>]*\bid="download"[^>]*\bhref="https:\/\/generisdatabase\.com\/qwizzy\/download\/"/i);
    assert.ok(html.indexOf(`src="/${helperPath}`) < html.indexOf("<script>"));
    assert.ok(html.includes(`src="/${helperPath}`));
  }
});
