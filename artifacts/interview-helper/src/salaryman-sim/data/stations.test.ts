import { describe, expect, it } from "vitest";
import { ALBUMS, DEVICES, STATIONS, STYLES, canPlay, cdName, mediaOf, tapeName } from "./stations";
import { tradeFor } from "./trades";
import { PATRONS, PATRON_COUNT, patronDaySpend, patronWhere } from "./patrons";
import { ROSTER } from "./roster";

describe("music you control", () => {
  it("every station and album has a style, and media names round-trip", () => {
    for (const s of STATIONS) expect(STYLES[s.style]).toBeTruthy();
    for (const a of ALBUMS) { expect(mediaOf(tapeName(a))).toEqual({ album: a, format: "tape" }); expect(mediaOf(cdName(a))?.format).toBe("cd"); }
  });
  it("33 RPM sells every album on tape and CD; devices differ", () => {
    const names = tradeFor("Record").stock.map((i) => i.name);
    for (const a of ALBUMS) { expect(names).toContain(tapeName(a)); expect(names).toContain(cdName(a)); }
    expect(canPlay(DEVICES.boombox, "tape")).toBe(true);
    expect(canPlay(DEVICES.boombox, "cd")).toBe(false);
    expect(canPlay(DEVICES.stereo, "cd")).toBe(true);
    expect(DEVICES.stereo.quality).toBeGreaterThan(DEVICES["pocket-radio"].quality);
  });
});

describe("patrons", () => {
  it("twice the roster, each somewhere at every hour", () => {
    expect(PATRONS.length).toBe(PATRON_COUNT);
    expect(PATRON_COUNT).toBe(ROSTER.length * 2);
    const d = new Date(2026, 11, 18, 18, 10);
    const lobby = PATRONS.filter((p) => patronWhere(p, d) === "lobby").length;
    expect(lobby).toBeGreaterThan(20);
    expect(patronDaySpend()).toBeGreaterThan(10000);
  });
});
