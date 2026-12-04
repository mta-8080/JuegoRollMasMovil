// Prueba de humo de la guía del máster con el backend y el frontend de verdad.
// Abre tres navegadores (máster en móvil, TV y un jugador), recorre la guía y comprueba por la API que pasa lo que debe.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const WEB = process.env.WEB_URL ?? "http://localhost:4173";
const API = process.env.API_URL ?? "http://localhost:8090";
const OUT = new URL("./out/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const results = [];
const pageErrors = [];
let shot = 0;

async function step(name, fn) {
  try {
    await fn();
    results.push(["OK", name]);
    console.log(`OK    ${name}`);
  } catch (e) {
    results.push(["FALLO", name, String(e?.message ?? e).split("\n")[0]]);
    if (globalThis.__master) {
      await snap(globalThis.__master, "fallo").catch(() => {});
      const chips = await globalThis.__master.locator("button").allInnerTexts().catch(() => []);
      console.log("      botones: " + chips.map((t) => t.replace(/\s+/g, " ").slice(0, 30)).filter(Boolean).slice(-40).join(" | "));
    }
    console.log(`FALLO ${name}\n      ${String(e?.message ?? e).split("\n").slice(0, 3).join("\n      ")}`);
  }
}

async function snap(page, name) {
  shot += 1;
  await page.screenshot({ path: `${OUT}${String(shot).padStart(2, "0")}-${name}.png`, fullPage: false });
}

async function api(token, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function login(browser, code, viewport, label) {
  const ctx = await browser.newContext({ viewport, locale: "es-ES" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => pageErrors.push(`[${label}] ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(`      consola ${label}: ${m.text().slice(0, 200)}`);
  });
  await page.goto(WEB + "/");
  await page.getByPlaceholder("XXX-0000").fill(code);
  await page.getByRole("button", { name: "CONECTAR" }).click();
  await page.waitForURL((u) => u.pathname !== "/", { timeout: 15000 });
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem("eclipse.session") ?? "{}").token);
  return { ctx, page, token };
}

const browser = await chromium.launch();
const master = await login(browser, "ECLIPSE-MASTER", { width: 412, height: 915 }, "máster");
const tv = await login(browser, "PANTALLA-MESA", { width: 1280, height: 720 }, "tv");
const david = await login(browser, "ING-7731", { width: 412, height: 915 }, "jugador");
const m = master.page;
globalThis.__master = m;

const overview = () => api(master.token, "GET", "/api/master/overview");
const davidId = (await overview()).players.find((p) => p.player.name === "David").player.id;
const davidMessages = () => api(david.token, "GET", "/api/player/messages");
const openGuide = async () => {
  await m.locator("button:visible", { hasText: "GUÍA" }).first().click();
  await m.getByText("GUÍA DEL MÁSTER").waitFor({ timeout: 10000 });
};
const composer = () => m.locator("div.safe-bottom", { has: m.locator("textarea") }).last();
const card = (title) => m.locator("div.rounded.border", { has: m.locator("button", { hasText: title }) }).last();

await step("Portada de la pantalla de entrada", async () => {
  for (const [label, viewport] of [["movil", { width: 412, height: 915 }], ["ordenador", { width: 1366, height: 820 }]]) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    await page.goto(WEB + "/");
    await page.getByText("ECLIPSE", { exact: true }).waitFor();
    await page.getByPlaceholder("XXX-0000").waitFor();
    await page.waitForTimeout(2800);
    await snap(page, `portada-${label}`);
    await ctx.close();
  }
});

await step("Abrir la guía desde el panel", async () => {
  await openGuide();
  await m.getByText("ACTO 1 · DESPERTAR").waitFor();
  const cursor = await m.getByRole("button", { name: "EMPEZAR ACTO", exact: true }).evaluate((el) => getComputedStyle(el).cursor);
  assert(cursor === "pointer", `cursor de un botón: ${cursor}`);
  await snap(m, "guia-acto1");
});

await step("El temporizador del acto corre", async () => {
  await m.getByRole("button", { name: "EMPEZAR ACTO", exact: true }).click();
  await m.waitForTimeout(2500);
  const txt = await m.locator(".font-mono.text-3xl").first().innerText();
  assert(/^00:0[1-9]/.test(txt.trim()), `marca ${txt}`);
  await m.getByRole("button", { name: "PAUSAR ACTO", exact: true }).click();
});

await step("La hora de sesión arranca en el servidor", async () => {
  await m.getByRole("button", { name: "EMPEZAR SESIÓN", exact: true }).click();
  await m.waitForTimeout(1000);
  const b = await api(tv.token, "GET", "/api/display/bootstrap");
  assert(b.state?.clock?.runningSince, `reloj ${JSON.stringify(b.state?.clock)}`);
});

await step("Primer paso del portador: 5 %, biometría falsa y PRV-P1", async () => {
  const sel = m.locator("select", { has: m.locator("option", { hasText: "ELIGE AL PORTADOR" }) });
  await sel.selectOption({ label: "Álex Arrieta (David)" });
  await m.locator("button", { hasText: "SUBIR A 5 %" }).click();
  await m.waitForTimeout(1500);
  const st = (await overview()).players.find((p) => p.player.id === davidId).state;
  assert(st.infection === 5, `gestación ${st.infection}`);
  assert(st.fakeBiometrics === true, "sin biometría falsa");
  const msgs = await davidMessages();
  assert(msgs.some((x) => x.text.includes("Te duele la garganta")), "PRV-P1 no le ha llegado");
  await m.getByText("SUBIR A 15 %").waitFor();
  await snap(m, "portador");
});

await step("A1 pone el criosueño en la TV", async () => {
  await card("El despertar").locator("button", { hasText: "TV: CRIOSUEÑO" }).click();
  await m.waitForTimeout(1500);
  const b = await api(tv.token, "GET", "/api/display/bootstrap");
  assert(b.state.scene === "ZONE:criosueno", `escena ${b.state.scene}`);
  const ok = await tv.page
    .waitForFunction(() => [...document.images].some((i) => i.complete && i.naturalWidth > 0), null, { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  assert(ok, "la TV no pinta la imagen");
  await tv.page.waitForTimeout(800);
  await snap(tv.page, "tv-criosueno");
});

await step("MTZ-1.01 suena en la TV con su voz grabada", async () => {
  await card("El despertar").locator("button", { hasText: "MTZ-1.01" }).click();
  await composer().getByText("PONLA EN LA TV CON SU VOZ GRABADA", { exact: false }).waitFor();
  await composer().getByText("VOZ GRABADA · MTZ-1.01", { exact: false }).waitFor();
  await snap(m, "compositor-mtz101");
  const asked = tv.page.waitForRequest((r) => r.url().includes("/audio/MTZ-1.01.mp3"), { timeout: 10000 });
  await composer().getByRole("button", { name: "▶ EN LA TV" }).click();
  await asked;
  const b = await api(tv.token, "GET", "/api/display/bootstrap");
  assert(b.state.audio?.clip === "MTZ-1.01", `la orden de la TV es ${JSON.stringify(b.state.audio)}`);
  await tv.page.waitForTimeout(800);
  const blocked = await tv.page.getByText("HAZ CLIC AQUÍ PARA ACTIVAR EL SONIDO").isVisible();
  console.log(`   TV: ${blocked ? "pide un clic para sonar" : "suena sola"}`);
  if (blocked) await tv.page.getByText("HAZ CLIC AQUÍ PARA ACTIVAR EL SONIDO").click();
  await snap(tv.page, "tv-voz");
});

await step("MTZ-1.01 se manda también como texto a todos", async () => {
  await composer().getByRole("button", { name: "MANDAR A TODOS", exact: true }).click();
  await m.getByText("ENVIADO A TODOS").waitFor({ timeout: 8000 });
  const msgs = await davidMessages();
  assert(msgs.some((x) => x.text.includes("fin del criosueño") && x.senderLabel === "MATRIZ"), "MTZ-1.01 no ha llegado");
});

await step("A2 desbloquea DOC-02 y activa EVALUAR_EREBUS", async () => {
  await m.locator("button", { hasText: "La señal" }).first().click();
  const c = card("La señal");
  await c.locator("button", { hasText: "DESBLOQUEAR DOC-02" }).click();
  await c.locator("button", { hasText: "ACTIVAR OBJETIVOS" }).click();
  await m.waitForTimeout(1500);
  const o = await overview();
  assert(o.files.find((f) => f.code === "DOC-02")?.status === "UNLOCKED", "DOC-02 sigue oculto");
  assert(o.missions.find((x) => x.code === "EVALUAR_EREBUS")?.status === "ACTIVE", "EVALUAR_EREBUS no está activa");
  await c.getByText("✓ DOC-02").waitFor();
});

await step("Asignar un objeto de NEXUS-7 a David", async () => {
  const c = card("Bahía 2 y NEXUS-7");
  const sel = c.locator('select[aria-label^="Asignar"]').first();
  const label = await sel.getAttribute("aria-label");
  const name = label.replace(/^Asignar /, "").replace(/ a…$/, "");
  await sel.selectOption({ label: "Álex Arrieta (David)" });
  await m.waitForTimeout(1500);
  const o = await overview();
  assert(o.items.some((i) => i.playerId === davidId && i.name === name), `${name} no está en su inventario`);
  await c.getByText("LO TIENE: ÁLEX ARRIETA (DAVID)").first().waitFor();
  await c.scrollIntoViewIfNeeded();
  await snap(m, "objetos-nexus7");
});

await step("Los objetos y las reglas del jugador no dan pistas", async () => {
  const banned = /criatura|ácido|geoda|parásit|embri|gestaci|acto \d|a un humano|apagar a MATRIZ/i;
  const o = await overview();
  const dirty = o.items.filter((i) => banned.test(i.description ?? ""));
  assert(dirty.length === 0, `textos con pistas: ${dirty.map((i) => i.name).join(", ")}`);
  const boot = await api(master.token, "GET", "/api/display/bootstrap");
  const zoneDirty = boot.zones.flatMap((z) => z.items).filter((i) => banned.test(i.description ?? ""));
  assert(zoneDirty.length === 0, `objetos de escenario con pistas: ${zoneDirty.map((i) => i.code).join(", ")}`);
  // el máster sí ve la nota de cada objeto
  await card("Bahía 2 y NEXUS-7").getByText("SOLO MÁSTER ·", { exact: false }).first().waitFor();
});

await step("Al marcar A1, la guía propone A2", async () => {
  await card("El despertar").getByRole("button", { name: "ESCENA HECHA" }).click();
  await m.getByText("A2 · La señal.").first().waitFor();
});

await step("Cuenta atrás del sector 17 desde la guía", async () => {
  await card("Sector 17").locator("button", { hasText: "CUENTA ATRÁS · SECTOR 17 SELLADO · 2 MIN" }).click();
  await m.waitForTimeout(1500);
  const o = await overview();
  assert(o.session.countdownLabel === "SECTOR 17 SELLADO", `etiqueta ${o.session.countdownLabel}`);
  await api(master.token, "DELETE", "/api/master/countdown");
});

const setGuide = async (patch) => {
  await m.evaluate((p) => {
    const s = JSON.parse(localStorage.getItem("eclipse.guia.v1") ?? "{}");
    localStorage.setItem("eclipse.guia.v1", JSON.stringify({ ...s, ...p }));
  }, patch);
  await m.reload();
  await openGuide();
};

await step("Minuto 21: avisa del acelerador del minuto 20", async () => {
  await setGuide({ accumMs: 21 * 60000, runningSince: null });
  await m.getByText("ACELERADOR · MINUTO 20").waitFor();
  await m.evaluate(() => window.scrollTo(0, 0));
  await snap(m, "acelerador");
});

await step("Minuto 61: último recurso y 11 min de retraso", async () => {
  await setGuide({ accumMs: 61 * 60000, runningSince: null });
  await m.getByText("ÚLTIMO RECURSO", { exact: true }).waitFor();
  await m.getByText("11 MIN", { exact: true }).waitFor();
  await snap(m, "ultimo-recurso");
});

await step("Pasar al acto 2 conserva el retraso", async () => {
  await m.getByRole("button", { name: "SIGUIENTE ACTO →" }).click();
  await m.getByText("ACTO 2 · CUARENTENA").waitFor();
  await m.getByText("11 MIN", { exact: true }).waitFor();
  await m.getByText("+5 % de gestación extra para el portador").waitFor();
  await m.getByText("SUBIR A 20 %").waitFor(); // paso de 15 % + 5 % por retraso
});

await step("MTZ-2.02 rellena el apellido", async () => {
  await card("La esclusa").locator("button", { hasText: "MTZ-2.02" }).click();
  const sel = m.locator("label", { hasText: "APELLIDO DE" }).locator("select");
  await sel.selectOption({ label: "Álex Arrieta (David)" });
  const area = composer().locator("textarea");
  const ok = await m
    .waitForFunction((el) => el.value.startsWith("Arrieta, suelte la palanca"), await area.elementHandle(), { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  assert(ok, `texto: ${await area.inputValue()}`);
  await composer().getByText("VOZ GRABADA · MTZ-2.02_arrieta", { exact: false }).waitFor();
  await snap(m, "compositor-apellido");
  await m.getByRole("button", { name: "Cerrar" }).last().click();
});

await step("Un privado de MATRIZ lleva su voz al móvil de Álex", async () => {
  await m.locator("button", { hasText: /^MTZ$/ }).click();
  await m.locator("li button", { hasText: "MTZ-3.04" }).first().click();
  await composer().getByText("VOZ GRABADA · MTZ-3.04", { exact: false }).waitFor();
  await composer().getByText("que suene también en su móvil", { exact: false }).waitFor();
  const asked = david.page.waitForRequest((r) => r.url().includes("/audio/MTZ-3.04.mp3"), { timeout: 10000 });
  await composer().getByRole("button", { name: "MANDAR EN PRIVADO", exact: true }).click();
  await m.getByText("ENVIADO A", { exact: false }).first().waitFor({ timeout: 8000 });
  await asked;
  const msgs = await davidMessages();
  assert(msgs.some((x) => x.audio === "MTZ-3.04"), "el privado no lleva su audio");
  await david.page.waitForTimeout(800);
  await snap(david.page, "jugador-voz");
});

await step("Las 60 grabaciones se sirven desde la web", async () => {
  const { readdirSync } = await import("node:fs");
  const clips = readdirSync(new URL("../frontend/public/audio/", import.meta.url)).filter((f) => f.endsWith(".mp3"));
  assert(clips.length === 60, `hay ${clips.length} grabaciones`);
  const bad = [];
  for (const f of clips) {
    const r = await fetch(`${WEB}/audio/${encodeURIComponent(f)}`, { method: "HEAD" });
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("audio")) bad.push(`${f} ${r.status} ${r.headers.get("content-type")}`);
  }
  assert(bad.length === 0, `no se sirven: ${bad.slice(0, 3).join(" · ")}`);
});

await step("Un MEM sin destinatario no se puede mandar a todos", async () => {
  await m.locator("button", { hasText: /^MEM$/ }).click();
  await m.locator("li button", { hasText: "MEM-" }).first().click();
  const send = composer().getByRole("button", { name: /ELIGE A QUIÉN|MANDAR/ });
  const label = await send.innerText();
  if (label.includes("ELIGE")) assert(await send.isDisabled(), "el botón debería estar desactivado");
  await m.getByRole("button", { name: "Cerrar" }).last().click();
});

await step("La comida: TV en negro, quitarlo y luz «después»", async () => {
  await m.locator("button", { hasText: "La comida" }).first().click();
  const c = card("La comida");
  const boot = () => api(tv.token, "GET", "/api/display/bootstrap");
  await c.locator("button", { hasText: "TV EN NEGRO" }).click();
  await m.waitForTimeout(1200);
  assert((await boot()).state.overlay.type === "BLACKOUT", "la TV no se ha puesto en negro");
  await c.locator("button", { hasText: "QUITAR NEGRO DE LA TV" }).click();
  await m.waitForTimeout(1200);
  assert((await boot()).state.overlay.type === "NONE", "la TV sigue en negro");
  await c.locator("button", { hasText: "LUZ: DESPUÉS" }).click();
  await m.waitForTimeout(1500);
  const st = (await boot()).state;
  assert(st.scene === "ZONE:cocina" && st.variant === "despues", `escena ${st.scene} luz ${st.variant}`);
  await tv.page.waitForTimeout(1500);
  await snap(tv.page, "tv-cocina-despues");
});

await step("MESA: las fichas empiezan fuera, se meten, cambian de tamaño y vuelven a salir", async () => {
  await m.getByRole("button", { name: "← PANEL" }).first().click();
  await m.locator("button:visible", { hasText: "MESA" }).first().click();
  await m.getByText("FUERA DE ESCENA · LA TV NO LAS VE").waitFor();
  const start = (await api(tv.token, "GET", "/api/display/bootstrap")).state;
  assert(!start.scenes[start.scene].tokens.some((t) => t.visible), "en un mapa nuevo ninguna ficha debería estar en escena");
  await m.getByText("Toca una ficha para meterla en escena.").waitFor();
  await snap(m, "fichas-fuera-al-empezar");
  await m.getByRole("button", { name: "Volver a escena: David" }).click();
  await m.waitForTimeout(1500);
  const before = (await api(tv.token, "GET", "/api/display/bootstrap")).state;
  const tok = before.scenes[before.scene].tokens.find((t) => t.playerId === davidId);
  assert(tok && tok.visible, "David no entra en la escena");
  await m.getByRole("button", { name: "Fichas más pequeñas" }).click();
  await m.waitForTimeout(1500);
  const small = (await api(tv.token, "GET", "/api/display/bootstrap")).state;
  assert(Math.abs((small.scenes[small.scene].tokenScale ?? 1) - 0.85) < 0.001, `tamaño ${small.scenes[small.scene].tokenScale}`);
  await m.getByTestId("token-scale").getByText("85 %").waitFor();
  await tv.page.waitForTimeout(800);
  await snap(tv.page, "tv-ficha-a-escala");
  const sceneEl = m.locator("[data-role=scene]").first();
  await sceneEl.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await m.waitForTimeout(300);
  const box = await sceneEl.boundingBox();
  const sx = box.x + tok.x * box.width;
  const sy = box.y + tok.y * box.height;
  await m.mouse.move(sx, sy);
  await m.mouse.down();
  await m.mouse.move(sx, sy + 40, { steps: 4 });
  await m.mouse.move(sx, box.y + box.height + 30, { steps: 6 });
  await m.mouse.up();
  await m.waitForTimeout(1500);
  const after = (await api(tv.token, "GET", "/api/display/bootstrap")).state;
  const t2 = after.scenes[after.scene].tokens.find((t) => t.playerId === davidId);
  assert(t2.visible === false, "la ficha sigue en escena");
  assert(Math.abs(t2.x - tok.x) < 0.01 && Math.abs(t2.y - tok.y) < 0.01, "no guarda la posición de antes");
  await m.getByRole("button", { name: "Volver a escena: David" }).scrollIntoViewIfNeeded();
  await snap(m, "fuera-de-escena");
  await m.getByRole("button", { name: "Volver a escena: David" }).click();
  await m.waitForTimeout(1500);
  const back = (await api(tv.token, "GET", "/api/display/bootstrap")).state;
  assert(back.scenes[back.scene].tokens.find((t) => t.playerId === davidId).visible === true, "no vuelve a escena");
  await m.getByRole("button", { name: "← PANEL" }).first().click();
  await openGuide();
});

await step("Reiniciar la guía la deja en el acto 1", async () => {
  const btn = m.locator("button", { hasText: "REINICIAR GUÍA" });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await m.locator("button", { hasText: "¿SEGURO? TOCA OTRA VEZ" }).click();
  await m.getByText("ACTO 1 · DESPERTAR").waitFor();
  await m.getByText("0 MIN", { exact: true }).waitFor();
  const sel = m.locator("select", { has: m.locator("option", { hasText: "ELIGE AL PORTADOR" }) });
  assert((await sel.inputValue()) === "", "el portador sigue elegido");
});

await step("Pestaña NAVE con el plano del TX-41", async () => {
  await m.getByRole("button", { name: "← PANEL" }).first().click();
  await m.locator("button:visible", { hasText: "NAVE" }).first().click();
  await m.getByText("PLANO DEL TX-41").waitFor();
  await m.getByText("Bodega 1", { exact: true }).first().waitFor();
  await snap(m, "plano-tx41");
  await openGuide();
});

await step("REINICIAR PARTIDA borra lo jugado y todos recargan", async () => {
  assert((await davidMessages()).length > 0, "antes del reinicio debería haber mensajes");
  const btn = m.locator("button", { hasText: "REINICIAR PARTIDA" });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  const reload = m.waitForEvent("load", { timeout: 15000 });
  await m.locator("button", { hasText: "¿BORRAR TODO LO JUGADO? TOCA OTRA VEZ" }).click();
  await reload;
  assert((await davidMessages()).length === 0, "siguen los mensajes");
  const o = await overview();
  const st = o.players.find((p) => p.player.id === davidId).state;
  assert(st.infection === 0 && st.fakeBiometrics === false, `gestación ${st.infection} falsa ${st.fakeBiometrics}`);
  assert(o.files.find((f) => f.code === "DOC-02")?.status !== "UNLOCKED", "DOC-02 sigue desbloqueado");
  assert(!o.items.some((i) => i.playerId === davidId && i.name.startsWith("Botiquín")), "el botiquín asignado sigue");
  const b = await api(tv.token, "GET", "/api/display/bootstrap");
  assert(b.state.scene !== "ZONE:cocina", `la TV sigue en ${b.state.scene}`);
  assert(Object.keys(b.state.scenes).every((k) => k === "STATION"), `quedan escenas: ${Object.keys(b.state.scenes)}`);
  assert(b.state.scenes.STATION.tokens.every((t) => !t.visible), "tras reiniciar, las fichas deberían estar fuera de escena");
  await openGuide();
  await m.getByText("ACTO 1 · DESPERTAR").waitFor();
});

await step("Reglas del máster con la tabla de pánico", async () => {
  await m.getByRole("button", { name: "Reglas" }).last().click();
  await m.getByText("TABLA DE PÁNICO (1D6)").waitFor();
  await m.getByRole("button", { name: "TIRAR 1D6" }).click();
  await snap(m, "reglas-master");
  await m.getByRole("button", { name: "← VOLVER" }).click();
});

await step("Consulta rápida: objetos, PNJ y tripulación que se abren al pulsar", async () => {
  await m.getByRole("button", { name: "Consulta rápida" }).last().click();
  const ref = m.locator("div.fixed.z-40", { hasText: "CONSULTA RÁPIDA" });
  await ref.getByText("CONSULTA RÁPIDA").waitFor();
  await ref.getByRole("button", { name: /OBJ-23 · Cortador térmico/ }).click();
  await ref.getByText("Fuego en cono de 3 m", { exact: false }).waitFor();
  await ref.getByText("DÓNDE ·", { exact: false }).waitFor();
  await snap(m, "consulta-objetos");
  await ref.getByRole("button", { name: "PNJ", exact: true }).click();
  await ref.getByRole("button", { name: /Mateo Castellanos/ }).click();
  await ref.getByText("He contado once", { exact: false }).waitFor();
  await ref.getByRole("button", { name: "PJ", exact: true }).click();
  await ref.getByRole("button", { name: /Álex Arrieta/ }).click();
  await ref.getByText("PV 14 · Nervios 50 · Suerte 45 · Esquivar 30").waitFor();
  await snap(m, "consulta-pj");
  await ref.getByRole("button", { name: "← VOLVER" }).click();
  await m.getByText("ACTO 1 · DESPERTAR").waitFor();
});

await step("Cambiar el nombre del jugador: Álex Arrieta (Pablo)", async () => {
  await m.getByRole("button", { name: "← PANEL" }).first().click();
  await m.locator("button:visible", { hasText: "TRIPULACIÓN" }).first().click();
  const cardEl = m.locator("section.rounded", { hasText: "Álex Arrieta" }).last();
  await cardEl.getByRole("button", { name: "CAMBIAR NOMBRE DEL JUGADOR" }).click();
  await cardEl.getByLabel("Nombre del jugador").fill("Pablo");
  await cardEl.getByRole("button", { name: "GUARDAR" }).click();
  await m.getByText("(Pablo)").first().waitFor();
  const o = await overview();
  assert(o.players.find((p) => p.player.id === davidId).player.name === "Pablo", "el servidor no guarda el nombre");
  await snap(m, "tripulacion-nombre");
});

await step("Atajo de cuenta atrás en NAVE", async () => {
  await m.locator("button:visible", { hasText: "NAVE" }).first().click();
  await m.locator("button", { hasText: "SOBRECARGA DEL REACTOR · 10 MIN" }).first().click();
  await m.locator("button:visible", { hasText: "INICIAR" }).first().click();
  await m.waitForTimeout(1500);
  const o = await overview();
  assert(o.session.countdownLabel === "SOBRECARGA DEL REACTOR", `etiqueta ${o.session.countdownLabel}`);
  await snap(m, "cuenta-atras-nave");
  await api(master.token, "DELETE", "/api/master/countdown");
});

await step("Reglas para el jugador", async () => {
  await david.page.getByRole("button", { name: "Reglas" }).click();
  await david.page.getByText("TIRAR LOS DADOS").waitFor();
  const text = await david.page.locator("div.fixed.z-40").innerText();
  assert(!/ácido|criatura|cortador/i.test(text), "las reglas del jugador dan pistas");
  await snap(david.page, "reglas-jugador");
  await david.page.getByRole("button", { name: "← VOLVER" }).click();
});

await step("En el ordenador, la GUÍA se abre desde la cabecera", async () => {
  await m.setViewportSize({ width: 1366, height: 820 });
  const back = m.getByRole("button", { name: "← PANEL" });
  if (await back.count()) await back.first().click();
  await m.locator("header button:visible", { hasText: "GUÍA" }).click();
  await m.getByText("GUÍA DEL MÁSTER").waitFor();
  await snap(m, "guia-ordenador");
  await m.getByRole("button", { name: "← PANEL" }).first().click();
  await m.setViewportSize({ width: 412, height: 915 });
});

await step("Recargar enseña que ha recargado", async () => {
  await m.getByRole("button", { name: "Recargar" }).click();
  await m.getByText("DATOS RECARGADOS DEL SERVIDOR").waitFor();
});

await step("Retratos: BIO del jugador y ficha del máster", async () => {
  const p = david.page;
  await p.locator("button:visible", { hasText: "BIO" }).first().click();
  await p.getByText("IDENTIFICACIÓN DE TRIPULANTE").waitFor();
  const ok = await p.waitForFunction(() => [...document.images].some((i) => i.src.includes("/retratos/ENGINEER.webp") && i.complete && i.naturalWidth > 0), null, { timeout: 10000 }).then(() => true).catch(() => false);
  assert(ok, "el retrato de Álex no carga en BIO");
  await p.getByRole("button", { name: "Ampliar retrato" }).click();
  await p.waitForTimeout(500);
  await snap(p, "bio-retrato");
  await p.getByRole("button", { name: "Ampliar retrato" }).click();
  await m.getByRole("button", { name: "← PANEL" }).first().click().catch(() => {});
  await m.locator("button:visible", { hasText: "TRIPULACIÓN" }).first().click();
  const ok2 = await m.waitForFunction(() => ["ENGINEER", "MEDIC", "SECURITY", "SCIENTIST"].every((c) => [...document.images].some((i) => i.src.includes(`/retratos/${c}.webp`) && i.complete && i.naturalWidth > 0)), null, { timeout: 10000 }).then(() => true).catch(() => false);
  assert(ok2, "faltan retratos en TRIPULACIÓN");
  await snap(m, "tripulacion-retratos");
});

await step("Dos másteres a la vez: el narrador entra sin echar al técnico y se escriben", async () => {
  const back = m.getByRole("button", { name: "← PANEL" });
  if (await back.count()) await back.first().click();
  const narr = await login(browser, "ECLIPSE-MASTER", { width: 412, height: 915 }, "narrador");
  const ov = await overview();
  assert(Array.isArray(ov.players), "el técnico ha perdido la sesión al entrar el narrador");
  const chatOf = (page) => page.locator('[data-role="master-chat"]');
  await m.getByRole("button", { name: "Canal de másteres" }).first().click();
  await chatOf(m).getByRole("button", { name: "TÉCNICO", exact: true }).click();
  await chatOf(m).getByRole("button", { name: "← VOLVER" }).click();
  const n = narr.page;
  await n.getByRole("button", { name: "Canal de másteres" }).first().click();
  await chatOf(n).getByRole("button", { name: "NARRADOR", exact: true }).click();
  await chatOf(n).getByRole("button", { name: "Necesito dos minutos más" }).click();
  await m.getByText("NARRADOR: Necesito dos minutos más").waitFor({ timeout: 10000 });
  await snap(m, "aviso-nota-master");
  await m.getByRole("button", { name: "Canal de másteres" }).first().click();
  await chatOf(m).locator("div.whitespace-pre-wrap", { hasText: "Necesito dos minutos más" }).waitFor();
  await chatOf(m).getByLabel("Nota para el otro máster").fill("Vale, sigo con la cocina");
  await chatOf(m).getByRole("button", { name: "ENVIAR" }).click();
  await chatOf(n).getByText("Vale, sigo con la cocina").waitFor({ timeout: 10000 });
  await snap(n, "canal-masteres");
  await chatOf(m).getByRole("button", { name: "← VOLVER" }).click();
  await narr.ctx.close();
});

await step("El terminal del jugador sigue en pie", async () => {
  await david.page.reload();
  await david.page.waitForTimeout(2500);
  await david.page.getByText("(Pablo)").first().waitFor();
  await snap(david.page, "jugador");
});

await browser.close();

console.log("\n==== RESUMEN ====");
for (const r of results) console.log(r.join(" · "));
if (pageErrors.length) {
  console.log("\nErrores de JavaScript en las páginas:");
  pageErrors.forEach((e) => console.log("  " + e));
}
const failed = results.filter((r) => r[0] === "FALLO").length + pageErrors.length;
console.log(`\n${results.length - results.filter((r) => r[0] === "FALLO").length}/${results.length} pasos bien, ${pageErrors.length} errores de JS`);
process.exit(failed ? 1 : 0);
