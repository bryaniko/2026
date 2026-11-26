# Xreyzen — Portfolio

Website statis (GitHub Pages) berdasarkan `portfolio-redesign.prd` dan `DESIGN.md`.
Library lewat CDN (tanpa build step): **three.js 0.170** (WebGL), **anime.js 4**.

## Menjalankan lokal

ES module tidak jalan lewat `file://`, jadi pakai server statis:

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

## Memasang ke repo `bryaniko/portofolio`

1. Salin `index.html` dan folder `assets/` ke root repo (timpa `index.html` lama).
2. Jangan pindahkan folder demo (`kacamata/`, `code-breaker/`, `duck/`, `long-cat/`, `neon-roller/`, `find-my-phone/`). Semua link memakai path relatif ke folder itu.
3. Viewer 3D membaca `kacamata/path/kacamata.glb`. Poster/fallback memakai `assets/images/KACAMATA.png`.

## Yang perlu kamu isi / cek

| Hal | Di mana |
|---|---|
| Email untuk tombol "Email me" (tersembunyi sampai diisi) | `assets/js/config.js` → `email` |
| File CV untuk "Download CV" (tersembunyi sampai diisi) | `assets/js/config.js` → `cvUrl` |
| Screenshot proyek asli | `assets/images/projects/<slug>.webp` (atau `.png` / `.jpg`) |
| Status proyek (`Live demo` / `Experiment`) dan deskripsi | `assets/js/projects.js` |
| Daftar skill (Unity & Substance Painter sengaja tidak dimasukkan, belum dikonfirmasi) | `index.html`, bagian `.skills` |

Slug screenshot: `code-breaker`, `duck-hunt`, `longcat-puzzle`, `neon-rollers`, `find-my-phone`.
Selama gambar belum ada, kartu menampilkan frame placeholder netral "Preview coming soon".

## Interaksi

- **anime.js** (`assets/js/motion.js`): timeline intro, split-text headline, scramble pada eyebrow, scroll reveal, tombol magnetik, indikator nav yang bergeser, transisi filter, animasi dialog, easter egg `>////<` di footer.
- **three.js / WebGL**:
  - `starfield.js`: starfield shader (Points) yang jarang, dengan parallax pointer/scroll dan bintang jatuh yang jarang muncul.
  - `viewer.js`: viewer GLB dengan lighting, orbit drag, mode Render / Wireframe / Clay, readout azimuth/elevasi, dan statistik segitiga yang dihitung dari model asli.
- Fallback: model gagal dimuat, WebGL tidak ada, atau mode Data Saver → poster + tombol "Open 3D viewer". CDN anime.js gagal → halaman tetap tampil statis.
- `prefers-reduced-motion`: tanpa animasi, starfield statis, tanpa auto-rotate.

## Catatan

- Mode Music/ambient (prioritas "Could" di PRD) belum dibuat; butuh file audio berlisensi.
- Bagian Web Development (RKN, SBU) belum ada, sesuai PRD: tunggu URL publik dan preview.
- Browser yang didukung: yang mendukung import map (Chrome/Edge 89+, Firefox 108+, Safari 16.4+).
