# RONIN — Estado da integração

## Build atual

Primeira fatia jogável integrada, executada no navegador com Canvas 2D e módulos locais.

## Integrado e verificado

- Tela inicial: navegação por teclado/mouse, configurações, créditos e transição de tinta.
- Personagem: sprite-bank real 96×96, 13 animações / 72 quadros, facing esquerda/direita.
- Mundo: parallax de seis camadas, câmera horizontal e área percorrível.
- Assets: 53 sprites / 79 frames; plataformas e decoração desenhadas pela API da biblioteca.
- Clima único: chuva em três planos, goteiras, colisões com superfícies, respingos, poças e névoa; usado no menu e no gameplay sem criar outra instância.
- Gameplay: movimentação, pulo, gravidade, aterrissagem em plataformas, dash, rolagem, katana, kunai e efeitos elétricos.
- Interação contextual com altar, regiões e prompt E.
- HUD modular: vida, arma, região, prompt, pausa, configurações e callback para voltar ao título.
- Salvamento local da posição para habilitar Continuar.

## Testes automatizados desta integração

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