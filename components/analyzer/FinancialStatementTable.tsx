"use client";

import { Fragment, useState } from "react";

type RowRecord = Record<string, any>;

type Props = {
  rows: RowRecord[];
  isHighlighted: (metric: string) => boolean;
};

/**
 * Shared financial statement table with expandable + / - sub-rows
 * for Quarterly Results, Profit & Loss, and Balance Sheet.
 */
export default function FinancialStatementTable({ rows, isHighlighted }: Props) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const columns = Object.keys(rows[0]).filter((k) => !k.startsWith("_"));

  const toggleRow = (metric: string) => {
    setExpanded((prev) => ({ ...prev, [metric]: !prev[metric] }));
  };

  return (
    <div className="-mx-2 overflow-x-auto px-2">
      <table className="w-full min-w-[640px] text-right text-sm">
        <thead>
          <tr className="border-b-2 border-[#d8e2f5]">
            {columns.map((col, idx) => (
              <th
                key={col}
                className={`py-3 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6074a0] ${
                  idx === 0
                    ? "sticky left-0 z-10 w-[130px] min-w-[130px] max-w-[130px] whitespace-normal border-r border-[#e4ecf9] bg-white px-2.5 text-left leading-snug sm:w-auto sm:min-w-0 sm:max-w-none sm:whitespace-nowrap sm:border-r-0 sm:px-3"
                    : "whitespace-nowrap px-2.5 sm:px-3"
                }`}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const metricName = String(row[columns[0]] ?? "");
            const highlight = isHighlighted(metricName);
            const subRows: RowRecord[] = Array.isArray(row._subRows) ? row._subRows : [];
            const hasChildren = subRows.length > 0;
            const isOpen = hasChildren && !!expanded[metricName];

            return (
              <Fragment key={`${metricName}-${idx}`}>
                <tr
                  className={`border-b transition hover:bg-[#f5f8ff] ${
                    highlight
                      ? "border-[#d0d9ef] bg-[#f0f4fb] font-extrabold"
                      : "border-[#eef3fb]"
                  }`}
                >
                  {columns.map((col, cIdx) => (
                    <td
                      key={col}
                      className={`py-2.5 ${
                        cIdx === 0
                          ? `sticky left-0 z-10 w-[130px] min-w-[130px] max-w-[130px] whitespace-normal border-r border-[#e4ecf9] px-2.5 text-left text-xs font-semibold leading-snug sm:w-auto sm:min-w-0 sm:max-w-none sm:whitespace-nowrap sm:border-r-0 sm:px-3 sm:text-sm ${
                              highlight ? "bg-[#f0f4fb] text-[#173462]" : "bg-white text-[#3d5178]"
                            }`
                          : `whitespace-nowrap px-2.5 text-xs tabular-nums sm:px-3 sm:text-sm ${
                              highlight ? "text-[#173462]" : "text-[#3d5178]"
                            }`
                      }`}
                    >
                      {cIdx === 0 && hasChildren ? (
                        <button
                          type="button"
                          onClick={() => toggleRow(metricName)}
                          aria-expanded={isOpen}
                          className="group inline-flex cursor-pointer items-center gap-1 text-left transition hover:text-[#4f46e5] sm:gap-1.5"
                        >
                          <span className={isOpen ? "text-[#4f46e5]" : ""}>{metricName}</span>
                          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-xs font-bold text-[#4f46e5] group-hover:bg-[#eef3fb]">
                            {isOpen ? "−" : "+"}
                          </span>
                        </button>
                      ) : row[col] != null ? (
                        String(row[col])
                      ) : (
                        "—"
                      )}
                    </td>
                  ))}
                </tr>

                {isOpen &&
                  subRows.map((sub, sIdx) => {
                    const subMetric = String(sub[columns[0]] ?? "");
                    return (
                      <tr
                        key={`${metricName}-sub-${subMetric}-${sIdx}`}
                        className="border-b border-[#f1f5fc] bg-[#fafcff] transition hover:bg-[#f3f7ff]"
                      >
                        {columns.map((col, cIdx) => (
                          <td
                            key={col}
                            className={`py-2 ${
                              cIdx === 0
                                ? "sticky left-0 z-10 w-[130px] min-w-[130px] max-w-[130px] whitespace-normal border-r border-[#e4ecf9] bg-[#fafcff] pl-3.5 pr-2 text-left text-[11px] leading-tight font-normal text-[#4d6188] sm:w-auto sm:min-w-0 sm:max-w-none sm:whitespace-nowrap sm:border-r-0 sm:pl-6 sm:pr-3 sm:text-[13px]"
                                : "whitespace-nowrap px-2.5 text-xs tabular-nums font-normal text-[#4d6188] sm:px-3 sm:text-[13px]"
                            }`}
                          >
                            {sub[col] != null ? String(sub[col]) : "—"}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
