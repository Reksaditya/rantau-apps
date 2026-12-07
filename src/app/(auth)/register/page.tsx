"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { getPublicEnv } from "@/lib/env";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { isSupabaseConfigured } = getPublicEnv();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg("Nama lengkap minimal 2 karakter.");
      return;
    }
    if (!email.trim()) {
      setErrorMsg("Isi alamat email untuk akun Anda.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("Kata sandi minimal 6 karakter.");
      return;
    }

    try {
      setLoading(true);
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
        },
      });

      if (error) {
        setErrorMsg(error.message);
        setLoading(false);
        return;
      }

      if (!data.session) {
        setErrorMsg("Sesi pendaftaran belum tersedia. Hubungi pengelola Rintis jika masalah berlanjut.");
        setLoading(false);
        return;
      }

      router.replace("/onboarding");
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mendaftarkan akun."
      );
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F8FAF9] px-4 py-8">
      <div className="mx-auto w-full max-w-6xl">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <BrandLogo preload className="w-52" />
        </Link>
      </div>

      <main className="flex flex-1 items-center justify-center py-8">
        <div className="w-full max-w-md rounded-xl border border-[#E1E8E4] bg-[#FFFFFF] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-bold text-[#172B25]">
              Mulai Perjalanan Usaha Anda
            </h1>
            <p className="text-sm text-[#52645D]">
              Buat akun gratis (Rintis Starter) dan susun roadmap bisnis pertama
              Anda dalam hitungan detik.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <AlertBanner
              variant="warning"
              title="Konfigurasi .env.local Diperlukan"
              message="Variabel NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY belum diatur pada .env.local."
            />
          )}

          {errorMsg && <AlertBanner variant="error" message={errorMsg} />}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="register-name"
                className="block text-sm font-medium text-[#172B25]"
              >
                Nama Lengkap
              </label>
              <input
                id="register-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Raka Pratama"
                className="mt-1.5 w-full rounded-lg border border-[#C8D4CE] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#172B25] placeholder:text-[#718078]"
              />
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="block text-sm font-medium text-[#172B25]"
              >
                Alamat Email
              </label>
              <input
                id="register-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama-uji@example.com"
                aria-describedby="register-email-hint"
                className="mt-1.5 w-full rounded-lg border border-[#C8D4CE] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#172B25] placeholder:text-[#718078]"
              />
              <p id="register-email-hint" className="mt-1 text-xs text-[#52645D]">
                Alamat contoh boleh dipakai. Gunakan alamat yang sama saat masuk.
              </p>
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="block text-sm font-medium text-[#172B25]"
              >
                Kata Sandi
              </label>
              <input
                id="register-password"
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="mt-1.5 w-full rounded-lg border border-[#C8D4CE] bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#172B25] placeholder:text-[#718078]"
              />
              <p className="mt-1 text-xs text-[#718078]">
                Akun baru otomatis mendapatkan paket Rintis Starter aktif.
              </p>
            </div>

            <Button
              type="submit"
              variant="primary"
              isLoading={loading}
              className="w-full"
            >
              Daftar & Buat Profil Usaha
            </Button>
          </form>

          <p className="border-t border-[#E1E8E4] pt-4 text-center text-sm text-[#52645D]">
            Sudah punya akun Rintis?{" "}
            <Link
              href="/login"
              className="font-semibold text-[#1B8366] hover:text-[#166B53]"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </main>

      <footer className="text-center text-xs text-[#718078]">
        © {new Date().getFullYear()} Rintis — Pendamping Bisnis Berbasis AI
      </footer>
    </div>
  );
}

