# Lumine

Katalog editorial untuk menemukan anime, manhwa, dan donghua. Antarmukanya
responsif dengan navigasi mobile bergaya aplikasi, palet gelap netral, dan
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
- Buka katalog Anime/Donghua dari navbar dan temukan layanan resmi untuk nonton atau membaca.
- Cari judul, filter genre, urutkan katalog, dan pindah halaman.
- Simpan cerita ke daftar lokal browser dan buka halaman detail berisi judul asli,
  format, negara asal, tahun/musim, status, jumlah episode atau bab, rating,
  popularitas, genre, trailer, dan sinopsis lengkap jika tersedia.
- Putar trailer YouTube yang tersedia; untuk judul tanpa trailer, cari video terkait.
- Lihat rekomendasi platform resmi untuk Anime, Donghua, dan Manhwa.
- Pintasan `/` untuk fokus ke pencarian.

Lumine tidak meng-host atau memutar episode. Rekomendasi platform mengarah ke
layanan resmi; ketersediaan judul bergantung pada wilayah. Katalog Manhwa
mencoba MangaDex dan memakai AniList sebagai fallback. Informasi yang tidak
tersedia dari API tidak ditampilkan sebagai nilai rekaan.

## Sumber API

- Anime, Donghua, dan fallback Manhwa memakai AniList GraphQL API. Referensi dokumentasi:
  [AniList/ApiV2-GraphQL-Docs](https://github.com/AniList/ApiV2-GraphQL-Docs);
  contoh klien GraphQL di GitHub:
  [demdex/nuvio-anime](https://github.com/demdex/nuvio-anime).
- Manhwa utama memakai MangaDex API. Contoh integrasi API di GitHub:
  [prince-ao/consumet.ts](https://github.com/prince-ao/consumet.ts).

Konten, metadata, dan gambar disediakan oleh layanan API tersebut dan tetap
tunduk pada ketersediaan serta ketentuan masing-masing layanan.
