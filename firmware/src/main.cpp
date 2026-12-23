#include <Arduino.h>
#include <DHT.h>
#include <PubSubClient.h>
#include <WiFi.h>

// Isi kredensial Wi-Fi dan alamat broker sebelum mengunggah firmware.
const char *WIFI_SSID = "GANTI_NAMA_WIFI";
const char *WIFI_PASSWORD = "GANTI_PASSWORD_WIFI";
const char *MQTT_HOST = "192.168.1.10";
const uint16_t MQTT_PORT = 1883;
const char *DEVICE_ID = "esp32-01";

constexpr uint8_t DHT_PIN = 4;
constexpr uint8_t RELAY_PIN = 26;
constexpr bool RELAY_ACTIVE_LOW = true;
constexpr unsigned long TELEMETRY_INTERVAL_MS = 5000;

DHT dht(DHT_PIN, DHT11);
WiFiClient wifiClient;
PubSubClient mqttClient(wifiClient);
unsigned long lastTelemetryAt = 0;
bool relayOn = false;

String topic(const char *suffix) {
  return String("iot/") + DEVICE_ID + "/" + suffix;
}

void setRelay(bool on) {
  relayOn = on;
  const uint8_t onLevel = RELAY_ACTIVE_LOW ? LOW : HIGH;
  const uint8_t offLevel = RELAY_ACTIVE_LOW ? HIGH : LOW;
  digitalWrite(RELAY_PIN, on ? onLevel : offLevel);
  mqttClient.publish(topic("relay/state").c_str(), on ? "ON" : "OFF", true);
}

void onMqttMessage(char *incomingTopic, byte *payload, unsigned int length) {
  const String commandTopic = topic("command/relay");
  if (String(incomingTopic) != commandTopic) return;

  String command;
  for (unsigned int i = 0; i < length; i++) {
    command += static_cast<char>(payload[i]);
  }

  if (command == "ON") {
    setRelay(true);
  } else if (command == "OFF") {
    setRelay(false);
  }
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.printf("Menghubungkan ke Wi-Fi %s", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.printf("\nWi-Fi terhubung. IP ESP32: %s\n", WiFi.localIP().toString().c_str());
}

void connectMqtt() {
  while (!mqttClient.connected()) {
    const String clientId = String(DEVICE_ID) + "-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    Serial.printf("Menghubungkan ke MQTT %s:%u ...\n", MQTT_HOST, MQTT_PORT);
    if (mqttClient.connect(
            clientId.c_str(),
            topic("status").c_str(),
            1,
            true,
            "offline")) {
      mqttClient.publish(topic("status").c_str(), "online", true);
      mqttClient.subscribe(topic("command/relay").c_str(), 1);
      setRelay(relayOn);
      Serial.println("MQTT terhubung.");
    } else {
      Serial.printf("MQTT gagal (state %d), mencoba lagi dalam 3 detik.\n", mqttClient.state());
      delay(3000);
    }
  }
}

void publishTelemetry() {
  const float humidity = dht.readHumidity();
  const float temperature = dht.readTemperature();
  if (isnan(humidity) || isnan(temperature)) {
    Serial.println("Pembacaan DHT11 gagal; telemetry tidak dikirim.");
    return;
  }

  char payload[160];
  snprintf(
      payload,
      sizeof(payload),
      "{\"temperature\":%.1f,\"humidity\":%.1f,\"relay\":%s,\"uptime\":%lu}",
      temperature,
      humidity,
      relayOn ? "true" : "false",
      millis() / 1000UL);

  if (mqttClient.publish(topic("telemetry").c_str(), payload)) {
    Serial.printf("Telemetry: %s\n", payload);
  } else {
    Serial.println("Gagal mengirim telemetry.");
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_ACTIVE_LOW ? HIGH : LOW);
  dht.begin();
  connectWiFi();
  mqttClient.setServer(MQTT_HOST, MQTT_PORT);
  mqttClient.setCallback(onMqttMessage);
  mqttClient.setBufferSize(256);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) connectWiFi();
  if (!mqttClient.connected()) connectMqtt();
  mqttClient.loop();

  const unsigned long now = millis();
  if (now - lastTelemetryAt >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryAt = now;
    publishTelemetry();
  }
}
