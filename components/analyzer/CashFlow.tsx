"use client";

import { useState } from "react";
import type { FinancialRow } from "@/types/analyzer";

type Props = {
  rows?: FinancialRow[];
  standaloneRows?: FinancialRow[];
};

const HIGHLIGHT_METRICS = [
  "cash from operating activity",
  "cash from investing activity",
  "cash from financing activity",
  "net cash flow",
  "free cash flow",
  "operating activity",
  "investing activity",
  "financing activity",
];

function isHighlighted(metric: string): boolean {
  return HIGHLIGHT_METRICS.some((h) => metric.toLowerCase().includes(h));
}

export default function CashFlow({ rows, standaloneRows }: Props) {
  const [viewMode, setViewMode] = useState<"consolidated" | "standalone">("consolidated");

  const activeRows = viewMode === "standalone" && standaloneRows?.length ? standaloneRows : rows;

  if (!activeRows || !Array.isArray(activeRows) || activeRows.length === 0) return null;
  const validRows = activeRows.filter((r) => r != null && typeof r === "object");
  if (validRows.length === 0) return null;

  const columns = Object.keys(validRows[0]);

  return (
    <section className="rounded-3xl border border-[#d8e2f5] bg-white p-6 shadow-[0_12px_28px_rgba(24,58,120,0.08)] sm:p-8">
      <div className="mb-5 border-b border-[#d8e2f5] pb-4">
        <h2 className="text-2xl font-extrabold text-[#173462] sm:text-3xl">Cash Flow</h2>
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

      <div className="-mx-2 overflow-x-auto px-2">
        <table className="w-full min-w-[640px] text-right text-sm">
          <thead>
            <tr className="border-b-2 border-[#d8e2f5]">
              {columns.map((col, idx) => (
                <th
                  key={col}
                  className={`px-3 py-3 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6074a0] ${
                    idx === 0
                      ? "sticky left-0 z-10 w-[135px] min-w-[135px] max-w-[135px] whitespace-normal border-r border-[#e4ecf9] bg-white text-left leading-snug sm:w-auto sm:min-w-0 sm:max-w-none sm:whitespace-nowrap sm:border-r-0"
                      : "whitespace-nowrap"
                  }`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {validRows.map((row, idx) => {
              const metricName = String(row[columns[0]] ?? "");
              const highlight = isHighlighted(metricName);
              return (
                <tr
                  key={idx}
                  className={`border-b transition hover:bg-[#f5f8ff] ${
                    highlight
                      ? "border-[#d0d9ef] bg-[#f0f4fb] font-extrabold"
                      : "border-[#eef3fb]"
                  }`}
                >
                  {columns.map((col, cIdx) => (
                    <td
                      key={col}
                      className={`px-3 py-2.5 ${
                        cIdx === 0
                          ? `sticky left-0 z-10 w-[135px] min-w-[135px] max-w-[135px] whitespace-normal border-r border-[#e4ecf9] text-left font-semibold leading-snug sm:w-auto sm:min-w-0 sm:max-w-none sm:whitespace-nowrap sm:border-r-0 ${highlight ? "bg-[#f0f4fb] text-[#173462]" : "bg-white text-[#3d5178]"}`
                          : `whitespace-nowrap tabular-nums ${highlight ? "text-[#173462]" : "text-[#3d5178]"}`
                      }`}
                    >
                      {row[col] != null ? String(row[col]) : "—"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
