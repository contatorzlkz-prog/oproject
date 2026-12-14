const fileInput = document.getElementById("audioFile");
const dropzone = document.getElementById("dropzone");
const fileCard = document.getElementById("fileCard");
const fileName = document.getElementById("fileName");
const fileMeta = document.getElementById("fileMeta");
const fileType = document.querySelector(".file-type");
const removeFile = document.getElementById("removeFile");
const analyzeButton = document.getElementById("analyzeButton");
const progressPercent = document.getElementById("progressPercent");
const progressBar = document.getElementById("progressBar");
const progressMessage = document.getElementById("progressMessage");
const progressTitle = document.getElementById("progressTitle");
const resultBox = document.getElementById("resultBox");
const resultStats = document.getElementById("resultStats");
const resultTitle = document.getElementById("resultTitle");
const generateVideoButton = document.getElementById("generateVideoButton");
const downloadMidi = document.getElementById("downloadMidi");
const downloadAudio = document.getElementById("downloadAudio");
const downloadVideo = document.getElementById("downloadVideo");
const audioPlayer = document.getElementById("audioPlayer");
const videoPlayer = document.getElementById("videoPlayer");
const visualizerPlaceholder = document.getElementById("visualizerPlaceholder");
const errorBox = document.getElementById("errorBox");
const previewFormat = document.getElementById("previewFormat");
const steps = Array.from(document.querySelectorAll(".step"));

let selectedFile = null;
let selectedFormat = "9:16";
let activeJob = null;
let currentJobId = null;
let pollTimer = null;
let lastRenderedProgress = "";

const formatButtons = Array.from(document.querySelectorAll(".format-option"));
formatButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedFormat = button.dataset.format;
    formatButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle("selected", active);
      item.setAttribute("aria-pressed", String(active));
    });
    previewFormat.textContent = selectedFormat;
  });
});

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function showError(message, logUrl = null) {
  errorBox.replaceChildren(document.createTextNode(message));
  if (logUrl) {
    errorBox.appendChild(document.createElement("br"));
    const link = document.createElement("a");
    link.href = logUrl;
    link.textContent = "Abrir diagnóstico completo";
    link.target = "_blank";
    link.rel = "noopener";
    errorBox.appendChild(link);
  }
  errorBox.classList.remove("hidden");
}

function clearMessages() {
  errorBox.classList.add("hidden");
  resultBox.classList.add("hidden");
}

function chooseFile(file) {
  if (!file) return;
  const extension = file.name.toLowerCase().split(".").pop();
  if (!["mp3", "wav"].includes(extension)) {
    showError("Escolha um arquivo MP3 ou WAV.");
    return;
  }
  if (file.size > 100 * 1024 * 1024) {
    showError("O arquivo ultrapassa o limite de 100 MB.");
    return;
  }
  selectedFile = file;
  currentJobId = null;
  fileName.textContent = file.name;
  fileType.textContent = extension.toUpperCase();
  fileMeta.textContent = formatBytes(file.size) + " · pronto para analisar";
  fileCard.classList.remove("hidden");
  dropzone.classList.add("hidden");
  analyzeButton.disabled = false;
  analyzeButton.querySelector("span:first-child").textContent = "Converter para piano";
  clearMessages();
  resetProgress();
}

function clearFile() {
  selectedFile = null;
  fileInput.value = "";
  fileCard.classList.add("hidden");
  dropzone.classList.remove("hidden");
  analyzeButton.disabled = true;
  analyzeButton.querySelector("span:first-child").textContent = "Converter para piano";
  resetProgress();
}

function resetProgress() {
  clearTimeout(pollTimer);
  pollTimer = null;
  lastRenderedProgress = "";
  clearMessages();
  audioPlayer.pause();
  audioPlayer.removeAttribute("src");
  audioPlayer.load();
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.load();
  videoPlayer.classList.add("hidden");
  visualizerPlaceholder.classList.remove("hidden");
  generateVideoButton.classList.add("hidden");
  generateVideoButton.disabled = false;
  generateVideoButton.textContent = "Gerar vídeo · MP4 →";
  currentJobId = null;
  progressPercent.textContent = "0%";
  progressBar.style.width = "0%";
  progressTitle.textContent = "Etapas da conversão";
  progressMessage.textContent = "Selecione uma música para começar.";
  steps.forEach((step) => step.classList.remove("active", "done", "error"));
}

dropzone.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => chooseFile(fileInput.files[0]));
removeFile.addEventListener("click", clearFile);

["dragenter", "dragover"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragover");
  });
});
["dragleave", "drop"].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragover");
  });
});
dropzone.addEventListener("drop", (event) => chooseFile(event.dataTransfer.files[0]));

const stageOrder = ["decode", "analysis", "midi", "synth", "video", "completed"];

function setResultLinks(job) {
  if (job.download_url) downloadMidi.href = job.download_url;
  if (job.audio_url) {
    downloadAudio.href = job.audio_url;
    if (audioPlayer.dataset.sourceUrl !== job.audio_url) {
      audioPlayer.dataset.sourceUrl = job.audio_url;
      audioPlayer.src = job.audio_url;
      audioPlayer.load();
    }
  }
  downloadVideo.classList.toggle("hidden", !job.video_url);
  if (job.video_url) {
    downloadVideo.href = job.video_url;
    videoPlayer.src = job.video_url;
    videoPlayer.classList.toggle("landscape", job.format === "16:9");
    videoPlayer.classList.remove("hidden");
    visualizerPlaceholder.classList.add("hidden");
    videoPlayer.load();
  }
}

function applyProgress(job) {
  const percent = Math.max(0, Math.min(100, Number(job.percent || 0)));
  progressPercent.textContent = percent + "%";
  progressBar.style.width = percent + "%";
  const signature = [job.status, job.stage, percent, job.message].join("|");
  if (signature !== lastRenderedProgress) {
    lastRenderedProgress = signature;
    progressMessage.textContent = job.message || "Processando...";
    progressTitle.textContent = job.status === "completed" ? "Conversão concluída" : "Análise em andamento";
  }

  const visibleStage = job.status === "preview_ready" ? "synth"
    : (job.status === "video_error" ? "video" : (job.status === "error" ? (job.failed_stage || "analysis") : job.stage));
  const activeIndex = stageOrder.indexOf(visibleStage);
  const failedIndex = activeIndex;
  steps.forEach((step) => {
    const index = stageOrder.indexOf(step.dataset.step);
    step.classList.remove("active", "done", "error");
    if (["error", "video_error"].includes(job.status) && index === Math.max(0, failedIndex)) {
      step.classList.add("error");
    } else if (activeIndex >= 0 && index < activeIndex) {
      step.classList.add("done");
    } else if (activeIndex >= 0 && index === activeIndex) {
      step.classList.add(["completed", "preview_ready"].includes(job.status) ? "done" : "active");
    }
  });

  if (job.result && job.audio_url && job.download_url) {
    const result = job.result;
    resultStats.textContent =
      result.duration + " s · " + result.melody_notes + " notas de melodia/harmonia · " +
      result.bass_notes + " notas de baixo\n" +
      "Média de notas simultâneas: " + result.average_simultaneous_notes + "\n" +
      (result.harmony && result.harmony.key
        ? "Base harmônica: " + result.harmony.key + " " + result.harmony.mode +
          (result.harmony.progression && result.harmony.progression.length
            ? " · " + result.harmony.progression.slice(0, 6).join(" · ")
            : "")
        : "Base harmônica não identificada") + "\n" +
      (result.analysis_engine || "Engine DSP própria") + " · sem modelos externos";
    setResultLinks(job);
    resultBox.classList.remove("hidden");
    resultTitle.textContent = job.status === "completed" ? "MP4 pronto" : "Prévia MP3 pronta";
  }

  generateVideoButton.classList.toggle(
    "hidden",
    !["preview_ready", "video_error"].includes(job.status)
  );

  if (job.status === "preview_ready") {
    progressTitle.textContent = "Prévia de áudio pronta";
    progressMessage.textContent = "Ouça o MP3. Quando estiver satisfeito, gere o MP4.";
    progressPercent.textContent = "100%";
    progressBar.style.width = "100%";
    generateVideoButton.disabled = false;
    generateVideoButton.textContent = "Gerar vídeo · MP4 →";
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:first-child").textContent = "Nova conversão";
  } else if (job.status === "video_processing") {
    progressTitle.textContent = "Gerando MP4";
    generateVideoButton.disabled = true;
    generateVideoButton.textContent = "Gerando MP4...";
    analyzeButton.disabled = true;
  } else if (job.status === "video_error") {
    showError(
      job.message || "Não foi possível concluir o MP4.",
      job.error_log_url || null
    );
    resultTitle.textContent = "Prévia disponível · MP4 não concluído";
    generateVideoButton.disabled = false;
    generateVideoButton.textContent = "Tentar gerar MP4 novamente →";
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:first-child").textContent = "Nova conversão";
  }

  if (job.status === "error") {
    showError(
      job.message || "Não foi possível concluir a conversão.",
      job.error_log_url || null
    );
    if (job.audio_url || job.download_url) {
      setResultLinks(job);
      resultBox.classList.remove("hidden");
      resultStats.textContent = "O áudio de piano foi gerado, mas o vídeo não foi concluído.";
    }
    progressTitle.textContent = "A conversão não foi concluída";
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:first-child").textContent = "Tentar novamente";
  } else if (job.status === "completed") {
    progressTitle.textContent = "Piano e MP4 prontos";
    resultTitle.textContent = "MP4 pronto";
    generateVideoButton.classList.add("hidden");
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:first-child").textContent = "Nova conversão";
  }
}

async function pollJob(jobId) {
  try {
    const response = await fetch("/api/jobs/" + jobId);
    const job = await response.json();
    if (!response.ok) throw new Error(job.detail || "Falha ao consultar o progresso.");
    applyProgress(job);
    if (["preview_ready", "completed", "error", "video_error"].includes(job.status)) {
      clearTimeout(pollTimer);
      pollTimer = null;
      activeJob = null;
    } else {
      pollTimer = setTimeout(() => pollJob(jobId), 1400);
    }
  } catch (error) {
    clearTimeout(pollTimer);
    pollTimer = null;
    activeJob = null;
    showError(error.message);
    analyzeButton.disabled = false;
  }
}

analyzeButton.addEventListener("click", async () => {
  if (!selectedFile || activeJob) return;
  clearMessages();
  resetProgress();
  analyzeButton.disabled = true;
  analyzeButton.querySelector("span:first-child").textContent = "Enviando áudio...";
  progressTitle.textContent = "Preparando análise";
  progressMessage.textContent = "Enviando o arquivo para o motor local.";

  const formData = new FormData();
  formData.append("file", selectedFile);
  formData.append("output_format", selectedFormat);

  try {
    const response = await fetch("/api/jobs", { method: "POST", body: formData });
    const job = await response.json();
    if (!response.ok) throw new Error(job.detail || "Não foi possível iniciar a análise.");
    activeJob = job.id;
    currentJobId = job.id;
    applyProgress(job);
    analyzeButton.querySelector("span:first-child").textContent = "Processando...";
    pollJob(job.id);
  } catch (error) {
    showError(error.message);
    progressTitle.textContent = "Não foi possível iniciar";
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:first-child").textContent = "Tentar novamente";
  }
});

generateVideoButton.addEventListener("click", async () => {
  if (!currentJobId || activeJob) return;
  generateVideoButton.disabled = true;
  generateVideoButton.textContent = "Iniciando MP4...";
  try {
    const response = await fetch("/api/jobs/" + currentJobId + "/video", { method: "POST" });
    const job = await response.json();
    if (!response.ok) throw new Error(job.detail || "Não foi possível iniciar o MP4.");
    activeJob = currentJobId;
    applyProgress(job);
    pollJob(currentJobId);
  } catch (error) {
    showError(error.message);
    generateVideoButton.disabled = false;
    generateVideoButton.textContent = "Tentar gerar MP4 novamente →";
  }
});

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) throw new Error("offline");
  } catch (error) {
    progressMessage.textContent = "O serviço local ainda não está conectado. Execute o inicializador do Piano Studio.";
  }
}
checkHealth();
