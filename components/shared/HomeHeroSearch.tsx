"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type StockItem = { id: string; name: string; "bse-code"?: string; symbol?: string };

/**
 * Unified dual search bar for the home page hero card:
 * Left input searches corporate news; right input autocompletes NSE/BSE companies.
 */
export default function HomeHeroSearch() {
  const router = useRouter();
  const [newsQuery, setNewsQuery] = useState("");
  const [companyQuery, setCompanyQuery] = useState("");
  const [stocks, setStocks] = useState<StockItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(true);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/analyzer/stocks");
        if (!res.ok) throw new Error("Failed");
        const json = await res.json();
        if (!cancelled && Array.isArray(json.stocks)) {
          setStocks(json.stocks);
        }
      } catch {
        // Direct search still works if stock list fails
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = useMemo(() => {
    const trimmed = companyQuery.trim().toLowerCase();
    if (trimmed.length < 1) return [];
    return stocks
      .filter(
        (s) =>
          (s.name && s.name.toLowerCase().includes(trimmed)) ||
          (s.id && s.id.toLowerCase().includes(trimmed)),
      )
      .slice(0, 10);
  }, [companyQuery, stocks]);

  function navigateToStock(stock: StockItem) {
    const symbol = stock.id || stock.name;
    setCompanyQuery(stock.name);
    setIsOpen(false);
    window.dispatchEvent(new Event("mwip:nav-start"));
    router.push(`/analyzer/${encodeURIComponent(symbol)}`);
  }

  function submitCompanySearch() {
    const trimmed = companyQuery.trim();
    if (!trimmed) return;
    if (filtered.length > 0) {
      navigateToStock(filtered[0]);
    } else {
      setIsOpen(false);
      window.dispatchEvent(new Event("mwip:nav-start"));
      router.push(`/analyzer/${encodeURIComponent(trimmed)}`);
    }
  }

  function submitNewsSearch() {
    const trimmed = newsQuery.trim();
    if (!trimmed) return;
    window.dispatchEvent(new Event("mwip:nav-start"));
    router.push(`/news?q=${encodeURIComponent(trimmed)}`);
  }

  function handleSearchClick() {
    if (companyQuery.trim()) {
      submitCompanySearch();
    } else if (newsQuery.trim()) {
      submitNewsSearch();
    }
  }

  function handleCompanyKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (isOpen && activeIndex >= 0 && filtered[activeIndex]) {
        navigateToStock(filtered[activeIndex]);
      } else {
        submitCompanySearch();
      }
      return;
    }
    if (e.key === "Escape") {
      setIsOpen(false);
      return;
    }
    if (!isOpen || filtered.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < filtered.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : filtered.length - 1));
    }
  }

  return (
    <div ref={wrapperRef} className="relative mx-auto mt-7 max-w-3xl">
      <div className="flex flex-col items-stretch rounded-2xl border border-[#d4e0f4] bg-white p-1.5 shadow-[0_8px_24px_rgba(24,58,120,0.07)] sm:flex-row sm:items-center">
        {/* Left: Corporate news search */}
        <div className="relative flex flex-1 items-center border-b border-[#e8eef8] sm:border-b-0">
          <span className="pointer-events-none pl-3.5 text-[#8da0c4]">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20 L16.5 16.5" />
            </svg>
          </span>
          <label htmlFor="hero-news-search" className="sr-only">
            Search corporate news, orders, MoUs
          </label>
          <input
            id="hero-news-search"
            type="search"
            value={newsQuery}
            onChange={(e) => setNewsQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitNewsSearch();
              }
            }}
            placeholder="Search corporate news, orders, MoUs..."
            className="h-11 w-full bg-transparent px-3 text-sm font-medium text-[#173462] outline-none placeholder:text-[#8da0c4]"
          />
        </div>

        {/* Vertical divider */}
        <div className="hidden h-7 w-px shrink-0 bg-[#e2e8f4] sm:block" />

        {/* Right: Company analyzer search */}
        <div className="relative flex flex-1 items-center">
          <span className="pointer-events-none pl-3.5 text-[#8da0c4]">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.9">
              <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
              <path d="M14 3v5h5" />
              <path d="M9 13h6M9 17h4" />
            </svg>
          </span>
          <label htmlFor="hero-company-search" className="sr-only">
            Analyze any NSE/BSE company
          </label>
          <input
            id="hero-company-search"
            type="search"
            autoComplete="off"
            value={companyQuery}
            onChange={(e) => {
              setCompanyQuery(e.target.value);
              setIsOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => {
              if (companyQuery.trim().length >= 1) setIsOpen(true);
            }}
            onKeyDown={handleCompanyKeyDown}
            placeholder="Analyze any NSE/BSE company..."
            className="h-11 w-full bg-transparent px-3 text-sm font-medium text-[#173462] outline-none placeholder:text-[#8da0c4]"
          />
        </div>

        {/* Submit button */}
        <button
          type="button"
          onClick={handleSearchClick}
          className="mt-1.5 inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2563eb] px-5 text-sm font-bold text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)] transition hover:bg-[#1d4ed8] active:scale-[0.98] sm:mt-0"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2.4">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20 L16.5 16.5" />
          </svg>
          Search
        </button>
      </div>

      {/* Autocomplete dropdown for company search */}
      {loading && companyQuery.trim().length >= 1 ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 rounded-2xl border border-[#d8e2f5] bg-white p-4 text-center shadow-[0_16px_40px_rgba(24,58,120,0.16)]">
          <p className="text-sm font-semibold text-[#8599c1]">Loading companies...</p>
        </div>
      ) : null}

      {!loading && isOpen && filtered.length > 0 ? (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-[#d8e2f5] bg-white py-2 shadow-[0_16px_40px_rgba(24,58,120,0.16)]"
        >
          {filtered.map((stock, idx) => (
            <li key={stock.id || stock.name} role="option" aria-selected={idx === activeIndex}>
              <button
                type="button"
                onClick={() => navigateToStock(stock)}
                className={`flex w-full cursor-pointer items-center gap-3 px-5 py-2.5 text-left text-sm font-semibold transition ${
                  idx === activeIndex
                    ? "bg-[#eef4ff] text-[#1f66ff]"
                    : "text-[#173462] hover:bg-[#f5f8ff]"
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#eef3ff] text-xs font-bold text-[#2e7ac9]">
                  {stock.name.charAt(0)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{stock.name}</p>
                  {stock.id ? <p className="text-[11px] text-[#8599c1]">{stock.id}</p> : null}
                </div>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {!loading && isOpen && companyQuery.trim().length >= 2 && filtered.length === 0 && stocks.length > 0 ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 rounded-2xl border border-[#d8e2f5] bg-white p-4 text-center shadow-[0_16px_40px_rgba(24,58,120,0.16)]">
          <p className="text-sm font-semibold text-[#8599c1]">
            No match found. Press <kbd className="rounded bg-[#eef3ff] px-1.5 py-0.5 text-[#2e7ac9]">Enter</kbd> to search directly.
          </p>
        </div>
      ) : null}
    </div>
  );
}
