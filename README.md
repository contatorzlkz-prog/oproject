# Piano Studio

Aplicativo local que transforma músicas MP3/WAV em uma interpretação de Grand Piano e exporta MP3, MIDI e MP4 sincronizado.

## V0.5.3

A V0.5 mudou a ordem do processamento: a mixagem é separada primeiro e as notas são identificadas depois, em cada faixa. A V0.5.3 troca o wrapper genérico pelo uso direto do Demucs e melhora a compatibilidade com CPUs antigas.

- Separa voz, bateria, baixo e acompanhamento.
- Usa a faixa vocal como fonte de melodia; a voz original não entra no piano final.
- Identifica as notas do acompanhamento para construir acordes e linhas adicionais.
- Analisa o baixo em separado para preservar as notas graves.
- Usa a bateria como referência rítmica, sem transformar batidas em notas de piano.
- Detecta notas por modelo neural e aplica uma etapa de correção baseada nas evidências do próprio áudio: pode descartar notas duvidosas, corrigir início/fim e recuperar notas omitidas.
- Consolida as notas das fontes em uma única execução polifônica de Grand Piano.
- Mantém o modelo de quatro fontes `htdemucs_ft`, com uma passagem e sobreposição padrão de 25%.
- Combina notas de fontes diferentes quando elas representam o mesmo evento, preservando repetições reais detectadas dentro da mesma faixa.
- Notas recuperadas pelo corretor usam uma dinâmica de referência da própria faixa quando não existe uma nota original equivalente; não herdam a intensidade de outro pitch por proximidade de tempo.
- Refaz o visualizador do MP4 com barras alinhadas às teclas reais, teclado completo de 88 teclas, 30 fps e uma paleta azul discreta sem rótulos repetidos sobre cada nota.
- Mantém as saídas MP3, MIDI e MP4 vertical 9:16 ou horizontal 16:9.
- Confere MIDI, presença de áudio audível, duração, codecs, sincronização, 48 kHz estéreo, resolução e 30 fps antes de liberar os downloads. Arquivos reprovados não são marcados como concluídos.

### Correções da V0.5.3

- Remove `audio-separator[cpu]` e usa diretamente a API do Demucs. O Piano Studio só precisava da separação Demucs em quatro faixas, não das outras arquiteturas que o pacote genérico instala.
- Evita baixar a cadeia de ferramentas ONNX que não é usada por este pipeline.
- Mantém o modelo `htdemucs_ft` e usa uma passagem de deslocamento com sobreposição padrão de 25%, evitando multiplicar o tempo de CPU com seis passagens.
- Detecta CPUs sem recursos vetoriais modernos e desativa oneDNN para usar os kernels nativos do PyTorch. Se outro CPU ainda apresentar erro de criação de primitive, o separador tenta novamente uma vez sem oneDNN.
- Faz o download dos pesos do Demucs e do Dettato no CMD, antes de abrir a interface. Um teste sintético curto verifica que as quatro faixas podem ser geradas.
- Salva o traceback completo de cada conversão em `data/jobs/<id>/pipeline-error.log`; em caso de falha, a interface oferece um link para esse diagnóstico.
- O script de preparação adiciona explicitamente a raiz do projeto a `sys.path`, então consegue importar `piano_engine` mesmo quando iniciado como `python scripts\\prepare_models.py`.
- Um teste executa o bootstrap a partir de uma pasta de trabalho externa para impedir que o erro `No module named 'piano_engine'` volte.
- O inicializador verifica dependências, imports e testes antes de iniciar o aplicativo.

Ao atualizar uma instalação anterior, extraia os arquivos novos sobre a pasta do projeto e execute o BAT atualizado. O ambiente `.venv` existente é reaproveitado; o instalador remove o Audio Separator e os componentes ONNX antigos, instala Demucs diretamente e prepara os modelos pelo CMD.
 
### Modelos e processamento local

A separação usa a API do pacote `demucs` 4.1.0 diretamente com o modelo `htdemucs_ft`, que gera quatro faixas independentes. A API oficial recebe um callback por bloco de processamento e esse progresso é refletido na interface.

A detecção usa o transcritor neural Dettato 2.0.1, incluindo os dois estágios necessários para detectar e corrigir eventos de notas. O agrupador que tenta adivinhar o instrumento de origem não é usado: o objetivo é reunir todas as notas musicais em um único piano, não rotular guitarra, teclado ou outros instrumentos.

O processamento roda localmente por CPU e não exige API paga. Na primeira execução, o inicializador baixa os pesos do Demucs para `.tools/demucs` e os modelos de Dettato para `.tools/huggingface`. Depois, esses arquivos são reutilizados. PyTorch e os pesos neurais continuam sendo componentes grandes e necessários; o wrapper genérico e a cadeia ONNX de arquiteturas não utilizadas foram removidos. O modelo `htdemucs_ft` é mais pesado que o `htdemucs` base; foi mantido para priorizar a separação em vez de reduzir ao máximo o tamanho do download.

### Instalação no Windows

1. Extraia o ZIP do repositório.
2. Execute `INICIAR-PIANO-STUDIO.bat`.
3. O inicializador prepara Python 3.12, dependências, FFmpeg, FluidSynth, SoundFont e os modelos de separação/detecção. O primeiro teste de quatro faixas roda no CMD antes de abrir a interface.
4. Abra `http://127.0.0.1:8765`.

Os arquivos enviados e as quatro faixas separadas ficam em `data/jobs`. Os modelos e dependências ficam em `.tools`. Nenhuma música enviada pelo usuário é incorporada ao repositório. O áudio de teste do inicializador é sintético, temporário e removido ao final.

### Testes

Execute no terminal do projeto:

```bat
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Os testes offline cobrem perfis de detecção, fusão de notas entre faixas, correção de tempo, integração Demucs simulada, fallback de CPU antiga, estrutura MIDI e verificações de exportação. O GitHub Actions executa essa suíte em cada push. Esses testes sintéticos não substituem a avaliação auditiva com músicas reais.

### Limitações

Separação de fontes e reconhecimento de notas são estimativas. Vazamento entre faixas, notas omitidas, notas adicionais, oitavas incorretas e pequenas diferenças de tempo ainda podem ocorrer, especialmente em gravações comprimidas ou com instrumentos sobrepostos. A validação automática detecta falhas estruturais de arquivo e sincronização, mas não consegue julgar sozinha se cada nota soa musicalmente correta. Não há promessa de transcrição perfeita.

## Próximas versões

- **V0.6:** reorganização da interface em etapas, animações discretas e escolha de saída MP3/MP4/MIDI/WAV.
- **V0.7:** auditoria completa dos sistemas, testes com diferentes estilos e priorização das correções restantes.

Versão atual: `0.5.3`.
