# RONIN

RONIN está sendo reconstruído do zero em módulos pequenos. Esta revisão mantém somente a interface principal e uma página de prompts para desenvolver cada parte separadamente no Gemini.

## Estado atual
- **Interface preservada:** menu principal, configurações, créditos, HUD e pausa.
- **Prévia isolada:** o botão "Novo jogo" abre uma demonstração da interface, não uma fase jogável.
- **Gameplay antigo removido da árvore principal:** personagem antigo, física, cenário, parallax, clima, biblioteca/editor de assets e sistemas experimentais.
- **Sem dependências:** HTML, CSS e JavaScript nativos.
- **Prompts:** `prompts/index.html` contém 9 prompts focados. Cada um pede ao Gemini um único HTML independente com preview funcional.

## Executar
No Windows, abra `START-RONIN.bat`. Também é possível iniciar na pasta do projeto:

```bash
python -m http.server 8000
```

Acesse `http://127.0.0.1:8000`.

## Arquivos
- `index.html` — interface principal.
- `css/title-screen.css` — estilos do menu preservados.
- `css/interface.css` — responsividade, fundo provisório e correções de rolagem.
- `modules/hud/css/ronin-hud.css` — estilos do HUD e pausa.
- `js/interface.js` — interações da interface e prévia do HUD.
- `prompts/index.html` — biblioteca interativa para copiar prompts do Gemini.

## Sequência recomendada
1. Identidade visual do protagonista.
2. Animações do personagem.
3. Background e parallax.
4. Tileset e objetos.
5. Movimentação e física.
6. Combate e um inimigo.
7. Primeira área jogável.
8. HUD e efeitos.
9. Integração dos módulos aprovados.

**Regra do projeto:** cada parte deve ser criada, testada e aprovada em sua própria preview HTML antes de entrar no jogo principal. Não gerar o jogo inteiro em uma única resposta do Gemini.
