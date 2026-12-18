import { isTestBuild } from "@/lib/game-release";

/** CLASSIFIEDS is on in development and on the test build only, until it is proven. */
export const CLASSIFIEDS_ENABLED = isTestBuild();
export const CLASSIFIEDS_PATH = "/classifieds";
