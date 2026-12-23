const path = require("node:path");
const http = require("node:http");
const express = require("express");
const mqtt = require("mqtt");
const { Server } = require("socket.io");

const PORT = Number(process.env.PORT || 3000);
const MQTT_URL = process.env.MQTT_URL || "mqtt://localhost:1883";
const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer);
const latestTelemetry = new Map();
const latestRelayState = new Map();

app.use(express.static(path.join(__dirname, "public")));
app.use("/vendor", express.static(path.join(__dirname, "node_modules", "chart.js", "dist")));

const mqttClient = mqtt.connect(MQTT_URL, {
  reconnectPeriod: 2000,
  connectTimeout: 5000,
});

mqttClient.on("connect", () => {
  console.log(`Terhubung ke broker MQTT: ${MQTT_URL}`);
  mqttClient.subscribe("iot/+/telemetry", { qos: 0 });
  mqttClient.subscribe("iot/+/status", { qos: 0 });
  mqttClient.subscribe("iot/+/relay/state", { qos: 0 });
  io.emit("mqtt-status", { connected: true });
});

mqttClient.on("reconnect", () => {
  io.emit("mqtt-status", { connected: false });
});

mqttClient.on("offline", () => {
  io.emit("mqtt-status", { connected: false });
});

mqttClient.on("error", (error) => {
  console.error("Kesalahan koneksi MQTT:", error.message);
});

mqttClient.on("message", (topic, payload) => {
  const parts = topic.split("/");
  const deviceId = parts[1];
  const type = parts[2];
  const raw = payload.toString();

  if (!deviceId || !type) return;

  if (type === "telemetry") {
    try {
      const data = JSON.parse(raw);
      if (
        typeof data.temperature !== "number" ||
        typeof data.humidity !== "number"
      ) {
        throw new Error("Format telemetry tidak valid");
      }

      const telemetry = { deviceId, ...data, receivedAt: Date.now() };
      latestTelemetry.set(deviceId, telemetry);
      io.emit("telemetry", telemetry);
    } catch (error) {
      console.warn(`Mengabaikan telemetry tidak valid dari ${deviceId}:`, error.message);
    }
    return;
  }

  if (type === "status") {
    io.emit("device-status", { deviceId, status: raw });
    return;
  }

  if (type === "relay" && parts[3] === "state") {
    const state = raw === "ON";
    latestRelayState.set(deviceId, state);
    io.emit("relay-state", { deviceId, state });
  }
});

io.on("connection", (socket) => {
  socket.emit("mqtt-status", { connected: mqttClient.connected });
  for (const telemetry of latestTelemetry.values()) {
    socket.emit("telemetry", telemetry);
  }
  for (const [deviceId, state] of latestRelayState) {
    socket.emit("relay-state", { deviceId, state });
  }

  socket.on("relay-command", (request, acknowledge) => {
    const reply = typeof acknowledge === "function" ? acknowledge : () => {};
    const deviceId = request && request.deviceId;
    const state = request && request.state;

    if (
      typeof deviceId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,32}$/.test(deviceId) ||
      typeof state !== "boolean"
    ) {
      reply({ ok: false, error: "ID perangkat atau status relay tidak valid." });
      return;
    }
    if (!mqttClient.connected) {
      reply({ ok: false, error: "Broker MQTT belum terhubung." });
      return;
    }

    mqttClient.publish(
      `iot/${deviceId}/command/relay`,
      state ? "ON" : "OFF",
      { qos: 1, retain: false },
      (error) => {
        if (error) {
          reply({ ok: false, error: "Perintah relay gagal dikirim." });
          return;
        }
        reply({ ok: true });
      },
    );
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Dashboard tersedia di http://localhost:${PORT}`);
});

function shutdown() {
  mqttClient.end(false, {}, () => {
    httpServer.close(() => process.exit(0));
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
