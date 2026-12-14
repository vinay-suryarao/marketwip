"use client";

import { useState } from "react";
import type { FinancialRow, CorporateActionRow } from "@/types/analyzer";
import CorporateActions from "./CorporateActions";
import FinancialStatementTable from "./FinancialStatementTable";

type Props = {
  rows?: FinancialRow[];
  standaloneRows?: FinancialRow[];
  actions?: CorporateActionRow[];
};

const HIGHLIGHT_METRICS = ["total liabilities", "total assets"];

function isHighlighted(metric: string): boolean {
  return HIGHLIGHT_METRICS.some((h) => metric.toLowerCase().includes(h));
}

export default function BalanceSheet({ rows, standaloneRows, actions }: Props) {
  const [viewMode, setViewMode] = useState<"consolidated" | "standalone">("consolidated");

  const activeRows = viewMode === "standalone" && standaloneRows?.length ? standaloneRows : rows;

  if (!activeRows || !Array.isArray(activeRows) || activeRows.length === 0) return null;
  const validRows = activeRows.filter((r) => r != null && typeof r === "object");
  if (validRows.length === 0) return null;

  return (
    <section className="rounded-3xl border border-[#d8e2f5] bg-white p-6 shadow-[0_12px_28px_rgba(24,58,120,0.08)] sm:p-8">
      {/* Header with Corporate Actions Button */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#d8e2f5] pb-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#173462] sm:text-3xl">Balance Sheet</h2>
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

        <div className="self-start sm:self-center">
          <CorporateActions actions={actions} />
        </div>
      </div>

      <FinancialStatementTable rows={validRows} isHighlighted={isHighlighted} />
    </section>
  );
}
