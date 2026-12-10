// THE FIELD — chart overlays computed in the browser from the candles.
import type { Candle } from './api';

export function emaSeries(closes: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (closes.length < period) return out;
  const k = 2 / (period + 1);
  let e = closes.slice(0, period).reduce((s, x) => s + x, 0) / period;
  out[period - 1] = e;
  for (let i = period; i < closes.length; i++) { e = closes[i] * k + e * (1 - k); out[i] = e; }
  return out;
}

/** Session VWAP that resets each New York trading day. */
export function vwapSeries(candles: Candle[]): Array<number | null> {
  let pv = 0, v = 0, day = '';
  return candles.map(c => {
    const d = new Date(c.datetime).toLocaleDateString('en-US', { timeZone: 'America/New_York' });
    if (d !== day) { day = d; pv = 0; v = 0; }
    pv += ((c.high + c.low + c.close) / 3) * c.volume;
    v += c.volume;
    return v > 0 ? pv / v : null;
  });
}

export function rsiLast(closes: number[], n = 14): number | null {
  if (closes.length < n + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
  }
  return l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
}

export function timeLabel(ms: number, intraday: boolean): string {
  return new Date(ms).toLocaleString('en-US', intraday
    ? { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }
    : { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
}

/** Current New York time as minutes since midnight, plus a label. */
export function nyNow(): { minutes: number; label: string; weekday: string } {
  const parts: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date())) parts[p.type] = p.value;
  const h = parts.hour === '24' ? 0 : Number(parts.hour);
  return { minutes: h * 60 + Number(parts.minute), label: `${String(h).padStart(2, '0')}:${parts.minute}:${parts.second} ET`, weekday: parts.weekday };
}
