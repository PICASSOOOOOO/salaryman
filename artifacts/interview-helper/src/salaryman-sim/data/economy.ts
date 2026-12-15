/** Pay and stamina rules for the sim. Content numbers live here, not in the game loop. */
export const DAILY_WAGE_FIAT = 50; // placeholder daily wage until jobs set it
export const HOURS_PER_DAY = 24;

/** A daily wage is paid out by the hour: wage / 24. */
export const hourlyPay = (dailyFiat: number) => dailyFiat / HOURS_PER_DAY;

/** Stamina is counted in quarter hearts. */
export const HEARTS = 5;
export const QUARTERS_PER_HEART = 4;
export const MAX_STAMINA_QUARTERS = HEARTS * QUARTERS_PER_HEART;
/** One quarter heart is spent per 2 minutes of walking (the sim runs 60 ticks a second). */
export const TICKS_PER_QUARTER_SPENT = 60 * 120;
/** One full heart comes back every real hour. */
export const MS_PER_HEART_EARNED = 60 * 60 * 1000;

export const fmtFiat = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
