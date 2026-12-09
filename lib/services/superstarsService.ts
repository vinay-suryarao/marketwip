/* ─── Superstars / Superinvestor Portfolio Service (powered by FinEdge API) ─── */

export type SuperstarCategory = "individual" | "institutional" | "fii";

export type SuperstarHolding = {
  companyName?: string;
  symbol?: string;
  holdingValue?: number;
  holdingPercentage?: number;
  quantity?: number;
  [key: string]: unknown;
};

export type SuperstarTransaction = {
  companyName?: string;
  symbol?: string;
  type?: "Buy" | "Sell" | "Increase" | "Decrease" | string;
  quantity?: number;
  value?: number;
  date?: string;
  [key: string]: unknown;
};

export type SuperstarSectorAllocation = {
  sector?: string;
  percentage?: number;
  value?: number;
  [key: string]: unknown;
};

export type Superstar = {
  name: string;
  category?: SuperstarCategory;
  portfolioValue?: number;
  portfolioValueChange?: number;
  numberOfStocks?: number;
  sectorPreference?: SuperstarSectorAllocation[];
  topHoldings?: SuperstarHolding[];
  recentlyBought?: SuperstarTransaction[];
  recentlySold?: SuperstarTransaction[];
  quarterlyNetWorth?: number;
  [key: string]: unknown;
};

export type SuperstarsData = {
  investors: Superstar[];
  lastUpdated?: string;
  trackedStocksCount?: number;
};

const BASE_URL = "https://data.finedgeapi.com/api/v1";

function getApiKey(): string {
  const key = process.env.FINEDGE_API_KEY?.trim();
  if (!key) {
    throw new Error("FINEDGE_API_KEY is not set in environment variables");
  }
  return key.replace(/^["']|["']$/g, "");
}

async function finedgeFetchSafe(endpoint: string, retries = 2): Promise<any | null> {
  const apiKey = getApiKey();
  const separator = endpoint.includes("?") ? "&" : "?";
  const url = `${BASE_URL}${endpoint}${separator}token=${encodeURIComponent(apiKey)}`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (response.status === 429 || response.status === 503) {
        continue;
      }
      if (!response.ok) return null;
      const text = await response.text();
      if (!text || !text.trim()) return null;
      return JSON.parse(text);
    } catch {
      if (attempt === retries) return null;
    }
  }
  return null;
}

/* ─── Cache (30 min TTL) ─── */

type CacheEntry<T> = { data: T; expiresAt: number };
let superstarsCache: CacheEntry<SuperstarsData> | null = null;
const SUPERSTARS_TTL = 30 * 60 * 1000;

/* ─── Curated Universe of Nifty + Popular Superstar Stocks ─── */

const TRACKED_STOCKS: { symbol: string; name: string; sector: string }[] = [
  // Superstar Individual Investor Favorites
  { symbol: "TITAN", name: "Titan Company Ltd", sector: "Consumer Durables" },
  { symbol: "KARURVYSYA", name: "Karur Vysya Bank Ltd", sector: "Financial Services" },
  { symbol: "FEDERALBNK", name: "Federal Bank Ltd", sector: "Financial Services" },
  { symbol: "CANBK", name: "Canara Bank", sector: "Financial Services" },
  { symbol: "NCC", name: "NCC Ltd", sector: "Construction" },
  { symbol: "FORTIS", name: "Fortis Healthcare Ltd", sector: "Healthcare" },
  { symbol: "METROBRAND", name: "Metro Brands Ltd", sector: "Consumer Durables" },
  { symbol: "STAR", name: "Strides Pharma Science Ltd", sector: "Healthcare" },
  { symbol: "TATAELXSI", name: "Tata Elxsi Ltd", sector: "IT" },
  { symbol: "VAIBHAVGBL", name: "Vaibhav Global Ltd", sector: "Consumer Durables" },
  { symbol: "ATULAUTO", name: "Atul Auto Ltd", sector: "Automobile" },
  { symbol: "ELECON", name: "Elecon Engineering Co Ltd", sector: "Capital Goods" },
  { symbol: "TEJASNET", name: "Tejas Networks Ltd", sector: "Telecom" },
  { symbol: "NEULANDLAB", name: "Neuland Laboratories Ltd", sector: "Healthcare" },
  { symbol: "PRAJIND", name: "Praj Industries Ltd", sector: "Capital Goods" },
  { symbol: "PATELENG", name: "Patel Engineering Ltd", sector: "Construction" },
  { symbol: "SAFARI", name: "Safari Industries Ltd", sector: "Consumer Durables" },
  { symbol: "SHAILY", name: "Shaily Engineering Plastics Ltd", sector: "Chemicals" },
  { symbol: "NAZARA", name: "Nazara Technologies Ltd", sector: "Media & Gaming" },
  { symbol: "APTUS", name: "Aptus Value Housing Finance", sector: "Financial Services" },
  { symbol: "CONCORDBIO", name: "Concord Biotech Ltd", sector: "Healthcare" },
  { symbol: "SUDARSCHEM", name: "Sudarshan Chemical Industries", sector: "Chemicals" },
  { symbol: "CERA", name: "Cera Sanitaryware Ltd", sector: "Consumer Durables" },
  { symbol: "GREAVESCOT", name: "Greaves Cotton Ltd", sector: "Capital Goods" },
  { symbol: "VSTIND", name: "VST Industries Ltd", sector: "FMCG" },
  { symbol: "DMART", name: "Avenue Supermarts Ltd", sector: "Retail" },
  { symbol: "TRENT", name: "Trent Ltd", sector: "Retail" },
  { symbol: "BATAINDIA", name: "Bata India Ltd", sector: "Consumer Durables" },
  { symbol: "RALLIS", name: "Rallis India Ltd", sector: "Chemicals" },
  { symbol: "VIPIND", name: "V.I.P. Industries Ltd", sector: "Consumer Durables" },
  { symbol: "JUBLFOOD", name: "Jubilant FoodWorks Ltd", sector: "Consumer Services" },
  { symbol: "INDHOTEL", name: "Indian Hotels Co Ltd", sector: "Hospitality" },
  // Nifty 50 / Largecap Institutional & FII Favorites
  { symbol: "RELIANCE", name: "Reliance Industries Ltd", sector: "Energy" },
  { symbol: "TCS", name: "Tata Consultancy Services Ltd", sector: "IT" },
  { symbol: "HDFCBANK", name: "HDFC Bank Ltd", sector: "Financial Services" },
  { symbol: "ICICIBANK", name: "ICICI Bank Ltd", sector: "Financial Services" },
  { symbol: "INFY", name: "Infosys Ltd", sector: "IT" },
  { symbol: "ITC", name: "ITC Ltd", sector: "FMCG" },
  { symbol: "SBIN", name: "State Bank of India", sector: "Financial Services" },
  { symbol: "BHARTIARTL", name: "Bharti Airtel Ltd", sector: "Telecom" },
  { symbol: "LT", name: "Larsen & Toubro Ltd", sector: "Construction" },
  { symbol: "AXISBANK", name: "Axis Bank Ltd", sector: "Financial Services" },
  { symbol: "KOTAKBANK", name: "Kotak Mahindra Bank Ltd", sector: "Financial Services" },
  { symbol: "BAJFINANCE", name: "Bajaj Finance Ltd", sector: "Financial Services" },
  { symbol: "MARUTI", name: "Maruti Suzuki India Ltd", sector: "Automobile" },
  { symbol: "SUNPHARMA", name: "Sun Pharmaceutical Inds Ltd", sector: "Healthcare" },
  { symbol: "BEL", name: "Bharat Electronics Ltd", sector: "Capital Goods" },
  { symbol: "HINDUNILVR", name: "Hindustan Unilever Ltd", sector: "FMCG" },
];

/* ─── Known Superstar & Alias Normalization ─── */

const INVESTOR_ALIASES: { pattern: RegExp; canonical: string }[] = [
  { pattern: /^rekha\s+(rakesh\s+)?jhunjhunwala$/i, canonical: "Rekha Jhunjhunwala" },
  { pattern: /^vijay\s+(kishanlal\s+)?kedia$/i, canonical: "Vijay Kedia" },
  { pattern: /^kedia securities/i, canonical: "Vijay Kedia" },
  { pattern: /^mukul\s+(mahavir\s+)?agrawal$/i, canonical: "Mukul Agrawal" },
  { pattern: /^ashish\s+(rameshchandra\s+)?kacholia$/i, canonical: "Ashish Kacholia" },
  { pattern: /^dolly\s+khanna$/i, canonical: "Dolly Khanna" },
  { pattern: /^anil\s+(kumar\s+)?goel$/i, canonical: "Anil Kumar Goel" },
  { pattern: /^seema\s+goel$/i, canonical: "Seema Goel" },
  { pattern: /^radhakishan\s+(shivkishan\s+)?damani$/i, canonical: "Radhakishan Damani" },
  { pattern: /^bright star investments/i, canonical: "Radhakishan Damani" },
  { pattern: /^gopikishan\s+(shivkishan\s+)?damani$/i, canonical: "Gopikishan Damani" },
  { pattern: /^derive trading/i, canonical: "Radhakishan Damani" },
  { pattern: /^madhusudan\s+(murlidhar\s+)?kela$/i, canonical: "Madhusudan Kela" },
  { pattern: /^akash\s+bhanshali$/i, canonical: "Akash Bhanshali" },
  { pattern: /^nemish\s+(s\s+)?shah$/i, canonical: "Nemish Shah" },
  { pattern: /^porinju\s+(v\s+)?veliyath$/i, canonical: "Porinju Veliyath" },
  { pattern: /^ramesh\s+(s\s+)?damani$/i, canonical: "Ramesh Damani" },
  { pattern: /^kamath associates$/i, canonical: "Kamath Associates (Nikhil & Nithin)" },
];

const KNOWN_INDIVIDUAL_SUPERSTAR_RE =
  /jhunjhunwala|kedia|kacholia|mukul.*agrawal|dolly khanna|damani|bhanshali|madhusudan kela|singhania|nemish shah|anil.*goel|seema goel|porinju|pabrai|kenneth andrade|shankar sharma|samir arora|raamdeo|kamath associates|nksquared|saurabh mukherjea|sacheti/i;

const GENERIC_BUCKET_RE =
  /clearing member|\bhuf\b|\btrusts\b|\bllp\b|employees|^\s*other\s*$|unclaimed|suspense|escrow|\biepf\b|investor education|independent director|\bfirm\b|foreign institutional investor|foreign portfolio investor|bodies corporate|body corporate|non-resident|resident individual|key managerial|central government|state government|governor of|president of india|qualified institutional|\bfdi-nri\b|welfare association|relatives|minority|depository|custodian/i;

const FII_RE =
  /vanguard|blackrock|ishares|goldman sachs|morgan stanley|jpmorgan|jp morgan|fidelity|government of singapore|monetary authority of singapore|government pension fund global|norges bank|capital group|europacific|smallcap world|new world fund|malabar india|theleme|nalanda india|nomura|hsbc global|amundi|schroder|aberdeen|jupiter|rbc|ubs|credit suisse|barclays|citigroup|baillie gifford|matthews india|wasatch|william blair|t\.?\s*rowe|societe generale|bnp paribas|canada pension|cppib|stichting|calpers|calstrs|gqg|international finance corporation|international opportunities|emerging markets|offshore|mauritius|cayman|pte ltd|\binc\.?$|\bllc\.?$|\bsicav\b|\bplc\b|riambel|timf holdings|master fund|deutsche bank|bank of new york|mellon/i;

const INSTITUTIONAL_RE =
  /mutual fund|\betf\b|insurance|\blic\b|\blici\b|ulip|nps trust|national pension system|assurance|trustee|asset management|\bamc\b|nifty\s*50|small\s*cap|mid\s*cap|large\s*cap|flexi\s*cap|multi\s*cap|hybrid fund|growth fund|suuti|specified undertaking|sbi\s+(life|conservative|nifty|contra|focused|equity|bluechip|magnum|fund)|hdfc\s+(life|mutual|nifty|mid|small|flexi|balanced|top)|icici\s+prudential|nippon\s+life|uti\s+(nifty|small|mid|flexi|fund)|kotak\s+(mahindra|mutual|fund)|axis\s+(mutual|fund)|dsp\s+(small|mid|equity|fund)|sundaram\s+mutual|franklin\s+india|aditya birla|mirae|parag parikh|ppfas|quant\s+mutual|bandhan|canara robeco|motilal oswal|baroda bnp|hsbc mutual|360 one|whiteoak|abakkus|helios|invesco india|tata\s+mutual|edelweiss/i;

function normalizeInvestorName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  for (const { pattern, canonical } of INVESTOR_ALIASES) {
    if (pattern.test(cleaned)) return canonical;
  }
  // Title-case ALL CAPS names for cleaner readability
  if (cleaned === cleaned.toUpperCase() && /[A-Z]/.test(cleaned)) {
    return cleaned
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return cleaned;
}

function classifyInvestor(name: string, stockCount: number): SuperstarCategory | null {
  if (GENERIC_BUCKET_RE.test(name) || /^\d+$/.test(name) || name.length <= 3) {
    return null;
  }
  if (FII_RE.test(name)) {
    return "fii";
  }
  if (INSTITUTIONAL_RE.test(name)) {
    return "institutional";
  }
  // Exclude non-individual corporate/trust entities unless explicitly a known superstar vehicle
  if (
    !KNOWN_INDIVIDUAL_SUPERSTAR_RE.test(name) &&
    /\b(limited|ltd|private|pvt|corporation|corp|industries|enterprises|holdings|trust|fund|bank|company|americas|securities|ventures|partners|capital|advisors|management|foundation|society|council|authority)\b/i.test(name)
  ) {
    return null;
  }
  // For individual names: include known Indian superstars OR individuals holding 2+ distinct companies
  if (KNOWN_INDIVIDUAL_SUPERSTAR_RE.test(name) || stockCount >= 2) {
    return "individual";
  }
  return null;
}

/* ─── Helper: Format Cr value ─── */

function formatCrValue(value: number | null | undefined): string {
  if (value == null) return "—";
  if (Math.abs(value) >= 100000) {
    return `₹${(value / 100000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} Lakh Cr`;
  }
  if (Math.abs(value) >= 1) {
    return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr`;
  }
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/* ─── Fetch Superstars Data ─── */

export async function fetchSuperstarsData(): Promise<SuperstarsData> {
  if (superstarsCache && Date.now() < superstarsCache.expiresAt) {
    return superstarsCache.data;
  }

  // 1. Fetch live stock prices in 2 batched /quote calls
  const priceMap = new Map<string, number>();
  for (let i = 0; i < TRACKED_STOCKS.length; i += 24) {
    const chunk = TRACKED_STOCKS.slice(i, i + 24);
    const query = chunk.map((s) => `symbol=${encodeURIComponent(s.symbol)}`).join("&");
    const quoteRes = await finedgeFetchSafe(`/quote?${query}`);
    if (quoteRes && typeof quoteRes === "object") {
      for (const s of chunk) {
        const q = quoteRes[s.symbol];
        if (q?.current_price != null) {
          priceMap.set(s.symbol, Number(q.current_price));
        }
      }
    }
  }

  // 2. Fetch /shareholdings/ownership-current/{symbol} in gentle batches of 5
  type RawHolding = {
    symbol: string;
    companyName: string;
    sector: string;
    shares: number;
    pct: number;
    valueCr: number;
  };

  const investorMap = new Map<
    string,
    { name: string; totalShMax: number; holdings: Map<string, RawHolding> }
  >();

  for (let i = 0; i < TRACKED_STOCKS.length; i += 5) {
    const batch = TRACKED_STOCKS.slice(i, i + 5);
    await Promise.all(
      batch.map(async (stock) => {
        const res = await finedgeFetchSafe(`/shareholdings/ownership-current/${encodeURIComponent(stock.symbol)}`);
        const ownerships: any[] = res?.ownerships || [];
        const cmp = priceMap.get(stock.symbol) || 0;

        for (const item of ownerships) {
          const rawName = String(item?.shareholder_name || "").trim();
          const shares = Number(item?.totalShares || 0);
          const pctDecimal = typeof item?.shareholdingPct === "number" ? item.shareholdingPct : 0;
          const totalSh = Number(item?.totalShareholders || 1);

          if (!rawName || rawName.length <= 3 || shares <= 0) continue;
          // Skip aggregate SEBI buckets that represent many shareholders combined
          if (totalSh > 10) continue;
          if (GENERIC_BUCKET_RE.test(rawName)) continue;

          const canonicalName = normalizeInvestorName(rawName);
          const valueCr = cmp > 0 ? (shares * cmp) / 10000000 : 0;

          let entry = investorMap.get(canonicalName);
          if (!entry) {
            entry = { name: canonicalName, totalShMax: totalSh, holdings: new Map() };
            investorMap.set(canonicalName, entry);
          }

          const existing = entry.holdings.get(stock.symbol);
          if (existing) {
            existing.shares += shares;
            existing.pct += pctDecimal * 100;
            existing.valueCr += valueCr;
          } else {
            entry.holdings.set(stock.symbol, {
              symbol: stock.symbol,
              companyName: stock.name,
              sector: stock.sector,
              shares,
              pct: pctDecimal * 100,
              valueCr,
            });
          }
        }
      }),
    );

    if (i + 5 < TRACKED_STOCKS.length) {
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  // 3. Build classified Superstar list
  const investors: Superstar[] = [];

  for (const entry of investorMap.values()) {
    const holdingsList = Array.from(entry.holdings.values()).sort((a, b) => b.valueCr - a.valueCr);
    const category = classifyInvestor(entry.name, holdingsList.length);
    if (!category) continue;

    const totalValueCr = holdingsList.reduce((sum, h) => sum + h.valueCr, 0);
    if (totalValueCr <= 0) continue;

    // Sector preference breakdown
    const sectorTotals = new Map<string, number>();
    for (const h of holdingsList) {
      sectorTotals.set(h.sector, (sectorTotals.get(h.sector) || 0) + h.valueCr);
    }

    const sectorPreference: SuperstarSectorAllocation[] = Array.from(sectorTotals.entries())
      .map(([sector, val]) => ({
        sector,
        value: Math.round(val * 100) / 100,
        percentage: totalValueCr > 0 ? Math.round((val / totalValueCr) * 1000) / 10 : 0,
      }))
      .sort((a, b) => (b.percentage || 0) - (a.percentage || 0));

    investors.push({
      name: entry.name,
      category,
      portfolioValue: Math.round(totalValueCr * 100) / 100,
      numberOfStocks: holdingsList.length,
      sectorPreference,
      topHoldings: holdingsList.map((h) => ({
        companyName: h.companyName,
        symbol: h.symbol,
        holdingValue: Math.round(h.valueCr * 100) / 100,
        holdingPercentage: Math.round(h.pct * 100) / 100,
        quantity: h.shares,
      })),
      recentlyBought: [],
      recentlySold: [],
    });
  }

  // Sort by portfolio value descending
  investors.sort((a, b) => (b.portfolioValue || 0) - (a.portfolioValue || 0));

  if (investors.length === 0) {
    throw new Error("Could not load superstar portfolio holdings from FinEdge API.");
  }

  const result: SuperstarsData = {
    investors,
    lastUpdated: new Date().toISOString(),
    trackedStocksCount: TRACKED_STOCKS.length,
  };

  superstarsCache = {
    data: result,
    expiresAt: Date.now() + SUPERSTARS_TTL,
  };

  return result;
}

export { formatCrValue };
