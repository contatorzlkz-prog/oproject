# RONIN — Browser Game Prototype

RONIN é um jogo de plataforma 2D em pixel art, feito em HTML, CSS e JavaScript, com módulos próprios para personagem, cenário, assets, clima e interface.

## Executar

1. Baixe ou extraia a pasta `ronin-project`.
2. Execute `START-RONIN.bat` no Windows, ou inicie um servidor local na pasta:
   ```bash
   python -m http.server 8000
   ```
3. Abra `http://127.0.0.1:8000`.

Use um servidor local em vez de abrir o HTML diretamente com `file://`, para manter o salvamento local e os módulos carregando de forma consistente.

## Entrada principal

- **`index.html`** — tela inicial e primeira fatia jogável integrada.
- **`workbench.html`** — atalhos para as prévias isoladas dos módulos.

## Controles

| Tecla | Ação |
|---|---|
| A / D ou ← / → | Mover |
| W / Espaço / ↑ | Pular |
| C / Shift | Dash |
| S / ↓ | Rolar |
| Z | Katana / combo |
| X | Arremessar kunai |
| L (segurar) | Carregar e executar o super golpe |
| E | Interagir com o altar |
| Esc | Pausar / voltar |

Em dispositivos com toque, os controles aparecem durante o gameplay.

## O que está integrado

- Menu principal, configurações, créditos e transição cinematográfica.
- Personagem original de 96×96 pixels com **13 animações e 72 quadros** (idle, corrida, salto, queda, aterrissagem, dash, rolagem, dano, katana, kunai e poderes elétricos).
- Motor de cenário com céu em gradiente suave, ciclo automático de manhã/dia/tarde/noite, sol/lua, nuvens móveis e camadas de parallax pixel art.
- Asset Pack com **66 sprites e 105 frames**, incluindo 11 assets prioritários redesenhados no V2, âncoras pela área opaca e alinhamento de superfície para plataformas.
- Sistema único de clima reutilizado no menu e no gameplay: chuva em planos de profundidade, goteiras e ondulações conectadas apenas nas poças; pedras e piso seco não geram pixels de respingo soltos.
- HUD modular, inicializado apenas quando a partida começa, com vida, arma, nome da região, prompt de interação e pausa.
- Movimento, física básica, pulo, colisão com plataformas, dash, rolagem, efeitos visuais de katana, kunai e raio.
- Interação com altar e salvamento local da posição do jogador (`localStorage`).

## Limites atuais — primeira fatia jogável

Esta versão já permite entrar no mundo, percorrer a área, pular plataformas, usar as animações/efeitos, interagir com o altar e retornar ao menu. Ainda não é um jogo completo:

- Não há inimigos, IA, hitboxes de combate, dano aplicado a adversários ou chefes.
- Não há objetivos de fase, progressão de capítulos, inventário ou sistema de missões.
- Vida e arma já aparecem no HUD; o balanceamento e os sistemas completos de combate ainda precisam ser ligados.
- O samurai atual é o sprite técnico existente. A arte/animação pode continuar recebendo melhorias sem reescrever o motor.
- O salvamento é local ao navegador/dispositivo, não uma conta online ou nuvem.

## Estrutura

```text
ronin-project/
├── index.html
├── workbench.html
├── START-RONIN.bat
├── css/
│   ├── title-screen.css
│   └── gameplay.css
├── js/
│   ├── title-screen.js
│   ├── gameplay-runtime.js
│   ├── character-sprites.js
│   └── ronin-hud-runtime.js
├── modules/
│   ├── assets/       # biblioteca de sprites + editor/exportação
│   ├── background/   # motor de parallax + preview
│   ├── character/    # laboratório e preview de animações
│   └── hud/          # HUD modular, CSS, markup e preview
├── docs/
└── project-manifest.json
```

## APIs públicas

- `window.RoninTitleScreen` — menu, transição e ciclo da aplicação.
- `window.RoninGameplayRuntime` — mundo, física e personagem jogável.
- `window.RoninCharacterSprites` — sprites e metadados das animações.
- `window.RoninParallaxBackground` — camadas, câmera e renderização.
- `window.RoninAssetPack` — busca, metadados, animações e desenho dos assets.
- `window.RoninWeatherSystem` — clima compartilhado entre menu e gameplay.
- `window.RoninHUD` — estado visual do HUD.
- `window.RoninAudio` — sons procedurais e volume.

## Próxima evolução

A próxima fase é conteúdo de gameplay: inimigos com hitboxes, dano/defesa real, objetivos de exploração e uma área maior. Novos assets devem entrar primeiro no Asset Pack e depois ser instanciados pelo `gameplay-runtime.js`, evitando sprites duplicados e sistemas paralelos.


## Recent scene alignment fix

- The playable path and near-ground scenery now track the gameplay camera at 1:1, preventing the floor and props from sliding against one another.
- The moon and stars remain fixed to the sky layer; ambient sky drift no longer moves the moon with the cloud texture.
- Suspended stone/wood platforms now receive cedar support posts using the existing `arch_wooden_post` asset.

## Camera & motion polish

- Critically damped, pixel-snapped camera follow with a stable rest state.
- One integer render-camera coordinate is shared by all gameplay draw calls.
- The title camera stays anchored; environmental weather supplies ambient motion.
- The weather system is the single mist owner; its world-space bands are distributed across the full level and wrap without edge pops.


## Integer pixel camera output

- The game canvas uses the largest integer presentation scale that fits the viewport and is centered at 1:1 CSS-pixel size instead of being stretched to a fractional scale.
- The parallax buffer matches that backing density; at 2x, camera and layer offsets can move in half-logical-pixel increments while staying crisp.
- Letterboxing is intentional and protects pixel-art geometry from fractional browser scaling.
