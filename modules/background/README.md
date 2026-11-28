# Background Parallax

Preview: `index.html`

Runtime file: `parallax-engine.js`  
Preview controls: `parallax-preview.js`  
Styles: `parallax.css`

Global API: `window.RoninParallaxBackground`

- `resize(width, height)`
- `setCameraX(x)` / `getCameraX()`
- `update(deltaTime)`
- `render(ctx, width, height)`
- `setLayerSpeed(name, speed)` / `getLayerSpeed(name)`
- `setLayerSpeeds(map)` / `getLayerSpeeds()`
- `getLayerOrder()` / `resetLayerSpeeds()`

O motor usa seis camadas e limpa o buffer interno antes de compor cada quadro. A chuva aprovada do menu principal está em `../../js/title-screen.js`, dentro de `RoninWeatherSystem`; não carregue um segundo sistema de chuva ao integrar os dois.