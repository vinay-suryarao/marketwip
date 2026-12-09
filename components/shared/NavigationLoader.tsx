"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import LoadingWidget from "@/components/shared/LoadingWidget";

function NavigationLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const routeKey = `${pathname}?${searchParams?.toString() || ""}`;

  // Clear loader whenever route completes changing
  useEffect(() => {
    setNavigating(false);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, [routeKey]);

  useEffect(() => {
    const startLoading = () => {
      setNavigating(true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      // Safety timeout so overlay can never get permanently stuck
      timeoutRef.current = setTimeout(() => {
        setNavigating(false);
      }, 20000);
    };

    const stopLoading = () => {
      setNavigating(false);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };

    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = (e.target as HTMLElement | null)?.closest("a");
      if (!target) return;

      const href = target.getAttribute("href");
      if (!href || href.startsWith("#") || target.target === "_blank" || target.hasAttribute("download")) {
        return;
      }

      try {
        const nextUrl = new URL(href, window.location.origin);
        if (nextUrl.origin !== window.location.origin) return;
        const currentFull = `${window.location.pathname}${window.location.search}`;
        const nextFull = `${nextUrl.pathname}${nextUrl.search}`;
        if (currentFull !== nextFull) {
          startLoading();
        }
      } catch {
        // Ignore invalid URLs
      }
    };

    window.addEventListener("click", handleClick, true);
    window.addEventListener("mwip:nav-start", startLoading);
    window.addEventListener("mwip:nav-end", stopLoading);

    return () => {
      window.removeEventListener("click", handleClick, true);
      window.removeEventListener("mwip:nav-start", startLoading);
      window.removeEventListener("mwip:nav-end", stopLoading);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  if (!navigating) return null;

  return (
    <>
      {/* Top animated progress bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-100 h-1 overflow-hidden bg-[#dce7f9]/60">
        <div className="h-full w-1/2 animate-[pulse_1s_ease-in-out_infinite] rounded-r-full bg-linear-to-r from-[#1f66ff] via-[#37c8ff] to-[#1f66ff]" />
      </div>

      {/* Centered floating loading widget */}
      <div className="fixed inset-0 z-90 flex items-center justify-center bg-[#131a38]/20 px-4 backdrop-blur-[2px]">
        <LoadingWidget
          compact
          title="Loading..."
          subtitle="Fetching live data, please wait"
        />
      </div>
    </>
  );
}

export default function NavigationLoader() {
  return (
    <Suspense fallback={null}>
      <NavigationLoaderInner />
    </Suspense>
  );
}
