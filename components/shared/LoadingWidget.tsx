"use client";

type Props = {
  title?: string;
  subtitle?: string;
  compact?: boolean;
};

export default function LoadingWidget({
  title = "Loading Market Data...",
  subtitle = "Fetching latest financials & insights",
  compact = false,
}: Props) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-3xl border border-[#d6e2f5] bg-white/95 text-center shadow-[0_18px_40px_rgba(24,58,120,0.12)] backdrop-blur-sm ${
        compact ? "px-6 py-5" : "px-8 py-12"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="relative flex h-12 w-12 items-center justify-center">
        <div className="absolute inset-0 rounded-full border-4 border-[#dce7f9]" />
        <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-[#1f66ff] border-r-[#37c8ff]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#1f66ff] animate-pulse" />
      </div>
      <p className="mt-4 text-sm font-bold text-[#14284b] sm:text-base">{title}</p>
      {subtitle && <p className="mt-1 text-xs font-medium text-[#5f7194]">{subtitle}</p>}
    </div>
  );
}
