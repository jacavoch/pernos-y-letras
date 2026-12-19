# Monedas y potenciadores — diseño

## Para qué

Dar a *Pernos y Letras* la capa de progreso de los juegos de tornillos con palabras (referencia: Word Jam, estudiada jugando), en español, con dibujos propios y **sin dinero real ni anuncios**. Las monedas se ganan solo jugando, y más rápido que en Word Jam.

## Objetivos

- Monedas que se ganan al superar niveles.
- 4 potenciadores que se compran con monedas.
- Una bandeja extra por nivel que se abre con monedas.

## Fuera de alcance

Premio diario, mapa de viaje, capas que aparecen poco a poco, mascota, tienda con dinero real, anuncios.

## Anti-objetivos

- Ningún potenciador puede borrar letras: todas hacen falta para terminar el nivel.
- Nada de nombres, dibujos ni iconos de Word Jam.

## Enfoques considerados

1. **Todo dentro de `index.html`** (elegido): el juego ya es un solo archivo sin dependencias, y así se empaqueta fácil como APK.
2. Separar en varios archivos JS/CSS: más ordenado, pero cambia la estructura sin necesidad ahora.

## Reglas (aprobadas)

- **Vidas:** sin cambios, 1 cada 2 minutos (ya es más rápido que Word Jam, 30 min).
- **Monedas:** se empieza con 300. Al ganar: `min(150, 50 + 5·nivel) + 10·huecos libres de la reserva`. Se muestran en la cabecera y en el inicio. La ventana de victoria dice "+N monedas".
- **Inventario inicial:** 1 de cada potenciador.
- **Potenciadores** (fila de botones redondos sobre el pie; cada uno muestra cuántos tienes; con 0 aparece un **+** con el precio y un toque lo compra si hay monedas):

| Potenciador | Efecto | Precio |
|---|---|---|
| Caja extra | +1 hueco de reserva en este nivel | 150 |
| Martillo | Elige una pieza: se rompe y sus letras van a bandejas o reserva | 250 |
| Escoba | Pasa las letras de la reserva a un estante de espera que no cuenta para perder; se colocan solas cuando una bandeja las necesita | 250 |
| Imán | Lleva a una bandeja una letra que falte, aunque esté tapada (si tiene cuerda, la cuerda se suelta) | 300 |

- **Bandeja extra:** una tercera bandeja con candado; abrirla en el nivel cuesta 200 monedas y desde entonces se juega con 3 palabras activas.
- Todo se guarda en `localStorage`, junto al nivel y las vidas.
- Los efectos de nivel (caja extra, bandeja extra) se pierden al terminar o reiniciar el nivel.

## Lo que decide quien lo construye

Iconos SVG (tema taller), animaciones, textos exactos de avisos, cómo se elige la pieza del martillo (modo "toca una pieza" con aviso), comportamiento si no hay letra útil para el imán (aviso y no se gasta).
