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
