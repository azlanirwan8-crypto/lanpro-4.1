import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { ambilProviderSso, urlMulaiSso, type ProviderSso } from "../services/sso.service";

/**
 * Tombol "Login/Daftar dengan Google & Microsoft".
 *
 * Tidak menampilkan apa pun bila tak ada provider yang dikonfigurasi. Itu
 * disengaja: tombol yang pasti gagal saat diklik lebih buruk daripada tidak
 * ada tombol sama sekali.
 *
 * Perhatikan `mode`. Kedua tombol terlihat mirip tetapi perilakunya berbeda
 * secara mendasar (ketetapan F5.1 #3):
 *   login  -> email yang belum terdaftar DITOLAK, tidak membuat akun
 *   daftar -> email yang belum terdaftar diarahkan memilih username
 */
interface SsoButtonsProps {
  mode: "login" | "daftar";
}

/**
 * Logo merek memakai warna resmi masing-masing, bukan token warna LanPro.
 * Ini pengecualian yang disengaja: mengubah warna logo Google atau Microsoft
 * melanggar panduan merek mereka, dan warnanya harus tetap sama di mode terang
 * maupun gelap agar tetap dikenali.
 */
const LogoGoogle = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"
    />
    <path
      fill="#34A853"
      d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.83.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"
    />
    <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
    <path
      fill="#EA4335"
      d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"
    />
  </svg>
);

const LogoMicrosoft = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <rect x="0" y="0" width="8.5" height="8.5" fill="#F25022" />
    <rect x="9.5" y="0" width="8.5" height="8.5" fill="#7FBA00" />
    <rect x="0" y="9.5" width="8.5" height="8.5" fill="#00A4EF" />
    <rect x="9.5" y="9.5" width="8.5" height="8.5" fill="#FFB900" />
  </svg>
);

const NAMA: Record<ProviderSso, string> = {
  google: "Google",
  microsoft: "Microsoft",
};

export const SsoButtons = ({ mode }: SsoButtonsProps) => {
  const { t } = useTranslation();
  const [providers, setProviders] = useState<ProviderSso[]>([]);
  const [memuat, setMemuat] = useState(true);

  useEffect(() => {
    let dibatalkan = false;
    ambilProviderSso().then((hasil) => {
      if (!dibatalkan) {
        // Item #305 — penyaring `p !== "microsoft"` dari #197 DIHAPUS di sini.
        //
        // #197 memasangnya karena backend melaporkan microsoft terkonfigurasi
        // sementara alur OIDC-nya belum siap: tombolnya ada, kliknya gagal.
        // Adaptor OIDC-nya kini lengkap dan generik (`oidc.service.ts` sudah
        // menyusun discovery Entra ID beserta tenant-nya), jadi penyaring itu
        // sudah tidak menjaga apa pun — ia justru menyembunyikan provider yang
        // sah bila kredensialnya suatu saat diisi.
        //
        // Penjaganya sekarang ada di tempat yang benar, yaitu BACKEND:
        // `providerTersedia()` hanya memulangkan provider yang client id dan
        // secret-nya benar-benar terisi. Selama `OIDC_MICROSOFT_CLIENT_ID` dan
        // `_CLIENT_SECRET` kosong, daftar ini tidak memuat "microsoft" dan
        // tombolnya tetap tidak tampil — tanpa perlu penyaring di sini.
        //
        // Jadi baris ini TIDAK memunculkan tombol Microsoft dengan sendirinya.
        // Ia memulihkan aturan aslinya: tombol tampil bila, dan hanya bila,
        // providernya benar-benar bisa dipakai.
        setProviders(hasil);
        setMemuat(false);
      }
    });
    return () => {
      dibatalkan = true;
    };
  }, []);

  if (memuat || providers.length === 0) return null;
  const isLogin = mode === "login";

  return (
    <div className="mt-5">
      {/* Pemisah dengan label, supaya jelas ini alternatif dari form di atasnya */}
      <div className="flex items-center gap-3 mb-4">
        <span className="h-px flex-1 border-t border-border-divider" />
        <span className="text-xs text-content-muted">
          {isLogin ? t("rakit.ssoDivider") : t("ui.or")}
        </span>
        <span className="h-px flex-1 border-t border-border-divider" />
      </div>

      <div className={isLogin ? "flex gap-2.5" : "flex flex-col gap-2.5"}>
        {providers.map((p) => (
          <a
            key={p}
            href={urlMulaiSso(p, mode)}
            aria-label={isLogin ? t("rakit.ssoSignIn", { penyedia: NAMA[p] }) : undefined}
            className={`inline-flex items-center justify-center min-h-11 rounded-lg
                       border border-border-panel-divider bg-surface
                       text-sm font-medium text-content-body
                       transition-colors duration-150
                       hover:bg-surface-muted focus:outline-none
                       focus:ring-2 focus:ring-primary/40
                       ${isLogin ? "min-w-0 flex-1 gap-1.5 px-1.5 whitespace-nowrap" : "w-full gap-2.5 px-4"}`}
          >
            {p === "google" ? <LogoGoogle /> : <LogoMicrosoft />}
            <span>{isLogin ? NAMA[p] : t("rakit.ssoSignUp", { penyedia: NAMA[p] })}</span>
          </a>
        ))}
      </div>
    </div>
  );
};
