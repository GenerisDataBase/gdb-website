import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../public/qwizzy/download/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const apple = "https://apps.apple.com/de/app/qwizzy-play-with-friends/id6798674761";
const google = "https://play.google.com/store/apps/details?id=de.gianluca.qwizzy";
const links = Object.fromEntries(
  Array.from(html.matchAll(/<a id="(ios|android)" href="([^"]+)">/g),
    ([, id, href]) => [id, { href }]),
);

function runRedirect(navigator, replace) {
  runInNewContext(script, {
    navigator,
    document: { getElementById: (id) => links[id] },
    location: { replace },
  });
}

const desktopSafari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const android = {
  userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
  platform: "Linux armv8l",
  maxTouchPoints: 5,
};

for (const [name, navigator, expected] of [
  ["Android", android, google],
  ["iPhone", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }, apple],
  ["iPad", { userAgent: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)" }, apple],
  ["iPad Safari in desktop mode", { userAgent: desktopSafari, platform: "MacIntel", maxTouchPoints: 5 }, apple],
  ["Mac Safari", { userAgent: desktopSafari, platform: "MacIntel", maxTouchPoints: 0 }, null],
  ["Windows with a touchscreen", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", platform: "Win32", maxTouchPoints: 10 }, null],
  ["unknown device", { userAgent: "Unknown", maxTouchPoints: 0 }, null],
]) {
  test(`${name} ${expected ? "opens its store" : "sees the store selection"}`, () => {
    const redirects = [];
    runRedirect(navigator, (url) => redirects.push(url));
    assert.deepEqual(redirects, expected ? [expected] : []);
  });
}

test("both stores have direct links in HTML without JavaScript", () => {
  assert.deepEqual(links, { ios: { href: apple }, android: { href: google } });
});

test("both links are still available when a redirect is blocked", () => {
  const redirects = [];
  runRedirect(android, (url) => {
    redirects.push(url);
    throw new DOMException("Redirect blocked", "SecurityError");
  });
  assert.deepEqual(redirects, [google]);
  assert.deepEqual(links, { ios: { href: apple }, android: { href: google } });
});
