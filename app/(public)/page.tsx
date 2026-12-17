import Link from "next/link";
import FIIDIIActivityDisplay from "@/components/shared/FIIDIIActivityDisplay";
import EconomicCalendarWidget from "@/components/shared/EconomicCalendarWidget";
import HomeHeroSearch from "@/components/shared/HomeHeroSearch";
import { NEWS_CATEGORIES } from "@/constants/newsCategories";

const categoryCardMeta: Record<
  string,
  { description: string; iconBg: string; iconColor: string; iconType: "doc" | "briefcase" | "trend" | "factory" | "handshake" | "bar" | "dots" }
> = {
  "work-order": {
    description: "New contracts and project wins",
    iconBg: "bg-[#dcecff]",
    iconColor: "text-[#1f7bd6]",
    iconType: "briefcase",
  },
  acquisitions: {
    description: "M&A deals and strategic investments",
    iconBg: "bg-[#f0ddff]",
    iconColor: "text-[#9836d4]",
    iconType: "trend",
  },
  "capacity-expansions": {
    description: "Infrastructure and production growth",
    iconBg: "bg-[#dbf5e7]",
    iconColor: "text-[#1c9a5f]",
    iconType: "factory",
  },
  mou: {
    description: "Strategic partnerships and agreements",
    iconBg: "bg-[#ffe8d8]",
    iconColor: "text-[#e06617]",
    iconType: "handshake",
  },
  results: {
    description: "Quarterly and annual financial results",
    iconBg: "bg-[#ffdff0]",
    iconColor: "text-[#d1268a]",
    iconType: "bar",
  },
  other: {
    description: "Industry news and market updates",
    iconBg: "bg-[#e2ebf8]",
    iconColor: "text-[#44618a]",
    iconType: "dots",
  },
};

function CategoryIcon({ type }: { type: "doc" | "briefcase" | "trend" | "factory" | "handshake" | "bar" | "dots" }) {
  if (type === "briefcase") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
        <rect x="3" y="7" width="18" height="12" rx="2" />
        <path d="M9 7V5h6v2" />
      </svg>
    );
  }

  if (type === "trend") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
        <path d="M4 16l5-5 4 3 7-7" />
        <path d="M15 7h5v5" />
      </svg>
    );
  }

  if (type === "factory") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
        <path d="M3 20V9l6 3V9l6 3V5h6v15H3z" />
        <path d="M7 15h2M11 15h2M15 15h2" />
      </svg>
    );
  }

  if (type === "handshake") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
        <path d="M7 12l3 3a2 2 0 002.8 0l4.2-4.2" />
        <path d="M3 10l4-4 4 4-4 4-4-4z" />
        <path d="M13 10l4-4 4 4-4 4-4-4z" />
      </svg>
    );
  }

  if (type === "bar") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
        <path d="M4 20V4" />
        <path d="M4 20h16" />
        <rect x="8" y="12" width="2.5" height="6" />
        <rect x="12" y="9" width="2.5" height="9" />
        <rect x="16" y="6" width="2.5" height="12" />
      </svg>
    );
  }

  if (type === "dots") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
        <circle cx="6" cy="12" r="1.7" />
        <circle cx="12" cy="12" r="1.7" />
        <circle cx="18" cy="12" r="1.7" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2">
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h6" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-300 flex-1 flex-col gap-8 overflow-hidden px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <section className="relative rounded-3xl border border-[#d8e2f5] bg-white px-5 py-8 shadow-[0_16px_34px_rgba(24,58,120,0.1)] sm:px-10 sm:py-11">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
          <div className="absolute -left-20 -top-20 h-56 w-56 rounded-full bg-[#9bc2ff]/20 blur-[90px]" />
          <div className="absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-[#9de2ff]/20 blur-[100px]" />
        </div>

        <div className="relative z-10">
          <div className="mx-auto mb-5 flex w-fit items-center gap-2 rounded-full border border-[#dce6f7] bg-[#f8fbff] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#4b648f]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
            INDIAN EQUITY INTELLIGENCE
          </div>

          <h1 className="mx-auto max-w-3xl text-center font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-[#132746] sm:text-5xl">
            Track market news, analyze companies &amp; explore growth stocks
          </h1>
          <p className="mx-auto mt-3.5 max-w-2xl text-center text-sm font-medium leading-relaxed text-[#6074a0] sm:text-[15px]">
            Stay updated with company-specific news, deep-dive into any NSE/BSE listed stock, and discover companies executing active growth strategies.
          </p>

          <HomeHeroSearch />

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/news"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dce6f7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3d5178] shadow-2xs transition hover:border-[#2e7ac9] hover:text-[#2e7ac9]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-[#4b648f]" strokeWidth="2">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M8 9h8M8 13h8M8 17h5" />
              </svg>
              Track News
            </Link>
            <Link
              href="/analyzer"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dce6f7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3d5178] shadow-2xs transition hover:border-[#2e7ac9] hover:text-[#2e7ac9]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-[#4b648f]" strokeWidth="2">
                <path d="M4 17l5-5 4 3 7-7" />
                <path d="M15 8h5v5" />
              </svg>
              Analyze Companies
            </Link>
            <Link
              href="/growth-stocks"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#dce6f7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3d5178] shadow-2xs transition hover:border-[#2e7ac9] hover:text-[#2e7ac9]"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-[#4b648f]" strokeWidth="2">
                <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
                <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
              </svg>
              Growth Stocks
            </Link>
          </div>

          <div className="mx-auto mt-6 grid max-w-4xl gap-3.5 sm:grid-cols-3">
            <Link
              href="/news"
              className="group flex items-center gap-3.5 rounded-2xl border border-[#dce6f7] bg-[#fcfdff] p-4 transition hover:-translate-y-0.5 hover:border-[#bfd3f6] hover:bg-white hover:shadow-[0_10px_22px_rgba(24,58,120,0.08)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ff] text-[#2563eb]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.9">
                  <rect x="4" y="4" width="16" height="16" rx="2" />
                  <path d="M8 9h8M8 13h8M8 17h5" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7c90b4]">Live Updates</p>
                <p className="mt-0.5 text-sm font-extrabold text-[#132746] group-hover:text-[#2563eb]">Track News</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-[#7c90b4]">Real-time Corporate Alerts</p>
              </div>
            </Link>

            <Link
              href="/analyzer"
              className="group flex items-center gap-3.5 rounded-2xl border border-[#dce6f7] bg-[#fcfdff] p-4 transition hover:-translate-y-0.5 hover:border-[#bfd3f6] hover:bg-white hover:shadow-[0_10px_22px_rgba(24,58,120,0.08)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ff] text-[#2563eb]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.9">
                  <path d="M4 20h16" />
                  <path d="M6 16v-4M10 16V9M14 16v-2M18 16V6" />
                  <path d="M6 9l4-3 4 2 4-4" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7c90b4]">Deep Research</p>
                <p className="mt-0.5 text-sm font-extrabold text-[#132746] group-hover:text-[#2563eb]">Analyze Companies</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-[#7c90b4]">NSE/BSE Financials &amp; Fundamentals</p>
              </div>
            </Link>

            <Link
              href="/growth-stocks"
              className="group flex items-center gap-3.5 rounded-2xl border border-[#dce6f7] bg-[#fcfdff] p-4 transition hover:-translate-y-0.5 hover:border-[#b7e4d3] hover:bg-white hover:shadow-[0_10px_22px_rgba(24,58,120,0.08)]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ecfdf5] text-[#059669]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.9">
                  <path d="M4 16l5-5 4 3 7-7" />
                  <path d="M15 7h5v5" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7c90b4]">Curated Ideas</p>
                <p className="mt-0.5 text-sm font-extrabold text-[#132746] group-hover:text-[#059669]">Growth Stocks</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-[#7c90b4]">High-Growth Strategic Stocks</p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-[#d8e2f5] bg-linear-to-b from-[#ffffff] to-[#f8fbff] p-5 shadow-[0_12px_28px_rgba(24,58,120,0.1)] sm:p-7">
        <div className="mb-5 border-b border-[#d8e2f5] pb-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#5f77a5]">Market Discovery</p>
          <h2 className="mt-1 text-2xl font-extrabold text-[#173462] sm:text-3xl">Browse by category</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NEWS_CATEGORIES.map((category) => {
            const meta = categoryCardMeta[category.value];

            return (
              <Link
                key={category.value}
                href={`/news/category/${category.value}`}
                className="group rounded-2xl border border-[#d8e2f5] bg-linear-to-b from-[#ffffff] to-[#f9fcff] p-5 shadow-[0_8px_20px_rgba(20,58,120,0.07)] transition hover:-translate-y-0.5 hover:border-[#c7d8f7] hover:shadow-[0_14px_26px_rgba(20,58,120,0.12)]"
              >
                <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${meta.iconBg} ${meta.iconColor}`}>
                  <CategoryIcon type={meta.iconType} />
                </div>

                <h3 className="mt-4 text-xl font-bold text-[#173462]">{category.label}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[#6074a0]">{meta.description}</p>

                <p className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#2e7ac9]">
                  Explore
                  <span className="transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                    &rarr;
                  </span>
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="rounded-3xl border border-[#d8e2f5] bg-linear-to-b from-[#ffffff] to-[#f7fbff] p-6 shadow-[0_12px_28px_rgba(24,58,120,0.1)] sm:p-8">
        <div className="mb-5 border-b border-[#d8e2f5] pb-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#5f77a5]">Liquidity Pulse</p>
          <h2 className="text-2xl font-extrabold text-[#173462] sm:text-3xl">FII / DII Activity Snapshot</h2>
          <p className="mt-2 text-sm text-[#6074a0]">
            Live market cash flow view for quick daily context.
          </p>
        </div>
        <FIIDIIActivityDisplay />


        <div className="mt-6 overflow-hidden rounded-xl border border-[#deebff] bg-[#fbfdff] p-3 sm:p-4">
          <h3 className="mb-3 text-base font-extrabold text-[#173462] sm:text-lg">Economic Calendar</h3>
          <EconomicCalendarWidget />
        </div>
      </section>
    </main>
  );
}
