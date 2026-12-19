// Pruebas de Pernos y Letras. Ejecutar: node tests/juego.test.js
const { chromium } = require("playwright");
const path = require("path");
const assert = require("assert/strict");

const URL = "file://" + path.resolve(__dirname, "..", "index.html");
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
let browser;

// Abre el juego con almacenamiento limpio y devuelve la página.
async function abrir() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on("pageerror", e => errores.push(e.message));
  await page.goto(URL);
  page.errores = errores;
  return page;
}
const ev = (page, code) => page.evaluate(code);
const esperar = ms => new Promise(r => setTimeout(r, ms));

// ---------- Task 1: economía ----------
test("partida nueva empieza con 300 monedas", async () => {
  const p = await abrir();
  assert.equal(await ev(p, "coins()"), 300);
});
test("spendCoins no gasta si no alcanza", async () => {
  const p = await abrir();
  assert.equal(await ev(p, "spendCoins(400)"), false);
  assert.equal(await ev(p, "coins()"), 300);
  assert.equal(await ev(p, "spendCoins(100)"), true);
  assert.equal(await ev(p, "coins()"), 200);
});
test("inventario empieza con 1 de cada y useInv lo gasta", async () => {
  const p = await abrir();
  for (const n of ["caja", "martillo", "escoba", "iman"]) assert.equal(await ev(p, `inv('${n}')`), 1);
  assert.equal(await ev(p, "useInv('iman')"), true);
  assert.equal(await ev(p, "inv('iman')"), 0);
  assert.equal(await ev(p, "useInv('iman')"), false);
});
test("levelReward sigue la fórmula del diseño", async () => {
  const p = await abrir();
  assert.equal(await ev(p, "levelReward(1,0)"), 55);
  assert.equal(await ev(p, "levelReward(13,2)"), 135);
  assert.equal(await ev(p, "levelReward(30,5)"), 200);
});
test("las monedas se guardan al recargar", async () => {
  const p = await abrir();
  await ev(p, "addCoins(50)");
  await p.reload();
  assert.equal(await ev(p, "coins()"), 350);
});
test("el chip de monedas muestra el saldo", async () => {
  const p = await abrir();
  await ev(p, "addCoins(25)");
  assert.equal((await p.textContent("#homeCoins")).trim(), "325");
  assert.equal((await p.textContent("#coinsN")).trim(), "325");
});

// ---------- Task 2: reserva, caja extra y escoba ----------
// Empieza el nivel 1 directamente (sin pasar por la portada).
async function jugar(p) { await ev(p, "document.getElementById('home').classList.add('hide'); startLevel()"); }
// Primera letra que le falta a la bandeja 0.
const FALTA0 = "(()=>{const a=G.active[0];return a.w[a.filled.indexOf(false)];})()";

test("con reserveCap 6, cinco letras en la reserva no hacen perder", async () => {
  const p = await abrir(); await jugar(p);
  assert.equal(await ev(p, "G.reserveCap"), 5);
  await ev(p, "G.reserveCap=6; G.reserve=['K','K','K','K','K']; settle()");
  await esperar(500);
  assert.equal(await ev(p, "G.over"), false);
});
test("con reserveCap 5, cinco letras en la reserva hacen perder", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.reserve=['K','K','K','K','K']; settle()");
  assert.equal(await ev(p, "G.over"), true);
});
test("la reserva dibuja tantos huecos como reserveCap", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.reserveCap=7; render()");
  assert.equal(await p.locator("#reserve .hole").count(), 7);
});
test("powerCaja añade un hueco y gasta la caja", async () => {
  const p = await abrir(); await jugar(p);
  assert.equal(await ev(p, "powerCaja()"), true);
  assert.equal(await ev(p, "G.reserveCap"), 6);
  assert.equal(await ev(p, "inv('caja')"), 0);
  assert.equal(await ev(p, "powerCaja()"), false);
  assert.equal(await ev(p, "G.reserveCap"), 6);
});
test("powerEscoba pasa la reserva al estante", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.reserve=['K','W']; render()");
  assert.equal(await ev(p, "powerEscoba()"), true);
  assert.deepEqual(await ev(p, "G.reserve"), []);
  assert.deepEqual(await ev(p, "G.shelf"), ["K", "W"]);
  assert.equal(await ev(p, "inv('escoba')"), 0);
  assert.equal(await p.locator("#shelf .hole").count(), 2);
});
test("powerEscoba con la reserva vacía no se gasta", async () => {
  const p = await abrir(); await jugar(p);
  assert.equal(await ev(p, "powerEscoba()"), false);
  assert.equal(await ev(p, "inv('escoba')"), 1);
});
test("una letra del estante que sirve se coloca sola", async () => {
  const p = await abrir(); await jugar(p);
  const ch = await ev(p, FALTA0);
  await ev(p, `G.shelf=['K','${ch}']; drainHolding()`);
  assert.deepEqual(await ev(p, "G.shelf"), ["K"]);
  assert.equal(await ev(p, `G.active[0].filled[G.active[0].w.indexOf('${ch}')]`), true);
});
test("empezar nivel reinicia reserveCap y estante", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.reserveCap=8; G.shelf=['K']; startLevel()");
  assert.equal(await ev(p, "G.reserveCap"), 5);
  assert.deepEqual(await ev(p, "G.shelf"), []);
});
test("no hay errores de JavaScript al jugar", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "powerCaja(); G.reserve=['K']; powerEscoba(); render()");
  assert.deepEqual(p.errores, []);
});

// ---------- Task 3: martillo e imán ----------
const LETRAS = "G.pieces.filter(p=>!p.gone).flatMap(p=>p.letters.filter(l=>l.alive))";
const LLENAS = "G.active.reduce((s,a)=>s+(a?a.filled.filter(Boolean).length:0),0)";

test("powerMartillo rompe una pieza y sus letras salen", async () => {
  const p = await abrir(); await jugar(p);
  const ok = await ev(p, `(()=>{ window._P=G.pieces.find(p=>!p.gone&&p.letters.length===2); return powerMartillo(_P); })()`);
  assert.equal(ok, true);
  assert.equal(await ev(p, "_P.letters.every(l=>!l.alive)"), true);
  await esperar(900);
  assert.equal(await ev(p, "_P.gone"), true);
  assert.equal(await ev(p, "inv('martillo')"), 0);
});
test("powerMartillo suelta la cuerda y la otra letra se queda", async () => {
  const p = await abrir();
  await ev(p, "localStorage.setItem('pyl_level','4')"); await jugar(p);
  const r = await ev(p, `(()=>{ const L=${LETRAS}.find(l=>l.rope); const o=L.rope; powerMartillo(L.piece); return {vive:o.alive, cuerda:o.rope}; })()`);
  assert.deepEqual(r, { vive: true, cuerda: null });
});
test("powerIman trae una letra que falta, prefiriendo una tapada", async () => {
  const p = await abrir(); await jugar(p);
  const antes = await ev(p, LLENAS);
  const r = await ev(p, `(()=>{ const t=${LETRAS}.filter(l=>covered(l)&&needed(l.ch)); const ok=powerIman(); return {ok, habiaTapada:t.length>0, tapadaUsada:t.some(l=>!l.alive)}; })()`);
  assert.equal(r.ok, true);
  assert.equal(await ev(p, LLENAS), antes + 1);
  if (r.habiaTapada) assert.equal(r.tapadaUsada, true);
  assert.equal(await ev(p, "inv('iman')"), 0);
});
test("powerIman sin letra útil no se gasta", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.active=[{w:'KKK',filled:[false,false,false],closing:false},null]");
  assert.equal(await ev(p, "powerIman()"), false);
  assert.equal(await ev(p, "inv('iman')"), 1);
});
test("en modo martillo, tocar una letra rompe su pieza", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "startMartillo()");
  assert.equal(await ev(p, "G.picking"), "martillo");
  await p.locator("#board .bolt").first().dispatchEvent("pointerdown");
  assert.equal(await ev(p, "G.picking"), null);
  assert.equal(await ev(p, "inv('martillo')"), 0);
});

// ---------- Task 4: barra, compra y bandeja extra ----------
test("buyPower compra con monedas", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "useInv('iman')");
  assert.equal(await ev(p, "buyPower('iman')"), true);
  assert.equal(await ev(p, "coins()"), 0);
  assert.equal(await ev(p, "inv('iman')"), 1);
});
test("buyPower sin monedas suficientes no cambia nada", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "spendCoins(200)");
  assert.equal(await ev(p, "buyPower('martillo')"), false);
  assert.equal(await ev(p, "coins()"), 100);
  assert.equal(await ev(p, "inv('martillo')"), 1);
});
test("hay 4 botones de potenciador con su cantidad", async () => {
  const p = await abrir(); await jugar(p);
  assert.equal(await p.locator("#powers button").count(), 4);
  await ev(p, "useInv('escoba'); render()");
  assert.equal((await p.textContent("#pw-escoba .qty")).trim(), "250");
  assert.equal((await p.textContent("#pw-caja .qty")).trim(), "1");
});
test("tapPower usa si hay y abre la compra si no", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "tapPower('caja')");
  assert.equal(await ev(p, "G.reserveCap"), 6);
  await ev(p, "tapPower('caja')");
  assert.equal(await p.locator("#modal.show").count(), 1);
  assert.match(await p.textContent("#card"), /150/);
});
test("openExtraTray abre una tercera bandeja por 200", async () => {
  const p = await abrir(); await jugar(p);
  assert.equal(await ev(p, "openExtraTray()"), true);
  assert.equal(await ev(p, "G.active.length"), 3);
  assert.equal(await ev(p, "coins()"), 100);
  assert.equal(await p.locator("#words .tray").count(), 3);
  assert.equal(await ev(p, "openExtraTray()"), false);
});
test("openExtraTray sin monedas no abre", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "spendCoins(200)");
  assert.equal(await ev(p, "openExtraTray()"), false);
  assert.equal(await ev(p, "G.active.length"), 2);
});
test("openExtraTray con la cola vacía no cobra", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.queue=[]");
  assert.equal(await ev(p, "openExtraTray()"), false);
  assert.equal(await ev(p, "coins()"), 300);
});
test("la bandeja extra se cierra al empezar otro nivel", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "openExtraTray(); startLevel()");
  assert.equal(await ev(p, "G.active.length"), 2);
});

// ---------- Task 5: premio al ganar ----------
test("ganar el nivel 1 con la reserva vacía da 105 monedas", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.active=[null,null]; G.queue=[]; G.reserve=[]; win()");
  assert.equal(await ev(p, "coins()"), 405);
  assert.match(await p.textContent("#card"), /\+105 monedas/);
});
test("los huecos libres cuentan la caja extra", async () => {
  const p = await abrir(); await jugar(p);
  await ev(p, "G.reserveCap=6; G.reserve=['K']; G.active=[null,null]; G.queue=[]; win()");
  assert.equal(await ev(p, "coins()"), 300 + 55 + 50);
});

// ---------- revisión final ----------
test("los botones de potenciador no se rehacen si nada cambia", async () => {
  const p = await abrir(); await jugar(p);
  assert.equal(await ev(p, "(()=>{ const a=$('pw-caja'), x=$('extraTray').firstChild; render(); return a===$('pw-caja') && x===$('extraTray').firstChild; })()"), true);
});

test("la cabecera cabe en un móvil de 360 px", async () => {
  const p = await abrir(); await p.setViewportSize({ width: 360, height: 780 }); await jugar(p);
  const r = await ev(p, `(()=>{ const h=document.querySelector('header').getBoundingClientRect();
    const pr=document.querySelector('.prog').getBoundingClientRect(); const l=$('lvl');
    return {prog:pr.width, lvlCabe:l.scrollWidth<=l.clientWidth+1, dentro:document.querySelector('.lvlbox').getBoundingClientRect().right<=h.right}; })()`);
  assert.ok(r.prog >= 60, "barra de progreso de " + r.prog + " px");
  assert.equal(r.lvlCabe, true);
  assert.equal(r.dentro, true);
});

// ---------- ejecutor ----------
(async () => {
  browser = await chromium.launch();
  const solo = process.argv[2];
  let n = 0;
  try {
    for (const [name, fn] of tests) {
      if (solo && !name.includes(solo)) continue;
      try { await fn(); n++; }
      catch (e) { console.error("FALLA: " + name + "\n  " + e.message); process.exitCode = 1; }
    }
  } finally { await browser.close(); }
  if (!process.exitCode) console.log("OK " + n + " pruebas");
})();
