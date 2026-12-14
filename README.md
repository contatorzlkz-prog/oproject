# Piano Studio

Aplicativo local que transforma músicas MP3/WAV em uma interpretação de Grand Piano e exporta MP3, MIDI e MP4 sincronizado.

## V0.5.2

A V0.5 mudou a ordem do processamento: a mixagem é separada primeiro e as notas são identificadas depois, em cada faixa. A V0.5.2 corrige o conflito de dependências que impedia a instalação no Windows.

- Separa voz, bateria, baixo e acompanhamento.
- Usa a faixa vocal como fonte de melodia; a voz original não entra no piano final.
- Identifica as notas do acompanhamento para construir acordes e linhas adicionais.
- Analisa o baixo em separado para preservar as notas graves.
- Usa a bateria como referência rítmica, sem transformar batidas em notas de piano.
- Detecta notas por modelo neural e aplica uma etapa de correção baseada nas evidências do próprio áudio: pode descartar notas duvidosas, corrigir início/fim e recuperar notas omitidas.
- Consolida as notas das fontes em uma única execução polifônica de Grand Piano.
- Prioriza a qualidade da separação sobre a velocidade: seis deslocamentos de análise e 40% de sobreposição no modelo Demucs.
- Combina notas de fontes diferentes quando elas representam o mesmo evento, preservando repetições reais detectadas dentro da mesma faixa.
- Notas recuperadas pelo corretor usam uma dinâmica de referência da própria faixa quando não existe uma nota original equivalente; não herdam a intensidade de outro pitch por proximidade de tempo.
- Refaz o visualizador do MP4 com barras alinhadas às teclas reais, teclado completo de 88 teclas, 30 fps e uma paleta azul discreta sem rótulos repetidos sobre cada nota.
- Mantém as saídas MP3, MIDI e MP4 vertical 9:16 ou horizontal 16:9.
- Confere MIDI, presença de áudio audível, duração, codecs, sincronização, 48 kHz estéreo, resolução e 30 fps antes de liberar os downloads. Arquivos reprovados não são marcados como concluídos.

### Correções da V0.5.2

- Inclui `audioread` 3.1.x explicitamente. O Audio Separator 0.49.1 importa esse módulo, mas a sua metadata não o instala automaticamente; no Python 3.12, a importação falhava mesmo depois de `pip check` passar.
- O inicializador importa `audioread` e o pacote do separador no teste inicial para detectar essa falha antes de abrir o app.

- Atualiza NumPy para 2.2.6, exigido pelo Audio Separator 0.49.1, e SciPy para uma faixa compatível (1.13 ou superior e anterior à 2.0).
- O inicializador verifica as dependências com `pip check`, importa os módulos necessários e roda os testes internos antes de abrir o aplicativo.
- Os testes automatizados rodam em Windows e Linux com Python 3.12 e NumPy 2.
- Um job separado valida a resolução do conjunto completo de dependências no Windows sem instalar os pacotes pesados.

Ao atualizar uma instalação V0.5.0, extraia os arquivos novos sobre a pasta do projeto e execute o BAT atualizado. O ambiente `.venv` existente é reaproveitado; o pip ajusta as versões conforme o novo `requirements.txt`.

### Modelos e processamento local

A separação usa `audio-separator[cpu]` com o modelo Demucs `htdemucs_ft.yaml`, que gera quatro faixas.

A detecção usa o transcritor neural Dettato 2.0.1, incluindo os dois estágios necessários para detectar e corrigir eventos de notas. O agrupador que tenta adivinhar o instrumento de origem não é usado: o objetivo é reunir todas as notas musicais em um único piano, não rotular guitarra, teclado ou outros instrumentos.

O processamento roda localmente por CPU e não exige API paga. Na primeira execução, os pesos dos modelos são baixados e guardados em `.tools/huggingface`; depois são reutilizados. A primeira instalação também instala PyTorch e as dependências de áudio, então pode demorar e ocupar bastante espaço. As conversões podem ser lentas em processadores antigos.

### Instalação no Windows

1. Extraia o ZIP do repositório.
2. Execute `INICIAR-PIANO-STUDIO.bat`.
3. O inicializador prepara Python 3.12, dependências, separação, detecção, FFmpeg, FluidSynth e o SoundFont.
4. Abra `http://127.0.0.1:8765`.

Os arquivos enviados e as quatro faixas separadas ficam em `data/jobs`. Os modelos e dependências ficam em `.tools`. Nenhuma música enviada pelo usuário é incorporada ao repositório.

### Testes

Execute no terminal do projeto:

```bat
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Os testes offline cobrem perfis de detecção, fusão de notas entre faixas, correção de tempo, retorno das quatro faixas, estrutura MIDI e verificações de exportação. O GitHub Actions executa essa suíte em cada push. Esses testes sintéticos não substituem a avaliação auditiva com músicas reais.

### Limitações

Separação de fontes e reconhecimento de notas são estimativas. Vazamento entre faixas, notas omitidas, notas adicionais, oitavas incorretas e pequenas diferenças de tempo ainda podem ocorrer, especialmente em gravações comprimidas ou com instrumentos sobrepostos. A validação automática detecta falhas estruturais de arquivo e sincronização, mas não consegue julgar sozinha se cada nota soa musicalmente correta. Não há promessa de transcrição perfeita.

## Próximas versões

- **V0.6:** reorganização da interface em etapas, animações discretas e escolha de saída MP3/MP4/MIDI/WAV.
- **V0.7:** auditoria completa dos sistemas, testes com diferentes estilos e priorização das correções restantes.

Versão atual: `0.5.2`.
