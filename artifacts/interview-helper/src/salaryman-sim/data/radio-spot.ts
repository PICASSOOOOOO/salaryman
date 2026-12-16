/** Where each floor's radio stands (the west lounge table on the shared plate); basements have none. No imports, so anything can use it. */
export const RADIO_SPOT = { x: 97, y: 128 } as const;
export const floorHasRadio = (floorId: string) => !/^B/i.test(floorId);
