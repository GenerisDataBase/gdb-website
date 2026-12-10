import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { privacyTranslations } from "../public/assets/js/privacy-translations.mjs";

const browserStorageTerms = {
  en: ["colour theme", "language", "badge checklist", "request ID", "expiry time", "session storage"],
  de: ["Farbschema", "Sprache", "Abzeichen-Checkliste", "Anfrage-ID", "Ablaufzeit", "Sitzungsspeicher"],
  es: ["tema de color", "idioma", "insignias", "identificador de la solicitud", "hora de caducidad", "almacenamiento de sesión"],
  it: ["tema cromatico", "lingua", "badge", "identificativo della richiesta", "ora di scadenza", "memoria di sessione"],
};

const ledDisclosure = {
  en: ["Optional LED flash in Last Man Standing", "off by default", "iPhone and iPad", "camera permission", "On Android", "does not capture or upload", "game remains playable"],
  de: ["Optionaler LED-Blitz in Last Man Standing", "standardmäßig ausgeschaltet", "iPhones und iPads", "Kamerazugriff", "Unter Android", "nimmt keine Fotos oder Videos auf", "Du kannst auch spielen"],
  es: ["Flash LED opcional en Last Man Standing", "desactivada de forma predeterminada", "iPhone y iPad", "acceder a la cámara", "En Android", "no captura ni sube fotos o vídeos", "Puedes seguir jugando"],
  it: ["Flash LED facoltativo in Last Man Standing", "Per impostazione predefinita", "iPhone e iPad", "accesso alla fotocamera", "Su Android", "non acquisisce né carica foto o video", "Puoi continuare a giocare"],
};

const source = readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8");
const sourceStorageNotice = source.match(/<h3>Storage in your browser<\/h3>\s*<p>([\s\S]*?)<\/p>/)?.[1];
assert.ok(sourceStorageNotice, "en: missing website browser storage section");
assert.ok(browserStorageTerms.en.every(term => sourceStorageNotice.includes(term)), "en: incomplete website browser storage notice");

const product = readFileSync(new URL("../public/qwizzy.html", import.meta.url), "utf8");
const englishLed = product.match(/<h3>Optional LED flash in Last Man Standing<\/h3>\s*<p>([\s\S]*?)<\/p>/)?.[1];
assert.ok(englishLed && ledDisclosure.en.slice(1).every(term => englishLed.includes(term)), "en: incomplete optional LED notice");

assert.deepEqual(Object.keys(privacyTranslations).sort(), ["de", "es", "it"]);
for (const [language, translation] of Object.entries(privacyTranslations)) {
  assert.ok(translation.site.title && translation.site.intro && translation.site.note, `${language}: incomplete website privacy header`);
  assert.equal(translation.site.sections.length, 11, `${language}: incomplete website privacy sections`);
  assert.ok(
    translation.site.sections.some(([, body]) => browserStorageTerms[language].every(term => body.includes(term))),
    `${language}: incomplete website browser storage notice`,
  );
  assert.ok(translation.qwizzy.title && translation.qwizzy.intro && translation.qwizzy.note, `${language}: incomplete Qwizzy privacy header`);
  assert.equal(translation.qwizzy.items.length, 12, `${language}: incomplete Qwizzy privacy sections`);
  const [ledTitle, ...ledTerms] = ledDisclosure[language];
  const led = translation.qwizzy.items.find(([title]) => title === ledTitle);
  assert.ok(led && ledTerms.every(term => led[1].includes(term)), `${language}: incomplete optional LED notice`);
  assert.ok(translation.qwizzy.updated.includes("2026"), `${language}: missing Qwizzy update date`);
  assert.equal(JSON.stringify(translation).includes("undefined"), false, `${language}: undefined translation value`);
}

console.log("Privacy translations verified: complete German, Spanish and Italian versions.");
