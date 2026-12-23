# Proyek IoT ESP32 + MQTT Mosquitto & Simulator Suhu Laptop

Contoh monitoring suhu/kelembapan DHT11 dan kontrol relay dari dashboard web. Firmware ditujukan untuk ESP32-WROOM-32, broker menggunakan Eclipse Mosquitto, dan dashboard menggunakan Node.js, Socket.IO, serta Chart.js.

Dilengkapi juga dengan Mode 2 (Simulator Web) berbasis MQTT over WebSocket (`index.html`) dan skrip Python (`publisher/laptop_suhu.py`) untuk menguji dashboard menggunakan sensor suhu laptop Windows tanpa perangkat keras ESP32.

## Arsitektur

```text
ESP32 -- MQTT (1883) --> Mosquitto <-- MQTT --> Node.js dashboard
  DHT11                iot/+/...                 Socket.IO --> Browser
  Relay GPIO26 <------- iot/<device>/command/relay
```

## Menjalankan broker dan dashboard

Perlu Docker Desktop dengan Docker Compose:

```powershell
docker compose up --build
```

Buka [http://localhost:3000](http://localhost:3000). Dashboard menerima data dari broker Mosquitto pada port `1883`. Untuk ESP32, gunakan alamat IP komputer yang menjalankan Docker sebagai alamat broker, bukan `localhost` (contoh `192.168.1.10`).

Untuk menjalankan dashboard tanpa Docker, pasang Node.js 20 atau lebih baru lalu jalankan:

```powershell
npm install
npm start
```

Pastikan broker Mosquitto berjalan dan setel `MQTT_URL` bila broker tidak ada di `localhost:1883`.

## Persiapan ESP32

1. Buka folder `firmware`, lalu ubah `WIFI_SSID`, `WIFI_PASSWORD`, dan `MQTT_HOST` di `src/main.cpp`.
2. `MQTT_HOST` harus alamat LAN komputer yang menjalankan broker; ESP32 dan komputer harus bisa saling terhubung melalui jaringan.
3. Hubungkan DHT11: VCC ke 3V3, GND ke GND, DATA ke GPIO4. Untuk sensor DHT11 tanpa modul, pasang resistor pull-up 4.7–10 kΩ antara DATA dan 3V3.
4. Hubungkan modul relay yang sesuai ke GPIO26 dan GND. Firmware mengasumsikan modul relay aktif-LOW (`RELAY_ACTIVE_LOW = true`); ubah konstanta itu bila modul aktif-HIGH.
5. Port upload dan serial monitor sudah disetel ke COM6 di `platformio.ini`. Pilih board ESP32 Dev Module, unggah firmware, lalu buka serial monitor pada 115200 baud.
6. Di dashboard, gunakan Device ID yang sama dengan `DEVICE_ID` pada firmware (default `esp32-01`).

Jangan menghubungkan kumparan relay langsung ke pin ESP32. Gunakan modul/driver relay yang sesuai, dan lakukan pekerjaan tegangan listrik dengan perangkat terputus serta perlindungan yang benar.

## Topik MQTT

| Topik                        | Arah              | Payload                                                    |
| ---------------------------- | ----------------- | ---------------------------------------------------------- |
| `iot/<device>/telemetry`     | ESP32 → dashboard | JSON `temperature`, `humidity`, `relay`, `uptime`          |
| `iot/<device>/status`        | ESP32 → dashboard | `online` / `offline` (retained; offline memakai Last Will) |
| `iot/<device>/relay/state`   | ESP32 → dashboard | `ON` / `OFF` (retained)                                    |
| `iot/<device>/command/relay` | Dashboard → ESP32 | `ON` / `OFF`                                               |

---

## Simulator IoT MQTT & Monitor Suhu Laptop Real-Time

Dashboard web interaktif berbasis **MQTT over WebSocket** untuk memantau telemetri suhu secara _real-time_, status koneksi _Last Will and Testament_ (LWT), log pesan, dan simulasi kontrol relay—lengkap dengan _publisher_ Python (`publisher/laptop_suhu.py`) yang membaca suhu ACPI laptop Windows sebagai _client_ pengirim data, serta konfigurasi _broker_ lokal **Eclipse Mosquitto** via Docker.

![Dokumentasi Proyek UAS IoT](DOKUMENTASI%20PROJEK%20UAS%20IOT.jpg)

> _Tangkapan layar di atas menampilkan dashboard **Simulator IoT MQTT** (kiri) dengan status LWT `ONLINE` dan grafik suhu real-time (`50.1 °C`, 45 data) yang menerima aliran data langsung dari skrip `publisher/laptop_suhu.py` (kanan)._

### Fitur utama

- **Dashboard Browser (`index.html`):** Antarmuka _dark mode_ responsif untuk menghubungkan ke broker MQTT WebSocket (`wss://broker.emqx.io:8084/mqtt`), memublikasikan suhu uji coba, _subscribe_ topik wildcard, memantau status **LWT (`online` / `offline`)**, dan mengirim perintah **Relay ON/OFF**.
- **Grafik Suhu Real-Time:** Visualisasi berbasis `<canvas>` yang menyimpan hingga 60 titik data terbaru dari payload JSON (`{"suhu": 50.1, "ts": ...}`), `{"temperature": ...}`, atau angka mentah pada topik suhu.
- **Log Pesan Real-Time:** Menampilkan hingga 150 riwayat pesan `PUB` / `SUB` / `INFO` / `ERROR` beserta waktu, topik, dan payload-nya.
- **Publisher Suhu Laptop (`publisher/laptop_suhu.py`):** Skrip Python yang membaca sensor `MSAcpi_ThermalZoneTemperature` Windows via WMI, mengonversinya dari Kelvin × 10 ke Celcius, lalu mengirimkannya setiap 3 detik ke broker MQTT lengkap dengan mekanisme LWT.
- **Infrastruktur Lokal Opsional (`docker-compose.yml`):** Menyediakan layanan **Eclipse Mosquitto 2** (`iot-mosquitto`, port `1883`) dan container **Node.js 20 Alpine** (`iot-dashboard`, port `3000`).

### Arsitektur singkat

```text
[Laptop Windows — publisher/laptop_suhu.py]
        │  MQTT TCP (broker.emqx.io:1883)
        ▼
[MQTT Broker (EMQX Publik / Mosquitto Lokal)]
        │  MQTT over WSS (port 8084)
        ▼
[Browser Dashboard — index.html]
   ├── Grafik Suhu Real-Time (Canvas)
   ├── Indikator Status LWT (online/offline)
   ├── Log Pesan Real-Time
   └── Tombol Kontrol Relay (ON/OFF)
```

### Struktur proyek

```text
uas/
├── firmware/                          # Kode perangkat / mikrokontroler (jika digunakan)
├── mosquitto/
│   └── config/
│       └── mosquitto.conf             # Konfigurasi broker Mosquitto (listener 1883)
├── public/                            # Aset statis tambahan
├── publisher/
│   └── laptop_suhu.py                 # Publisher telemetri suhu laptop Windows via WMI
├── DOKUMENTASI PROJEK UAS IOT.jpg     # Screenshot bukti uji coba sistem
├── docker-compose.yml                 # Orkestrasi layanan Mosquitto & Node.js dashboard
├── index.html                         # Browser MQTT Workbench (UI, grafik, log, relay)
├── package.json                       # Dependensi Node.js (express, mqtt, socket.io, chart.js)
├── server.js                          # Entry point server Node.js
└── README.md
```

### Daftar topik

| Topik                    | Arah                     | Payload                                    |
| ------------------------ | ------------------------ | ------------------------------------------ |
| `lab-iot/nama/suhu`      | Python → dashboard       | JSON `{"suhu": 50.1, "ts": 1798001557714}` |
| `lab-iot/nama/status`    | Python / Web → dashboard | `online` / `offline` (retained; LWT)       |
| `lab-iot/nama/relay/set` | Dashboard → subscriber   | `ON` / `OFF`                               |
| `lab-iot/nama/#`         | Wildcard subscribe       | Memantau semua topik di namespace          |

### Cara menjalankan

1. Buka `index.html` di browser, pastikan URL `wss://broker.emqx.io:8084/mqtt` (port `8084`), klik **Connect**, lalu klik **Subscribe**.
2. Install library Python:
   ```powershell
   pip install paho-mqtt wmi pywin32
   ```
3. Buka **Command Prompt (Run as administrator)**, pindah ke drive `D:`, lalu jalankan skrip:
   ```cmd
   D:
   cd "D:\KULIAH\SEMESTER 5\IoT\uas\publisher"
   python laptop_suhu.py
   ```
   Pastikan `TOPIC_SUHU` dan `TOPIC_STATUS` di `laptop_suhu.py` sama dengan topik di `index.html`.

## Catatan keamanan

Konfigurasi Mosquitto yang disertakan mengaktifkan koneksi anonim (`allow_anonymous true`) untuk demo di jaringan lokal. Jangan mengekspos port `1883` atau dashboard ke internet dalam konfigurasi ini. Untuk deployment, tambahkan autentikasi dan TLS pada broker, batasi akses jaringan, dan gunakan kredensial per perangkat. Untuk Mode 2, pesan pada broker publik `broker.emqx.io` dapat dibaca siapa saja—jangan kirim data sensitif.
