# Lumine

Katalog editorial untuk menemukan anime, manhwa, dan donghua. Antarmukanya
responsif dengan navigasi mobile bergaya aplikasi, palet warna violet, dan
daftar editorial tanpa kartu. Teks memakai warna netral, dengan navbar dan
tombol bergaya glassmorphism.

## Menjalankan

Buka `index.html` melalui server statis lokal, misalnya:

```sh
python3 -m http.server 8000
```

Kemudian kunjungi `http://localhost:8000`.

## Fitur

- Jelajahi anime Jepang, donghua Tiongkok, dan manhwa Korea.
- Buka katalog Anime/Donghua dari navbar dan lihat tautan layanan resmi pada detail judul jika tersedia.
- Cari judul, filter genre, urutkan katalog, dan pindah halaman.
- Simpan cerita ke daftar lokal browser dan lihat detail serta sumber aslinya.
- Putar trailer YouTube yang tersedia; untuk judul tanpa trailer, cari video terkait.
- Pintasan `/` untuk fokus ke pencarian.

Lumine tidak meng-host atau memutar episode. API OtakuDesu digunakan untuk
metadata katalog dan daftar judul episode saja. Pemutaran episode, skip intro,
dan lanjut episode otomatis memerlukan API/player resmi dari layanan streaming
berlisensi; metadata AniList menyediakan tautan resmi jika tersedia.

## Sumber API

- Donghua memakai AniList GraphQL API. Referensi dokumentasi:
  [AniList/ApiV2-GraphQL-Docs](https://github.com/AniList/ApiV2-GraphQL-Docs);
  contoh klien GraphQL di GitHub:
  [demdex/nuvio-anime](https://github.com/demdex/nuvio-anime).
- Anime menggunakan katalog, pencarian, detail, dan daftar judul episode dari endpoint metadata
  OtakuDesu yang didokumentasikan di
  [zakirkun/api-otakudesu](https://github.com/zakirkun/api-otakudesu).
  Lumine tidak meminta endpoint episode, streaming, batch, atau URL pemutar dari API ini.
- Manhwa memakai MangaDex API. Contoh integrasi API di GitHub:
  [prince-ao/consumet.ts](https://github.com/prince-ao/consumet.ts).

Konten, metadata, dan gambar disediakan oleh layanan API tersebut dan tetap
tunduk pada ketersediaan serta ketentuan masing-masing layanan.
