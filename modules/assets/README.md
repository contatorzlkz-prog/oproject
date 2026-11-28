# Asset Library

Preview/editor: `index.html`

- `asset-core.js`: biblioteca de sprites e API de runtime.
- `asset-pack-editor.js`: catálogo, inspetor, montagem de cena e exportadores.
- `asset-pack.css`: interface da biblioteca.

Global API: `window.RoninAssetPack`

- `listCategories()` / `listAssets()` / `getStats()`
- `getAsset(name)` / `getCategory(name)`
- `getSpriteSheet(options)` / `getAnimation(name)`
- `getMetadata(name)` / `drawAsset(ctx, name, x, y, scale, options)`

O conteúdo preserva 53 sprites e 79 frames. No jogo, carregue apenas `asset-core.js`; o editor é uma ferramenta de desenvolvimento e não precisa ser carregado durante o gameplay.