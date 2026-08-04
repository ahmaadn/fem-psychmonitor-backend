# Hasil Pengukuran
Inii adalah hasil pengukuran yang telah dilakukan oleh model SER. pengujian ini menggunakan hp dengan ram 6GB RAM dan chipset MediaTek Helio G88 (12nm).

## Hasil test di kaggle

### Data test 
ini adalah report hasil test dengan data test menggunakan model .tflite

Classification Report — TFLite:
              precision    recall  f1-score   support

       happy       0.88      0.89      0.88       280
         sad       0.94      0.87      0.90       357
       angry       0.88      0.95      0.91       279
     fearful       0.90      0.82      0.86       275
     disgust       0.87      0.86      0.87       275
     neutral       0.85      0.94      0.89       283

    accuracy                           0.89      1749
   macro avg       0.89      0.89      0.89      1749
weighted avg       0.89      0.89      0.89      1749


### PERBANDINGAN MODEL ASLI (KERAS) vs TFLITE — FEMALE
Jumlah sample test        : 1749
Akurasi Keras (.keras)    : 0.89
Akurasi TFLite (.tflite)  : 0.89
Selisih akurasi           : 0.0000
Agreement rate (prediksi sama): 1.0000  (1749/1749 sample)
Max diff probabilitas     : 0.000004
Mean diff probabilitas    : 0.000000
Waktu inferensi Keras     : 11.517s  (6.58 ms/sample)
Waktu inferensi TFLite    : 4.497s  (2.57 ms/sample)

### Ukuran file model
TFLite model size: 2.676.632 bytes
Model Asli: 7.424.300 bytes


## Hasil dari FLutter

### Waktu Inferensi model
flutter: [InferenceIsolate] READY: input[0]=[1, 128, 121] dtype=float32 | output[0]=[1, 6] dtype=float32
flutter: [InferenceIsolate] total=210ms | queue=1ms | mfcc=134.99ms | norm=1.84ms | tflite=71.35ms (14.0 ips) | label=Disgust conf=98.9%
flutter: [InferenceIsolate] total=136ms | queue=1ms | mfcc=69.96ms | norm=1.60ms | tflite=62.91ms (15.9 ips) | label=Disgust conf=99.1%
flutter: [InferenceIsolate] total=161ms | queue=1ms | mfcc=85.55ms | norm=1.83ms | tflite=72.27ms (13.8 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=140ms | queue=1ms | mfcc=78.29ms | norm=1.57ms | tflite=58.57ms (17.1 ips) | label=Anger conf=99.7%
flutter: [InferenceIsolate] total=141ms | queue=2ms | mfcc=74.92ms | norm=1.63ms | tflite=62.36ms (16.0 ips) | label=Anger conf=67.9%
flutter: [InferenceIsolate] total=140ms | queue=2ms | mfcc=67.81ms | norm=1.68ms | tflite=68.03ms (14.7 ips) | label=Disgust conf=99.8%
flutter: [InferenceIsolate] total=150ms | queue=1ms | mfcc=83.81ms | norm=1.64ms | tflite=63.19ms (15.8 ips) | label=Disgust conf=90.4%
flutter: [InferenceIsolate] total=153ms | queue=1ms | mfcc=84.04ms | norm=1.84ms | tflite=65.69ms (15.2 ips) | label=Anger conf=70.7%
flutter: [InferenceIsolate] total=163ms | queue=1ms | mfcc=84.36ms | norm=1.87ms | tflite=75.72ms (13.2 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=141ms | queue=2ms | mfcc=73.11ms | norm=1.76ms | tflite=63.79ms (15.7 ips) | label=Anger conf=98.2%
flutter: [InferenceIsolate] total=172ms | queue=1ms | mfcc=79.72ms | norm=1.75ms | tflite=88.63ms (11.3 ips) | label=Sad conf=100.0%
flutter: [InferenceIsolate] total=151ms | queue=1ms | mfcc=80.81ms | norm=1.92ms | tflite=66.72ms (15.0 ips) | label=Sad conf=48.8%
flutter: [InferenceIsolate] total=175ms | queue=1ms | mfcc=81.95ms | norm=1.29ms | tflite=90.53ms (11.0 ips) | label=Anger conf=99.9%
flutter: [InferenceIsolate] total=113ms | queue=2ms | mfcc=68.74ms | norm=1.25ms | tflite=41.17ms (24.3 ips) | label=Disgust conf=85.8%
flutter: [InferenceIsolate] total=100ms | queue=0ms | mfcc=56.68ms | norm=1.08ms | tflite=41.63ms (24.0 ips) | label=Sad conf=92.3%
flutter: [InferenceIsolate] total=77ms | queue=1ms | mfcc=45.17ms | norm=0.87ms | tflite=29.02ms (34.5 ips) | label=Sad conf=100.0%
flutter: [InferenceIsolate] total=82ms | queue=1ms | mfcc=50.93ms | norm=0.82ms | tflite=29.09ms (34.4 ips) | label=Sad conf=100.0%
flutter: [InferenceIsolate] total=79ms | queue=1ms | mfcc=44.12ms | norm=0.80ms | tflite=32.85ms (30.4 ips) | label=Disgust conf=99.7%
flutter: [InferenceIsolate] total=74ms | queue=0ms | mfcc=43.32ms | norm=0.78ms | tflite=28.93ms (34.6 ips) | label=Sad conf=60.1%
flutter: [InferenceIsolate] total=123ms | queue=1ms | mfcc=69.25ms | norm=1.64ms | tflite=50.81ms (19.7 ips) | label=Sad conf=99.0%
flutter: [InferenceIsolate] total=153ms | queue=1ms | mfcc=77.10ms | norm=1.58ms | tflite=72.38ms (13.8 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=137ms | queue=1ms | mfcc=74.21ms | norm=1.68ms | tflite=60.35ms (16.6 ips) | label=Sad conf=97.7%
flutter: [InferenceIsolate] total=146ms | queue=2ms | mfcc=84.58ms | norm=1.99ms | tflite=56.54ms (17.7 ips) | label=Disgust conf=99.9%
flutter: [InferenceIsolate] total=136ms | queue=1ms | mfcc=74.66ms | norm=1.81ms | tflite=58.15ms (17.2 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=134ms | queue=1ms | mfcc=76.83ms | norm=1.66ms | tflite=53.48ms (18.7 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=165ms | queue=1ms | mfcc=102.44ms | norm=1.84ms | tflite=59.49ms (16.8 ips) | label=Sad conf=100.0%
flutter: [InferenceIsolate] total=156ms | queue=1ms | mfcc=83.96ms | norm=1.93ms | tflite=67.95ms (14.7 ips) | label=Disgust conf=99.5%
flutter: [InferenceIsolate] total=173ms | queue=0ms | mfcc=84.23ms | norm=1.26ms | tflite=87.13ms (11.5 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=160ms | queue=2ms | mfcc=85.29ms | norm=1.87ms | tflite=70.76ms (14.1 ips) | label=Anger conf=48.1%
flutter: [InferenceIsolate] total=154ms | queue=2ms | mfcc=93.27ms | norm=1.74ms | tflite=56.06ms (17.8 ips) | label=Disgust conf=97.5%
flutter: [InferenceIsolate] total=131ms | queue=1ms | mfcc=69.06ms | norm=0.99ms | tflite=59.57ms (16.8 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=175ms | queue=1ms | mfcc=95.96ms | norm=1.77ms | tflite=76.32ms (13.1 ips) | label=Anger conf=74.5%
flutter: [InferenceIsolate] total=129ms | queue=1ms | mfcc=70.59ms | norm=1.83ms | tflite=54.64ms (18.3 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=124ms | queue=1ms | mfcc=60.12ms | norm=1.17ms | tflite=61.62ms (16.2 ips) | label=Anger conf=54.0%
flutter: [InferenceIsolate] total=164ms | queue=1ms | mfcc=76.78ms | norm=1.58ms | tflite=83.84ms (11.9 ips) | label=Disgust conf=99.8%
flutter: [InferenceIsolate] total=140ms | queue=0ms | mfcc=80.28ms | norm=1.82ms | tflite=57.21ms (17.5 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=126ms | queue=2ms | mfcc=65.13ms | norm=1.58ms | tflite=56.95ms (17.6 ips) | label=Happy conf=71.8%
flutter: [InferenceIsolate] total=92ms | queue=0ms | mfcc=48.67ms | norm=1.13ms | tflite=41.99ms (23.8 ips) | label=Happy conf=81.2%
flutter: [InferenceIsolate] total=131ms | queue=1ms | mfcc=76.51ms | norm=1.00ms | tflite=52.66ms (19.0 ips) | label=Anger conf=65.6%
flutter: [InferenceIsolate] total=382ms | queue=2ms | mfcc=156.89ms | norm=2.52ms | tflite=220.29ms (4.5 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=223ms | queue=1ms | mfcc=124.64ms | norm=1.76ms | tflite=94.71ms (10.6 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=225ms | queue=3ms | mfcc=119.59ms | norm=1.63ms | tflite=100.58ms (9.9 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=257ms | queue=2ms | mfcc=157.09ms | norm=1.74ms | tflite=95.60ms (10.5 ips) | label=Anger conf=71.1%
flutter: [InferenceIsolate] total=208ms | queue=3ms | mfcc=121.20ms | norm=1.61ms | tflite=81.89ms (12.2 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=290ms | queue=2ms | mfcc=118.97ms | norm=1.57ms | tflite=167.04ms (6.0 ips) | label=Disgust conf=99.1%
flutter: [InferenceIsolate] total=202ms | queue=3ms | mfcc=117.66ms | norm=1.55ms | tflite=78.93ms (12.7 ips) | label=Sad conf=98.3%
flutter: [InferenceIsolate] total=239ms | queue=2ms | mfcc=127.78ms | norm=1.57ms | tflite=107.02ms (9.3 ips) | label=Anger conf=57.0%
flutter: [InferenceIsolate] total=210ms | queue=2ms | mfcc=120.85ms | norm=1.58ms | tflite=84.47ms (11.8 ips) | label=Disgust conf=99.9%
flutter: [InferenceIsolate] total=214ms | queue=2ms | mfcc=122.81ms | norm=1.49ms | tflite=87.16ms (11.5 ips) | label=Disgust conf=54.2%
flutter: [InferenceIsolate] total=301ms | queue=3ms | mfcc=120.62ms | norm=1.61ms | tflite=176.02ms (5.7 ips) | label=Disgust conf=99.2%
flutter: [InferenceIsolate] total=207ms | queue=3ms | mfcc=117.25ms | norm=1.56ms | tflite=84.31ms (11.9 ips) | label=Anger conf=91.9%
flutter: [InferenceIsolate] total=216ms | queue=2ms | mfcc=127.58ms | norm=1.51ms | tflite=83.91ms (11.9 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=217ms | queue=2ms | mfcc=128.48ms | norm=1.71ms | tflite=84.08ms (11.9 ips) | label=Anger conf=98.7%
flutter: [InferenceIsolate] total=208ms | queue=3ms | mfcc=121.07ms | norm=1.49ms | tflite=82.83ms (12.1 ips) | label=Disgust conf=95.4%
flutter: [InferenceIsolate] total=243ms | queue=1ms | mfcc=132.46ms | norm=1.50ms | tflite=107.11ms (9.3 ips) | label=Anger conf=82.3%
flutter: [InferenceIsolate] total=246ms | queue=1ms | mfcc=135.91ms | norm=1.60ms | tflite=106.90ms (9.4 ips) | label=Disgust conf=99.6%
flutter: [InferenceIsolate] total=228ms | queue=1ms | mfcc=137.43ms | norm=1.60ms | tflite=87.78ms (11.4 ips) | label=Neutral conf=93.6%
flutter: [InferenceIsolate] total=221ms | queue=3ms | mfcc=121.40ms | norm=1.54ms | tflite=95.05ms (10.5 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=210ms | queue=2ms | mfcc=121.69ms | norm=1.70ms | tflite=83.55ms (12.0 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=214ms | queue=2ms | mfcc=122.89ms | norm=1.56ms | tflite=86.65ms (11.5 ips) | label=Sad conf=93.1%
flutter: [InferenceIsolate] total=208ms | queue=2ms | mfcc=123.21ms | norm=1.53ms | tflite=80.83ms (12.4 ips) | label=Disgust conf=92.5%
flutter: [InferenceIsolate] total=210ms | queue=3ms | mfcc=119.25ms | norm=1.49ms | tflite=85.76ms (11.7 ips) | label=Sad conf=97.4%
flutter: [InferenceIsolate] total=318ms | queue=2ms | mfcc=169.56ms | norm=2.02ms | tflite=144.32ms (6.9 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=227ms | queue=2ms | mfcc=137.30ms | norm=1.73ms | tflite=86.20ms (11.6 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=218ms | queue=0ms | mfcc=142.67ms | norm=1.51ms | tflite=73.51ms (13.6 ips) | label=Disgust conf=99.2%
flutter: [InferenceIsolate] total=447ms | queue=3ms | mfcc=202.15ms | norm=1.69ms | tflite=239.98ms (4.2 ips) | label=Sad conf=90.0%
flutter: [InferenceIsolate] total=131ms | queue=1ms | mfcc=96.51ms | norm=0.70ms | tflite=33.37ms (30.0 ips) | label=Sad conf=44.1%
flutter: [InferenceIsolate] total=93ms | queue=2ms | mfcc=47.02ms | norm=0.87ms | tflite=42.77ms (23.4 ips) | label=Disgust conf=80.6%
flutter: [InferenceIsolate] total=123ms | queue=2ms | mfcc=65.44ms | norm=1.26ms | tflite=54.53ms (18.3 ips) | label=Disgust conf=91.7%
flutter: [InferenceIsolate] total=124ms | queue=1ms | mfcc=74.73ms | norm=1.78ms | tflite=45.51ms (22.0 ips) | label=Disgust conf=98.5%
flutter: [InferenceIsolate] total=129ms | queue=1ms | mfcc=67.23ms | norm=1.29ms | tflite=59.51ms (16.8 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=115ms | queue=2ms | mfcc=70.00ms | norm=1.32ms | tflite=41.61ms (24.0 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=136ms | queue=1ms | mfcc=79.40ms | norm=1.54ms | tflite=53.75ms (18.6 ips) | label=Anger conf=99.8%
flutter: [InferenceIsolate] total=131ms | queue=1ms | mfcc=73.99ms | norm=1.79ms | tflite=52.92ms (18.9 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=133ms | queue=1ms | mfcc=75.06ms | norm=1.67ms | tflite=54.80ms (18.2 ips) | label=Anger conf=85.1%
flutter: [InferenceIsolate] total=117ms | queue=2ms | mfcc=65.51ms | norm=1.25ms | tflite=47.97ms (20.8 ips) | label=Anger conf=99.8%
flutter: [InferenceIsolate] total=128ms | queue=1ms | mfcc=72.36ms | norm=1.63ms | tflite=52.62ms (19.0 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=124ms | queue=2ms | mfcc=65.99ms | norm=1.62ms | tflite=53.97ms (18.5 ips) | label=Anger conf=99.8%
flutter: [InferenceIsolate] total=143ms | queue=1ms | mfcc=79.61ms | norm=3.11ms | tflite=58.67ms (17.0 ips) | label=Anger conf=63.2%
flutter: [InferenceIsolate] total=117ms | queue=2ms | mfcc=62.65ms | norm=1.70ms | tflite=50.45ms (19.8 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=123ms | queue=2ms | mfcc=67.17ms | norm=1.35ms | tflite=51.99ms (19.2 ips) | label=Disgust conf=99.9%
flutter: [InferenceIsolate] total=135ms | queue=1ms | mfcc=77.52ms | norm=1.60ms | tflite=54.37ms (18.4 ips) | label=Disgust conf=87.7%
flutter: [InferenceIsolate] total=143ms | queue=2ms | mfcc=77.17ms | norm=1.71ms | tflite=61.69ms (16.2 ips) | label=Disgust conf=99.0%
flutter: [InferenceIsolate] total=184ms | queue=0ms | mfcc=104.08ms | norm=1.92ms | tflite=77.12ms (13.0 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=302ms | queue=1ms | mfcc=81.14ms | norm=1.66ms | tflite=217.62ms (4.6 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=323ms | queue=3ms | mfcc=152.00ms | norm=2.30ms | tflite=164.95ms (6.1 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=219ms | queue=4ms | mfcc=126.02ms | norm=1.58ms | tflite=87.06ms (11.5 ips) | label=Disgust conf=50.9%
flutter: [InferenceIsolate] total=220ms | queue=4ms | mfcc=121.99ms | norm=1.82ms | tflite=91.92ms (10.9 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=284ms | queue=2ms | mfcc=152.07ms | norm=1.65ms | tflite=126.72ms (7.9 ips) | label=Sad conf=100.0%
flutter: [InferenceIsolate] total=470ms | queue=1ms | mfcc=197.55ms | norm=2.23ms | tflite=268.90ms (3.7 ips) | label=Sad conf=100.0%
flutter: [InferenceIsolate] total=81ms | queue=0ms | mfcc=48.61ms | norm=0.84ms | tflite=30.99ms (32.3 ips) | label=Disgust conf=90.6%
flutter: [InferenceIsolate] total=144ms | queue=1ms | mfcc=86.64ms | norm=1.64ms | tflite=54.01ms (18.5 ips) | label=Disgust conf=100.0%
flutter: [InferenceIsolate] total=119ms | queue=0ms | mfcc=66.05ms | norm=1.31ms | tflite=50.86ms (19.7 ips) | label=Sad conf=89.5%
flutter: [InferenceIsolate] total=154ms | queue=2ms | mfcc=79.82ms | norm=1.71ms | tflite=69.52ms (14.4 ips) | label=Sad conf=99.7%
flutter: [InferenceIsolate] total=158ms | queue=2ms | mfcc=81.69ms | norm=1.70ms | tflite=72.03ms (13.9 ips) | label=Sad conf=66.7%
flutter: [InferenceIsolate] total=181ms | queue=1ms | mfcc=108.86ms | norm=2.06ms | tflite=68.70ms (14.6 ips) | label=Anger conf=95.7%
flutter: [InferenceIsolate] total=173ms | queue=1ms | mfcc=89.37ms | norm=1.89ms | tflite=79.90ms (12.5 ips) | label=Disgust conf=75.7%
flutter: [InferenceIsolate] total=145ms | queue=1ms | mfcc=89.34ms | norm=1.75ms | tflite=52.81ms (18.9 ips) | label=Anger conf=94.9%
flutter: [InferenceIsolate] total=167ms | queue=1ms | mfcc=75.63ms | norm=1.69ms | tflite=87.54ms (11.4 ips) | label=Anger conf=98.3%
flutter: [InferenceIsolate] total=148ms | queue=1ms | mfcc=80.77ms | norm=10.58ms | tflite=50.53ms (19.8 ips) | label=Disgust conf=98.9%
flutter: [InferenceIsolate] total=137ms | queue=2ms | mfcc=78.39ms | norm=1.82ms | tflite=54.77ms (18.3 ips) | label=Sad conf=100.0%
flutter: [InferenceIsolate] total=126ms | queue=1ms | mfcc=76.83ms | norm=1.64ms | tflite=45.60ms (21.9 ips) | label=Anger conf=87.1%
flutter: [InferenceIsolate] total=142ms | queue=2ms | mfcc=71.29ms | norm=1.98ms | tflite=66.83ms (15.0 ips) | label=Anger conf=65.4%
flutter: [InferenceIsolate] total=139ms | queue=0ms | mfcc=77.60ms | norm=1.76ms | tflite=58.56ms (17.1 ips) | label=Anger conf=100.0%
flutter: [InferenceIsolate] total=132ms | queue=1ms | mfcc=72.44ms | norm=1.75ms | tflite=55.44ms (18.0 ips) | label=Neutral conf=45.8%
flutter: [InferenceIsolate] total=136ms | queue=1ms | mfcc=78.18ms | norm=1.58ms | tflite=55.24ms (18.1 ips) | label=Anger conf=100.0%

### Ram
Rata rata 300MB pada RSS pada waktu inference dan ketika Idle 200MB

### CPU
Menggunakan isolated mulai dari ekstraksi fitur sampai inference jadi Ui tidak akan freeze pada saat inferensi sedang berlangsung

Profil Penggunaan CPU pada Proses Inferensi dan Ekstraksi Fitur, Berdasarkan durasi perekaman total 1,9 detik.
| Nama Fungsi / Proses (Method)            | Total Waktu Eksekusi | Persentase Total Waktu (%) | Waktu Mandiri (Self Time) | Deskripsi / Peran dalam Sistem                                                                                                |
|------------------------------------------|----------------------|----------------------------|---------------------------|-------------------------------------------------------------------------------------------------------------------------------|
| _InferenceWorker.<closure>               | 1,87 s               | 99.87%                     | 27,21 ms (1,45%)          | Fungsi utama yang berjalan di background isolate, merangkum seluruh proses dari persiapan data hingga hasil inferensi.        |
| ByteConversionUtils.convertObjectToBytes | 1,57 s               | 83.76%                     | 73,03 ms (3,90%)          | Proses serialisasi dan konversi data array (Dart) menjadi format byte mentah untuk diproses oleh engine TFLite C++.           |
| MfccFFI.extractFeatures                  | 1,21 s               | 64.65%                     | 32,94 ms (1,76%)          | Fungsi pembungkus tingkat tinggi di Dart yang bertugas memanggil dan menunggu hasil ekstraksi fitur MFCC.                     |
| #ffiClosure0 (mfcc_ffi.dart)             | 1,17 s               | 62.72%                     | 1,17 s (62,72%)           | Komputasi Inti: Eksekusi algoritma Mel-Frequency Cepstral Coefficients (MFCC) murni melalui Foreign Function Interface (FFI). |
| _GrowableList.addAll                     | 333,66 ms            | 17.81%                     | 130,67 ms (6,97%)         | Overhead alokasi memori dinamis yang terjadi secara berulang saat sistem menyalin atau menyiapkan data masukan (array input). |

Kesimpulan Peningkatan: Penggunaan isolate berhasil memindahkan beban komputasi berat (terutama ekstraksi fitur) menjauh dari thread utama UI. Meskipun algoritma FFI untuk MFCC tetap menjadi kontributor waktu eksekusi tertinggi (62.72%), isolasi ini secara signifikan meningkatkan responsivitas antarmuka pengguna dan mencegah kondisi "freeze" selama analisis audio.


## Hasil Usability Aplikasi

Pertanyaan UAT ke user

| Kode Test | Aspek yang Diuji                                                                                   |
|-----------|----------------------------------------------------------------------------------------------------|
| UAT-01    | Proses pendaftaran dan masuk (login) mudah dilakukan.                                              |
| UAT-02    | Tampilan beranda informatif dan menampilkan hasil deteksi terakhir dengan jelas.                   |
| UAT-03    | Pengisian kuesioner asesmen Big Five Personality (OCEAN) dan kesehatan mental mudah dipahami.      |
| UAT-04    | Proses perekaman suara berjalan lancar dan responsif.                                              |
| UAT-05    | Fitur unggah file audio berfungsi dengan baik.                                                     |
| UAT-06    | Hasil deteksi emosi sesuai dengan kondisi yang dirasakan pengguna.                                 |
| UAT-07    | Saran/tips penanganan yang diberikan sesuai profil kepribadian Big Five (OCEAN) dirasa bermanfaat. |
| UAT-08    | Fitur riwayat dan visualisasi grafik membantu memantau perkembangan emosi.                         |
| UAT-09    | Fitur koreksi label emosi mudah digunakan saat hasil deteksi kurang sesuai.                        |
| UAT-10    | Peringatan dan rekomendasi kontak bantuan darurat dirasa membantu.                                 |
| UAT-11    | Aplikasi menjaga privasi pengguna (dapat digunakan secara anonim).                                 |
| UAT-12    | Tampilan warna antarmuka (pastel/lembut) nyaman dipandang mata.                                    |
| UAT-13    | Aplikasi tetap dapat digunakan tanpa koneksi internet (mode luring).                               |
| UAT-14    | Aplikasi secara keseluruhan responsif dan tidak mengalami hambatan berarti.                        |
| UAT-15    | Pengguna merasa puas secara keseluruhan terhadap aplikasi.                                         |


### Hasil dari Skore UAT

| No | Kode TEST | STS | TS | N | S  | SS | Total Skor | Persentase | Kategori    |
|----|-----------|-----|----|---|----|----|------------|------------|-------------|
| 1  | UAT-01    | 0   | 1  | 3 | 14 | 12 | 127        | 84.67%     | Sangat Baik |
| 2  | UAT-02    | 0   | 0  | 4 | 15 | 11 | 127        | 84.67%     | Sangat Baik |
| 3  | UAT-03    | 0   | 1  | 5 | 16 | 8  | 121        | 80.67%     | Baik        |
| 4  | UAT-04    | 0   | 0  | 3 | 13 | 14 | 131        | 87.33%     | Sangat Baik |
| 5  | UAT-05    | 0   | 1  | 4 | 14 | 11 | 125        | 83.33%     | Sangat Baik |
| 6  | UAT-06    | 0   | 2  | 6 | 14 | 8  | 118        | 78.67%     | Baik        |
| 7  | UAT-07    | 0   | 0  | 3 | 12 | 15 | 132        | 88.00%     | Sangat Baik |
| 8  | UAT-08    | 0   | 1  | 4 | 13 | 12 | 126        | 84.00%     | Sangat Baik |
| 9  | UAT-09    | 0   | 0  | 2 | 14 | 14 | 132        | 88.00%     | Sangat Baik |
| 10 | UAT-10    | 0   | 1  | 3 | 11 | 15 | 130        | 86.67%     | Sangat Baik |
| 11 | UAT-11    | 0   | 0  | 2 | 10 | 18 | 136        | 90.67%     | Sangat Baik |
| 12 | UAT-12    | 0   | 0  | 1 | 11 | 18 | 137        | 91.33%     | Sangat Baik |
| 13 | UAT-13    | 0   | 2  | 5 | 13 | 10 | 121        | 80.67%     | Baik        |
| 14 | UAT-14    | 0   | 1  | 4 | 15 | 10 | 124        | 82.67%     | Sangat Baik |
| 15 | UAT-15    | 0   | 0  | 2 | 12 | 16 | 134        | 89.33%     | Sangat Baik |
