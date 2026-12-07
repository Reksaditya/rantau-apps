import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

interface PublicNavbarProps {
  isAuthenticated?: boolean;
}

export function PublicNavbar({ isAuthenticated = false }: PublicNavbarProps) {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-[#E1E8E4] bg-[#FFFFFF]">
      <div className="mx-auto grid min-h-16 max-w-6xl grid-cols-[auto_1fr] items-center gap-x-4 px-4 py-2.5 sm:px-6 md:grid-cols-[1fr_auto_1fr] lg:px-8">
        <Link href="/" className="row-start-1 flex h-11 items-center justify-self-start rounded-lg">
          <BrandLogo preload className="w-[88px] sm:w-24" sizes="(max-width: 639px) 88px, 96px" />
        </Link>

        <nav
          aria-label="Navigasi utama"
          className="col-span-2 row-start-2 mt-2 flex items-center justify-center gap-8 border-t border-[#E1E8E4] pt-2 text-sm font-medium text-[#52645D] md:col-span-1 md:col-start-2 md:row-start-1 md:mt-0 md:border-0 md:pt-0"
        >
          <Link
            href="/#fitur"
            className="inline-flex min-h-9 items-center transition-colors hover:text-[#1B8366]"
          >
            Fitur
          </Link>
          <Link
            href="/#cara-kerja"
            className="inline-flex min-h-9 items-center transition-colors hover:text-[#1B8366]"
          >
            Cara Kerja
          </Link>
          <Link
            href="/pricing"
            className="inline-flex min-h-9 items-center transition-colors hover:text-[#1B8366]"
          >
            Harga
          </Link>
        </nav>

        <div className="col-start-2 row-start-1 flex items-center justify-self-end gap-2 md:col-start-3 sm:gap-3">
          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-[#1B8366] px-4 py-2 text-sm font-medium text-[#FFFFFF] transition-colors hover:bg-[#166B53] active:bg-[#125642]"
            >
              <span>Dashboard</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center justify-center rounded-lg px-2.5 py-2 text-xs font-medium text-[#172B25] transition-colors hover:bg-[#F8FAF9] sm:px-4 sm:text-sm"
              >
                Masuk
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#1B8366] px-3 py-2 text-xs font-medium text-[#FFFFFF] transition-colors hover:bg-[#166B53] active:bg-[#125642] sm:px-4 sm:text-sm"
              >
                Mulai Gratis
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E1E8E4] bg-[#FFFFFF]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <Link href="/" className="-ml-4 rounded-lg">
            <BrandLogo className="w-52" />
          </Link>

          <div className="flex flex-wrap items-center gap-6 text-sm text-[#52645D]">
            <Link href="/#fitur" className="hover:text-[#172B25]">
              Fitur
            </Link>
            <Link href="/#cara-kerja" className="hover:text-[#172B25]">
              Cara Kerja
            </Link>
            <Link href="/pricing" className="hover:text-[#172B25]">
              Harga
            </Link>
            <Link href="/login" className="hover:text-[#172B25]">
              Masuk
            </Link>
          </div>
        </div>

        <div className="mt-8 border-t border-[#E1E8E4] pt-6 text-xs text-[#718078]">
          © {new Date().getFullYear()} Rintis. Hak cipta dilindungi.
        </div>
      </div>
    </footer>
  );
}
