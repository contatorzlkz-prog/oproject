# HUD Preview

`index.html` é a demonstração independente. CSS e JavaScript estão separados em `css/` e `js/`.

Global API: `window.RoninHUD`

- `init(options)`
- `setHealth(current, max)`
- `setWeapon(weapon)`
- `showContextPrompt(text, key)`
- `showLocation(name)`
- `setPaused(boolean)`
- `update(state)`

A página também inclui seu próprio canvas e controles sandbox para testar os estados. Ao integrar ao jogo, não leve o canvas e o sandbox junto; monte apenas a estrutura visual do HUD e carregue o runtime. O gameplay deve fornecer os valores reais de vida, arma e interação.