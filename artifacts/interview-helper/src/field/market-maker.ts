// THE FIELD — Market Maker Simulator engine. Educational simulation only: no orders, no brokers.
// One call option, quoted around Black-Scholes fair value, delta-hedged daily over GBM paths.

export type Side = "sell" | "buy"; // sell: we sell the call at the ask; buy: customer sells it to us at the bid

export interface MarketMakerInputs {
  spot: number;
  strike: number;
  days: number;          // calendar days to expiry
  rate: number;          // annual risk-free rate, decimal (0.05 = 5%)
  impliedVol: number;    // decimal
  realizedVol: number;   // decimal
  spread: number;        // full bid/ask width in $; we earn half of it
  paths: number;
  side: Side;
  seed?: number;
}

export interface MarketMakerResult {
  fairPrice: number;
  tradePrice: number;
  meanPnl: number;
  pctProfitable: number;  // 0-100
  pnl: Float64Array;      // per-path P&L per option, at expiry
  split: { spread: number; theta: number; gamma: number; other: number }; // averages; sum to meanPnl
}

const YEAR_DAYS = 365;

// Abramowitz-Stegun 7.1.26, |error| < 1.5e-7
function normCdf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t
    * Math.exp(-x * x / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
const normPdf = (x: number) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);

export function blackScholesCall(S: number, K: number, T: number, r: number, vol: number) {
  if (T <= 0 || vol <= 0) {
    const intrinsic = Math.max(S - K * Math.exp(-r * Math.max(T, 0)), 0);
    return { price: intrinsic, delta: S > K ? 1 : 0, gamma: 0 };
  }
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + vol * vol / 2) * T) / (vol * sqrtT);
  const d2 = d1 - vol * sqrtT;
  return {
    price: S * normCdf(d1) - K * Math.exp(-r * T) * normCdf(d2),
    delta: normCdf(d1),
    gamma: normPdf(d1) / (S * vol * sqrtT),
  };
}

// mulberry32 + Box-Muller: seeded so runs are reproducible and loggable
function gaussian(seed: number) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 1) / 4294967297;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

export function simulateMarketMaker(input: MarketMakerInputs): MarketMakerResult {
  const { spot, strike, rate: r, impliedVol: iv, realizedVol: rv, spread, side } = input;
  const steps = Math.max(1, Math.round(input.days));
  const paths = Math.max(1, Math.round(input.paths));
  const dt = 1 / YEAR_DAYS;
  const T = steps * dt;
  const sign = side === "sell" ? 1 : -1; // P&L of the hedged book is mirrored when we are long the call
  const halfSpread = spread / 2;
  const fair = blackScholesCall(spot, strike, T, r, iv);
  const next = gaussian(input.seed ?? 1);
  const growth = Math.exp(r * dt);
  const drift = (r - rv * rv / 2) * dt; // shortcut: risk-neutral drift; a real-world drift barely moves a hedged book
  const diffusion = rv * Math.sqrt(dt);

  const pnl = new Float64Array(paths);
  let thetaSum = 0;
  let gammaSum = 0;
  for (let p = 0; p < paths; p++) {
    // Short-call hedged book at fair value; flipped by `sign` afterwards.
    let S = spot;
    let delta = fair.delta;
    let gamma = fair.gamma;
    let cash = fair.price - delta * S;
    let theta = 0;
    let gammaCost = 0;
    for (let k = 1; k <= steps; k++) {
      const S1 = S * Math.exp(drift + diffusion * next());
      const move = (S1 - S) / S;
      // Short gamma: earn 0.5·Γ·S²·σ_imp²·dt per day, pay 0.5·Γ·S²·(ΔS/S)² for the actual move.
      theta += 0.5 * gamma * S * S * iv * iv * dt;
      gammaCost -= 0.5 * gamma * S * S * move * move;
      cash *= growth;
      S = S1;
      if (k < steps) {
        const g = blackScholesCall(S, strike, T - k * dt, r, iv);
        cash -= (g.delta - delta) * S;
        delta = g.delta;
        gamma = g.gamma;
      }
    }
    const book = cash + delta * S - Math.max(S - strike, 0);
    pnl[p] = sign * book + halfSpread;
    thetaSum += sign * theta;
    gammaSum += sign * gammaCost;
  }

  let total = 0;
  let wins = 0;
  for (const v of pnl) { total += v; if (v > 0) wins++; }
  const meanPnl = total / paths;
  const thetaAvg = thetaSum / paths;
  const gammaAvg = gammaSum / paths;
  return {
    fairPrice: fair.price,
    tradePrice: fair.price + sign * halfSpread,
    meanPnl,
    pctProfitable: (wins / paths) * 100,
    pnl,
    // other = discrete hedging error + carry; keeps the split summing exactly to meanPnl
    split: { spread: halfSpread, theta: thetaAvg, gamma: gammaAvg, other: meanPnl - halfSpread - thetaAvg - gammaAvg },
  };
}

export function histogram(values: Float64Array, bins = 30) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
  const width = max > min ? (max - min) / bins : 1;
  const counts = new Array<number>(bins).fill(0);
  for (const v of values) counts[Math.min(bins - 1, Math.floor((v - min) / width))]++;
  return counts.map((count, i) => ({ from: min + i * width, to: min + (i + 1) * width, count }));
}

/** Mean P&L across realized vol 10%..30% (1-pt steps), same seed, so the curve is smooth. */
export function pnlVsRealizedVol(input: MarketMakerInputs, paths = Math.min(input.paths, 1000)) {
  const out: { realizedVol: number; meanPnl: number }[] = [];
  for (let pct = 10; pct <= 30; pct++) {
    out.push({ realizedVol: pct, meanPnl: simulateMarketMaker({ ...input, paths, realizedVol: pct / 100 }).meanPnl });
  }
  return out;
}
