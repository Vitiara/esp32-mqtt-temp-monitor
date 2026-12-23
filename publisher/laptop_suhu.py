import json
import time
import paho.mqtt.client as mqtt
import wmi

# Sesuaikan topik dengan yang ada di dashboard index.html
BROKER = "broker.emqx.io"
PORT = 1883
TOPIC_SUHU = "lab-iot/nama/suhu"
TOPIC_STATUS = "lab-iot/nama/status"


def baca_suhu_laptop():
  """Membaca suhu dari ACPI Thermal Zone Windows (butuh Run as Administrator)."""
  w = wmi.WMI(namespace="root\\wmi")
  temp_info = w.MSAcpi_ThermalZoneTemperature()[0]
  # Konversi dari Kelvin * 10 ke Celcius
  suhu_celcius = (temp_info.CurrentTemperature / 10.0) - 273.15
  return round(suhu_celcius, 1)


# Inisialisasi MQTT Client
client = mqtt.Client(
    mqtt.CallbackAPIVersion.VERSION2, client_id="laptop-pribadi-pub"
)
# Set LWT (Last Will and Testament) agar status di dashboard berubah otomatis
client.will_set(TOPIC_STATUS, "offline", qos=1, retain=True)

print(f"Menghubungkan ke {BROKER}...")
client.connect(BROKER, PORT, keepalive=30)
client.loop_start()

# Kirim status online
client.publish(TOPIC_STATUS, "online", qos=1, retain=True)
print("Terhubung! Mulai mengirim suhu laptop setiap 3 detik (Tekan Ctrl+C untuk berhenti).")

try:
  while True:
    try:
      suhu = baca_suhu_laptop()
      payload = {"suhu": suhu, "ts": int(time.time() * 1000)}
      client.publish(TOPIC_SUHU, json.dumps(payload))
      print(f"Terkirim -> {payload}")
    except Exception as e:
      print(f"Gagal membaca sensor suhu: {e}")
      print("Pastikan CMD/VS Code dijalankan sebagai Administrator.")
      break

    time.sleep(3)

except KeyboardInterrupt:
  print("\nDihentikan oleh pengguna.")
finally:
  client.publish(TOPIC_STATUS, "offline", qos=1, retain=True)
  client.loop_stop()
  client.disconnect()