const socket = io();
const deviceInput = document.getElementById("device-id");
const connectionDot = document.getElementById("connection-dot");
const connectionText = document.getElementById("connection-text");
const deviceStatus = document.getElementById("device-status");
const relayState = document.getElementById("relay-state");
const relayButton = document.getElementById("relay-toggle");
const toast = document.getElementById("toast");
const MAX_POINTS = 30;
let currentRelayState = false;
let toastTimer;

const chart = new Chart(document.getElementById("sensor-chart"), {
  type: "line",
  data: {
    labels: [],
    datasets: [
      {
        label: "Suhu (°C)",
        data: [],
        borderColor: "#ff9a76",
        backgroundColor: "#ff9a7618",
        pointBackgroundColor: "#ff9a76",
        yAxisID: "temperature",
        tension: 0.35,
        fill: true,
      },
      {
        label: "Kelembapan (%)",
        data: [],
        borderColor: "#70bafa",
        backgroundColor: "#70bafa12",
        pointBackgroundColor: "#70bafa",
        yAxisID: "humidity",
        tension: 0.35,
        fill: true,
      },
    ],
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { intersect: false, mode: "index" },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#111b29",
        borderColor: "#34465b",
        borderWidth: 1,
        titleColor: "#eaf2ff",
        bodyColor: "#aebbd0",
      },
    },
    scales: {
      x: { grid: { color: "#29384a" }, ticks: { color: "#718198", maxTicksLimit: 8 } },
      temperature: {
        type: "linear",
        position: "left",
        grid: { color: "#29384a" },
        ticks: { color: "#ff9a76" },
      },
      humidity: {
        type: "linear",
        position: "right",
        min: 0,
        max: 100,
        grid: { drawOnChartArea: false },
        ticks: { color: "#70bafa" },
      },
    },
  },
});

function selectedDevice(deviceId) {
  return deviceInput.value.trim() === deviceId;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function renderRelay(state) {
  currentRelayState = state;
  relayState.textContent = state ? "ON" : "OFF";
  relayState.style.color = state ? "#49d7a1" : "#c2ccda";
  relayButton.textContent = state ? "Matikan relay" : "Nyalakan relay";
}

socket.on("connect", () => {
  connectionText.textContent = "Terhubung ke dashboard";
});

socket.on("disconnect", () => {
  connectionDot.className = "dot offline";
  connectionText.textContent = "Dashboard terputus";
});

socket.on("mqtt-status", ({ connected }) => {
  connectionDot.className = connected ? "dot online" : "dot offline";
  connectionText.textContent = connected ? "Broker MQTT terhubung" : "Broker MQTT terputus";
  relayButton.disabled = !connected;
});

socket.on("telemetry", (data) => {
  if (!selectedDevice(data.deviceId)) return;

  document.getElementById("temperature").textContent = data.temperature.toFixed(1);
  document.getElementById("humidity").textContent = data.humidity.toFixed(0);
  deviceStatus.textContent = "Perangkat online";
  deviceStatus.style.color = "#49d7a1";
  document.getElementById("last-updated").textContent =
    `Diperbarui ${new Date(data.receivedAt).toLocaleTimeString("id-ID")}`;

  chart.data.labels.push(new Date(data.receivedAt).toLocaleTimeString("id-ID"));
  chart.data.datasets[0].data.push(data.temperature);
  chart.data.datasets[1].data.push(data.humidity);
  if (chart.data.labels.length > MAX_POINTS) {
    chart.data.labels.shift();
    chart.data.datasets.forEach((dataset) => dataset.data.shift());
  }
  chart.update("none");
});

socket.on("device-status", ({ deviceId, status }) => {
  if (!selectedDevice(deviceId)) return;
  const online = status === "online";
  deviceStatus.textContent = online ? "Perangkat online" : "Perangkat offline";
  deviceStatus.style.color = online ? "#49d7a1" : "#ef6d77";
});

socket.on("relay-state", ({ deviceId, state }) => {
  if (selectedDevice(deviceId)) renderRelay(state);
});

relayButton.addEventListener("click", () => {
  relayButton.disabled = true;
  socket.emit(
    "relay-command",
    { deviceId: deviceInput.value.trim(), state: !currentRelayState },
    (result) => {
      relayButton.disabled = false;
      if (!result || !result.ok) {
        showToast((result && result.error) || "Gagal mengirim perintah.");
        return;
      }
      showToast("Perintah dikirim. Menunggu konfirmasi perangkat...");
    },
  );
});
