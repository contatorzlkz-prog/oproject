# RONIN — Estado da integração

## Build atual

Primeira fatia jogável integrada, executada no navegador com Canvas 2D e módulos locais.

## Integrado e verificado

- Tela inicial: navegação por teclado/mouse, configurações, créditos e transição de tinta.
- Personagem: sprite-bank real 96×96, 13 animações / 72 quadros, facing esquerda/direita.
- Mundo: parallax de seis camadas, câmera horizontal e área percorrível.
- Plano jogável: caminho, pilares, objetos de chão e detalhes da borda acompanham a câmera a 1:1; só montanhas/florestas distantes continuam com velocidades menores.
- Plataformas: pilares de sustentação usam `arch_wooden_post` da biblioteca, alinhados sob as plataformas de madeira e pedra.
- Céu: lua e estrelas ficam ancoradas; não recebem mais o deslocamento automático que fazia a lua deslizar com a textura do céu.
- Assets: 53 sprites / 79 frames; plataformas e decoração desenhadas pela API da biblioteca.
- Clima único: chuva em três planos, goteiras, colisões com superfícies, respingos, poças e névoa; usado no menu e no gameplay sem criar outra instância.
- Gameplay: movimentação, pulo, gravidade, aterrissagem em plataformas, dash, rolagem, katana, kunai e efeitos elétricos.
- Interação contextual com altar, regiões e prompt E.
- HUD modular: vida, arma, região, prompt, pausa, configurações e callback para voltar ao título.
- Salvamento local da posição para habilitar Continuar.

## Validação desta revisão visual

- `node --check` passou em `js/gameplay-runtime.js` e `modules/background/parallax-engine.js`.
- Conferidos os metadados de `arch_wooden_post` (32×48) e das duas plataformas (32×32), usados para dimensionar os apoios.
- A revisão no navegador ainda depende de uma nova execução visual local; os screenshots enviados pelo usuário mostraram os problemas de alinhamento que esta revisão corrige.

## Testes de integração da versão anterior

- Carga de todos os módulos e APIs públicas.
- Asset Pack reporta 53 sprites e 79 frames; os assets referenciados pelo mundo existem e possuem dimensões válidas.
- Menu → Novo Jogo → gameplay → HUD.
- Movimento horizontal, câmera, pulo e aterrissagem.
- Animação de ataque e criação de slash, kunai e partículas elétricas.
- Prompt e interação do altar.
- Pausa, configurações, Sair e retorno ao menu.
- Nenhuma exceção JavaScript nas sessões de smoke test.

## Ainda não implementado

- Inimigos, IA, hitboxes e dano real entre entidades.
- Objetivos, fim de fase, capítulos, inventário e progressão.
- Balanceamento completo de armas/poderes, salvamento na nuvem e áudio final.
- Revisão artística final do samurai, conforme feedback do projeto.

## Regras de arquitetura

1. Uma única instância de `RoninWeatherSystem`; não adicionar uma segunda chuva.
2. O gameplay usa o `RoninParallaxBackground` e `RoninAssetPack` existentes.
3. O personagem é obtido de `RoninCharacterSprites`; evitar redesenhar sprites no runtime.
4. O HUD é iniciado apenas quando a transição entra no modo gameplay.
5. A tela inicial controla os modos `title`, `transition` e `gameplay`; `gameplay-runtime.js` substitui update/render da cena com o mundo jogável.
6. Novos assets são gerados como módulos HTML pelo Gemini, revisados e então incorporados à biblioteca antes de aparecerem no mundo.

## Camera & motion polish

- Camera follow now uses a closed-form critically damped spring and snaps to an integer logical-pixel target once settled at all tested frame rates.
- Background, world props, player and weather rendering share the same snapped camera coordinate.
- Title screen camera sway removed to prevent idle scene drift.
- Duplicate parallax mist removed; one world-space mist system is distributed and wrapped across the full playable world.
- Rain and impact rendering are unchanged.
- Browser visual confirmation remains pending after this commit.


## Integer pixel camera output

- Main canvas uses the largest integer presentation scale that fits the viewport; CSS no longer stretches the logical scene to arbitrary fractional dimensions.
- Runtime objects and parallax layers share the same backing-pixel quantization.
- Parallax buffer is rendered at matching integer density; at 2x, camera offsets can advance in half-logical-pixel increments.
- Rain and mist use the same pixel scale for crisp output.
- Visual confirmation remains pending on the user's browser.


## Cloud movement and clean ground effects

- Split the original sky art into a stationary sky plane (moon/stars) and a dedicated moving cloud plane. Cloud motion combines a small camera-parallax factor with continuous ambient wind drift.
- Added temporal sub-pixel blending to wrapped parallax layers: two crisp positions one backing pixel apart are alpha-weighted, avoiding multi-frame holds in slow layers.
- Increased the speed of distant planes slightly while preserving 1:1 movement for the ground-attached near/foreground planes.
- Removed random airborne one-pixel splashes from rock and dry-flagstone rain collisions. Roof drips only create a ripple when they land in a real puddle.
- Replaced 16 isolated ripple dots with a short connected pixel-art water ring.
