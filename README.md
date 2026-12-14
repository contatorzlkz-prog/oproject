# Piano Studio

Aplicativo local que transforma músicas MP3/WAV em uma interpretação de Grand Piano, com exportação em MP3, MIDI e MP4.

## V0.5.0

A V0.5 muda a ordem do processamento: em vez de tentar reconhecer tudo na mixagem original, primeiro separa as fontes e depois identifica as notas em cada faixa.

- Separa quatro partes: voz, bateria, baixo e acompanhamento.
- Usa a faixa vocal apenas como referência para extrair a melodia; a voz original não entra no piano final.
- Analisa o acompanhamento para detectar harmonia e notas adicionais.
- Analisa o baixo separadamente para preservar a linha grave.
- Usa a bateria como referência de ataques rítmicos, sem transformar batidas em notas aleatórias.
- Consolida as notas em uma execução polifônica de Grand Piano.
- Mantém a exportação MP3, MIDI e MP4 vertical 9:16 ou horizontal 16:9.
- Confere se o MIDI contém notas válidas, se o MP3 tem áudio audível e duração coerente e se o MP4 contém vídeo H.264 e áudio AAC no formato solicitado. Arquivos reprovados na conferência não são liberados para download.

### Separação e primeira execução

A separação usa o pacote `audio-separator[cpu]` 0.49.1 e o modelo Demucs `htdemucs_ft.yaml`, que produz as quatro faixas. O pacote roda localmente por CPU; não exige API paga.

Na primeira conversão, o modelo precisa ser baixado. Ele fica em `.tools/audio-separator-models` e é reutilizado nas próximas conversões. A primeira instalação também baixa as dependências de processamento de áudio e PyTorch; pode levar tempo e ocupar bastante espaço.

## Instalação no Windows

1. Extraia o ZIP do repositório.
2. Execute `INICIAR-PIANO-STUDIO.bat`.
3. O inicializador prepara Python 3.12, dependências, o separador de áudio, FFmpeg, FluidSynth e o SoundFont.
4. Abra o aplicativo em `http://127.0.0.1:8765`.

Os arquivos enviados e as faixas separadas ficam em `data/jobs`. Dependências e modelos ficam na pasta local `.tools`. Nenhuma música enviada pelo usuário é incorporada ao repositório.

## Testes

Execute no terminal do projeto:

```bat
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Os testes cobrem a detecção por perfil, combinação de notas entre fontes, retorno das quatro faixas, estrutura MIDI e verificações básicas de exportação. Eles não substituem a avaliação auditiva com músicas reais.

## Limitações conhecidas

Separação de fontes e reconhecimento de notas são estimativas: vazamento entre faixas, notas omitidas, oitavas incorretas e pequenas diferenças de tempo ainda podem ocorrer, especialmente em gravações muito comprimidas ou com instrumentos sobrepostos. O sistema não promete uma transcrição perfeita para todas as músicas. A validação automática detecta falhas estruturais de arquivo e duração, mas não substitui ouvir o resultado.

## Próximas versões

- **V0.6:** reorganização da interface em etapas, design, animações discretas e escolha de formato MP3/MP4/MIDI/WAV.
- **V0.7:** auditoria geral dos sistemas, testes com diferentes estilos e priorização das correções restantes.

Versão atual: `0.5.0`.
