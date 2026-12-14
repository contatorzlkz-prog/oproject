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
const downloadMidi = document.getElementById("downloadMidi");
const downloadAudio = document.getElementById("downloadAudio");
const audioPlayer = document.getElementById("audioPlayer");
const errorBox = document.getElementById("errorBox");
const previewFormat = document.getElementById("previewFormat");
const visualizer = document.getElementById("visualizer");
const steps = Array.from(document.querySelectorAll(".step"));

let selectedFile = null;
let selectedFormat = "9:16";
let activeJob = null;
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
    visualizer.classList.toggle("landscape", selectedFormat === "16:9");
  });
});

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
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
  fileName.textContent = file.name;
  fileType.textContent = extension.toUpperCase();
  fileMeta.textContent = formatBytes(file.size) + " · pronto para analisar";
  fileCard.classList.remove("hidden");
  dropzone.classList.add("hidden");
  analyzeButton.disabled = false;
  clearMessages();
  resetProgress();
}

function clearFile() {
  selectedFile = null;
  fileInput.value = "";
  fileCard.classList.add("hidden");
  dropzone.classList.remove("hidden");
  analyzeButton.disabled = true;
  analyzeButton.querySelector("span:first-child").textContent = "Analisar música";
  resetProgress();
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function clearMessages() {
  errorBox.classList.add("hidden");
  resultBox.classList.add("hidden");
}

function resetProgress() {
  clearTimeout(pollTimer);
  pollTimer = null;
  lastRenderedProgress = "";
  clearMessages();
  audioPlayer.pause();
  audioPlayer.removeAttribute("src");
  audioPlayer.load();
  progressPercent.textContent = "0%";
  progressBar.style.width = "0%";
  progressTitle.textContent = "Etapas da conversão";
  progressMessage.textContent = "Quando você iniciar, vamos mostrar o que está acontecendo em cada etapa.";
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

const stageOrder = ["decode", "melody", "bass", "midi", "synth", "completed"];
const stageLabels = {
  queued: "Arquivo recebido. Preparando a análise.",
  decode: "Decodificando o áudio e preparando o sinal.",
  analysis: "Analisando o espectro da música.",
  melody: "Estimando a melodia principal e o contorno vocal.",
  bass: "Analisando o baixo e os impactos graves.",
  midi: "Organizando a melodia principal e o baixo.",
  synth: "Renderizando o Grand Piano e ajustando o volume final.",
  completed: "Análise concluída. O MIDI está pronto para revisão."
};

function applyProgress(job) {
  const percent = Math.max(0, Math.min(100, Number(job.percent || 0)));
  progressPercent.textContent = percent + "%";
  progressBar.style.width = percent + "%";
  const signature = [job.status, job.stage, percent, job.message].join("|");
  if (signature !== lastRenderedProgress) {
    lastRenderedProgress = signature;
    progressMessage.textContent = job.message || stageLabels[job.stage] || "Processando...";
    progressTitle.textContent = job.status === "completed" ? "Análise concluída" : "Análise em andamento";
  }

  const activeIndex = stageOrder.indexOf(job.stage);
  steps.forEach((step) => {
    const index = stageOrder.indexOf(step.dataset.step);
    step.classList.remove("active", "done", "error");
    if (job.status === "error" && step.dataset.step === "midi") {
      step.classList.add("error");
    } else if (activeIndex >= 0 && index < activeIndex) {
      step.classList.add("done");
    } else if (activeIndex >= 0 && index === activeIndex) {
      step.classList.add(job.status === "completed" ? "done" : "active");
    } else if (job.stage === "analysis" && (step.dataset.step === "melody" || step.dataset.step === "bass")) {
      step.classList.add("active");
    }
  });

  if (job.status === "completed" && job.result) {
    const result = job.result;
    const noteNames = (items) => Array.isArray(items) && items.length
      ? items.slice(0, 8).map((item) => item.note).join(", ")
      : "nenhuma nota detectada";
    resultStats.textContent =
      result.duration + " s · " + result.melody_notes + " notas de melodia · " +
      result.bass_notes + " notas de baixo\n" +
      "Melodia: " + noteNames(result.melody_preview) + "\n" +
      "Baixo: " + noteNames(result.bass_preview) + "\n" +
      "Cobertura melodia/baixo: " + Math.round((result.melody_coverage || 0) * 100) + "% / " + Math.round((result.bass_coverage || 0) * 100) + "%\n" +
      "Volume final: " + (result.audio_loudness || "-13 LUFS");
    downloadMidi.href = job.download_url;
    downloadAudio.href = job.audio_url;
    audioPlayer.src = job.audio_url;
    audioPlayer.load();
    resultBox.classList.remove("hidden");
    progressTitle.textContent = "Piano pronto";
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:first-child").textContent = "Analisar outra música";
  } else if (job.status === "error") {
    showError(job.message || "Não foi possível analisar este arquivo.");
    progressTitle.textContent = "A análise não foi concluída";
    analyzeButton.disabled = false;
  }
}

async function pollJob(jobId) {
  try {
    const response = await fetch("/api/jobs/" + jobId);
    const job = await response.json();
    if (!response.ok) throw new Error(job.detail || "Falha ao consultar o progresso.");
    applyProgress(job);
    if (job.status === "completed" || job.status === "error") {
      clearTimeout(pollTimer);
      pollTimer = null;
      activeJob = null;
    } else {
      pollTimer = setTimeout(() => pollJob(jobId), 1200);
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
    applyProgress(job);
    analyzeButton.querySelector("span:first-child").textContent = "Analisando...";
    pollJob(job.id);
  } catch (error) {
    showError(error.message);
    progressTitle.textContent = "Não foi possível iniciar";
    analyzeButton.disabled = false;
    analyzeButton.querySelector("span:first-child").textContent = "Tentar novamente";
  }
});

function buildKeyboard() {
  const keyboard = document.getElementById("keyboard");
  const names = ["C", "D", "E", "F", "G", "A", "B"];
  for (let index = 0; index < 21; index += 1) {
    const key = document.createElement("div");
    key.className = "white-key";
    key.textContent = names[index % names.length];
    if ([1, 2, 4, 5, 6].includes(index % 7)) {
      const black = document.createElement("span");
      black.className = "black-key";
      key.appendChild(black);
    }
    keyboard.appendChild(key);
  }
}
buildKeyboard();

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) throw new Error("offline");
  } catch (error) {
    progressMessage.textContent = "O serviço local ainda não está conectado. Inicie o app.py para processar arquivos.";
  }
}
checkHealth();
