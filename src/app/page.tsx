import Link from "next/link";
import { ArrowRight, CheckCircle2, Map, Sparkles, Users, ClipboardCheck } from "lucide-react";
import { PublicNavbar, PublicFooter } from "@/components/layout/PublicNavbar";
import { PLAN_ENTITLEMENTS } from "@/lib/subscription/entitlements";
import { getPublicEnv } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import styles from "./landing.module.css";

const features = [
  { icon: Map, title: "AI Business Roadmap", desc: "Rencana bisnis terstruktur sesuai fase, modal, dan target usahamu." },
  { icon: ClipboardCheck, title: "Manajemen Task", desc: "Daftar tugas bertahap yang jelas dan mudah dipantau progresnya." },
  { icon: Sparkles, title: "AI Assistant", desc: "Tanya jawab strategi harga, promosi, dan operasional kapan saja." },
  { icon: Users, title: "Komunitas & Mentor", desc: "Diskusi bersama sesama perintis dan sesi konsultasi 1-on-1." },
];

const steps = [
  { step: "1", title: "Isi Profil Usaha", desc: "Masukkan ide, fase bisnis, dan kisaran modal yang kamu miliki saat ini." },
  { step: "2", title: "Dapatkan Roadmap AI", desc: "Sistem menyusun tahapan kerja prioritas dan daftar tugas dalam hitungan detik." },
  { step: "3", title: "Jalankan & Pantau", desc: "Tandai tugas yang selesai dan konsultasikan kendalamu bersama AI atau mentor." },
];

export default async function LandingPage() {
  let isAuthenticated = false;
  const { isSupabaseConfigured } = getPublicEnv();

  if (isSupabaseConfigured) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data: { user } } = await supabase.auth.getUser();
      isAuthenticated = Boolean(user);
    } catch {
      isAuthenticated = false;
    }
  }

  const plans = [PLAN_ENTITLEMENTS.starter, PLAN_ENTITLEMENTS.growth, PLAN_ENTITLEMENTS.max];

  return (
    <div className={styles.landing}>
      <PublicNavbar isAuthenticated={isAuthenticated} />
      <main>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroGrid} aria-hidden="true">
            {Array.from({ length: 8 }, (_, index) => <span key={index} />)}
          </div>
          <div className={styles.heroContent}>
            <span className={styles.heroBadge}>
              <span aria-hidden="true" />
              Pendamping Bisnis Berbasis AI
            </span>
            <h1 id="hero-title" className={styles.heroTitle}>
              Temukan Arah,{" "}<span>Bangun Usahamu.</span>
            </h1>
            <p className={styles.heroDescription}>
              Susun rencana usaha yang terstruktur, pantau langkah eksekusi
              harian, dan diskusikan strategi bisnismu bersama AI maupun mentor
              praktisi.
            </p>
            <div className={styles.heroActions}>
              <Link href={isAuthenticated ? "/roadmaps/new" : "/register"} className={`${styles.button} ${styles.buttonPrimary}`}>
                {isAuthenticated ? "Buat Roadmap Bisnis" : "Mulai Gratis"}
                <ArrowRight aria-hidden="true" size={16} />
              </Link>
              <Link href="/#fitur" className={`${styles.button} ${styles.buttonSecondary}`}>Lihat Fitur</Link>
            </div>
          </div>
          <div className={styles.heroMarker} aria-hidden="true"><span /></div>
        </section>

        <section id="fitur" className={styles.features} aria-labelledby="features-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="features-title">Semua yang Kamu Butuhkan untuk Memulai</h2>
              <p>Empat fitur inti yang dirancang ringkas agar kamu fokus pada eksekusi usaha.</p>
            </div>
            <div className={styles.featureGrid}>
              {features.map((item, index) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className={styles.featureCard} data-featured={index === 0}>
                    <div className={styles.featureIcon}><Icon aria-hidden="true" size={28} strokeWidth={1.5} /></div>
                    <div><h3>{item.title}</h3><p>{item.desc}</p></div>
                    {index === 0 && <Map className={styles.featureBackdrop} aria-hidden="true" strokeWidth={0.75} />}
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="cara-kerja" className={styles.workflow} aria-labelledby="workflow-title">
          <div className={styles.container}>
            <div className={styles.workflowHeading}>
              <h2 id="workflow-title">Cara Kerja yang Simpel</h2>
              <p>Tiga langkah praktis dari ide menjadi tindakan nyata.</p>
            </div>
            <ol className={styles.steps}>
              {steps.map((item, index) => (
                <li key={item.step} className={styles.step}>
                  <span className={styles.stepNumber}>{item.step}</span>
                  {index < steps.length - 1 && <span className={styles.stepConnector} aria-hidden="true"><ArrowRight size={16} /></span>}
                  <div className={styles.stepContent}><h3>{item.title}</h3><p>{item.desc}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={styles.pricing} aria-labelledby="pricing-title">
          <div className={styles.container}>
            <div className={styles.sectionHeading}>
              <h2 id="pricing-title">Pilihan Paket Langganan</h2>
              <p>Mulai gratis dan tingkatkan kapasitas pendampingan kapan saja.</p>
            </div>
            <div className={styles.planGrid}>
              {plans.map((plan) => (
                <article key={plan.tier} className={styles.plan} data-featured={Boolean(plan.isPopular)}>
                  <div className={styles.planHeader}>
                    <h3>{plan.name}</h3>
                    {plan.isPopular && <span className={styles.popularBadge}>Populer</span>}
                  </div>
                  <div className={styles.planPrice}><span>{plan.priceLabel}</span><p>{plan.priceNote}</p></div>
                  <ul className={styles.planFeatures}>
                    {plan.features.map((feature) => (
                      <li key={feature}><CheckCircle2 aria-hidden="true" size={17} /><span>{feature}</span></li>
                    ))}
                  </ul>
                  <div className={styles.planAction}>
                    <Link href={isAuthenticated ? "/settings/subscription" : "/register"} className={`${styles.button} ${plan.isPopular ? styles.buttonPrimary : styles.buttonSecondary}`}>
                      {isAuthenticated ? `Kelola ${plan.name}` : `Pilih ${plan.name}`}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
