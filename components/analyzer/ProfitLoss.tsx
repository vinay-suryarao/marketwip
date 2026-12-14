"use client";

import { useState } from "react";
import type { FinancialRow } from "@/types/analyzer";
import FinancialStatementTable from "./FinancialStatementTable";

type Props = {
  rows?: FinancialRow[];
  standaloneRows?: FinancialRow[];
};

const HIGHLIGHT_METRICS = [
  "operating profit",
  "financing profit",
  "profit before tax",
  "net profit",
  "total liabilities",
  "total assets",
  "ebitda",
  "ebit",
];

function isHighlighted(metric: string): boolean {
  return HIGHLIGHT_METRICS.some((h) => metric.toLowerCase().includes(h));
}

export default function ProfitLoss({ rows, standaloneRows }: Props) {
  const [viewMode, setViewMode] = useState<"consolidated" | "standalone">("consolidated");

  const activeRows = viewMode === "standalone" && standaloneRows?.length ? standaloneRows : rows;

  if (!activeRows || !Array.isArray(activeRows) || activeRows.length === 0) return null;
  const validRows = activeRows.filter((r) => r != null && typeof r === "object");
  if (validRows.length === 0) return null;

  return (
    <section className="rounded-3xl border border-[#d8e2f5] bg-white p-6 shadow-[0_12px_28px_rgba(24,58,120,0.1)] sm:p-8">
      <div className="mb-5 border-b border-[#d8e2f5] pb-4">
        <h2 className="text-2xl font-extrabold text-[#173462] sm:text-3xl">Profit &amp; Loss</h2>
        <p className="mt-1 text-xs font-medium text-[#8599c1]">
          {viewMode === "consolidated" ? "Consolidated" : "Standalone"} Figures in Rs. Crores /{" "}
          <button
            onClick={() => setViewMode(viewMode === "consolidated" ? "standalone" : "consolidated")}
            className="cursor-pointer text-[#4f46e5] hover:underline"
          >
            {viewMode === "consolidated" ? "View Standalone" : "View Consolidated"}
          </button>
        </p>
      </div>

      <FinancialStatementTable rows={validRows} isHighlighted={isHighlighted} />
    </section>
  );
}
