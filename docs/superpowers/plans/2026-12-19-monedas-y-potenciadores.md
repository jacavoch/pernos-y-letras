# Monedas y potenciadores — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir monedas, 4 potenciadores y una bandeja extra a *Pernos y Letras*.

**Architecture:** Todo sigue en `index.html` (un solo archivo, sin dependencias). La economía (monedas, inventario) se guarda en `localStorage` como el nivel y las vidas. Los efectos de nivel viven en el objeto `G`. Las pruebas son un script de Node con Playwright que abre `index.html` en Chromium y llama a las funciones globales del juego con `page.evaluate`.

**Tech Stack:** HTML/CSS/JS sin librerías; Node + Playwright (preinstalado) para pruebas.

**Spec:** `docs/superpowers/specs/2026-12-19-monedas-y-potenciadores-design.md`

## Global Constraints

- Sin dinero real ni anuncios. Todos los textos en español.
- Vidas sin cambios: `REGEN_MS = 2 * 60 * 1000`.
- Monedas iniciales: 300. Premio: `min(150, 50 + 5*nivel) + 10*huecosLibres`.
- Precios: caja 150, martillo 250, escoba 250, imán 300, bandeja extra 200.
- Inventario inicial: 1 de cada potenciador.
- Ningún potenciador borra letras.
- Iconos propios (SVG en línea), nada de Word Jam.

## Review Focus

1. Comprar con monedas insuficientes: aviso "Te faltan N monedas", no cambia nada.
2. Imán sin letra útil en el tablero: aviso, no se gasta.
3. Martillo sobre una pieza con letras con cuerda: la cuerda se suelta y la otra letra se queda en su sitio.
4. Escoba con la reserva vacía: aviso, no se gasta.
5. Reiniciar o pasar de nivel: la caja extra, el estante y la bandeja extra desaparecen; monedas e inventario se conservan tras recargar la página.

---

### Task 1: Banco de pruebas y economía

**Files:**
- Create: `tests/juego.test.js`
- Modify: `index.html`

**Interfaces:**
- Produces (globales en `index.html`):
  - `START_COINS = 300`, `PRICES = {caja:150, martillo:250, escoba:250, iman:300}`, `EXTRA_TRAY_PRICE = 200`
  - `coins() -> number`, `addCoins(n)`, `spendCoins(n) -> boolean` (false si no alcanza)
  - `inv(name) -> number`, `addInv(name, n)`, `useInv(name) -> boolean`
  - `levelReward(n, freeSlots) -> number`
  - claves `localStorage`: `pyl_coins`, `pyl_inv` (JSON `{caja,martillo,escoba,iman}`, por defecto 1 de cada)
  - En la cabecera y en `#home`: chip de monedas `#coinsN` / `#homeCoins`, actualizado por `renderCoins()`.
- Produces (pruebas): `tests/juego.test.js` exporta nada; helper `abrir()` que carga `file://.../index.html` con `localStorage` limpio y devuelve `page`; se ejecuta con `node tests/juego.test.js` e imprime `OK n pruebas` o lanza error.

- [ ] **Step 1: Escribir pruebas que fallan** en `tests/juego.test.js`:
  - `coins()` es 300 en partida nueva; `spendCoins(400)` → false y sigue 300; `spendCoins(100)` → true y queda 200.
  - `inv('iman')` es 1; `useInv('iman')` → true, luego `inv('iman')` 0 y `useInv('iman')` → false.
  - `levelReward(1,0)` = 55; `levelReward(13,2)` = 135; `levelReward(30,5)` = 200.
  - Tras `addCoins(50)` y recargar la página, `coins()` = 350.
- [ ] **Step 2:** `node tests/juego.test.js` → FALLA (`coins is not defined`).
- [ ] **Step 3: Implementar** las funciones y el chip de monedas (icono de tuerca dorada en SVG) en `index.html`.
- [ ] **Step 4:** `node tests/juego.test.js` → `OK`.
- [ ] **Step 5: Commit** `Añadir monedas e inventario`.

### Task 2: Capacidad de reserva, caja extra y escoba

**Files:** Modify `index.html`, `tests/juego.test.js`

**Interfaces:**
- Consumes: `useInv`, `inv` (Task 1).
- Produces:
  - `G.reserveCap` (5 al empezar el nivel); la derrota pasa a ser `G.reserve.length >= G.reserveCap`; `#reserve` dibuja `G.reserveCap` huecos.
  - `G.shelf: string[]` (estante de espera, empieza vacío), dibujado en `#shelf` bajo la reserva solo si tiene letras.
  - `powerCaja() -> boolean`: +1 a `G.reserveCap`.
  - `powerEscoba() -> boolean`: mueve `G.reserve` a `G.shelf`; false con aviso "La reserva está vacía" si no hay letras.
  - `drainHolding()`: coloca en bandejas las letras de `G.reserve` y de `G.shelf` que ahora sirvan (sustituye el bloque de `settle` que hoy recoloca solo la reserva).

- [ ] **Step 1: Pruebas que fallan:**
  - Con `G.reserve` de 5 letras inútiles y `G.reserveCap=6`, `settle()` no termina la partida (`G.over` false).
  - `powerCaja()` → `G.reserveCap` pasa de 5 a 6 e `inv('caja')` baja a 0.
  - `powerEscoba()` con reserva `['X','Y']` → reserva vacía, `G.shelf` = `['X','Y']`; con reserva vacía devuelve false e `inv('escoba')` sigue en 1.
  - Una letra del estante que la siguiente palabra necesita se coloca sola tras completar una palabra.
  - Tras `startLevel()`, `G.reserveCap` = 5 y `G.shelf` vacío.
- [ ] **Step 2:** ejecutar → FALLA.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** ejecutar → `OK`.
- [ ] **Step 5: Commit** `Añadir caja extra y escoba`.

### Task 3: Martillo e imán

**Files:** Modify `index.html`, `tests/juego.test.js`

**Interfaces:**
- Consumes: `place(ch)`, `dropPiece(p)`, `settle()`, `useInv`.
- Produces:
  - `G.picking: null | 'martillo'`; con él activo, tocar una pieza llama a `powerMartillo(p)` en vez de `tapLetter`; aviso "Toca una pieza para romperla".
  - `powerMartillo(p) -> boolean`: cada letra viva de `p` va a `place()`; si tenía cuerda, se suelta (`L.rope.rope = null`) y la otra no se mueve; la pieza cae. Ignora si está tapada.
  - `powerIman() -> boolean`: busca la primera letra viva que necesite una bandeja activa (aunque esté tapada), la coloca, suelta su cuerda y deja caer la pieza si queda vacía; false con aviso "No hay ninguna letra que sirva" si no hay.

- [ ] **Step 1: Pruebas que fallan:**
  - `powerMartillo` sobre una pieza de 2 letras → ambas `alive=false`, la pieza `gone` tras la animación (esperar 800 ms) e `inv('martillo')` 0.
  - `powerMartillo` sobre una pieza cuya letra tiene cuerda → la letra atada de la otra pieza sigue `alive`.
  - `powerIman()` con una bandeja que necesita una letra tapada → esa letra queda en la bandeja.
  - `powerIman()` cuando ninguna letra viva sirve → false e `inv('iman')` sigue 1.
- [ ] **Step 2:** ejecutar → FALLA.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** ejecutar → `OK`.
- [ ] **Step 5: Commit** `Añadir martillo e imán`.

### Task 4: Barra de potenciadores, compra y bandeja extra

**Files:** Modify `index.html`, `tests/juego.test.js`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `#powers`: 4 botones redondos (orden: caja, martillo, escoba, imán) entre el tablero y el pie, con iconos SVG propios y un globo con la cantidad, o un **+** verde con el precio si la cantidad es 0.
  - `tapPower(name)`: si hay, usa el potenciador; si no, abre una ventana "Comprar" (icono, qué hace, botón con el precio) y `buyPower(name) -> boolean` resta monedas y suma 1; con monedas insuficientes, aviso "Te faltan N monedas".
  - Bandeja extra: `G.active` admite 3 entradas; la tercera aparece con candado y "200" bajo las dos bandejas; `openExtraTray() -> boolean` cobra 200, saca la siguiente palabra de la cola y la pone en `G.active[2]`. `#words` pasa a 3 columnas cuando está abierta. Se cierra al empezar otro nivel.
  - Textos de cada potenciador: Caja extra "Un hueco más en la reserva", Martillo "Rompe una pieza", Escoba "Guarda la reserva en un estante", Imán "Trae una letra que falta".

- [ ] **Step 1: Pruebas que fallan:**
  - Con 0 imanes y 300 monedas, `buyPower('iman')` → true, monedas 0, `inv('iman')` 1.
  - Con 100 monedas, `buyPower('martillo')` → false, monedas 100.
  - `openExtraTray()` con 300 monedas → `G.active.length` 3, monedas 100; con 100 monedas → false.
  - `openExtraTray()` con la cola vacía → false y no cobra.
  - Existen 4 botones en `#powers`.
- [ ] **Step 2:** ejecutar → FALLA.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** ejecutar → `OK`.
- [ ] **Step 5: Commit** `Añadir barra de potenciadores y bandeja extra`.

### Task 5: Premio al ganar y prueba real

**Files:** Modify `index.html`, `tests/juego.test.js`

**Interfaces:**
- Consumes: `levelReward`, `addCoins`.
- Produces: `win()` suma `levelReward(G.n, G.reserveCap - G.reserve.length)` y la ventana dice "+N monedas" con monedas que vuelan al chip.

- [ ] **Step 1: Prueba que falla:** ganar el nivel 1 forzando `G.active=[null,null]` y `G.queue=[]` y llamando `win()` con reserva vacía → monedas 300 + 105 = 405 (`levelReward(1,5)` = 55 + 50).
- [ ] **Step 2:** ejecutar → FALLA.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** ejecutar → `OK`.
- [ ] **Step 5: Prueba visual:** captura de pantalla con Playwright a tamaño de móvil (390×844) de la pantalla de juego y de la ventana de compra; revisar que nada se sale de la pantalla.
- [ ] **Step 6: Commit** `Premiar con monedas al ganar`.
- [ ] **Step 7: Probar en el teléfono:** copiar `index.html` y `fondo.jpg` al teléfono con `adb push` a `/sdcard/Download/pernos/` y abrirlo en Chrome (`adb shell am start -a android.intent.action.VIEW -d file:///sdcard/Download/pernos/index.html`); jugar un nivel y usar cada potenciador.
