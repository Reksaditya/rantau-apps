import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { PublicNavbar, PublicFooter } from "@/components/layout/PublicNavbar";
import { Badge } from "@/components/ui/Badge";
import { FaqAccordionGrid, type FaqItem } from "@/components/ui/FaqAccordionGrid";
import { PLAN_BENEFITS, PLAN_ENTITLEMENTS } from "@/lib/subscription/plans";
import { getPublicEnv } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const PRICING_FAQS: FaqItem[] = [
  { question: "Berapa roadmap yang bisa saya buat?",
    answer: "Setiap akun punya satu roadmap. Growth dan Max dapat membuat revisi dan membuka riwayat versinya." },
  { question: "Kapan jatah kirim ulang Growth diperbarui?",
    answer: "Setiap tugas mendapat tiga kesempatan kirim ulang per hari. Jatah diperbarui pukul 00.00 WIB." },
  { question: "Bagaimana cara mengubah paket?",
    answer: "Masuk ke akun dan buka Langganan & Kuota. Aktivasi paket saat ini tersedia tanpa pembayaran online." },
];

export default async function PricingPage() {
  let isAuthenticated = false;
  const { isSupabaseConfigured } = getPublicEnv();

  if (isSupabaseConfigured) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      isAuthenticated = Boolean(user);
    } catch {
      isAuthenticated = false;
    }
  }

  const plans = [
    PLAN_ENTITLEMENTS.starter,
    PLAN_ENTITLEMENTS.growth,
    PLAN_ENTITLEMENTS.max,
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF9]">
      <PublicNavbar isAuthenticated={isAuthenticated} />

      <main className="flex-1 py-12 lg:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-16">
          {/* Header Section */}
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <Badge variant="primary">Paket Langganan & Hak Akses</Badge>
            <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#172B25]">
              Pilih Paket Pendamping Sesuai Fase Usaha Anda
            </h1>
            <p className="text-base text-[#52645D]">
              Bandingkan manfaat Starter, Growth, dan Max untuk usaha Anda.
            </p>
          </div>

          {/* 3 Kartu Paket Sejajar (Center Card Filled #1B8366 per Reference Image 2 & DESIGN.md) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
            {plans.map((plan) => {
              const isFeatured = Boolean(plan.isPopular);
              return (
                <div
                  key={plan.tier}
                  className={`flex flex-col justify-between rounded-xl p-6 sm:p-7 ${
                    isFeatured
                      ? "bg-[#1B8366] text-[#FFFFFF] border-2 border-[#125642]"
                      : "bg-[#FFFFFF] text-[#172B25] border border-[#E1E8E4]"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2
                        className={`font-heading text-xl font-bold ${
                          isFeatured ? "text-[#FFFFFF]" : "text-[#172B25]"
                        }`}
                      >
                        {plan.name}
                      </h2>
                      {isFeatured && (
                        <span className="rounded-md bg-[#FFFFFF] px-2.5 py-1 text-xs font-semibold text-[#1B8366]">
                          Paling Populer
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-sm ${
                        isFeatured ? "text-[#E8F4F0]" : "text-[#52645D]"
                      }`}
                    >
                      {plan.tagline}
                    </p>

                    <div
                      className={`pt-3 border-t ${
                        isFeatured ? "border-[#166B53]" : "border-[#E1E8E4]"
                      }`}
                    >
                      <span
                        className={`font-heading text-3xl font-bold ${
                          isFeatured ? "text-[#FFFFFF]" : "text-[#172B25]"
                        }`}
                      >
                        {plan.priceLabel}
                      </span>
                      <span
                        className={`block text-xs mt-1 ${
                          isFeatured ? "text-[#E8F4F0]" : "text-[#718078]"
                        }`}
                      >
                        {plan.priceNote}
                      </span>
                    </div>

                    <ul className="space-y-3 pt-2 text-sm">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                              isFeatured ? "text-[#E8F4F0]" : "text-[#1B8366]"
                            }`}
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`mt-8 pt-4 border-t ${
                      isFeatured ? "border-[#166B53]" : "border-[#E1E8E4]"
                    }`}
                  >
                    <Link
                      href={
                        isAuthenticated ? "/settings/subscription" : "/register"
                      }
                      className={`flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                        isFeatured
                          ? "bg-[#FFFFFF] text-[#1B8366] hover:bg-[#E8F4F0]"
                          : "border border-[#C8D4CE] bg-[#FFFFFF] text-[#172B25] hover:bg-[#F8FAF9]"
                      }`}
                    >
                      {isAuthenticated
                        ? `Pilih ${plan.name}`
                        : `Daftar ${plan.name}`}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          <section className="space-y-4">
            <h2 className="text-2xl">Bandingkan manfaat paket</h2>
            <div className="overflow-x-auto rounded-xl border border-border-base bg-surface" tabIndex={0}
              role="region" aria-label="Perbandingan paket langganan">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-[#F8FAF9]">
                  <tr>
                    <th scope="col" className="p-4">Manfaat</th>
                    {plans.map((plan) => <th key={plan.tier} scope="col" className="min-w-44 p-4">{plan.name}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E8E4]">
                  {PLAN_BENEFITS.map((benefit) => (
                    <tr key={benefit.label}>
                      <th scope="row" className="p-4 font-semibold">{benefit.label}</th>
                      {plans.map((plan) => <td key={plan.tier} className="p-4 text-text-secondary">
                        {benefit[plan.tier] ?? "Tidak tersedia"}
                      </td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 2-Column FAQ Accordion */}
          <section className="space-y-6">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h2 className="font-heading text-2xl font-bold text-[#172B25]">
                Pertanyaan Seputar Paket & Kuota
              </h2>
            </div>
            <FaqAccordionGrid items={PRICING_FAQS} />
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
