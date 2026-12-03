// Repaso visual de producción: entra como máster, TV y un jugador, recorre todas las pestañas y hace capturas.
// No manda mensajes ni cambia contenido; solo pone el criosueño en la TV.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const WEB = "https://nexus-7-terminal.netlify.app";
const API = "https://protocolo-eclipse-api.onrender.com";
const OUT = new URL("./out/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const errors = [];
let n = 0;
const snap = async (page, name, full = true) => {
  n += 1;
  await page.screenshot({ path: `${OUT}${String(n).padStart(2, "0")}-${name}.png`, fullPage: full });
  console.log(`captura ${n} ${name}`);
};

async function login(browser, code, viewport, label) {
  const ctx = await browser.newContext({ viewport, locale: "es-ES" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${label}] ${e.message}`));
  page.on("console", (m) => m.type() === "error" && console.log(`consola ${label}: ${m.text().slice(0, 200)}`));
  await page.goto(WEB + "/");
  await page.getByPlaceholder("XXX-0000").fill(code);
  await page.getByRole("button", { name: "CONECTAR" }).click();
  try {
    await page.waitForURL((u) => u.pathname !== "/", { timeout: 90000 });
  } catch {
    await snap(page, `entrada-fallida-${label}`, false);
    console.log(`NO ENTRA ${label} con ${code}`);
    return null;
  }
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem("eclipse.session") ?? "{}").token);
  return { page, token };
}

const browser = await chromium.launch();
const master = await login(browser, "ECLIPSE-MASTER", { width: 412, height: 1900 }, "master");
const tv = await login(browser, "PANTALLA-MESA", { width: 1280, height: 720 }, "tv");
const player = await login(browser, "ING-7731", { width: 412, height: 1900 }, "jugador");

if (master) {
  const m = master.page;
  const res = await fetch(API + "/api/master/overview", { headers: { Authorization: `Bearer ${master.token}` } });
  const o = await res.json();
  console.log("==== CONTENIDO EN PRODUCCIÓN");
  for (const p of o.players ?? []) console.log(`jugador ${p.player.name} · ${p.player.characterName} · ${p.player.characterCode} · gestación ${p.state.infection} · falsa ${p.state.fakeBiometrics}`);
  console.log("misiones: " + (o.missions ?? []).map((x) => `${x.code}:${x.status}`).join(" "));
  console.log("archivos: " + (o.files ?? []).map((x) => `${x.code}:${x.status}`).join(" "));
  console.log("objetos: " + (o.items ?? []).length + " · " + (o.items ?? []).slice(0, 12).map((x) => x.name).join(", "));
  console.log("sectores: " + (o.map ?? o.sectors ?? []).map?.((x) => `${x.code}:${x.status}`).join(" "));
  const msgs = await fetch(API + "/api/master/messages", { headers: { Authorization: `Bearer ${master.token}` } }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  console.log("mensajes guardados: " + (Array.isArray(msgs) ? msgs.length : "?"));
  for (const label of ["TRIPULACIÓN", "GUÍA", "TRANSMITIR", "ESTACIÓN", "REGISTRO"]) {
    await m.locator("button:visible", { hasText: label }).first().click();
    await m.waitForTimeout(1800);
    await snap(m, `master-${label.toLowerCase()}`);
  }
  await m.locator("button:visible", { hasText: "MESA" }).first().click();
  await m.waitForTimeout(2000);
  await snap(m, "master-mesa");
  const crio = m.locator("button", { hasText: /^CRIOSUEÑO$/ }).first();
  if (await crio.count()) {
    await crio.click();
    await m.waitForTimeout(2500);
    await snap(m, "master-mesa-criosueno");
  } else console.log("sin botón CRIOSUEÑO en MESA");
}
if (tv) {
  await tv.page.waitForTimeout(3000);
  await snap(tv.page, "tv", false);
}
if (player) {
  const p = player.page;
  await p.waitForTimeout(1500);
  for (const label of ["DIRECTO", "COMMS", "MISIÓN", "OBJETOS", "ARCHIVOS", "MAPA", "BIO"]) {
    const b = p.locator("button:visible", { hasText: label }).first();
    if (!(await b.count())) { console.log(`jugador sin pestaña ${label}`); continue; }
    await b.click();
    await p.waitForTimeout(1500);
    await snap(p, `jugador-${label.toLowerCase()}`);
  }
}
await browser.close();
console.log(errors.length ? "ERRORES JS:\n" + errors.join("\n") : "sin errores de JavaScript");
