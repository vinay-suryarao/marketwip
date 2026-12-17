import Link from "next/link";

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto flex w-full max-w-300 flex-1 flex-col gap-6 px-4 py-8 sm:px-6 md:px-8 md:py-10">
      <section className="rounded-3xl border border-[#d8e2f5] bg-white p-6 shadow-[0_14px_30px_rgba(24,58,120,0.1)] sm:p-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#2e7ac9] hover:text-[#173462]">
          <span>←</span>
          <span>Back to Home</span>
        </Link>
        <h1 className="mt-4 bg-linear-to-r from-[#102550] to-[#2d86cc] bg-clip-text text-4xl font-extrabold font-display text-transparent sm:text-5xl">
          Privacy Policy &amp; Disclaimer
        </h1>
        <p className="mt-3 text-sm font-medium text-[#6074a0] sm:text-base">
          Your privacy and trust matter to us. Please read this policy carefully before using Market W.I.P.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <article className="rounded-2xl border border-[#d8e2f5] bg-white p-6 shadow-[0_10px_22px_rgba(24,58,120,0.1)]">
          <h2 className="text-xl font-extrabold text-[#173462]">
            1. Educational &amp; Informational Purpose Only
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#6074a0]">
            All content on Market W.I.P—including company-specific news, financial data in the Market Analyzer, and companies listed under the Growth Stocks section—is provided strictly for educational and informational purposes only.
          </p>
        </article>

        <article className="rounded-2xl border border-[#f2b0b8] bg-[#fff6f8] p-6 shadow-[0_10px_22px_rgba(24,58,120,0.08)]">
          <h2 className="text-xl font-extrabold text-[#7d2031]">
            2. No Financial Advice or Buy/Sell Recommendation
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#6074a0]">
            We are not SEBI-registered investment advisors or research analysts. Nothing published on this website—whether news, fundamental analysis, or growth strategy insights—should be treated as a recommendation, solicitation, or advice to buy, sell, or hold any stock or security.
          </p>
        </article>

        <article className="rounded-2xl border border-[#d8e2f5] bg-white p-6 shadow-[0_10px_22px_rgba(24,58,120,0.1)]">
          <h2 className="text-xl font-extrabold text-[#173462]">
            3. Accuracy of Information (Errors &amp; Delays)
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#6074a0]">
            While we strive to provide accurate and timely market data, the information sourced from public and third-party channels may contain typographical errors, omissions, delays, or inaccuracies. We do not guarantee the completeness or 100% accuracy of any data displayed on the platform.
          </p>
        </article>

        <article className="rounded-2xl border border-[#f2b0b8] bg-[#fff6f8] p-6 shadow-[0_10px_22px_rgba(24,58,120,0.08)]">
          <h2 className="text-xl font-extrabold text-[#7d2031]">
            4. Limitation of Liability (No Responsibility for Decisions)
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#6074a0]">
            Market W.I.P, its founders, and its team shall not be held responsible or liable for any direct, indirect, or consequential financial loss, damage, or outcome resulting from any investment or trading decision made by any investor, user, or visitor based on the information provided on this website. Always verify data independently and consult a SEBI-registered financial advisor before investing.
          </p>
        </article>
      </section>

      <section className="rounded-2xl border border-[#d8e2f5] bg-white p-6 shadow-[0_10px_22px_rgba(24,58,120,0.1)]">
        <h2 className="text-xl font-extrabold text-[#173462]">
          5. User Privacy &amp; Data Protection
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#6074a0]">
          We respect your privacy and do not sell your personal information to third parties. Basic usage data (such as cookies and analytics) may be collected solely to improve website performance and user experience.
        </p>
      </section>
    </main>
  );
}
