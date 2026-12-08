const { existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { spawnSync } = require("node:child_process");

const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };

function run(command, args) {
  return spawnSync(command, args, { encoding: "utf8", env, maxBuffer: 4 * 1024 * 1024 });
}

function check(label, result, help) {
  if (result.status !== 0) {
    const reason = result.error?.code;
    console.error(`GAGAL ${label}${reason ? ` (${reason})` : ""}. ${help}`);
    process.exit(1);
  }
  console.log(`OK ${label}`);
  return result.stdout.trim();
}

const root = check(
  "worktree Git",
  run("git", ["rev-parse", "--show-toplevel"]),
  "Jalankan dari klon LanPro dengan Git tersedia di PATH."
);
process.chdir(root);

const main = check(
  "akses baca origin/main",
  run("git", ["ls-remote", "--exit-code", "origin", "refs/heads/main"]),
  "Periksa remote origin, jaringan, dan autentikasi Git di lingkungan agen."
);
console.log(`   origin/main: ${main.split(/\s+/)[0]}`);

const hooks = run("git", ["config", "--get", "core.hooksPath"]);
if (hooks.stdout?.trim() !== ".husky/_" || !existsSync(resolve(".husky/_/pre-commit"))) {
  console.error("GAGAL hook Husky belum aktif. Jalankan npm run prepare di worktree ini.");
  process.exit(1);
}
console.log("OK hook Husky");

const jest = resolve("node_modules/jest/bin/jest.js");
if (!existsSync(jest)) {
  console.error("GAGAL dependensi Jest belum tersedia. Siapkan dependensi dari package-lock.json.");
  process.exit(1);
}
const files = check(
  "discovery Jest",
  run(process.execPath, [jest, "--listTests", "--runInBand"]),
  "Periksa konfigurasi Jest dan izin menjalankan Node."
);
const count = files.split(/\r?\n/).filter((file) => /\.test\.tsx?$/.test(file)).length;
if (!count) {
  console.error("GAGAL Jest menemukan 0 berkas tes.");
  process.exit(1);
}
console.log(`   ${count} berkas tes ditemukan`);

check(
  "simulasi fast-forward ke main",
  run("git", ["push", "--dry-run", "origin", "HEAD:refs/heads/main"]),
  "Periksa izin tulis dan aturan branch GitHub. Jika main sudah maju, sinkronkan branch item lalu ulangi verifikasi."
);
console.log("Preflight lulus. Jalankan gerbang repo sebelum push aktual.");
