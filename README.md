# Piano Studio

Aplicativo local que converte músicas MP3/WAV em uma interpretação de Grand Piano e exporta MIDI, MP3 e MP4 sincronizado.

## V0.5.9 — Harmonic Foundation V2

A análise agora estima tonalidade global e progressão de tríades com cromagrama, modelos de acordes maior/menor/diminuto e decodificação Viterbi para penalizar trocas de acorde sem sentido a cada quadro. A engine usa a progressão como base: filtra detecções fracas fora do acorde, preserva passagens diatônicas bem sustentadas e constrói voicings de piano com condução de vozes, além de um baixo de fundamental por acorde. A geração da base é limitada ao perfil completo; perfis focados continuam sem adicionar acompanhamento artificial.

A base é uma estimativa harmônica da mixagem, não uma separação de instrumentos. Em gravações ambíguas, a tonalidade/acorde pode ser incerto e a engine pode errar a progressão.

## V0.5.8 — Rastreamento temporal e estabilidade musical

A etapa de seleção agora usa histerese temporal baseada no histórico recente de cada nota, unindo pequenas falhas somente quando os dois lados mantêm evidência suficiente. Eventos curtos e fracos são filtrados com um limiar de confiança mais alto, enquanto ataques curtos e fortes continuam sendo preservados. A trilha de baixo usa um critério de confiança mais rigoroso para eventos curtos.

## V0.5.7 — Redução de notas falsas por harmônicos

A análise agora verifica um conjunto maior de intervalos harmônicos e considera a fundamental antes de limitar a polifonia. Isso reduz casos em que parciais fortes de uma voz são interpretadas como várias notas independentes. A engine continua analisando a mixagem completa: não é um separador de voz e não consegue distinguir perfeitamente uma nota real de um harmônico coincidente.

## V0.5.6 — Prévia MP3 e exportação MP4 em duas etapas

A conversão não depende mais de modelos neurais pré-treinados. O Piano Studio analisa a mixagem original com uma engine própria de processamento digital de sinais (DSP).

- Calcula o espectrograma por FFT em blocos.
- Separa componentes harmônicos e transientes com HPSS e filtros de mediana.
- Calcula saliência de notas a partir da fundamental e de seus harmônicos.
- Rastreia melodia, notas de acompanhamento, acordes e baixo simultaneamente.
- Cobre o registro médio (G3-B3) e estende a análise de baixo até E1.
- Usa continuidade entre quadros para reduzir oscilações em notas sustentadas.
- Aceita notas melódicas curtas a partir de aproximadamente 85 ms e reduz o corte relativo para preservar vozes menos intensas.
- Registra uma estimativa relativa de confiança por nota para diagnóstico e etapas futuras.
- Detecta ataques/transientes rítmicos sem convertê-los automaticamente em notas de piano.
- Converte os eventos detectados em uma única execução MIDI de Grand Piano.
- Gera e valida o MP3 primeiro, liberando a prévia para audição antes da renderização do MP4.
- Só inicia o vídeo quando o usuário aciona "Gerar vídeo · MP4".
- Corta a cauda de reverberação do SoundFont na duração exata da música de origem.
- Renderiza MP4 vertical 9:16 ou horizontal 16:9 usando apenas eventos de notas visíveis em cada janela de quadro.
- Confere MIDI, codecs, níveis de áudio, duração, sincronização, resolução e taxa de quadros antes de liberar os arquivos.
- Processa em blocos e atualiza o progresso durante o espectrograma, HPSS, saliência e rastreamento de notas.

### O que foi removido

- Demucs e o modelo `htdemucs_ft`.
- Dettato e seus modelos de detecção/correção.
- PyTorch, torchaudio, Audio Separator e componentes ONNX.
- O download inicial de pesos neurais e a rotina de teste de modelos.

O inicializador remove essas dependências e os caches antigos `.tools/demucs`, `.tools/huggingface` e `.tools/audio-separator-models` para recuperar espaço no ambiente da instalação anterior.

### Como a engine funciona

O áudio original é decodificado para mono em 11.025 Hz para a etapa de análise. Um espectrograma de 4.096 amostras com avanço de 256 amostras descreve a energia ao longo do tempo. A etapa HPSS usa persistência temporal para destacar harmônicos e filtros ao longo da frequência para reduzir transientes. A seguir, a engine compara a energia das fundamentais e dos harmônicos esperados de cada nota MIDI, seleciona candidatos polifônicos, aplica continuidade temporal entre quadros e transforma sequências estáveis em eventos com início, duração, velocity e confiança relativa.

A análise é nossa e roda localmente com NumPy e SciPy. Não usa API paga nem baixa arquivos de modelos. As bibliotecas básicas, FFmpeg, FluidSynth e o SoundFont continuam sendo dependências de execução.

### Limitação técnica importante

A engine atual analisa a mixagem inteira. Ela **não separa voz, baixo, bateria e instrumentos em stems isolados**. HPSS separa características harmônicas e percussivas, não fontes individuais. Quando voz, guitarra, sintetizador e outros instrumentos tocam notas sobrepostas, suas frequências podem se misturar e causar notas ausentes ou adicionais. A meta desta etapa é gerar uma interpretação de piano útil sem exigir modelos pesados; não é prometer separação perfeita ou transcrição nota a nota em qualquer música.

## Instalação no Windows

1. Extraia o ZIP do repositório.
2. Execute `INICIAR-PIANO-STUDIO.bat`.
3. O inicializador prepara Python 3.12 e somente as bibliotecas usadas pela engine própria.
4. FFmpeg, FluidSynth e o SoundFont são verificados/preparados pelo inicializador.
5. Abra `http://127.0.0.1:8765`.

A primeira instalação ainda baixa componentes básicos de áudio, mas não baixa modelos de IA nem pesos de centenas de megabytes. Em atualizações de instalações anteriores, o BAT desinstala os pacotes neurais antigos e remove seus caches.

Os arquivos enviados e os resultados ficam em `data/jobs`. Nenhuma música do usuário é adicionada ao repositório.

## Dependências Python

O conjunto de runtime foi reduzido para:

- FastAPI e Uvicorn para a interface local.
- NumPy e SciPy para análise espectral.
- Pillow para renderização do visualizador.
- Mido para gerar MIDI.

Não há PyTorch, Demucs, Dettato, torchaudio, Audio Separator ou ONNX no fluxo de execução.

## Testes

Execute:

```bat
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Os testes sintéticos verificam detecção polifônica de acordes e baixo simultâneos, geração MIDI, validação de áudio/vídeo e importação do aplicativo sem módulos neurais. Eles verificam a estrutura e os casos controlados; a precisão musical ainda precisa ser avaliada com músicas reais de estilos e mixagens diferentes.

## Próximas versões

- **V0.6:** reorganização da interface em etapas, animações discretas e escolha de saída MP3/MP4/MIDI/WAV.
- **V0.7:** auditoria dos sistemas, avaliação com diferentes estilos e priorização das correções restantes.

Versão atual: `0.5.9`.
