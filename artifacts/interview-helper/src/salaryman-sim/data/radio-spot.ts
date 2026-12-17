/** Where each floor's radio stands (the west lounge table on the shared plate); basements have none. No imports, so anything can use it. */
import { X, Y } from "./plate-cuts";
export const RADIO_SPOT = { x: X(97), y: Y(128) } as const;
export const floorHasRadio = (floorId: string) => !/^B/i.test(floorId);
