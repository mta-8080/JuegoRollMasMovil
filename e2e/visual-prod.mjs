// Repaso visual de producción: reinicia la partida (autorizado por el usuario) y recorre máster, TV y los cuatro jugadores.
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
const safe = async (label, fn) => {
  try { await fn(); } catch (e) { console.log(`PROBLEMA ${label}: ${String(e.message).split("\n")[0]}`); }
};

async function login(browser, code, viewport, label) {
  const ctx = await browser.newContext({ viewport, locale: "es-ES" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`[${label}] ${e.message}`));
  page.on("console", (m) => m.type() === "error" && console.log(`consola ${label}: ${m.text().slice(0, 200)}`));
  await page.goto(WEB + "/");
  console.log(`portada: ${await page.title()}`);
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
const get = (token, path) =>
  fetch(API + path, { headers: { Authorization: `Bearer ${token}` } }).then((r) => (r.ok ? r.json() : { error: r.status }));

const browser = await chromium.launch();
const master = await login(browser, "ECLIPSE-MASTER", { width: 412, height: 1900 }, "master");
const tv = await login(browser, "PANTALLA-MESA", { width: 1280, height: 720 }, "tv");

if (master) {
  const m = master.page;
  // reinicio autorizado por el usuario: se hace con el botón de la guía, como lo haría el máster
  await safe("reinicio", async () => {
    await m.locator("button:visible", { hasText: "GUÍA" }).first().click();
    const btn = m.locator("button", { hasText: "REINICIAR PARTIDA" });
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    const reload = m.waitForEvent("load", { timeout: 40000 });
    await m.locator("button", { hasText: "¿BORRAR TODO LO JUGADO? TOCA OTRA VEZ" }).click();
    await reload;
    console.log("REINICIO: la página del máster ha recargado sola");
    await m.waitForTimeout(3000);
  });
  const o = await get(master.token, "/api/master/overview");
  console.log("==== CONTENIDO EN PRODUCCIÓN");
  for (const p of o.players ?? []) console.log(`jugador ${p.player.name} · ${p.player.characterName} · ${p.player.characterCode} · salud ${p.state.health} · gestación ${p.state.infection} · falsa ${p.state.fakeBiometrics}`);
  console.log("misiones: " + (o.missions ?? []).map((x) => `${x.code}:${x.status}`).join(" "));
  console.log("archivos: " + (o.files ?? []).map((x) => `${x.code}:${x.status}`).join(" "));
  console.log("objetos: " + (o.items ?? []).length + " · " + (o.items ?? []).map((x) => x.name).join(", "));
  console.log("sectores: " + (o.map ?? []).map((x) => `${x.code}:${x.status}`).join(" "));
  const log = await get(master.token, "/api/master/messages");
  console.log("mensajes guardados: " + (Array.isArray(log) ? log.length : JSON.stringify(log)));
  const boot = await get(tv.token, "/api/display/bootstrap");
  console.log(`TV: escena ${boot.state?.scene} · salas en catálogo ${(boot.zones ?? []).length}`);

  const back = async () => { const b = m.getByRole("button", { name: "← PANEL" }); if (await b.count()) await b.first().click(); };
  for (const label of ["TRIPULACIÓN", "TRANSMITIR", "NAVE", "REGISTRO", "GUÍA"]) {
    await safe(label, async () => {
      await back();
      await m.locator("button:visible", { hasText: label }).first().click();
      await m.waitForTimeout(2000);
      await snap(m, `master-${label.toLowerCase()}`);
    });
  }
  await safe("MESA", async () => {
    await back();
    await m.locator("button:visible", { hasText: "MESA" }).first().click();
    await m.waitForTimeout(2000);
    await snap(m, "master-mesa");
    const crio = m.locator("button", { hasText: /^CRIOSUEÑO$/ }).first();
    if (await crio.count()) { await crio.click(); await m.waitForTimeout(3000); }
    else console.log("sin botón CRIOSUEÑO en MESA");
  });
}
if (tv) {
  await tv.page.waitForTimeout(3000);
  await snap(tv.page, "tv", false);
}
for (const [code, label] of [["ING-7731", "alex"], ["MED-2048", "noa"], ["SEG-0917", "sasha"], ["CIE-6618", "dani"]]) {
  const pl = await login(browser, code, { width: 412, height: 1500 }, label);
  if (!pl) continue;
  const p = pl.page;
  await p.waitForTimeout(2000);
  const tabs = ["DIRECTO", "COMMS", "MISIÓN", "OBJETOS", "ARCHIVOS", "MAPA", "BIO"];
  for (const t of tabs) {
    await safe(`${label} ${t}`, async () => {
      const b = p.locator("button:visible", { hasText: t }).first();
      if (!(await b.count())) { console.log(`${label} sin pestaña ${t}`); return; }
      await b.click();
      await p.waitForTimeout(1500);
      await snap(p, `${label}-${t.toLowerCase()}`);
    });
  }
}
await browser.close();
console.log(errors.length ? "ERRORES JS:\n" + errors.join("\n") : "sin errores de JavaScript");
