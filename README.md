# Billar: físicas en tu mano

App web (Three.js + Rapier) para Safari en iPhone: una mesa de billar con 16 bolas y 4 tizas que caen, chocan y rebotan.

- **Rozar** con el dedo: empuja. **Tocar**: salta.
- **Activar sensor**: la gravedad sigue la inclinación; **sacudir** los lanza.
- **Sonido** sintetizado por código (`src/synth.js`): resina, tiza, paño y banda de goma, según fuerza y posición.
- Funciona sin conexión tras la primera visita.

## Desarrollo

```sh
npm install
npm run dev      # servidor local
npm test         # orientación de la gravedad y detector de sacudidas
npm run build    # genera dist/, incluido sw.js con la lista de archivos
```

Los sensores exigen https. `npm run icons` regenera los PNG desde `public/icons/icon.svg` (requiere Playwright).

Cada push a `main` publica en GitHub Pages (`.github/workflows/deploy.yml`). En el repositorio: Settings → Pages → Source: **GitHub Actions**.
