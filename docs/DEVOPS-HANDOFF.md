# Handoff DevOps LanPro (#898)

## Awal sesi

1. Baca `AGENTS.md` dan item yang disetujui di `AUDIT.md`. Periksa `git status --short -b` dan siapkan satu branch item dari `origin/main`. Jika ada perubahan milik pekerjaan lain, gunakan worktree terpisah.
2. Siapkan dependensi dari lockfile dan jalankan `npm run prepare` di worktree baru. Instalasi hook berlaku per worktree.
3. Jalankan `npm run devops:preflight`. Skrip memeriksa akses baca remote, hook lokal, jumlah berkas tes yang ditemukan, dan simulasi push fast-forward. Simulasi belum membuktikan seluruh aturan server akan menerima push aktual.

Gunakan identitas Git yang sudah diberi akses tulis oleh pemilik repo, melalui credential helper, SSH, atau integrasi resmi lingkungan agen. Sediakan akses jaringan untuk GitHub dan izin sandbox yang dibutuhkan sejak awal. Simpan kredensial di penyimpanan lingkungan masing-masing. Jika preflight gagal, laporkan tahap yang gagal dan tindakan yang diperlukan. Aturan branch yang mewajibkan PR tetap berlaku.

## Saat pemilik meminta push

1. Instruksi **push ke main** memberi persetujuan untuk push perubahan item yang sudah disetujui. Jalankan gerbang §1 dan verifikasi UI yang relevan sesuai `AGENTS.md`. Perbarui `AUDIT.md`, jalankan hook saat commit, dan periksa cakupan commit serta worktree.
2. Pastikan `origin` adalah repo utama LanPro. Periksa perubahan remote dan integrasikan perubahan yang mendahului item bila perlu. Setelah basis berubah, ulangi verifikasi yang terdampak.
3. Jalankan `git push origin HEAD:refs/heads/main` dari branch item yang siap. Jika ditolak karena perubahan baru di remote, sinkronkan secara aman dan coba lagi. Jika GitHub mewajibkan PR, gunakan jalur PR yang ditetapkan repo.
4. Cocokkan `git rev-parse HEAD` dengan `git ls-remote origin refs/heads/main`. Laporkan hash yang terverifikasi. Laporkan status deployment secara terpisah jika diperiksa.

Perubahan aturan GitHub, bypass hook, force-push, dan penggunaan kredensial milik orang lain berada di luar prosedur ini. Bukti push adalah hash remote yang cocok, atau bila `main` sudah maju lagi, bukti commit item merupakan leluhur SHA remote yang terbaru.
