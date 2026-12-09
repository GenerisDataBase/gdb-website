import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { privacyTranslations } from "../public/assets/js/privacy-translations.mjs";

const browserStorageTerms = {
  en: ["colour theme", "language", "badge checklist", "request ID", "expiry time", "session storage"],
  de: ["Farbschema", "Sprache", "Abzeichen-Checkliste", "Anfrage-ID", "Ablaufzeit", "Sitzungsspeicher"],
  es: ["tema de color", "idioma", "insignias", "identificador de la solicitud", "hora de caducidad", "almacenamiento de sesión"],
  it: ["tema cromatico", "lingua", "badge", "identificativo della richiesta", "ora di scadenza", "memoria di sessione"],
};

const source = readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8");
const sourceStorageNotice = source.match(/<h3>Storage in your browser<\/h3>\s*<p>([\s\S]*?)<\/p>/)?.[1];
assert.ok(sourceStorageNotice, "en: missing website browser storage section");
assert.ok(browserStorageTerms.en.every(term => sourceStorageNotice.includes(term)), "en: incomplete website browser storage notice");

assert.deepEqual(Object.keys(privacyTranslations).sort(), ["de", "es", "it"]);
for (const [language, translation] of Object.entries(privacyTranslations)) {
  assert.ok(translation.site.title && translation.site.intro && translation.site.note, `${language}: incomplete website privacy header`);
  assert.equal(translation.site.sections.length, 11, `${language}: incomplete website privacy sections`);
  assert.ok(
    translation.site.sections.some(([, body]) => browserStorageTerms[language].every(term => body.includes(term))),
    `${language}: incomplete website browser storage notice`,
  );
  assert.ok(translation.qwizzy.title && translation.qwizzy.intro && translation.qwizzy.note, `${language}: incomplete Qwizzy privacy header`);
  assert.equal(translation.qwizzy.items.length, 11, `${language}: incomplete Qwizzy privacy sections`);
  assert.ok(translation.qwizzy.updated.includes("2026"), `${language}: missing Qwizzy update date`);
  assert.equal(JSON.stringify(translation).includes("undefined"), false, `${language}: undefined translation value`);
}

console.log("Privacy translations verified: complete German, Spanish and Italian versions.");
