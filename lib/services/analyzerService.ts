import type { StockListItem, CompanyData } from "@/types/analyzer";

const BASE_URL = "https://data.finedgeapi.com/api/v1";

function getApiKey(): string {
  const key = process.env.FINEDGE_API_KEY?.trim();
  if (!key) {
    throw new Error("FINEDGE_API_KEY is not set in environment variables");
  }
  return key.replace(/^["']|["']$/g, "");
}

/* ─── In-memory cache ─── */

type CacheEntry<T> = { data: T; expiresAt: number };

let stockListCache: CacheEntry<StockListItem[]> | null = null;
const companyCache = new Map<string, CacheEntry<CompanyData>>();

const STOCK_LIST_TTL = 60 * 60 * 1000; // 1 hour
const COMPANY_DATA_TTL = 5 * 60 * 1000; // 5 minutes

/* ─── Helper: FinEdge authenticated fetch (with concurrency limit of 5) ─── */

const MAX_CONCURRENT = 5;
let inFlight = 0;
const waitQueue: (() => void)[] = [];

async function withConcurrencyLimit<T>(fn: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  inFlight++;
  try {
    return await fn();
  } finally {
    inFlight--;
    const next = waitQueue.shift();
    if (next) next();
  }
}

async function finedgeFetch(endpoint: string, retries = 3): Promise<any> {
  return withConcurrencyLimit(() => finedgeFetchInner(endpoint, retries));
}

async function finedgeFetchInner(endpoint: string, retries = 3): Promise<any> {
  const apiKey = getApiKey();

  // FinEdge API requires token as a query parameter
  const separator = endpoint.includes("?") ? "&" : "?";
  const url = `${BASE_URL}${endpoint}${separator}token=${encodeURIComponent(apiKey)}`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      const backoff = 400 * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, backoff));
    }

    const response = await fetch(url, {
      headers: {
        Accept: "application/json, text/plain, */*",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");

      if (response.status === 429 || response.status === 503) {
        if (attempt < retries) {
          console.warn(`[FinEdge] Rate limited (${response.status}) for ${endpoint}, retry ${attempt + 1}/${retries}`);
          continue;
        }
        console.warn(`[FinEdge] Rate limited (${response.status}) for ${endpoint}, giving up after ${retries} retries`);
        return null;
      }

      if (response.status === 401 && errorText.includes("not authorized")) {
        console.warn(`[FinEdge] Stock not available in current plan: ${endpoint}`);
        throw new Error(`This stock is not available in your current FinEdge plan. Upgrade to access all companies.`);
      }

      console.warn(`[FinEdge] Error ${response.status} for ${endpoint}: ${errorText}`);
      throw new Error(`FinEdge API returned ${response.status}: ${errorText}`);
    }

    const contentLength = response.headers.get("content-length");
    if (contentLength === "0") {
      return null;
    }

    const text = await response.text();
    if (!text || text.trim().length === 0) {
      return null;
    }

    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  return null;
}

async function finedgeFetchSafe(endpoint: string): Promise<any | null> {
  try {
    return await finedgeFetch(endpoint);
  } catch {
    return null;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/* ─── Date helpers ─── */

function isoDateOffset(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86400 * 1000).toISOString().slice(0, 10);
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatPeriodEndHeader(periodEnd?: number | string): string {
  if (!periodEnd) return "";
  const s = String(periodEnd);
  if (s.length < 6) return s;
  const year = s.slice(0, 4);
  const monthIdx = parseInt(s.slice(4, 6), 10) - 1;
  const monthName = MONTH_NAMES[monthIdx] || s.slice(4, 6);
  return `${monthName} ${year}`;
}

function formatDateHeader(dateStr?: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr.slice(0, 7);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/* ─── Helper: Resolve a company name/query to possible FinEdge symbols ─── */

const NAME_TO_SYMBOLS: Record<string, string[]> = {
  "hdfc bank": ["HDFCBANK", "HDFC"],
  "hdfc bank ltd": ["HDFCBANK", "HDFC"],
  "hdfcbank": ["HDFCBANK", "HDFC"],
  "hdfc": ["HDFCBANK", "HDFC"],
  "reliance": ["RELIANCE"],
  "reliance industries": ["RELIANCE"],
  "reliance industries ltd": ["RELIANCE"],
  "reliance industries limited": ["RELIANCE"],
  "itc": ["ITC"],
  "itc ltd": ["ITC"],
  "itc limited": ["ITC"],
};

function getSymbolCandidates(nameOrSymbol: string): string[] {
  const input = nameOrSymbol.trim();
  const inputLower = input.toLowerCase().replace(/[-_]+/g, " ").trim();

  const candidates: string[] = [];

  if (NAME_TO_SYMBOLS[inputLower]) {
    candidates.push(...NAME_TO_SYMBOLS[inputLower]);
  }

  for (const [key, syms] of Object.entries(NAME_TO_SYMBOLS)) {
    if (inputLower === key || inputLower.startsWith(key) || key.startsWith(inputLower)) {
      for (const s of syms) {
        if (!candidates.includes(s)) candidates.push(s);
      }
    }
  }

  const cleanSym = input.toUpperCase().replace(/[^A-Z0-9&]/g, "");
  if (cleanSym && !candidates.includes(cleanSym)) {
    candidates.push(cleanSym);
  }

  if (candidates.length === 0) {
    candidates.push(input.toUpperCase());
  }

  return candidates;
}

/* ─── Fetch all stocks (for autocomplete search) ─── */

export async function fetchStockList(): Promise<StockListItem[]> {
  if (stockListCache && Date.now() < stockListCache.expiresAt) {
    return stockListCache.data;
  }

  try {
    const raw = await finedgeFetch("/stock-symbols");
    const rawList: any[] = Array.isArray(raw)
      ? raw
      : raw?.stocks ?? raw?.data ?? raw?.symbols ?? [];

    const data: StockListItem[] = rawList
      .filter((item: any) => item && (item.symbol || item.nse_code || item.name))
      .map((item: any) => ({
        id: item.symbol || item.nse_code || item.id || "",
        name: item.name || item.companyName || item.company_name || "",
        "bse-code": item.bse_code || item["bse-code"] || undefined,
      }));

    if (data.length > 0) {
      console.log(`[FinEdge] Loaded ${data.length} stocks from /stock-symbols`);
      stockListCache = {
        data,
        expiresAt: Date.now() + STOCK_LIST_TTL,
      };
      return data;
    }
  } catch (err) {
    console.warn(`[FinEdge] /stock-symbols failed, using fallback:`, err);
  }

  const fallbackStocks: StockListItem[] = [
    { id: "ITC", name: "ITC Ltd", "bse-code": "500875" },
    { id: "RELIANCE", name: "Reliance Industries Ltd", "bse-code": "500325" },
    { id: "HDFCBANK", name: "HDFC Bank Ltd", "bse-code": "500180" },
  ];

  stockListCache = {
    data: fallbackStocks,
    expiresAt: Date.now() + STOCK_LIST_TTL,
  };
  return fallbackStocks;
}

/* ─── Formatting helpers ─── */

function formatToCr(value: number | null | undefined): string {
  if (value == null) return "—";
  return formatCrValue(value / 10000000);
}

function formatCrValue(crValue: number | null | undefined): string {
  if (crValue == null) return "—";
  if (Math.abs(crValue) >= 100000) {
    const lakhCr = crValue / 100000;
    return `₹${lakhCr.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Lakh Cr`;
  }
  if (Math.abs(crValue) >= 1000) {
    return `₹${crValue.toLocaleString("en-IN", { maximumFractionDigits: 0 })} Cr`;
  }
  return `₹${crValue.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr`;
}

/* ─── Table Builders ─── */

type SubMetricConfig = {
  key: string;
  label: string;
  isTwoDecimalPct?: boolean;
  optional?: boolean;
};

type MetricKeyConfig = {
  key: string;
  label: string;
  subMetrics?: SubMetricConfig[];
};

const EXPENSE_SUB_METRICS: SubMetricConfig[] = [
  { key: "materialCostPct", label: "Material Cost %", isTwoDecimalPct: true, optional: true },
  { key: "employeeCostPct", label: "Employee Cost %", isTwoDecimalPct: true, optional: true },
  { key: "otherExpensesPct", label: "Other Expenses %", isTwoDecimalPct: true, optional: true },
];

const PL_METRIC_KEYS: MetricKeyConfig[] = [
  { key: "operatingRevenue", label: "Sales" },
  { key: "operatingExpenses", label: "Expenses", subMetrics: EXPENSE_SUB_METRICS },
  { key: "operatingProfit", label: "Operating Profit" },
  { key: "opm", label: "OPM %" },
  { key: "otherIncome", label: "Other Income" },
  { key: "interest", label: "Interest" },
  { key: "depreciation", label: "Depreciation" },
  { key: "profitBeforeTax", label: "Profit before tax" },
  { key: "tax", label: "Tax %" },
  { key: "netProfit", label: "Net Profit" },
  { key: "epsInRs", label: "EPS in Rs" },
  { key: "dividendPayout", label: "Dividend Payout %" },
];

const QUARTERLY_METRIC_KEYS = PL_METRIC_KEYS.slice(0, 11);

const BANK_PL_METRIC_KEYS: MetricKeyConfig[] = [
  { key: "operatingRevenue", label: "Revenue" },
  { key: "interest", label: "Interest" },
  { key: "operatingExpenses", label: "Expenses", subMetrics: EXPENSE_SUB_METRICS },
  { key: "operatingProfit", label: "Financing Profit" },
  { key: "opm", label: "Financing Margin %" },
  { key: "otherIncome", label: "Other Income" },
  { key: "depreciation", label: "Depreciation" },
  { key: "profitBeforeTax", label: "Profit before tax" },
  { key: "tax", label: "Tax %" },
  { key: "netProfit", label: "Net Profit" },
  { key: "epsInRs", label: "EPS in Rs" },
  { key: "dividendPayout", label: "Dividend Payout %" },
];

const BANK_QUARTERLY_METRIC_KEYS: MetricKeyConfig[] = [
  ...BANK_PL_METRIC_KEYS.slice(0, 11),
  { key: "percentageOfGrossNpa", label: "Gross NPA %" },
  { key: "percentageOfNpa", label: "Net NPA %" },
];

function isBankDataset(rows?: any[] | null): boolean {
  if (!rows || rows.length === 0) return false;
  return rows.some(
    (r) => r?._isBank || (r?.interestEarned != null && r?.revenueFromOperations == null) || r?.CET1Ratio != null,
  );
}

const BS_METRIC_KEYS: MetricKeyConfig[] = [
  { key: "equityCapital", label: "Equity Capital" },
  { key: "reserves", label: "Reserves" },
  { key: "borrowings", label: "Borrowings" },
  {
    key: "otherLiabilities",
    label: "Other Liabilities",
    subMetrics: [
      { key: "nonControllingInt", label: "Non controlling int" },
      { key: "tradePayables", label: "Trade Payables" },
      { key: "otherLiabilityItems", label: "Other liability items" },
    ],
  },
  { key: "totalLiabilitiesScreener", label: "Total Liabilities" },
  {
    key: "fixedAssets",
    label: "Fixed Assets",
    subMetrics: [
      { key: "ppeAssets", label: "Property, Plant & Equipment", optional: true },
      { key: "intangibleAssetsVal", label: "Intangible Assets", optional: true },
      { key: "goodwillVal", label: "Goodwill", optional: true },
      { key: "otherFixedAssets", label: "Other fixed assets" },
    ],
  },
  { key: "cwip", label: "CWIP" },
  { key: "investments", label: "Investments" },
  {
    key: "otherAssets",
    label: "Other Assets",
    subMetrics: [
      { key: "cashEquivalents", label: "Cash Equivalents" },
      { key: "loansAndAdvances", label: "Loans n Advances" },
      { key: "otherAssetItems", label: "Other asset items" },
    ],
  },
  { key: "totalAssets", label: "Total Assets" },
];

const CF_METRIC_KEYS = [
  { key: "operatingCashFlow", label: "Cash from Operating Activity" },
  { key: "investingCashFlow", label: "Cash from Investing Activity" },
  { key: "financingCashFlow", label: "Cash from Financing Activity" },
  { key: "fcf", label: "Free Cash Flow" },
  { key: "capex", label: "Capital Expenditure" },
  { key: "fcfPerShare", label: "FCF Per Share" },
  { key: "cashFlowMargin", label: "Cash Flow Margin" },
  { key: "newDebtIssued", label: "New Debt Issued" },
  { key: "debtRepayment", label: "Debt Repayment" },
  { key: "equityProceeds", label: "Equity Proceeds" },
];

function formatMetricCellValue(
  key: string,
  label: string,
  rawValue: any,
  isTwoDecimalPct = false,
): string | number | null {
  if (rawValue == null) return "—";
  if (typeof rawValue !== "number") return rawValue;

  if (isTwoDecimalPct || key === "percentageOfGrossNpa" || key === "percentageOfNpa") {
    if ((key === "percentageOfGrossNpa" || key === "percentageOfNpa") && rawValue === 0) return "—";
    return `${(rawValue * 100).toFixed(2)}%`;
  }
  if (
    key === "tax" ||
    key === "opm" ||
    key === "dividendPayout" ||
    key === "retentionRatio" ||
    key === "cashFlowMargin" ||
    label.includes("OPM") ||
    label.includes("Financing Margin") ||
    label.includes("Tax %") ||
    label.includes("Payout")
  ) {
    return `${Math.round(rawValue * 100)}%`;
  }
  if (key === "epsInRs" || key === "fcfPerShare") {
    return rawValue.toFixed(2);
  }
  // All other numeric metrics in P&L, Quarterly, BS, CF are in raw Rupees -> always convert to Crores
  const crVal = rawValue / 10000000;
  const rounded = Math.round(crVal);
  return (Object.is(rounded, -0) ? 0 : rounded).toLocaleString("en-IN");
}

function buildFinancialTable(
  ratios: any[],
  metricKeys: MetricKeyConfig[],
): Record<string, any>[] | undefined {
  if (!ratios || ratios.length === 0) return undefined;

  const sorted = [...ratios].sort((a, b) => {
    if (a.header === "TTM") return -1;
    if (b.header === "TTM") return 1;
    if (a.period_end && b.period_end) return Number(b.period_end) - Number(a.period_end);
    return (b.year || 0) - (a.year || 0);
  });

  const rows: Record<string, any>[] = [];

  for (const { key, label, subMetrics } of metricKeys) {
    const row: Record<string, any> = { Metric: label };

    for (const period of sorted) {
      const colName = period.header || `${period.year}`;
      row[colName] = formatMetricCellValue(key, label, period[key]);
    }

    if (subMetrics && subMetrics.length > 0) {
      const builtSubRows: Record<string, string | number | null>[] = [];
      for (const sub of subMetrics) {
        if (sub.optional && !sorted.some((p) => p[sub.key] != null)) {
          continue;
        }
        const subRow: Record<string, string | number | null> = { Metric: sub.label };
        for (const period of sorted) {
          const colName = period.header || `${period.year}`;
          subRow[colName] = formatMetricCellValue(sub.key, sub.label, period[sub.key], sub.isTwoDecimalPct);
        }
        builtSubRows.push(subRow);
      }
      if (builtSubRows.length > 0) {
        row._subRows = builtSubRows;
      }
    }

    rows.push(row);
  }

  return rows.length > 0 ? rows : undefined;
}

/* ─── Enrichment helpers (merge basic-financials & detailed /financials) ─── */

function extractArray(raw: any, ...keys: string[]): any[] | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw.length > 0 ? raw : null;
  for (const k of keys) {
    if (Array.isArray(raw[k]) && raw[k].length > 0) return raw[k];
  }
  return null;
}

function buildCfDeprMap(cfFinAnnual?: any[] | null): Map<string, number> {
  const map = new Map<string, number>();
  if (!cfFinAnnual) return map;
  for (const c of cfFinAnnual) {
    const h = formatPeriodEndHeader(c.period_end);
    if (h && typeof c.adjForDepreciationAndAmortisationExpense === "number") {
      map.set(h, c.adjForDepreciationAndAmortisationExpense);
    }
  }
  return map;
}

function mapQuarterlyFinancialRecord(r: any, cfDeprByHeader?: Map<string, number>): any {
  const header = r.header || formatPeriodEndHeader(r.period_end);

  // 1. Bank schema (interestEarned + interestExpended, no revenueFromOperations)
  if (r.interestEarned != null && r.revenueFromOperations == null) {
    const sales = r.interestEarned;
    const interest = r.interestExpended ?? 0;
    const depr = (header && cfDeprByHeader?.get(header)) ?? 0;
    const baseExp =
      r.expenditureExcludingProvisions != null
        ? r.expenditureExcludingProvisions - interest
        : (r.employeesCost || 0) + (r.otherOperatingExpenses || 0);
    const opExp = Math.max(0, baseExp + (r.provisionsForLoanLoss || 0) - depr);
    const opProfit = sales - interest - opExp;
    const opm = sales ? opProfit / sales : null;
    const netProfit = r.profitLossForThePeriod ?? r.profitOrLossAttributableToOwners ?? null;
    const taxExp = r.taxExpense ?? null;
    const pbt =
      netProfit != null && taxExp != null
        ? netProfit + taxExp
        : r.profitLossBeforeTax != null
          ? r.profitLossBeforeTax + (r.profitLossOfMinorityInterest || 0)
          : null;
    const taxRate = pbt && pbt !== 0 && taxExp != null ? taxExp / pbt : null;
    const employeeCostAmt = r.employeesCost ?? null;
    const otherExpensesAmt =
      employeeCostAmt != null
        ? Math.max(0, opExp - employeeCostAmt)
        : r.otherOperatingExpenses != null
          ? r.otherOperatingExpenses + (r.provisionsForLoanLoss || 0) - depr
          : null;
    const employeeCostPct = sales && employeeCostAmt != null ? employeeCostAmt / sales : null;
    const otherExpensesPct = sales && otherExpensesAmt != null ? otherExpensesAmt / sales : null;

    return {
      ...r,
      header,
      _isBank: true,
      operatingRevenue: sales,
      operatingExpenses: opExp,
      operatingProfit: opProfit,
      opm,
      otherIncome: r.otherIncome ?? 0,
      interest,
      depreciation: depr,
      profitBeforeTax: pbt,
      taxExpense: taxExp,
      tax: taxRate,
      netProfit,
      epsInRs: r.eps ?? null,
      employeeCostAmt,
      otherExpensesAmt,
      employeeCostPct,
      otherExpensesPct,
    };
  }

  // 2. Insurance schema (netPremiumIncome, no revenueFromOperations)
  if (r.netPremiumIncome != null && r.revenueFromOperations == null) {
    const sales = r.netPremiumIncome;
    const opExp =
      r.expenses ??
      (r.operatingExpensesRelatedToInsuranceBusiness || 0) +
        (r.benefitsPaidNet || 0) +
        (r.changeInActuarialLiability || 0) +
        (r.commission || 0);
    const opProfit = sales != null && opExp != null ? sales - opExp : null;
    const opm = opProfit != null && sales ? opProfit / sales : null;
    const otherIncome = (r.shareholdersAccountIncome ?? 0) + (r.policyholdersAccountOtherIncome ?? 0);
    const pbt = r.profitLossBeforeTax ?? r.profitOrLossBeforeTax ?? null;
    const netProfit = r.profitLossAfterTaxAndExtraordinaryItems ?? r.profitLossAfterTaxBeforeExtraordinaryItems ?? null;
    const taxExp = pbt != null && netProfit != null ? pbt - netProfit : (r.provisionsForTaxes ?? r.provisionForTax ?? 0);
    const taxRate = pbt && pbt !== 0 ? taxExp / pbt : null;

    return {
      ...r,
      header,
      operatingRevenue: sales,
      operatingExpenses: opExp,
      operatingProfit: opProfit,
      opm,
      otherIncome,
      interest: 0,
      depreciation: 0,
      profitBeforeTax: pbt,
      taxExpense: taxExp,
      tax: taxRate,
      netProfit,
      epsInRs: r.eps ?? null,
    };
  }

  // 3. General Corporate & NBFC schema
  const sales = r.revenueFromOperations ?? r.income ?? null;
  const depr = r.depreciationAndAmortisation ?? 0;
  const interest = r.financeCosts ?? 0;
  const rawExp = r.expenses ?? null;
  const opExp = rawExp != null ? Math.max(0, rawExp - depr - interest) : null;
  const opProfit = sales != null && opExp != null ? sales - opExp : null;
  const opm = opProfit != null && sales ? opProfit / sales : null;
  const pbt = r.profitBeforeTax ?? null;
  const taxRate = pbt && pbt !== 0 && r.taxExpense != null ? r.taxExpense / pbt : null;

  const materialCostAmt =
    r.costofGoodsSold ??
    (r.costOfMaterialsConsumed != null || r.purchasesOfStockInTrade != null || r.changesInInventories != null
      ? (r.costOfMaterialsConsumed || 0) + (r.purchasesOfStockInTrade || 0) + (r.changesInInventories || 0)
      : null);
  const employeeCostAmt = r.employeeBenefitExpense ?? r.employeesCost ?? null;
  const otherExpensesAmt =
    r.otherExpenses ?? (opExp != null ? Math.max(0, opExp - (materialCostAmt || 0) - (employeeCostAmt || 0)) : null);
  const materialCostPct = sales && materialCostAmt != null ? materialCostAmt / sales : null;
  const employeeCostPct = sales && employeeCostAmt != null ? employeeCostAmt / sales : null;
  const otherExpensesPct = sales && otherExpensesAmt != null ? otherExpensesAmt / sales : null;

  return {
    ...r,
    header,
    operatingRevenue: sales,
    operatingExpenses: opExp,
    operatingProfit: opProfit,
    opm,
    otherIncome: r.otherIncome ?? null,
    interest: r.financeCosts ?? null,
    depreciation: r.depreciationAndAmortisation ?? null,
    profitBeforeTax: pbt,
    tax: taxRate,
    netProfit: r.profitLossForPeriod ?? null,
    epsInRs: r.eps ?? null,
    materialCostAmt,
    employeeCostAmt,
    otherExpensesAmt,
    materialCostPct,
    employeeCostPct,
    otherExpensesPct,
  };
}

function buildTtmFromQuarters(finQuarterly?: any[] | null, cfDeprByHeader?: Map<string, number>): any | null {
  if (!finQuarterly || finQuarterly.length < 4) return null;
  const last4 = [...finQuarterly]
    .sort((a, b) => Number(b.period_end || 0) - Number(a.period_end || 0))
    .slice(0, 4)
    .map((q) => mapQuarterlyFinancialRecord(q, cfDeprByHeader));

  const sumField = (field: string): number | null => {
    const vals = last4.map((q) => q[field]).filter((v) => typeof v === "number");
    if (vals.length === 0) return null;
    return vals.reduce((a, b) => a + b, 0);
  };

  const isBank = last4.some((q) => q._isBank);
  const operatingRevenue = sumField("operatingRevenue");
  const operatingExpenses = sumField("operatingExpenses");
  const interest = sumField("interest");
  const operatingProfit =
    operatingRevenue != null && operatingExpenses != null
      ? isBank
        ? operatingRevenue - (interest || 0) - operatingExpenses
        : operatingRevenue - operatingExpenses
      : null;
  const opm = operatingProfit != null && operatingRevenue ? operatingProfit / operatingRevenue : null;
  const otherIncome = sumField("otherIncome");
  const depreciation = sumField("depreciation");
  const profitBeforeTax = sumField("profitBeforeTax");
  const taxExp = last4.reduce((s, q) => s + (typeof q.taxExpense === "number" ? q.taxExpense : 0), 0);
  const tax = profitBeforeTax && profitBeforeTax !== 0 ? taxExp / profitBeforeTax : null;
  const netProfit = sumField("netProfit");
  const epsInRs = sumField("epsInRs");
  const materialCostAmt = sumField("materialCostAmt");
  const employeeCostAmt = sumField("employeeCostAmt");
  const otherExpensesAmt = sumField("otherExpensesAmt");

  return {
    operatingRevenue,
    operatingExpenses,
    operatingProfit,
    opm,
    otherIncome,
    interest,
    depreciation,
    profitBeforeTax,
    tax,
    netProfit,
    epsInRs,
    ebit: profitBeforeTax != null ? profitBeforeTax + (interest || 0) : null,
    ebitda: operatingProfit != null ? operatingProfit + (otherIncome || 0) : null,
    materialCostPct: operatingRevenue && materialCostAmt != null ? materialCostAmt / operatingRevenue : null,
    employeeCostPct: operatingRevenue && employeeCostAmt != null ? employeeCostAmt / operatingRevenue : null,
    otherExpensesPct: operatingRevenue && otherExpensesAmt != null ? otherExpensesAmt / operatingRevenue : null,
  };
}

function enrichAnnualPlRatios(
  basicRatios?: any[] | null,
  finAnnual?: any[] | null,
  finQuarterly?: any[] | null,
  cfAnnual?: any[] | null,
): any[] {
  const cfDeprByHeader = buildCfDeprMap(cfAnnual);
  const finByHeader = new Map<string, any>();
  if (finAnnual) {
    for (const f of finAnnual) {
      const h = formatPeriodEndHeader(f.period_end);
      if (h) finByHeader.set(h, f);
    }
  }
  const ttmFromQ = buildTtmFromQuarters(finQuarterly, cfDeprByHeader);

  if (!basicRatios || basicRatios.length === 0) {
    const out: any[] = [];
    if (ttmFromQ) out.push({ ...ttmFromQ, header: "TTM", year: 9999 });
    if (finAnnual) {
      for (const f of finAnnual) {
        out.push(mapQuarterlyFinancialRecord(f, cfDeprByHeader));
      }
    }
    return out;
  }

  return basicRatios.map((r: any) => {
    if (r.header === "TTM" && ttmFromQ) {
      return {
        ...r,
        ...ttmFromQ,
        header: "TTM",
        year: r.year,
        dividendPayout: r.dividendPayout ?? null,
        adjustedFaceValue: r.adjustedFaceValue,
        salesPerShare: r.salesPerShare,
        sharesOutstanding: r.sharesOutstanding,
      };
    }

    const f = r.header ? finByHeader.get(r.header) : null;
    if (f) {
      const mapped = mapQuarterlyFinancialRecord(f, cfDeprByHeader);
      return {
        ...r,
        ...mapped,
        header: r.header,
        year: r.year,
        dividendPayout: r.dividendPayout ?? null,
        adjustedFaceValue: r.adjustedFaceValue,
        salesPerShare: r.salesPerShare,
        sharesOutstanding: r.sharesOutstanding ?? f.dilutedOutstandingShares,
      };
    }

    const enriched = { ...r };
    if (r.operatingProfit != null && r.operatingRevenue) {
      enriched.opm = r.operatingProfit / r.operatingRevenue;
    }
    if (r.ebitda != null && r.ebit != null) {
      enriched.depreciation = r.ebitda - r.ebit;
    }
    if (r.ebitda != null && r.operatingProfit != null) {
      const diff = r.ebitda - r.operatingProfit;
      if (diff >= 0) enriched.otherIncome = diff;
    }
    if (r.operatingProfit != null && enriched.otherIncome != null && enriched.depreciation != null && r.ebit != null) {
      const interest = r.operatingProfit + enriched.otherIncome - enriched.depreciation - r.ebit;
      if (interest > 0) enriched.interest = interest;
    }
    if (r.ebit != null) enriched.profitBeforeTax = r.ebit;
    if (r.ebit != null && r.tax != null) enriched.netProfit = r.ebit * (1 - r.tax);
    const shares = r.sharesOutstanding || r.dilutedSharesOutstanding;
    if (enriched.netProfit != null && shares) enriched.epsInRs = enriched.netProfit / shares;
    if (r.costOfGoodsSold != null && r.operatingRevenue) {
      enriched.materialCostPct = r.costOfGoodsSold / r.operatingRevenue;
    }
    return enriched;
  });
}

function mapBsRecord(r: any, f: any): any {
  const enriched = { ...r };

  // 1. Bank Balance Sheet schema (capital + deposits + capitalAndLiabilities)
  if (f && (f.capital != null || f.capitalAndLiabilities != null)) {
    const eqCap = f.capital ?? f.equityCapital ?? r?.shareCapital ?? 0;
    const res = f.reserves ?? r?.totalReserves ?? 0;
    const borrow = (f.deposits || 0) + (f.borrowings || 0);
    const totalLiab = f.capitalAndLiabilities ?? f.assets ?? r?.totalEquityAndLiabilities ?? r?.totalAssets;

    enriched.equityCapital = eqCap || null;
    enriched.reserves = res || null;
    enriched.borrowings = borrow;
    enriched.totalLiabilitiesScreener = totalLiab;
    enriched.otherLiabilities =
      f.otherLiabilitiesAndProvisions ??
      (totalLiab != null ? Math.max(0, totalLiab - eqCap - res - borrow) : null);
    enriched.nonControllingInt = f.nonControllingInterest ?? null;
    enriched.tradePayables =
      f.tradePayablesCurrent != null || f.tradePayablesNoncurrent != null
        ? (f.tradePayablesCurrent || 0) + (f.tradePayablesNoncurrent || 0)
        : null;
    enriched.otherLiabilityItems =
      enriched.otherLiabilities != null
        ? Math.max(0, enriched.otherLiabilities - (enriched.nonControllingInt || 0) - (enriched.tradePayables || 0))
        : null;

    enriched.fixedAssets = f.fixedAssets ?? null;
    const bankGw = f.goodwillOnConsolidation || 0;
    enriched.goodwillVal = bankGw > 0 ? bankGw : null;
    enriched.otherFixedAssets = enriched.fixedAssets != null ? Math.max(0, enriched.fixedAssets - bankGw) : null;

    enriched.cwip = null;
    enriched.investments = f.investments ?? null;
    enriched.totalAssets = f.assets ?? r?.totalAssets;
    enriched.otherAssets =
      enriched.totalAssets != null
        ? Math.max(0, enriched.totalAssets - (enriched.fixedAssets || 0) - (enriched.investments || 0))
        : null;
    enriched.cashEquivalents = f.cashAndBalancesWithRBI ?? null;
    enriched.loansAndAdvances = f.advances ?? null;
    enriched.otherAssetItems =
      enriched.otherAssets != null
        ? Math.max(0, enriched.otherAssets - (enriched.cashEquivalents || 0) - (enriched.loansAndAdvances || 0))
        : (f.otherAssets ?? null);
    return enriched;
  }

  // 2. Insurance Balance Sheet schema (policyholdersFunds / investmentsShareholders)
  if (f && (f.policyholdersFunds != null || f.investmentsShareholders != null)) {
    const eqCap = f.equityCapital ?? r?.shareCapital ?? 0;
    const res = f.reserves ?? r?.totalReserves ?? 0;
    const borrow = (f.borrowingsCurrent || 0) + (f.borrowingsNoncurrent || 0);
    const totalLiab = f.equityAndLiabilities ?? f.sourcesOfFunds ?? f.assets ?? r?.totalEquityAndLiabilities;

    enriched.equityCapital = eqCap || null;
    enriched.reserves = res || null;
    enriched.borrowings = borrow;
    enriched.totalLiabilitiesScreener = totalLiab;
    enriched.otherLiabilities =
      totalLiab != null ? Math.max(0, totalLiab - eqCap - res - borrow) : null;
    enriched.nonControllingInt = f.nonControllingInterest ?? null;
    enriched.tradePayables = null;
    enriched.otherLiabilityItems = enriched.otherLiabilities;
    enriched.fixedAssets = f.fixedAssets ?? null;
    enriched.otherFixedAssets = enriched.fixedAssets;
    enriched.cwip = null;
    enriched.investments =
      (f.investmentsShareholders || 0) +
      (f.investmentsPolicyholders || 0) +
      (f.assetsHeldToCoverLinkLiabilities || 0);
    enriched.totalAssets = f.assets ?? f.applicationOfFunds ?? r?.totalAssets;
    enriched.otherAssets =
      enriched.totalAssets != null
        ? Math.max(0, enriched.totalAssets - (enriched.fixedAssets || 0) - (enriched.investments || 0))
        : null;
    enriched.cashEquivalents = f.cashAndBankBalances ?? f.cashAndCashEquivalents ?? null;
    enriched.loansAndAdvances = f.advancesAndOtherAssets ?? f.loans ?? null;
    enriched.otherAssetItems =
      enriched.otherAssets != null
        ? Math.max(0, enriched.otherAssets - (enriched.cashEquivalents || 0) - (enriched.loansAndAdvances || 0))
        : null;
    return enriched;
  }

  // 3. Corporate & NBFC Balance Sheet schema
  const eqCap = f?.equityCapital ?? r?.shareCapital ?? 0;
  const res = f?.reserves ?? r?.totalReserves ?? 0;
  const borrow = f
    ? (f.borrowingsCurrent || 0) +
      (f.borrowingsNoncurrent || 0) +
      (f.debtSecurities || 0) +
      (f.deposits || 0) +
      (f.subordinatedLiabilities || 0)
    : (r?.totalDebt ?? ((r?.longTermBorrowings || 0) + (r?.shortTermBorrowings || 0)));

  const totalLiab = f?.equityAndLiabilities ?? f?.assets ?? r?.totalEquityAndLiabilities ?? r?.totalAssets;

  enriched.equityCapital = eqCap || null;
  enriched.reserves = res || null;
  enriched.borrowings = borrow;
  enriched.totalLiabilitiesScreener = totalLiab;

  if (totalLiab != null) {
    const otherLiab = totalLiab - (eqCap + res + borrow);
    enriched.otherLiabilities = otherLiab >= 0 ? otherLiab : (r?.totalPayables ?? null);
  }
  enriched.nonControllingInt = f?.nonControllingInterest ?? null;
  enriched.tradePayables = f
    ? (f.tradePayablesCurrent || 0) + (f.tradePayablesNoncurrent || 0)
    : (r?.totalPayables ?? null);
  if (enriched.otherLiabilities != null) {
    enriched.otherLiabilityItems = Math.max(
      0,
      enriched.otherLiabilities - (enriched.nonControllingInt || 0) - (enriched.tradePayables || 0),
    );
  }

  const detailedFixedAssets = f
    ? f.fixedAssets > 0
      ? f.fixedAssets
      : (f.propertyPlantAndEquipment || 0) +
        (f.otherIntangibleAssets || 0) +
        (f.goodwill || 0) +
        (f.investmentProperty || 0)
    : null;

  // Never fall back to tangibleBookValue (which is Net Worth, not Fixed Assets)
  enriched.fixedAssets = detailedFixedAssets && detailedFixedAssets > 0 ? detailedFixedAssets : (r?.fixedAssets ?? null);
  const ppe = f?.propertyPlantAndEquipment ?? null;
  const intang = f?.otherIntangibleAssets ?? r?.intangibleAssets ?? null;
  const gw = f ? (f.goodwill || 0) + (f.goodwillOnConsolidation || 0) : (r?.goodwill ?? 0);
  enriched.ppeAssets = ppe;
  enriched.intangibleAssetsVal = intang;
  enriched.goodwillVal = gw > 0 ? gw : null;
  enriched.otherFixedAssets =
    enriched.fixedAssets != null
      ? Math.max(0, enriched.fixedAssets - (ppe || 0) - (intang || 0) - (gw || 0))
      : null;

  enriched.cwip = f ? (f.capitalWorkInProgress ?? null) : (r?.cwip ?? r?.capitalWorkInProgress ?? null);

  const detailedInvestments = f
    ? (f.currentInvestments || 0) + (f.noncurrentInvestments || 0) + (f.equityMethodInvestments || 0)
    : null;
  enriched.investments = detailedInvestments != null ? detailedInvestments : (r?.investments ?? r?.totalInvestments ?? null);

  const totalAssets = f?.assets ?? r?.totalAssets;
  enriched.totalAssets = totalAssets;
  if (totalAssets != null) {
    const knownDeductions = (enriched.fixedAssets || 0) + (enriched.cwip || 0) + (enriched.investments || 0);
    const otherAssets = totalAssets - knownDeductions;
    enriched.otherAssets = otherAssets >= 0 ? otherAssets : (r?.totalCash || 0) + (r?.totalReceivables || 0);
  }
  enriched.cashEquivalents = f
    ? (f.cashAndCashEquivalents || 0) + (f.otherBankBalances || 0)
    : (r?.totalCash ?? null);
  enriched.loansAndAdvances = f
    ? (f.loansCurrent || 0) + (f.loansNoncurrent || 0)
    : (r?.loans ?? null);
  if (enriched.otherAssets != null) {
    enriched.otherAssetItems = Math.max(
      0,
      enriched.otherAssets - (enriched.cashEquivalents || 0) - (enriched.loansAndAdvances || 0),
    );
  }

  return enriched;
}

function enrichBsRatios(basicBsRatios?: any[] | null, finBsAnnual?: any[] | null): any[] {
  const finByHeader = new Map<string, any>();
  if (finBsAnnual) {
    for (const f of finBsAnnual) {
      const h = formatPeriodEndHeader(f.period_end);
      if (h) finByHeader.set(h, f);
    }
  }

  if (!basicBsRatios || basicBsRatios.length === 0) {
    return (finBsAnnual || []).map((f) =>
      mapBsRecord({ header: formatPeriodEndHeader(f.period_end), period_end: f.period_end, year: f.year }, f),
    );
  }

  return basicBsRatios.map((r: any) => {
    const f = r.header ? finByHeader.get(r.header) : null;
    return mapBsRecord(r, f);
  });
}

function enrichCfRatios(basicCfRatios?: any[] | null, finCfAnnual?: any[] | null): any[] | undefined {
  if (basicCfRatios && basicCfRatios.length > 0) return basicCfRatios;
  if (!finCfAnnual || finCfAnnual.length === 0) return undefined;
  return finCfAnnual.map((c: any) => {
    const op = c.cashFlowsFromOperatingActivities ?? null;
    const inv = c.cashFlowsFromInvestingActivities ?? null;
    const fin = c.cashFlowsFromFinancingActivities ?? null;
    const capex = c["purchaseOfFixed&IntangibleAssets"] ?? c.purchaseOfPPEClassifiedAsInvesting ?? null;
    const fcf = op != null && capex != null ? op + capex : null;
    return {
      header: formatPeriodEndHeader(c.period_end),
      period_end: c.period_end,
      year: c.year,
      operatingCashFlow: op,
      investingCashFlow: inv,
      financingCashFlow: fin,
      fcf,
      capex,
      newDebtIssued: c.proceedsFromBorrowingsClassifiedAsFinancing ?? null,
      debtRepayment: c.repaymentsOfBorrowingsClassifiedAsFinancing ?? null,
      equityProceeds: c.proceedsFromIssuingSharesClassifiedAsFinancing ?? c.proceedsFromSharesClassifiedAsFinancing ?? null,
    };
  });
}

/* ─── Shareholding transformer ─── */

type ShareholdingDetailRow = {
  name: string;
  values: Record<string, string>;
};

function extractCategoryShareholders(
  sourceRows: any[],
  recentColumns: string[],
): ShareholdingDetailRow[] {
  const byName = new Map<string, Record<string, number>>();

  for (const row of sourceRows) {
    const shareholders = Array.isArray(row?.shareholders) ? row.shareholders : [];
    for (const sh of shareholders) {
      const name = String(sh?.name || "").trim();
      if (!name || !sh?.data) continue;
      const existing = byName.get(name) || {};
      for (const col of recentColumns) {
        const val = sh.data[col];
        if (typeof val === "number") {
          existing[col] = (existing[col] || 0) + val;
        }
      }
      byName.set(name, existing);
    }
  }

  const latestCol = recentColumns[recentColumns.length - 1];
  const entries: { name: string; raw: Record<string, number>; sortVal: number }[] = [];

  for (const [name, raw] of byName.entries()) {
    const hasPositive = recentColumns.some((col) => (raw[col] || 0) > 0);
    if (!hasPositive) continue;

    let sortVal = raw[latestCol] || 0;
    if (sortVal === 0) {
      for (let i = recentColumns.length - 1; i >= 0; i--) {
        if ((raw[recentColumns[i]] || 0) > 0) {
          sortVal = raw[recentColumns[i]] * 0.001;
          break;
        }
      }
    }
    entries.push({ name, raw, sortVal });
  }

  entries.sort((a, b) => b.sortVal - a.sortVal);

  return entries.map(({ name, raw }) => ({
    name,
    values: Object.fromEntries(
      recentColumns.map((col) => {
        const v = raw[col];
        return [col, typeof v === "number" && v > 0 ? v.toFixed(2) : ""];
      }),
    ),
  }));
}

function transformShareholdingPattern(
  patternData: any,
  summaryData: any,
): { rows: any[]; details: Record<string, ShareholdingDetailRow[]> } {
  const columns: string[] = patternData?.columns;
  const rows: any[] = patternData?.rows;
  if (!Array.isArray(columns) || columns.length === 0 || !Array.isArray(rows) || rows.length === 0) {
    return { rows: [], details: {} };
  }

  const recentColumns = columns.slice(-12);
  const summaryList: any[] = Array.isArray(summaryData?.summary) ? summaryData.summary : [];
  const summaryByHeader = new Map<string, any>();
  for (const item of summaryList) {
    if (item?.header) summaryByHeader.set(item.header, item);
  }

  const fiiSourceRows: any[] = [];
  const diiSourceRows: any[] = [];
  for (const r of rows) {
    const cat = String(r?.catagory || r?.category || "").toLowerCase();
    const name = String(r?.name || "").toLowerCase();
    if (cat.includes("institutionsforeign") || (name.includes("foreign") && !name.includes("promoter"))) {
      fiiSourceRows.push(r);
    } else if (cat.includes("institutionsdomestic") || name.includes("domestic")) {
      diiSourceRows.push(r);
    }
  }

  const periodRows = recentColumns.map((col) => {
    let promoters: number | null = null;
    let fiis: number | null = null;
    let diis: number | null = null;
    let government: number | null = null;
    let publicHold: number | null = null;

    for (const r of rows) {
      const val = r?.data?.[col];
      if (val == null || typeof val !== "number") continue;

      const cat = String(r.catagory || r.category || "").toLowerCase();
      const name = String(r.name || "").toLowerCase();

      if (
        cat === "indian" ||
        cat === "foreign" ||
        (name.includes("promoter") && !name.includes("non-promoter") && !name.includes("non promoter"))
      ) {
        promoters = (promoters ?? 0) + val;
      } else if (cat.includes("institutionsforeign") || name.includes("foreign")) {
        fiis = (fiis ?? 0) + val;
      } else if (cat.includes("institutionsdomestic") || name.includes("domestic")) {
        diis = (diis ?? 0) + val;
      } else if (cat.includes("goverment") || cat.includes("government") || name.includes("government")) {
        government = (government ?? 0) + val;
      } else if (cat.includes("noninstitutions") || name.includes("non-institutions")) {
        publicHold = (publicHold ?? 0) + val;
      }
    }

    const sumEntry = summaryByHeader.get(col);
    const shareholders = sumEntry?.totalShareholders ?? null;

    return {
      period: col,
      ...(promoters != null ? { promoters } : {}),
      ...(fiis != null ? { fiis } : {}),
      ...(diis != null ? { diis } : {}),
      ...(government != null ? { government } : {}),
      ...(publicHold != null ? { public: publicHold } : {}),
      ...(shareholders != null ? { shareholders } : {}),
    };
  });

  const fiiDetails = extractCategoryShareholders(fiiSourceRows, recentColumns);
  const diiDetails = extractCategoryShareholders(diiSourceRows, recentColumns);
  const details: Record<string, ShareholdingDetailRow[]> = {};
  if (fiiDetails.length > 0) details["FIIs"] = fiiDetails;
  if (diiDetails.length > 0) details["DIIs"] = diiDetails;

  return { rows: periodRows, details };
}

/* ─── Documents transformer ─── */

type ConcallEntry = { period: string; sortTs: number; transcript_url?: string; ppt_url?: string };

function transformConcalls(transcripts: any[], presentations: any[]): any[] {
  const byPeriod = new Map<string, ConcallEntry>();

  const upsert = (item: any, kind: "transcript" | "ppt") => {
    const link = item?.pdf_file_link || item?.pdf_file_link_hist;
    if (!link) return;
    const period = formatDateHeader(item.announcement_date) || "Update";
    const ts = Number(item.timestamp_unix || 0);
    const existing: ConcallEntry = byPeriod.get(period) || { period, sortTs: ts };
    if (ts > existing.sortTs) existing.sortTs = ts;
    if (kind === "transcript" && !existing.transcript_url) existing.transcript_url = link;
    if (kind === "ppt" && !existing.ppt_url) existing.ppt_url = link;
    byPeriod.set(period, existing);
  };

  for (const t of transcripts) upsert(t, "transcript");
  for (const p of presentations) upsert(p, "ppt");

  return Array.from(byPeriod.values())
    .sort((a, b) => b.sortTs - a.sortTs)
    .slice(0, 12)
    .map(({ sortTs: _ts, ...rest }) => rest);
}

/* ─── Fetch company data (for company analysis page) ─── */

export async function fetchStockData(name: string): Promise<CompanyData> {
  const cacheKey = name.toLowerCase().trim();

  const cached = companyCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const candidates = getSymbolCandidates(name);

  let profile: any = null;
  let resolvedSymbol = candidates[0];

  for (const sym of candidates) {
    console.log(`[FinEdge] Trying symbol "${sym}" for query "${name}"`);
    profile = await finedgeFetchSafe(`/company-profile/${encodeURIComponent(sym)}`);
    if (profile && (profile.name || profile.symbol)) {
      resolvedSymbol = sym;
      console.log(`[FinEdge] Symbol "${sym}" resolved for "${name}"`);
      break;
    }
  }

  if (!profile || (!profile.name && !profile.symbol)) {
    throw new Error(
      `"${name}" is not available in your current FinEdge plan or was not found.`
    );
  }

  const symbol = resolvedSymbol;
  const encSym = encodeURIComponent(symbol);
  const today = isoDateOffset(0);
  const oneYearAgo = isoDateOffset(365);
  const threeYearsAgo = isoDateOffset(3 * 365);
  const tenYearsAgo = isoDateOffset(10 * 365);

  // ── Batch 1: Quote + Consolidated Financials (statement_type=c) ──
  const [quoteData, plConsBasic, bsConsBasic, cfConsBasic, plConsFinQ, plConsFinA, bsConsFinA, cfConsFinA] = await Promise.all([
    finedgeFetchSafe(`/quote?symbol=${encSym}`),
    finedgeFetchSafe(`/basic-financials/${encSym}?statement_type=c&statement_code=pl`),
    finedgeFetchSafe(`/basic-financials/${encSym}?statement_type=c&statement_code=bs`),
    finedgeFetchSafe(`/basic-financials/${encSym}?statement_type=c&statement_code=cf`),
    finedgeFetchSafe(`/financials/${encSym}?statement_type=c&statement_code=pl&period=quarterly`),
    finedgeFetchSafe(`/financials/${encSym}?statement_type=c&statement_code=pl&period=annual`),
    finedgeFetchSafe(`/financials/${encSym}?statement_type=c&statement_code=bs&period=annual`),
    finedgeFetchSafe(`/financials/${encSym}?statement_type=c&statement_code=cf&period=annual`),
  ]);

  await delay(350);

  // ── Batch 2: Ratios, Peers, Segments, Shareholdings ──
  const [ratiosPrCons, dailyPriceRatiosCons, peersData, segAnnualC, segQuarterlyC, shPatternQ, shPatternA, shSummaryQ] =
    await Promise.all([
      finedgeFetchSafe(`/ratios/${encSym}?statement_type=c&ratio_type=pr`),
      finedgeFetchSafe(`/daily-price-ratios/${encSym}?statement_type=c`),
      finedgeFetchSafe(`/peers/${encSym}?group=sector`),
      finedgeFetchSafe(`/segment-revenue/${encSym}?statement_type=c&statement_code=pl&period=annual`),
      finedgeFetchSafe(`/segment-revenue/${encSym}?statement_type=c&statement_code=pl&period=quarterly`),
      finedgeFetchSafe(`/shareholdings/pattern/${encSym}?period=quarterly`),
      finedgeFetchSafe(`/shareholdings/pattern/${encSym}?period=annual`),
      finedgeFetchSafe(`/shareholdings/summary/${encSym}?period=quarterly`),
    ]);

  await delay(350);

  // ── Batch 3: Corporate Actions & Documents ──
  const [caData, annData, reportsData, crData, transcriptsData, presentationsData] = await Promise.all([
    finedgeFetchSafe(`/corporate-actions/all?symbol=${encSym}&from_date=${tenYearsAgo}&to_date=${today}`),
    finedgeFetchSafe(`/corp-announcements?symbol=${encSym}&from_date=${oneYearAgo}&to_date=${today}`),
    finedgeFetchSafe(`/company-reports/${encSym}`),
    finedgeFetchSafe(`/credit-ratings?symbol=${encSym}&from_date=${threeYearsAgo}&to_date=${today}`),
    finedgeFetchSafe(`/investor-call-transcripts?symbol=${encSym}&from_date=${threeYearsAgo}&to_date=${today}`),
    finedgeFetchSafe(`/investor-presentations?symbol=${encSym}&from_date=${threeYearsAgo}&to_date=${today}`),
  ]);

  await delay(350);

  // ── Batch 4: Standalone Financials (statement_type=s) + Segment/Ratio fallback ──
  const [plStdBasic, bsStdBasic, cfStdBasic, plStdFinQ, plStdFinA, bsStdFinA, cfStdFinA, segAnnualS, segQuarterlyS, ratiosPrStd, dailyPriceRatiosStd] =
    await Promise.all([
      finedgeFetchSafe(`/basic-financials/${encSym}?statement_type=s&statement_code=pl`),
      finedgeFetchSafe(`/basic-financials/${encSym}?statement_type=s&statement_code=bs`),
      finedgeFetchSafe(`/basic-financials/${encSym}?statement_type=s&statement_code=cf`),
      finedgeFetchSafe(`/financials/${encSym}?statement_type=s&statement_code=pl&period=quarterly`),
      finedgeFetchSafe(`/financials/${encSym}?statement_type=s&statement_code=pl&period=annual`),
      finedgeFetchSafe(`/financials/${encSym}?statement_type=s&statement_code=bs&period=annual`),
      finedgeFetchSafe(`/financials/${encSym}?statement_type=s&statement_code=cf&period=annual`),
      !segAnnualC?.segment_revenues ? finedgeFetchSafe(`/segment-revenue/${encSym}?statement_type=s&statement_code=pl&period=annual`) : null,
      !segQuarterlyC?.segment_revenues ? finedgeFetchSafe(`/segment-revenue/${encSym}?statement_type=s&statement_code=pl&period=quarterly`) : null,
      !ratiosPrCons?.ratios?.length ? finedgeFetchSafe(`/ratios/${encSym}?statement_type=s&ratio_type=pr`) : null,
      !dailyPriceRatiosCons?.price_ratios?.length ? finedgeFetchSafe(`/daily-price-ratios/${encSym}?statement_type=s`) : null,
    ]);

  // Live quote extraction
  const quoteInfo = quoteData?.[symbol] || quoteData?.[profile.nse_code] || Object.values(quoteData || {})[0] || null;
  const effectiveMarketCap = quoteInfo?.market_cap ?? profile.market_cap;
  const marketCapFormatted = effectiveMarketCap ? formatCrValue(Number(effectiveMarketCap)) : undefined;

  const data: CompanyData = {
    companyName: profile.name || name,
    tickerId: profile.symbol || profile.nse_code || symbol,
    companyProfile: profile.description || "",
    industry: profile.industry || profile.sector || "",
    keyMetrics: undefined,
    stockDetailsReusableData: {
      marketCap: effectiveMarketCap || undefined,
      website: profile.website || undefined,
      bseCode: profile.bse_code || undefined,
      nseCode: profile.nse_code || symbol,
      sector: profile.sector || undefined,
      macroSector: profile.macro_sector || undefined,
      subIndustry: profile.sub_industry || undefined,
    },
  };

  if (quoteInfo?.change != null) {
    const parsedChange = parseFloat(String(quoteInfo.change).replace("%", ""));
    if (!isNaN(parsedChange)) data.percentChange = parsedChange;
  }

  // Primary financial sources: Consolidated (c), falling back to Standalone (s) if c has no data
  const plPrimaryBasic = extractArray(plConsBasic, "ratios", "data") ?? extractArray(plStdBasic, "ratios", "data");
  const plPrimaryFinQ = extractArray(plConsFinQ, "financials", "data") ?? extractArray(plStdFinQ, "financials", "data");
  const plPrimaryFinA = extractArray(plConsFinA, "financials", "data") ?? extractArray(plStdFinA, "financials", "data");

  const bsPrimaryBasic = extractArray(bsConsBasic, "ratios", "data") ?? extractArray(bsStdBasic, "ratios", "data");
  const bsPrimaryFinA = extractArray(bsConsFinA, "financials", "data") ?? extractArray(bsStdFinA, "financials", "data");
  const cfPrimaryBasic = extractArray(cfConsBasic, "ratios", "data") ?? extractArray(cfStdBasic, "ratios", "data");
  const cfPrimaryFinA = extractArray(cfConsFinA, "financials", "data") ?? extractArray(cfStdFinA, "financials", "data");

  // ─── Build Primary (Consolidated) P&L & Quarterly Results ───
  let metricsSource: any = null;
  let eps: number | undefined;

  if (plPrimaryBasic || plPrimaryFinA) {
    const enrichedPl = enrichAnnualPlRatios(plPrimaryBasic, plPrimaryFinA, plPrimaryFinQ, cfPrimaryFinA);
    data.profitLoss = buildFinancialTable(
      enrichedPl,
      isBankDataset(enrichedPl) ? BANK_PL_METRIC_KEYS : PL_METRIC_KEYS,
    );

    const ttm = enrichedPl.find((r: any) => r.header === "TTM");
    const latestAnnual = enrichedPl.find((r: any) => r.header !== "TTM");
    metricsSource = ttm || latestAnnual;
    if (metricsSource) eps = metricsSource.epsInRs;
  }

  if (plPrimaryFinQ && plPrimaryFinQ.length > 0) {
    const recentQuarters = [...plPrimaryFinQ]
      .sort((a, b) => Number(b.period_end || 0) - Number(a.period_end || 0))
      .slice(0, 12)
      .map((q) => mapQuarterlyFinancialRecord(q));
    data.quarterlyResults = buildFinancialTable(
      recentQuarters,
      isBankDataset(recentQuarters) ? BANK_QUARTERLY_METRIC_KEYS : QUARTERLY_METRIC_KEYS,
    );
  } else if (plPrimaryBasic || plPrimaryFinA) {
    const enrichedPl = enrichAnnualPlRatios(plPrimaryBasic, plPrimaryFinA, plPrimaryFinQ, cfPrimaryFinA);
    data.quarterlyResults = buildFinancialTable(
      enrichedPl,
      isBankDataset(enrichedPl) ? BANK_QUARTERLY_METRIC_KEYS : QUARTERLY_METRIC_KEYS,
    );
  }

  // ─── Build Standalone Tables (statement_type=s) ───
  const plStdRatios = extractArray(plStdBasic, "ratios", "data");
  const plStdQ = extractArray(plStdFinQ, "financials", "data");
  const plStdA = extractArray(plStdFinA, "financials", "data");
  const cfStdA = extractArray(cfStdFinA, "financials", "data");
  if (plStdRatios || plStdA) {
    const enrichedStdPl = enrichAnnualPlRatios(plStdRatios, plStdA, plStdQ, cfStdA);
    data.profitLossStandalone = buildFinancialTable(
      enrichedStdPl,
      isBankDataset(enrichedStdPl) ? BANK_PL_METRIC_KEYS : PL_METRIC_KEYS,
    );
  }
  if (plStdQ && plStdQ.length > 0) {
    const recentStdQ = [...plStdQ]
      .sort((a, b) => Number(b.period_end || 0) - Number(a.period_end || 0))
      .slice(0, 12)
      .map((q) => mapQuarterlyFinancialRecord(q));
    data.quarterlyResultsStandalone = buildFinancialTable(
      recentStdQ,
      isBankDataset(recentStdQ) ? BANK_QUARTERLY_METRIC_KEYS : QUARTERLY_METRIC_KEYS,
    );
  } else if (plStdRatios || plStdA) {
    const enrichedStdPl = enrichAnnualPlRatios(plStdRatios, plStdA, plStdQ, cfStdA);
    data.quarterlyResultsStandalone = buildFinancialTable(
      enrichedStdPl,
      isBankDataset(enrichedStdPl) ? BANK_QUARTERLY_METRIC_KEYS : QUARTERLY_METRIC_KEYS,
    );
  }

  const bsStdRatios = extractArray(bsStdBasic, "ratios", "data");
  const bsStdA = extractArray(bsStdFinA, "financials", "data");
  if (bsStdRatios || bsStdA) {
    data.balanceSheetStandalone = buildFinancialTable(enrichBsRatios(bsStdRatios, bsStdA), BS_METRIC_KEYS);
  }

  const cfStdRatios = enrichCfRatios(extractArray(cfStdBasic, "ratios", "data"), cfStdA);
  if (cfStdRatios) {
    data.cashFlowStandalone = buildFinancialTable(cfStdRatios, CF_METRIC_KEYS);
  }

  // ─── Balance Sheet metrics source & Core Screener Ratios ───
  let bsMetricsSource: any = null;
  if (bsPrimaryBasic) {
    bsMetricsSource = bsPrimaryBasic.find((r: any) => r.header === "TTM") || bsPrimaryBasic[0];
  }

  const shares = quoteInfo?.shares || metricsSource?.sharesOutstanding || metricsSource?.dilutedSharesOutstanding;
  let currentPriceCalculated: number | undefined;
  if (quoteInfo?.current_price) {
    currentPriceCalculated = Number(quoteInfo.current_price);
  } else if (profile.current_price || profile.price || profile.close) {
    currentPriceCalculated = Number(profile.current_price || profile.price || profile.close);
  } else if (effectiveMarketCap && shares) {
    currentPriceCalculated = (Number(effectiveMarketCap) * 10000000) / shares;
  }

  if (currentPriceCalculated) {
    data.currentPrice = { NSE: Math.round(currentPriceCalculated * 100) / 100 };
  }

  let highLowFormatted: string | undefined;
  const highVal = quoteInfo?.high52 ?? profile.high_52 ?? profile.year_high ?? profile.high52;
  const lowVal = quoteInfo?.low52 ?? profile.low_52 ?? profile.year_low ?? profile.low52;
  if (highVal && lowVal) {
    highLowFormatted = `₹${Math.round(Number(highVal))} / ₹${Math.round(Number(lowVal))}`;
    data.yearHigh = Number(highVal);
    data.yearLow = Number(lowVal);
  }

  const consPe = dailyPriceRatiosCons?.price_ratios?.[0]?.pe;
  const stdPe = dailyPriceRatiosStd?.price_ratios?.[0]?.pe;
  const rawPriceRatioPe = consPe != null && Number(consPe) > 0 ? consPe : (stdPe != null && Number(stdPe) > 0 ? stdPe : null);
  let stockPeFormatted: string | undefined;
  const netProfitCr = metricsSource?.netProfit ? metricsSource.netProfit / 10000000 : null;
  if (rawPriceRatioPe != null) {
    stockPeFormatted = Number(rawPriceRatioPe).toFixed(1);
  } else if (effectiveMarketCap && netProfitCr && netProfitCr > 0) {
    stockPeFormatted = (Number(effectiveMarketCap) / netProfitCr).toFixed(1);
  } else if (currentPriceCalculated && eps && eps > 0) {
    stockPeFormatted = (currentPriceCalculated / eps).toFixed(1);
  }

  const latestPrRatio = ratiosPrCons?.ratios?.[0] ?? ratiosPrStd?.ratios?.[0];
  let roceFormatted: string | undefined;
  if (latestPrRatio?.returnOnCapital != null) {
    roceFormatted = `${(Number(latestPrRatio.returnOnCapital) * 100).toFixed(1)} %`;
  } else if (metricsSource?.ebit && bsMetricsSource) {
    const capEmployed = (bsMetricsSource.totalEquity || 0) + (bsMetricsSource.totalDebt || 0);
    if (capEmployed > 0) {
      roceFormatted = `${((metricsSource.ebit / capEmployed) * 100).toFixed(1)} %`;
    }
  }

  let roeFormatted: string | undefined;
  if (latestPrRatio?.returnOnEquity != null) {
    roeFormatted = `${(Number(latestPrRatio.returnOnEquity) * 100).toFixed(1)} %`;
  } else if (metricsSource?.netProfit && bsMetricsSource?.totalEquity && bsMetricsSource.totalEquity > 0) {
    roeFormatted = `${((metricsSource.netProfit / bsMetricsSource.totalEquity) * 100).toFixed(1)} %`;
  }

  // Dividend Yield from TTM dividends or payout/PE
  let divYieldFormatted: string | undefined;
  const oneYearUnix = Math.floor(Date.now() / 1000) - 365 * 86400;
  const ttmDivSum = Array.isArray(caData)
    ? caData
        .filter((a: any) => a?.action === "dividend" && (a.timestamp_unix || 0) >= oneYearUnix && typeof (a.adj_amount ?? a.amount) === "number")
        .reduce((sum: number, a: any) => sum + Number(a.adj_amount ?? a.amount), 0)
    : 0;

  if (profile.dividend_yield) {
    divYieldFormatted = `${Number(profile.dividend_yield).toFixed(2)} %`;
  } else if (ttmDivSum > 0 && currentPriceCalculated && currentPriceCalculated > 0) {
    divYieldFormatted = `${((ttmDivSum / currentPriceCalculated) * 100).toFixed(2)} %`;
  } else if (metricsSource?.dividendPayout != null && stockPeFormatted) {
    const peNum = parseFloat(stockPeFormatted);
    if (peNum > 0) {
      divYieldFormatted = `${((metricsSource.dividendPayout / peNum) * 100).toFixed(2)} %`;
    }
  }

  // ─── Key Ratios ───
  type MetricItem = { displayName: string; value: string | number | null };
  const keyRatiosGrouped: Record<string, MetricItem[]> = {};

  const valuation: MetricItem[] = [];
  if (marketCapFormatted) valuation.push({ displayName: "Market Cap", value: marketCapFormatted });
  if (currentPriceCalculated) valuation.push({ displayName: "Current Price", value: `₹${Math.round(currentPriceCalculated)}` });
  if (highLowFormatted) valuation.push({ displayName: "High / Low", value: highLowFormatted });
  if (stockPeFormatted) valuation.push({ displayName: "Stock P/E", value: stockPeFormatted });
  if (bsMetricsSource?.bookValuepershare) valuation.push({ displayName: "Book Value", value: `₹${bsMetricsSource.bookValuepershare.toFixed(1)}` });
  if (divYieldFormatted) valuation.push({ displayName: "Dividend Yield", value: divYieldFormatted });
  if (roceFormatted) valuation.push({ displayName: "ROCE", value: roceFormatted });
  if (roeFormatted) valuation.push({ displayName: "ROE", value: roeFormatted });
  if (metricsSource?.adjustedFaceValue) valuation.push({ displayName: "Face Value", value: `₹${Number(metricsSource.adjustedFaceValue).toFixed(2)}` });
  if (eps) valuation.push({ displayName: "EPS (TTM)", value: `₹${eps.toFixed(2)}` });
  if (metricsSource?.salesPerShare) valuation.push({ displayName: "Sales Per Share", value: `₹${metricsSource.salesPerShare.toFixed(2)}` });
  if (valuation.length > 0) keyRatiosGrouped["Valuation"] = valuation;

  const profitability: MetricItem[] = [];
  if (metricsSource?.operatingRevenue && metricsSource?.operatingProfit) {
    const opm = (metricsSource.operatingProfit / metricsSource.operatingRevenue) * 100;
    profitability.push({ displayName: "OPM %", value: `${opm.toFixed(2)}%` });
  }
  if (metricsSource?.operatingRevenue) profitability.push({ displayName: "Revenue", value: formatToCr(metricsSource.operatingRevenue) });
  if (metricsSource?.operatingProfit) profitability.push({ displayName: "Operating Profit", value: formatToCr(metricsSource.operatingProfit) });
  if (metricsSource?.ebitda) profitability.push({ displayName: "EBITDA", value: formatToCr(metricsSource.ebitda) });
  if (metricsSource?.netProfit) profitability.push({ displayName: "Net Profit", value: formatToCr(metricsSource.netProfit) });
  if (profitability.length > 0) keyRatiosGrouped["Profitability"] = profitability;

  const bsHighlights: MetricItem[] = [];
  if (bsMetricsSource?.totalAssets) bsHighlights.push({ displayName: "Total Assets", value: formatToCr(bsMetricsSource.totalAssets) });
  if (bsMetricsSource?.totalEquity) bsHighlights.push({ displayName: "Total Equity", value: formatToCr(bsMetricsSource.totalEquity) });
  if (bsMetricsSource?.totalDebt != null) bsHighlights.push({ displayName: "Total Debt", value: formatToCr(bsMetricsSource.totalDebt) });
  if (bsMetricsSource?.totalCash) bsHighlights.push({ displayName: "Cash", value: formatToCr(bsMetricsSource.totalCash) });
  if (bsHighlights.length > 0) keyRatiosGrouped["Balance Sheet"] = bsHighlights;

  const dividends: MetricItem[] = [];
  if (metricsSource?.dividendPayout != null) dividends.push({ displayName: "Dividend Payout", value: `${(metricsSource.dividendPayout * 100).toFixed(1)}%` });
  if (metricsSource?.tax != null) dividends.push({ displayName: "Tax Rate", value: `${(metricsSource.tax * 100).toFixed(1)}%` });
  if (shares) {
    const sharesCr = Number(shares) / 10000000;
    dividends.push({ displayName: "Shares Outstanding", value: `${sharesCr.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr` });
  }
  if (dividends.length > 0) keyRatiosGrouped["Dividends & Shares"] = dividends;

  data.keyMetrics = Object.keys(keyRatiosGrouped).length > 0 ? keyRatiosGrouped : undefined;

  // ─── Primary Balance Sheet & Cash Flow ───
  if (bsPrimaryBasic || bsPrimaryFinA) {
    data.balanceSheet = buildFinancialTable(enrichBsRatios(bsPrimaryBasic, bsPrimaryFinA), BS_METRIC_KEYS);
  }
  const cfPrimaryRows = enrichCfRatios(cfPrimaryBasic, cfPrimaryFinA);
  if (cfPrimaryRows) {
    data.cashFlow = buildFinancialTable(cfPrimaryRows, CF_METRIC_KEYS);
  }

  // ─── Shareholding Pattern ───
  const shQuarterly = transformShareholdingPattern(shPatternQ, shSummaryQ);
  const shYearly = transformShareholdingPattern(shPatternA, null);
  if (shQuarterly.rows.length > 0 || shYearly.rows.length > 0) {
    data.shareholding = {
      quarterly: shQuarterly.rows,
      yearly: shYearly.rows.length > 0 ? shYearly.rows : shQuarterly.rows,
      quarterlyDetails: shQuarterly.details,
      yearlyDetails: shYearly.rows.length > 0 ? shYearly.details : shQuarterly.details,
    };
  }

  // ─── Corporate Actions ───
  if (Array.isArray(caData) && caData.length > 0) {
    data.stockCorporateActionData = caData.map((item: any) => ({
      date: item.ex_date || (item.timestamp_unix ? new Date(item.timestamp_unix * 1000).toISOString().slice(0, 10) : ""),
      type: item.action ? String(item.action).replace(/\b\w/g, (c) => c.toUpperCase()) : "Action",
      purpose: item.action || item.dividend_type || "",
      details: item.subject || (item.amount != null ? `Rs. ${item.amount}` : ""),
    }));
  }

  // ─── Documents ───
  const combinedDocs: any = {};

  if (Array.isArray(annData) && annData.length > 0) {
    combinedDocs.announcements = annData.slice(0, 20).map((a: any) => ({
      title: a.category || "Corporate Announcement",
      description: a.description || "",
      date: a.announcement_date ? String(a.announcement_date).slice(0, 10) : "",
      link: a.pdf_file_link || a.pdf_file_link_hist || "",
    }));
  }

  const rawReports = reportsData?.reports || (Array.isArray(reportsData) ? reportsData : []);
  if (Array.isArray(rawReports) && rawReports.length > 0) {
    combinedDocs.annualReports = rawReports.map((r: any) => ({
      title: `Financial Year ${r.year || r.period || ""}`.trim(),
      year: r.year,
      period: r.period,
      link: r.nse_url || r.bse_url || "",
      source: r.nse_url ? "from nse" : (r.bse_url ? "from bse" : ""),
    }));
  }

  if (Array.isArray(crData) && crData.length > 0) {
    combinedDocs.creditRatings = crData.slice(0, 15).map((cr: any) => ({
      title: cr.announcement_date ? `Rating update (${String(cr.announcement_date).slice(0, 10)})` : (cr.category || "Credit Rating"),
      desc: cr.description || "",
      link: cr.pdf_file_link || cr.pdf_file_link_hist || "",
    }));
  }

  const concalls = transformConcalls(
    Array.isArray(transcriptsData) ? transcriptsData : [],
    Array.isArray(presentationsData) ? presentationsData : [],
  );
  if (concalls.length > 0) {
    combinedDocs.concalls = concalls;
  }

  if (Object.keys(combinedDocs).length > 0) {
    data.documents = combinedDocs;
  }

  // ─── Segment Revenue ───
  const segAnnual = segAnnualC?.segment_revenues ? segAnnualC : segAnnualS;
  const segQuarterly = segQuarterlyC?.segment_revenues ? segQuarterlyC : segQuarterlyS;
  if (segAnnual?.segment_revenues || segQuarterly?.segment_revenues) {
    data.segmentRevenue = {
      annual: segAnnual?.segment_revenues || [],
      quarterly: segQuarterly?.segment_revenues || [],
    };
  }

  // ─── Peer Comparison List ───
  const peerSymbols: string[] = peersData?.peers || [];
  if (peerSymbols.length > 0) {
    const peersList: any[] = [
      {
        tickerId: symbol,
        companyName: profile.name || symbol,
        price: currentPriceCalculated ? `₹${Math.round(currentPriceCalculated).toLocaleString("en-IN")}` : "—",
        priceToEarningsValueRatio: stockPeFormatted || "—",
        marketCap: effectiveMarketCap ? `₹${Math.round(Number(effectiveMarketCap)).toLocaleString("en-IN")}` : "—",
        dividendYieldIndicatedAnnualDividend: divYieldFormatted || "—",
        returnOnAverageEquityTrailing12Month: roeFormatted || "—",
        returnOnCapitalEmployed: roceFormatted || "—",
        isCurrent: true,
      },
    ];

    const otherSyms = peerSymbols.filter((p) => p.toUpperCase() !== symbol.toUpperCase()).slice(0, 5);
    if (otherSyms.length > 0) {
      await delay(200);
      const quoteQuery = otherSyms.map((s) => `symbol=${encodeURIComponent(s)}`).join("&");
      const [peerQuotes, ...peerDetails] = await Promise.all([
        finedgeFetchSafe(`/quote?${quoteQuery}`),
        ...otherSyms.map(async (p) => {
          const ep = encodeURIComponent(p);
          const [prof, dpr, ratiosPr] = await Promise.all([
            finedgeFetchSafe(`/company-profile/${ep}`),
            finedgeFetchSafe(`/daily-price-ratios/${ep}?statement_type=c`),
            finedgeFetchSafe(`/ratios/${ep}?statement_type=c&ratio_type=pr`),
          ]);
          return { sym: p, prof, dpr, ratiosPr };
        }),
      ]);

      for (const { sym, prof, dpr, ratiosPr } of peerDetails) {
        const pq = peerQuotes?.[sym];
        const pPrice = pq?.current_price ?? prof?.current_price ?? prof?.price;
        const pMarCap = pq?.market_cap ?? prof?.market_cap;
        const pPe = dpr?.price_ratios?.[0]?.pe ?? prof?.pe;
        const pPr = ratiosPr?.ratios?.[0];
        const pRoe = pPr?.returnOnEquity != null ? `${(Number(pPr.returnOnEquity) * 100).toFixed(1)} %` : (prof?.roe ? `${Number(prof.roe).toFixed(1)} %` : "—");
        const pRoce = pPr?.returnOnCapital != null ? `${(Number(pPr.returnOnCapital) * 100).toFixed(1)} %` : (prof?.roce ? `${Number(prof.roce).toFixed(1)} %` : "—");

        peersList.push({
          tickerId: prof?.symbol || sym,
          companyName: prof?.name || sym,
          price: pPrice != null ? `₹${Math.round(Number(pPrice)).toLocaleString("en-IN")}` : "—",
          priceToEarningsValueRatio: pPe != null ? Number(pPe).toFixed(1) : "—",
          marketCap: pMarCap != null ? `₹${Math.round(Number(pMarCap)).toLocaleString("en-IN")}` : "—",
          dividendYieldIndicatedAnnualDividend: prof?.dividend_yield ? `${Number(prof.dividend_yield).toFixed(2)} %` : "—",
          returnOnAverageEquityTrailing12Month: pRoe,
          returnOnCapitalEmployed: pRoce,
          isCurrent: false,
        });
      }
    }

    data.peerCompanyList = peersList;
  }

  // Cache the result
  companyCache.set(cacheKey, {
    data,
    expiresAt: Date.now() + COMPANY_DATA_TTL,
  });

  if (companyCache.size > 200) {
    const oldestKey = companyCache.keys().next().value;
    if (oldestKey) companyCache.delete(oldestKey);
  }

  return data;
}
