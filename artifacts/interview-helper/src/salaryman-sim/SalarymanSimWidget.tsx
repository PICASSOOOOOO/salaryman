import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LOBBY_SPRITES } from "./assets";
import { LOBBY_FLOOR_DATA, LOBBY_LAYOUT, LOBBY_NPCS, LOBBY_SHOP_NPCS } from "./data/lobby";
import { challengeBonus, challengeFor, difficultyFor, needsChallenge, type Challenge } from "./data/challenges";
import { TerminalChallenge } from "./ui/TerminalChallenge";
import { TIP_FIAT, toruDance, whereToru } from "./data/toru";
import { SHADOW_TOWER } from "./data/shadow-tower";
import { JUMP_TICKS, STEP_SECONDS, reachableSeat, roll, step } from "./engine/sim";
import { findPath, npcMovementIntents } from "./engine/nav";
import { InputState, isSimKey } from "./engine/input";
import { createLoop } from "./engine/loop";
import type { LobbyPoint } from "./render/ascii";
import { LobbyCanvas } from "./render/LobbyCanvas";
import { SimpleCanvas } from "./render/SimpleCanvas";
import { detectDevice } from "./ui/device";
import { OfficeApp } from "./ui/OfficeApp";
import { ContactPanel, type ContactRing } from "./ui/ContactPanel";
import { LobbyScene3D } from "./render/LobbyScene3D";

// The lit 3D scene through the ASCII shader is the main view. ?r=2d, or a device without WebGL, uses the 2D renderer.
function canUseWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
/** SIMPLE view: shapes, letters and numbers, one per tile (phones by default); FULL: the 3D look (desktop, Steam) */
const SIMPLE_VIEW = (() => {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search).get("view");
  if (q === "simple") return true;
  if (q === "full") return false;
  const v = loadSimSettings().view;
  return v === "simple" || (v === "auto" && detectDevice() === "phone");
})();
const USE_3D = typeof window !== "undefined" && !SIMPLE_VIEW && new URLSearchParams(window.location.search).get("r") !== "2d" && canUseWebGL();
import { LobbyHud } from "./ui/LobbyHud";
import { Suitcase } from "./ui/Suitcase";
import type { RadarPoi } from "./ui/Radar";
import { CORE, CORE_BLOCKS, CORE_Y1, LIFT_LOBBY, carExit, coreBlock } from "./data/core";
import { SimControls } from "./ui/SimControls";
import { SimMenu } from "./ui/SimMenu";
import { loadSimSettings, saveSimSettings, setLook, setPaintLevel, setQuality } from "./settings";
import type { SimSettings } from "./settings";
import type { LobbyPanel } from "./ui/LobbyHud";
import { loadLobbyFloor, loadTowerFloor } from "./content";
import { CLINIC_FLOOR_ID, CLINIC_SPAWN, LOBBY_SHOPS, PLATE, floorLabel, isOpenTowerFloor, shopFit, suiteKey, unitGeom } from "./data/tower-floors";
import { influenceOf } from "./data/influence";
import { ambience } from "./audio/ambience";
import { atCost, atMarket, macro, refreshLiveBtc } from "./data/pablo-corp";
import { allRapport } from "./data/rapport";
import { ARRIVAL, CARS, OPEN_BASEMENTS, SERVED_FLOORS, nextCar, rideSeconds, stairsPlan, type CarId } from "./data/transit";
import { aboard, callElevator, cancelElevator, hasLive, liveCar, liveNow, loadElevators, myRiderId, stopsBetween } from "./data/elevators";
import { BAYS, DOCK_FLOOR, GATE_IN, PERMIT_BOOTH, SERVICE_EXIT } from "./data/dock";
import { climb, CLIMB_SECONDS, HIDDEN, PROWLERS, searchStash, TUNNEL_FLOOR } from "./data/tunnels";
import { BASEMENT_EXIT, BASEMENT_PLAN, isLowerBasement, unitRooms } from "./data/basements";
import { dockBoard, greetOf, outsidersAt, rumorOf, tailLineOf, taleOf, trucksAt, trucksToday, type Outsider } from "./data/shipments";
import { ridersFor, type Rider } from "./data/elevator-riders";
import { setMix, setRoom, sfx } from "./audio/sfx";
import { eventNow, eventPrice, nextEvent } from "./data/events";
import { engineSpeed, engineStart, engineStop, otherEngine } from "./audio/engine";
import { claimEnterprise, ENTERPRISE_SHOP, loadEnterprises, sendInquiry, setEnterpriseSite, type Enterprises } from "./data/enterprises";
import { EnterpriseBox } from "./ui/EnterpriseBox";
import { crewTruck, HOTWIRE_FINE, PICK_BREAKS, hotwireOdds, rideFromSprite, chargeLabel, chargeOf, drainPerTile, fuelCost, parkedCharge, drivingLevel, loadDriving, loadScooters, MODS, PAINTS, rideLook, ridePace, repairCost, isApe, broken, partCost, partName, partsOf, PART_IDS, PARTS, setPart, weakestPart, wearParts, type PartId, saveDriving, saveScooters, scooterFor, wearPerTile, type Scooter } from "./data/vehicles";
import { elevatorsRun, floorDark, powerAt, powerLine } from "./data/power";
import { TOILET_BREAK_MS, TOILET_QUARTERS } from "./data/furnishing";
import { PATH_SOUND, roomAt, soundPath } from "./data/rooms";
import { music } from "./audio/music";
import { clearSave, loadSave, writeSave } from "./data/save";
import { SEEN_INTRO_KEY } from "./data/onboarding";
import { enrollPlan, nextPayment, payPlan, payoffAmount, quotePlan, tickPlan, PLAN_TERMS, type Plan } from "./data/debt";
import { Onboarding } from "./ui/Onboarding";
import { dialogueNode } from "./data/dialogues";
import { closure, feudsNow, latestTalk, underNewManagement } from "./data/feuds";
import { addDeed, deedDisp, deedLine, loadDeeds, markDead, newlyHeard } from "./data/deeds";
import { ROSTER, counterPerson } from "./data/roster";
import { answerKnock } from "./data/access";
import { careAt, crewOpenings } from "./data/upkeep";
import { HustlePanel } from "./ui/HustlePanel";
import { bestToSteal, copycatFor, COPIED_THEM, COPYING_MS, copyIt, ipDamages, ipTick, possessive, REGISTER_PRICE, STOLEN_IP } from "./data/ip";
import { agentKind, agentStatus, loadHustle, modelById, newAgent, REAL_TASK_COOLDOWN_MS, runRealTask, sandboxesFor, saveHustle, settle, type HustleAgent } from "./data/hustle";
import { bringDevTokens, claimPlanBonus, devTokens, moneyReport, type MoneyReport, loadLedger, record as recordFiat, saveLedger, type FiatLedger, type FiatSource } from "./data/fiat-ledger";
import { crewHours, crewWage, loadPost, savePost, type CrewPost } from "./data/crew-post";
import { ATM_FEE, LOAN_FEE, dayOf, pabloBooks } from "./data/pablo-corp";
import { COOLER_SHOP, CUSTOMER_MS, PAY_COOLER_FIAT, WATER, isPayCooler, type WaterGrade } from "./data/water";
import { CARRIED_DEVICE, DEVICES, STYLES, albumById, canPlay, loadTuning, mediaOf, saveTuning, stationById, tuningLabel, type Device, type Tuning } from "./data/stations";
import { gossipRound, seedMinds, somethingHeard, tell, tieBetween } from "./data/social";
import { registerPortrait } from "./data/portraits";
import { meets } from "./data/stats";
import { BODIES, DEFAULT_ORIGIN, FACTIONS, manner, staminaCost, startStats, type Origin } from "./data/origins";
import { PASS_OUT_LOCK_MS, floorCents, ceilCents } from "./data/economy";
import { CONSUMABLE_REGEN, RUSH, regenQuarters, type Regen } from "./data/effects";
import { tradeFor, tradeHello, tradeItem, VEND_KING_STOCK } from "./data/trades";
import { deskFace, frontDesk } from "./data/front-desk";
import { accrueCard, BANK_KEY, cardOffer, cardRoom, COLLATERAL_VALUE, loadBank, loanLimit, securedApr, type BankState } from "./data/banking";
import { BankPanel } from "./ui/BankPanel";
import { cityName } from "./data/city";
import { loadPlaces, savePlaces, type Place } from "./data/places";
import { restockShop, capFor, isConsumable, deliver, loadShelves, minutesToDelivery, onShelf, SUPPLY_KEY, takeOne, type Shelves } from "./data/supply";
import { SWEEP_AT, SWEEP_CHECK_MS, sweepRoute, CLEANUP_FIAT, CLEANUP_XP, LITTER_CAP, LITTER_EVERY_MS, litterId, litterItem, TRASH_ITEM } from "./data/trash";
import { loadFile, pointsAvailable, SKILL_KEY, spendFolder, spendStat, withFile, type SkillFile } from "./data/skills";
import { MEDICINE, medicineByName, IV_FIAT, IV_SECONDS, BUFF_LABEL, type Buff } from "./data/medicine";
import { accrueInterest, aprBpsFromScore, CLINIC_FEE_FIAT, DAILY_WAGE_FIAT, DEFAULT_CREDIT_SCORE, hourlyPay, splitCharge, MAX_STAMINA_QUARTERS as MAX_STAMINA, MS_PER_HEART_EARNED, QUARTERS_PER_HEART, TICKS_PER_QUARTER_RESTED, TICKS_PER_QUARTER_SPENT } from "./data/economy";
import { angleDelta, twistStep } from "./engine/gesture";
import { hush, moodFor, murmur, voiceFor } from "./audio/murmur";
import { STATION, radioLoudness, radioMuffle } from "./data/radio";
import type { PhoneLine } from "./data/phonebook";
import { catalogItem, insideRect, pieceToProp, placePiece, suiteRect, type Piece, type PieceType } from "./data/build";
import { migratePlate, X, Y } from "./data/plate-cuts";
import { lookFor } from "./data/role-looks";
import { checkOdds, rapportOf, updateRapport } from "./data/rapport";
import { violenceOf } from "./data/violence";
import { OFFERS, dealStep, late, listDeals, offerDeal, type Deal } from "./data/deals";
import { FAMILY_BUSINESS, FAMILY_FLOOR, FAMILY_LOAN, FAMILY_MEMBERS, FAMILY_TABLE, GUARD_LINES, loadFamilyLoan, overdue, saveFamilyLoan } from "./data/family";
import { STAKE_CAP, addStake, loadStakes, saveStakes, stakeStanding, stakesPerHour, type Stakes } from "./data/stakes";
import { BLACKMAIL_PAY, PARTNER_INCOME, STANDING_FACTIONS, STANDING_EVENTS, YAKUZA_JOB_PAY, atWar, aprFactor, securityTrust, priceFactor, shopPrice, enforcerEveryMs, labelOf, loadStanding, protectionFee, saveStanding, shift as shiftStanding, yakuzaTarget, type Standing } from "./data/standing";
import { CAMP_SPOTS, FIRE_REACH, FIRE_WARMTH, REFUGEE_LINES, campCount, floorCamps, campPeople, guardOdds, neglectDays, pabloHold, thiefCount } from "./data/decay";
import { loadWarehouse, saveWarehouse, shipIn, stored, takeOut, type Warehouse } from "./data/warehouse";
import { jobById, wageDue, type ActiveJob } from "./data/jobs";
import { PassedOut } from "./ui/PassedOut";
import { OfficeBreak, CommuteBanner, LeaveOffice, SignedOff } from "./ui/OfficeBreak";
import { FpsMeter } from "./ui/FpsMeter";
import "./data/keymap";
import { CustomizeBar } from "./ui/CustomizeBar";
import { SuiteSettings } from "./ui/SuiteSettings";
import { SuiteDoor } from "./ui/SuiteDoor";
import { isTyping } from "./ui/typing";
import { SecretaryDesk } from "./ui/SecretaryDesk";
import { askPablo, loadDesk, saveDesk, runDeskTask, MEMO_FIAT, MIN_WORK_MS, TASK_FIAT, type DeskTask } from "./data/secretary";
import { voiceFor as elevenVoiceFor } from "./data/npc-voices";
import { speakVoiced, stopVoiced } from "./audio/voiced";
import { npcTrain, TRAINEE_WAGE, staffLevel, perksOf, workPace, coursePrice, hasPerk, PERKS } from "./data/training";
import { levelOf, tierOf, paceFactor, nextCourse, inTraining, needsTraining, finishTraining, PRIME_START } from "./data/training";
import { SECRETARY_PAY, secretaryFor, secretaryById, isSecretary, deskTeam, setDeskTeam, nextOnLeg, deskGreeting, deskAside } from "./data/secretaries";
import { hireOnShift, openDeskShift, deskShiftAt, DESK_SHIFTS, loadHires, saveHires, hoursOwed, hourlyWage, onShift, askingWage, willJoin, roleFor, isOutOfWork, MAX_HIRES, wageFor, likesYouEnough, favorFor, asksFavor, loadFavors, saveFavors, type Hire, type HireRole } from "./data/hires";
import { HIRED } from "./data/hires";
import { DEAD } from "./data/deeds";
import { isWorking } from "./data/lives";
import { PARKING_PLATE, loadJob, saveJob, loadTemplates, saveTemplates, planQuote, upgradeQuote, piecesDue, jobEnds, planById, suiteFrame, suiteFrontDesk, receptionSpot, staffSeat, gearPlan, freeInSuite, loadOrder, saveOrder, refundOf, RETURN_FEE, type PlanOrder, type PlanOptions, type PlanId, type PlanJob, type SuiteTemplate } from "./data/suite-plans";
import { suiteName, buySuite, parseLease, MONTH_MS, mortgageDown, rentableSlots, slotById, startLease, tickLease, type Lease } from "./data/lease";
import { PUBLIC_EMPLOYER, incumbentName, jobFor } from "./data/npc-jobs";
import { loadEmployments, type Employment } from "./data/employment";
import { CompanyPanel } from "./ui/CompanyPanel";
import { loadAccess, PAYPHONE_CALL_FIAT, STAFF_GRANT_FIAT, type Access } from "./data/staff";
import { boardsFor, packCarry } from "./data/item-shapes";
import { RESCUE_KNEEL_MS, RESCUE_LINES, pickRescuer, type Bond } from "./data/rescue";
import { BREEDS as PET_BREEDS, COMPANION_ID, PET_LIFT_MS, PET_LINES, breedOf, isPetFood, loadCompanion, nameFor, petKind, saveCompanion, straysToday } from "./data/pets";
import { isWalkable, createNpc, createWorld, invalidateCollision, isWorldWalkable, surfaceAt } from "./engine/world";
import { floorStyle } from "./data/floor-styles";
import { lifeSpots, nearestWalkable, syncHomeLife, syncTowerLife, type LifeSpots } from "./engine/life";
const hashSeed = (k: string) => { let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000; };
import type { HomeSuite } from "./data/tower-floors";
import { HOUSEHOLDS, blockName, homeNow, householdOf } from "./data/households";
import { homeLine, patronById, patronWhere } from "./data/patrons";
import { childLine, isLifeId, lifeId, lifeLine } from "./data/tower-life";
import { CORNER_STORE, cornerKeeper, fateLine } from "./data/jobless-fates";
import { REACH as PICK_REACH, REPORT_REACH, SEE_ODDS, SPEAKING_FOLDER, WITNESS_SIGHT, carried, fineFor, loadRecord, noticeOdds, saveRecord, takeOf, talkOdds, type Report } from "./data/pickpocket";
import { recordHaul } from "./data/haul-rank";
import { CREW_AT, CREW_CHECK_MS, CREW_JOBS, CREW_TRIP, DISASTER_CREW, DISASTER_SIG, DISASTER_UNIT, SUPPLY_EVERY_MIN, SUPPLY_SIG, SUPPLY_UNIT, PATROL_GUARDS, PATROL_SIG, PATROL_UNIT, patrolFloor, crewOnShift, crewSig, isVitalShop } from "./data/crews";
import { TROLLEY_CAP, isTrolley, loadTrolley, saveTrolley, unloadFor } from "./data/trolley";
import { SENTENCE_FROM_OFFENSE, sentenceLeft, addHours, BULB_DEBT, BULB_HOURS, BULB_TIP, BULB_XP, deadLamps, leakingPipes, LEAK_DEBT, LEAK_HOURS, LEAK_TIP, LEAK_XP, taggedWalls, PAINT_DEBT, PAINT_HOURS, PAINT_TIP, PAINT_XP, HAUL_DEBT, HAUL_HOURS, HAUL_TIP, HAUL_XP, crateFor, crateBrand, faultedPanels, cloggedFilters, AIR_DEBT, AIR_HOURS, AIR_TIP, AIR_XP, LIFT_DEBT, LIFT_HOURS, LIFT_TIP, LIFT_XP, FUSE_DEBT, FUSE_HOURS, FUSE_TIP, FUSE_XP, blownFuses, hoursToday, CREW_RATE, DETAIL_LITTER_MS, loadDetail, onDetail, returnAfterMs, saveDetail, swingBonus } from "./data/labor";
import { loadItems, saveItems } from "./data/world-items";
import { pullSave, pushSave } from "./data/cloud-save";
import { sendPresence, type RemotePlayer } from "./data/presence";
import { SAY_RANGE, sayOver, sendSay, speechFor } from "./data/speech";
import { GRUDGE_GAP_MS, grudgeMove, calmLine } from "./data/player-grudge";
import { ASSAULT_CONFIRM_MS, ASSAULT_STANDING, DEFEND_LINES, KILL_STANDING, assaultFine, defenders } from "./data/assault";
import { friendChats } from "./data/friend-chat";
import { feudScenes } from "./data/feud-scenes";
import { ChatBox } from "./ui/ChatBox";
import { TALKING, VoiceNearby } from "./data/voice";
import { addGuestKey, codeOpens, gateKey, loadGuestKeys, loadParkCode, newParkCode, saveParkCode } from "./data/parking";
import { assignOffice, companyHeld, companySuite, holdSuite, mineHeld, setActiveSuite, suitesLoaded, myOffices, officeCall, officeTeam, othersHeld, refreshSuites, releaseSuite, visitSuite, type HeldSuite } from "./data/shared-suites";
import { buyFromShelf, fetchShelves, restockOnServer } from "./data/shared-shelves";
import { openLiveStream } from "./data/live-stream";
import { applyServer, claimCash, claimItem, fetchItems, localChanges, sendChanges, type Known } from "./data/shared-items";
import { brandFits, generateLogo, isHouseBusiness, loadBrandLogo, okImage, SITE_LOGO_URL, squareLogo, type DrawnLogo } from "./data/player-brand";
import { LIFT_REACH, SECURITY_SIGHT, canLift, liftAmount, loadTheft, noticeChance, reportOutcome, saveTheft } from "./data/theft";
import { combatTick, drawsGun, dodge, strike, targetInReach, weaponFor, TURN_BASED, hpOf, HP_BY_ROLE } from "./engine/combat";
import { foeDamage, foeMove, runOdds, windAfter } from "./data/turn-battle";
import { LiftPanel, type LiftMove } from "./ui/LiftPanel";
import { TurnBattle, type BattleMove } from "./ui/TurnBattle";
import { checkRound, ROUND_DEBT, ROUND_HOURS, ROUND_TIP, ROUND_XP, SERVICE_KEY, serviceRoom } from "./data/service-rooms";
import { heldOn, loadFound, markFound, missingCases, REWARD, statusOf } from "./data/missing";
import { CALLER_KEY, CALLER_STAY_MS, CALLER_WAIT_MS, callerAt, deskAlone, deskSpots, visitResult, type Caller } from "./data/callers";
import { answerBill, billAt, CAUGHT_XP, deskFlags, loadBills, billsOverdue, owes, saveBills, type Bill } from "./data/bills";
import { bestSafe, canStore, canTake, heistLoot, loadSafes, SAFE_SIZES, safeCap, saveSafes, wantsSafe, type Safes } from "./data/safe";
import { SafePanel } from "./ui/SafePanel";
import { ArrangePanel } from "./ui/ArrangePanel";
import { BoxPanel } from "./ui/BoxPanel";
import { ARRANGE_MAX, loadArrangements, saveArrangements, switchTo, type Arrangement } from "./data/arrange";
import { BOX_CAP, BOX_FEE, BOX_ITEMS, boxTakes, loadBox, saveBox, VAULT_LOCK, type DepositBox } from "./data/vault";
import { BANK_POSTS, WARN_SECS, inBank, isBankGuard, weaponRule, type BankPost } from "./data/bank-guards";
import { FIRE_MS, RAID_BY, RAID_FIRES, RAID_GAP_H, raidMinute, raidThisHour, raidThreat, burglaryHaul, type RaidBy } from "./data/raids";
import { CLAIM_MS, COUNSEL, damagesDue, type Case, FILING_FEE, GUARD_PRICE, WITNESS_PRICE, caseLine, guardWitness, scareWitnesses, close as closeCase, damagesFor, leanOn, loadCourt, newCase, saveCourt, sendsLawyer, settlement, verdict, type Court } from "./data/lawsuit";
import { CourtPanel, type CourtMove } from "./ui/CourtPanel";
import { HearingScene } from "./ui/HearingScene";
import { act as questAct, loadQuests, newRun, opensAt, questById, saveQuests, SEEN_COST, SEEN_SNEAKING, SEEN_WALKING, stageDone, standingUses, timeLeft, wavesDue, type Act, type Quest, type QuestLog, type Run } from "./data/quests";
import { answerInvite, inviteTo, leaveParty, loadParty, partyAct, partyNow, startPartyQuest, type PartyInvite, type PartyView } from "./data/party";
import { PartyAsk, QuestPanel, QuestResult, QuestTracker } from "./ui/QuestPanel";
import { SUITE_GUARD_LINES, GUARD_WATCH, SECURITY_FIRM, SUITE_GUARD_FEE, SUITE_GUARD_HP, SUITE_GUARD_ID, guardAnswer, isThreat, loadSuiteGuard, saveSuiteGuard } from "./data/suite-security";
import { BODYGUARD_FEE, BODYGUARD_HP, BODYGUARD_ID, DAY_MS, canHireMuscle, daysDue, heelSpot, loadBodyguard, saveBodyguard, MUSCLE_LINES, DOORGUARD_FEE, DOORGUARD_ID, DOOR_WATCH, doorPost, loadDoorGuard, saveDoorGuard, turnsAway } from "./data/family-muscle";
import { BRANDS, brandOf } from "./data/brands";
import { LEASE_CREDIT_MIN } from "./data/listing";
import { errandFor, isPlayerNotice, type AppNotice, type Errand } from "./data/errands";
import { SimBell } from "./ui/SimBell";
import { heartPrice, XP_PER_FIAT, FREE_HEART_LEVEL, XP_PER_ACTIVE_MINUTE, canConvert, capacityQuarters, heartRow, levelFromXp } from "./data/progress";
import { causeOfDeath, deathDropShare, freshBody, hitBody, legFactor, parseBody, poisonBody, strikeFactor, tickBody, REVIVE_FEE_FIAT, REVIVE_LOCK_MS, type CauseOfDeath } from "./data/body";
import type { Entity, PlayerCharacter, SimProp, World } from "./engine/types";
import { BLACK_MARKET_TERMINAL, modelBySprite, modelOf, type TermApp, type TermModel } from "./data/terminals";
import { TerminalScreen } from "./ui/TerminalScreen";
import { DELIVERY_FEE } from "./data/net-sites";
import { onSale } from "./data/releases";
import { ArcadeGame } from "./ui/ArcadeGame";
import { TitleScreen } from "./ui/TitleScreen";
import { PoolGame } from "./ui/PoolGame";
import { ChessGame } from "./ui/ChessGame";
import { dial, heard, loadOfficeMusic, saveOfficeMusic, settleRadio, type SoundSet } from "./data/office-radio";
import { builtRooms, privateRooms, roomBehind, roomIndex, type Rect } from "./data/privacy";
import { BUST_FINE, DEALER_LINES, DEALER_MIN_YAKUZA, dealerAt, dealerOut, dose, drugByName, hooked, inWithdrawal, loadHabit, saveHabit } from "./data/drugs";
import { addEarned, loadSpendEarned, saveSpendEarned, protectedFiat, splitPayment, decidePayout, loadEarned, loadPayouts, loadSettled, requestPayout, saveEarned, saveSettled, unsettled, type EarnedByOrg, type Payout } from "./data/payouts";
import { PayoutPanel } from "./ui/PayoutPanel";
import { ARCADE_PLAY_FIAT, HOIST_PREFIX } from "./data/tower-floors";
import { baysAt, npcRideName, rideTalk } from "./data/garage";
import { FINITE } from "./data/supply";
import { freeName, isRideName, listItem, loadMarket, marketStep, type Listing } from "./data/market";
import { MarketPanel, type Sellable } from "./ui/MarketPanel";
import { ABOARD, capacityOf, hasSeat, loadOf, weightOf, riderMods, seatsOf, type Rider as Passenger } from "./data/cargo";
// ORIGINAL PAINT's garage (user, Dec 19: "mechanics from original paint also have jobs"): sign on at the counter for a
// four-hour shift, the STAFF ONLY door opens for you, and every scooter up on a hoist is a job (F): ƒ60 at market and 15 XP
const VEHICLES_ID = LOBBY_SHOPS.find((l) => l.name === "Vehicles")?.id ?? "vehicles";
const GARAGE_SHIFT_KEY = "salaryman.sim.garageShift", GARAGE_SHIFT_MS = 4 * 3_600_000, MECH_PAY = 60, MECH_XP = 15;
const garageShiftUntil = () => { try { return Number(localStorage.getItem(GARAGE_SHIFT_KEY) ?? 0) || 0; } catch { return 0; } };
const onGarageShift = () => garageShiftUntil() > Date.now();

const PLAYER_ID = "player-local";
const OFFICE_LOCKS = ["none", "pin", "keycard", "fingerprint", "face"] as const;
type OfficeLock = (typeof OFFICE_LOCKS)[number];

type ActorSnapshot = { id: string; x: number; y: number; kind?: string; fight?: number; punch?: number; gait?: "walk" | "jog" | "tired"; dance?: string };
type PropSnapshot = { id: string; x: number; y: number; spriteKey: string; face?: "n" | "s" | "e" | "w" };
type SceneSnapshot = {
  player: Entity;
  npcs: ActorSnapshot[];
  props: PropSnapshot[];
  tick: number;
};

function asPoint(entity: Pick<Entity, "x" | "y">): LobbyPoint {
  return { x: entity.x, y: entity.y };
}



function spriteForProp(prop: SimProp): string {
  if (prop.kind === "glass-door") return prop.open ? `${prop.sprite}-open` : prop.sprite;
  const openKey = `${prop.sprite}-open`;
  if (prop.open && Object.prototype.hasOwnProperty.call(LOBBY_SPRITES, openKey)) return openKey;
  return prop.sprite;
}

// who works where, by world id, so each person wears their role's look (data/role-looks.ts)
let unitIndex: Map<string, string> | null = null;
const unitOfId = (id: string) => { unitIndex ??= new Map(ROSTER.map((n) => [lifeId(n.id), n.unitId])); return unitIndex.get(id); };

// the props list is rebuilt only when props change (set, delete, a door opens or shuts) or every two seconds, so the
// renderer is not handed a fresh list of thousands of props 15 times a second (user, Dec 18: "fps drops")
const propsCache = new WeakMap<World, { v: number; tick: number; list: SceneSnapshot["props"] }>();
const propsVersion = new WeakMap<World, number>();
export function bumpProps(world: World) { propsVersion.set(world, (propsVersion.get(world) ?? 0) + 1); }
function watchProps(world: World) {
  const m = world.props as Map<string, SimProp> & { __watched?: boolean };
  if (m.__watched) return;
  m.__watched = true;
  const set = m.set.bind(m), del = m.delete.bind(m), clear = m.clear.bind(m);
  m.set = (k: string, v: SimProp) => { bumpProps(world); return set(k, v); };
  m.delete = (k: string) => { bumpProps(world); return del(k); };
  m.clear = () => { bumpProps(world); clear(); };
}
function snapshotProps(world: World): SceneSnapshot["props"] {
  watchProps(world);
  const v = propsVersion.get(world) ?? 0;
  const c = propsCache.get(world);
  if (c && c.v === v && world.tick - c.tick < 120) return c.list;
  const list = [...world.props.values()].map((prop) => ({ id: prop.id, x: prop.x, y: prop.y, spriteKey: spriteForProp(prop), ...(prop.face ? { face: prop.face } : {}) }));
  propsCache.set(world, { v, tick: world.tick, list });
  return list;
}

const FACE_ANGLE: Record<string, number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
/** The weapon that shows in your hand, if what you hold is one. */
const armInHand = (item: string | null | undefined) => (["knife", "bat", "pipe", "crowbar"] as const).find((w) => new RegExp(`\\b${w}\\b`, "i").test(item ?? ""));
/** Which way someone standing still looks: straight at whoever they are fighting, else the way they face. */
function lookOf(world: World, e: Entity): number {
  let foe = e.hostileTo ? world.entities.get(e.hostileTo) : undefined;
  if (!foe && (e.fightTicks ?? 0) > 0) {
    let bd = 8;
    for (const o of world.entities.values()) if (o.hostileTo === e.id && !o.dead) { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < bd) { bd = d; foe = o; } }
  }
  return foe && (foe.x !== e.x || foe.y !== e.y) ? Math.atan2(foe.x - e.x, foe.y - e.y) : FACE_ANGLE[e.facing] ?? 0;
}

function sceneSnapshot(world: World): SceneSnapshot {
  const player = world.entities.get(PLAYER_ID);
  if (!player) throw new Error("The local player entity is missing from the lobby world");
  return {
    player: { ...player },
    npcs: [...world.entities.values()]
      .filter((entity) => entity.kind === "npc")
      .map((entity) => ({ id: entity.id, x: entity.x, y: entity.y, kind: entity.petKind ? entity.petKind : entity.npcRole === "security" || entity.npcRole === "collector" || entity.npcRole === "dancer" || entity.npcRole === "receptionist" ? entity.npcRole : lookFor(entity.id, entity.npcRole, unitOfId), pose: (entity.downTicks ?? 0) > 0 ? "down" : (entity.hurtTicks ?? 0) > 0 ? "hurt" : (entity.workUntil ?? 0) > Date.now() ? "kneel" : entity.pose, fight: entity.fightTicks ?? 0, punch: entity.punchTicks ?? 0, form: (entity.breatherTicks ?? 0) > 0 ? "spent" as const : (entity.dodgeTicks ?? 0) > 0 ? "duck" as const : undefined, look: lookOf(world, entity), ...gunShown(world, entity), gait: (entity.pace ?? 1) > 1.45 ? "tired" as const : "walk" as const, dance: (entity.stretchUntil ?? 0) > Date.now() ? entity.stretchKind : entity.groove, ride: entity.ride })),
    props: snapshotProps(world),
    tick: world.tick,
  };
}

/** One of Banco Ombra's guards on their post, with the vault's card. */
function bankGuard(w: World, p: BankPost): Entity | null {
  const at = p.at.map((t) => nearestWalkable(w, t.x, t.y, 3)).filter((t): t is { x: number; y: number } => !!t);
  if (!at.length) return null;
  const e = createNpc(p.id, p.name, "security", at[0].x, at[0].y, at);
  e.keys = [`card:${VAULT_LOCK}`]; e.lifeSig = "bank";
  return e;
}

/** A guard's gun, for the picture: out while they are after someone it is meant for, where it points, and the shot. */
function gunShown(w: World, e: Entity): { gun?: boolean; aimAt?: { x: number; y: number }; shotAt?: { x: number; y: number } } {
  const foe = e.hostileTo ? w.entities.get(e.hostileTo) : undefined, up = (e.downTicks ?? 0) === 0 && !e.dead;
  const shotAt = e.shot && w.tick - e.shot.tick < 7 ? { x: e.shot.x, y: e.shot.y } : undefined;
  if (!up || !foe || !drawsGun(e, foe)) return shotAt ? { gun: up, shotAt } : {};
  return { gun: true, shotAt, aimAt: (e.aimTicks ?? 0) > 0 ? { x: foe.x, y: foe.y } : undefined };
}

/** Players inside a live elevator car whose doors stand open on this floor (user, Dec 19: the elevators are live), drawn
 *  standing in the cabin with their name tags, two to a row from the doors back. */
function cabinRiders(floorId: string) {
  if (!hasLive()) return [];
  const me = myRiderId(); const out: Array<{ id: string; x: number; y: number; kind: string; tag: string }> = [];
  for (const car of CARS) {
    const lc = liveCar(car);
    if (!lc?.doorsOpen || lc.floorId !== floorId) continue;
    const b = coreBlock(car); if (!b) continue;
    aboard(car).filter((r) => r.id !== me).slice(0, 8).forEach((r, i) => {
      out.push({ id: `cab-${car}-${r.id}`, x: b.side === "n" ? b.doorX - 1 - (i % 2) : b.doorX + 1 + (i % 2), y: b.doorY - 1 + Math.floor(i / 2), kind: r.look ?? "boy", tag: r.name });
    });
  }
  return out;
}
function nearestWalkablePath(world: World, destination: LobbyPoint) {
  const player = world.entities.get(PLAYER_ID);
  if (!player) return [];
  for (let radius = 0; radius <= 3; radius += 1) {
    const candidates: LobbyPoint[] = [];
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) + Math.abs(dy) !== radius) continue;
        const point = { x: Math.round(destination.x) + dx, y: Math.round(destination.y) + dy };
        if (point.x < 1 || point.y < 1 || point.x >= world.floor.width - 1 || point.y >= world.floor.height - 1) continue;
        candidates.push(point);
      }
    }
    for (const target of candidates) {
      const path = findPath(world, player, target, player.id);
      if (path.length || (player.x === target.x && player.y === target.y)) return path;
    }
  }
  return [];
}

/** Real local time (the player's own time zone), 12-hour. */
function realTime(): string {
  return new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true });
}

const DRINK_KEYS = new Set(["WATER BOTTLE", "SIP", "SPRING", "PURIFIED", "DIRTY", "IRRADIATED", "TEA", "CALM", "SODA", "JUICE", "BEER", "WHISKEY", "COFFEE", "ESPRESSO", "ELECTROLYTES"]);
const FIXTURE_LABELS: Record<string, string> = { atm: "BANCO OMBRA", vending: "VEND KING", payphone: "PAYPHONE", lift: "ELEVATORS" };
// everything else you can use gets a marker when you walk up (user, Dec 17: "the player should know it's playable")
/** A crew job done: the tower hears you are fixing the place up (one deed a day). */
const crewDeed = () => addDeed({ id: `crew-${dayOf(Date.now())}`, kind: "crew", at: Date.now(), seen: true });
const USABLE_LABELS: Record<string, string> = { safe: "SAFE", vault: "SAFE DEPOSIT BOXES", sleep: "BED", stairs: "STAIRS", radio: "RADIO", jobs: "CLASSIFIEDS", directory: "DIRECTORY", cooler: "WATER", toilet: "STALL", medicine: "COUNTER", iv: "IV DRIP", trash: "BIN", repair: "DEAD LAMP", plumb: "LEAKING PIPE", paint: "TAGGED WALL", haul: "CRATE", liftfix: "ELEVATOR PANEL", airfix: "AIR FILTER", fusefix: "FUSE BOX", riser: "RISER PANEL", stash: "SEARCH", pool: "POOL TABLE", chess: "CHESS TABLE", arcade: "ARCADE" };

/** A label shows only when the player walks up to the thing it names. */
/** The player's own suite (set every render), so its sign reads their name instead of VACANT. */
let ownSuite: { slotId: string; name?: string } | null = null;
function nearbyLabel(world: World, px: number, py: number): { label: string; x: number; y: number } {
  let best = "";
  let at = { x: 0, y: 0 };
  let bestDist = Infinity;
  for (const prop of world.props.values()) {
    let label = "";
    let reach = 3;
    if (prop.id === "reception") label = "RECEPTION";
    else if (prop.plate) { label = prop.plate; reach = 3; }
    else if (prop.interaction === "street") { label = `EXIT TO ${cityName()}`; reach = 5; }
    else if (prop.interaction && FIXTURE_LABELS[prop.interaction]) label = FIXTURE_LABELS[prop.interaction];
    else if (prop.interaction === "climb") { label = `▾ ${prop.plate}`; reach = 2.5; }
    else if (prop.interaction && USABLE_LABELS[prop.interaction]) { label = `▾ ${USABLE_LABELS[prop.interaction]}`; reach = 2.5; }
    else if (prop.interaction === "pickup") { label = `▾ ${prop.fiat ? `ƒ${prop.fiat}` : prop.id.startsWith("litter-") ? (litterItem(prop.id) ?? TRASH_ITEM) : "PICK UP"}`; reach = 2; }
    else if (prop.kind === "shopsign") {
      const m = /^sign-(\d\d-\d\d)-/.exec(prop.id);
      const lm = /^lobby-sign-(\d+)-/.exec(prop.id);
      // lobby suites hold the moved-down businesses (their old upstairs slot ids no longer match)
      const lobbyShop = lm ? LOBBY_SHOPS.find((l) => l.index === Number(lm[1])) : undefined;
      const business = lobbyShop ?? (m ? SHADOW_TOWER.businesses.find((b) => b.slotId === m[1]) : undefined);
      const signSlot = m ? m[1] : lm ? `01-${String(Number(lm[1]) + 1).padStart(2, "0")}` : null;
      const other = signSlot ? othersHeld.get(signSlot) : undefined;
      label = business ? business.name.toUpperCase() : ownSuite && signSlot === ownSuite.slotId ? (ownSuite.name ?? "") : other ? (other.name ?? "TAKEN") : "VACANT";
      reach = 4;
    }
    if (!label) continue;
    const d = Math.hypot(prop.x - px, prop.y - py);
    if (d <= reach && d < bestDist) { best = label; bestDist = d; at = { x: prop.x, y: prop.y }; }
  }
  // people you can talk to: a marker only, no name (name tags are for real players)
  if (!best) for (const e of world.entities.values()) {
    if (e.id === PLAYER_ID || e.kind === "player" || (e.downTicks ?? 0) > 0) continue;
    const d = Math.hypot(e.x - px, e.y - py);
    if (d <= 2 && d < bestDist) { best = "▾"; bestDist = d; at = { x: e.x, y: e.y }; }
  }
  return { label: best, ...at };
}

const SceneRenderer = SIMPLE_VIEW ? SimpleCanvas : USE_3D ? LobbyScene3D : LobbyCanvas;

/** Bring in the account's save first (another device may be ahead), then open the world; keep sending this one back. */
export default function SalarymanSimWidget() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void pullSave().then(() => { if (live) setReady(true); window.setTimeout(() => { void pushSave(); }, 8000); });
    const t = window.setInterval(() => { void pushSave(); }, 30_000);
    const hide = () => { if (document.visibilityState === "hidden") void pushSave(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => { live = false; window.clearInterval(t); document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", hide); };
  }, []);
  // the opening picture stands where the loading screen was, once a visit; going full screen or coming back skips it
  const [title, setTitle] = useState(() => !titleSeen);
  useEffect(() => { titleSeen = true; }, []);
  return (
    <>
      {ready ? <SalarymanSimWorld /> : !title && <div className="salaryman-sim fixed inset-0 z-[70] flex items-center justify-center bg-black font-mono text-xs tracking-[0.3em] text-[#ffb347]">LOADING YOUR SAVE…</div>}
      {title && <TitleScreen ready={ready} onDone={() => setTitle(false)} />}
    </>
  );
}
let titleSeen = false;

function SalarymanSimWorld() {
  // a saved game resumes where the money, debt, plan and stamina left off (plan misses are charged for the time away)
  const [saved] = useState(() => {
    migratePlate(); // floors 5% smaller (Dec 17): move saved spots onto the new plate, once
    const g = loadSave();
    if (!g) return null;
    const ticked = tickPlan(g.plan, Date.now());
    return { ...g, plan: ticked.plan, debt: g.debt + ticked.defaultedAmount };
  });
  // the live view (floor, spot, zoom, camera turn) survives a remount, such as going full screen
  const liveView = useRef(readLiveView());
  const [floorId, setFloorId] = useState(saved?.lockUntil && saved.lockUntil > Date.now() ? CLINIC_FLOOR_ID : (liveView.current?.floorId ?? saved?.bed?.floorId ?? "01"));
  // how well the tower is kept today: the crews clear work orders, and the look follows
  const [care, setCare] = useState(() => careAt(dayOf(Date.now()), hoursToday(dayOf(Date.now()))));
  // the tower's power: checked every 20 s; a dark floor dims to emergency lighting and its elevators stop
  const [power, setPower] = useState(() => powerAt(Date.now(), POWER_FLOORS));
  const powerRef = useRef(power);
  powerRef.current = power;
  useEffect(() => {
    const t = window.setInterval(() => setCare(careAt(dayOf(Date.now()), hoursToday(dayOf(Date.now())))), 600000);
    return () => window.clearInterval(t);
  }, []);
  const mindsRef = useRef(seedMinds());
  useEffect(() => {
    // the tower talks: stories pass from person to person every so often
    let round = 0;
    const t = window.setInterval(() => gossipRound(mindsRef.current, ++round), 20000);
    return () => window.clearInterval(t);
  }, []);
  const bedRef = useRef(saved?.bed ?? null);
  const wakeInBedRef = useRef(!!saved?.bed);
  // your parked scooter is a shared floor item (park-<device id>), so other players on the floor see it too
  const PARK_ID = useMemo(() => { try { let v = localStorage.getItem("salaryman.sim.parkId"); if (!v) { v = "park-" + Math.random().toString(36).slice(2, 12); localStorage.setItem("salaryman.sim.parkId", v); } return v; } catch { return "park-local"; } }, []);
  const { floor, floorData, floorNpcs, floorHomes } = useMemo(() => {
    if (floorId === "01") return { floor: loadLobbyFloor(), floorData: LOBBY_FLOOR_DATA, floorNpcs: LOBBY_SHOP_NPCS, floorHomes: [] as HomeSuite[] };
    const t = loadTowerFloor(floorId);
    return { floor: t.floor, floorData: t.data, floorNpcs: t.npcs, floorHomes: t.homes };
  }, [floorId]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (!me) return;
      try { sessionStorage.setItem(LIVE_VIEW_KEY, JSON.stringify({ floorId: floorIdRef.current, x: Math.round(me.x), y: Math.round(me.y), zoom: zoomRef.current, quarter: quarterRef.current, at: Date.now() })); } catch { /* private mode */ }
    }, 1000);
    return () => window.clearInterval(t);
  }, []);
  /** What the radar marks on this floor: exits (elevators, stairs, the street doors) and every business door. */
  // ---- errands: work done for you by the tower's shops (the same people run the widgets) ----
  const sessionStart = useRef(Date.now());
  const errandsRef = useRef<Errand[]>([]);
  const [errands, setErrands] = useState<Errand[]>(() => { try { return (JSON.parse(localStorage.getItem("salaryman.errands") ?? "[]") as Errand[]).filter((e) => !/^auto-?error|unhandled|exception/i.test(e.title) && !/mender/i.test(e.shop)); } catch { return []; } });
  useEffect(() => { try { localStorage.setItem("salaryman.errands", JSON.stringify(errands.slice(0, 40))); } catch { /* storage full */ } }, [errands]);
  // your bed (where you saved last), shown on the radar
  const [bedMark, setBedMark] = useState<{ floorId: string; x: number; y: number } | null>(saved?.bed ?? null);
  const [waypoint, setWaypoint] = useState<{ floorId: string; x: number; y: number; shop: string } | null>(null);
  const goToRef = useRef<((tradeName: string) => void) | null>(null);
  // shop shelves: buying empties them, hourly deliveries from the B1 dock fill them back up
  const [shelves, setShelves] = useState<Shelves>(() => loadShelves());
  const shelvesRef = useRef(shelves);
  shelvesRef.current = shelves;
  useEffect(() => { try { localStorage.setItem(SUPPLY_KEY, JSON.stringify(shelves)); } catch { /* storage full */ } }, [shelves]);
  useEffect(() => {
    const capOf = (k: string) => { const [shop, item] = k.split("::"); const it = tradeFor(shop).stock.find((s) => s.name === item); return capFor(it?.price ?? 0, it ? isConsumable(it) : false, item); };
    const run = () => setShelves((s) => deliver(s, Date.now(), capOf));
    run();
    const t = window.setInterval(run, 60_000);
    return () => window.clearInterval(t);
  }, []);
  const [places, setPlaces] = useState<Place[]>(() => loadPlaces());
  useEffect(() => savePlaces(places), [places]);
  const [watch, setWatch] = useState<{ x: number; y: number } | null>(null);
  const radarPois = useMemo((): RadarPoi[] => {
    const out: RadarPoi[] = [];
    const here = floorData.id.replace("floor-", "");
    if (waypoint && waypoint.floorId === here) out.push({ x: waypoint.x, y: waypoint.y, kind: "waypoint", label: waypoint.shop });
    // somewhere to get your energy back: your bed, the clinic, the hostel, the restrooms, water
    if (bedMark && bedMark.floorId === here) out.push({ x: bedMark.x, y: bedMark.y, kind: "bed" });
    if (here === "01") for (const name of ["Lumen Care Clinic", "Hostel"]) {
      const l = LOBBY_SHOPS.find((s) => s.name === name);
      if (l) { const [x, y] = shopFit(unitGeom(l.index, PLATE.lobbyEdges), l.name).keeper; out.push({ x, y, kind: name === "Hostel" ? "hostel" : "clinic" }); }
    }
    for (const p of floorData.props ?? []) {
      if (p.interaction === "toilet") out.push({ x: p.x, y: p.y, kind: "restroom" });
      else if (p.interaction === "cooler" || p.interaction === "vending") out.push({ x: p.x, y: p.y, kind: "water" });
    }
    for (const p of floorData.props ?? []) {
      if (p.interaction === "lift") out.push({ x: p.x, y: p.y, kind: "elevator", label: p.id.startsWith("lift-e") || /^E\d/.test(p.id) ? undefined : "SVC" });
      else if (p.interaction === "stairs") out.push({ x: p.x, y: p.y, kind: "stairs", label: "STAIRS" });
      else if (p.id === "entrance-door-left") out.push({ x: p.x, y: p.y, kind: "entrance", label: "STREET" });
      else if (p.interaction === "forrent" && p.id.endsWith("--3")) out.push({ x: p.x, y: p.y, kind: "vacant", label: "FOR RENT" });
      else if (p.interaction === "atm" || p.interaction === "vending" || p.interaction === "payphone") out.push({ x: p.x, y: p.y, kind: "machine" });
    }
    for (const n of floorNpcs) out.push({ x: n.x, y: n.y, kind: n.type === "shop" ? "shop" : n.type === "office" ? "office" : "service", label: n.name.toUpperCase().slice(0, 14) });
    return out;
  }, [floorData, floorNpcs, waypoint, bedMark]);
  const [identity, setIdentity] = useState<PlayerCharacter | null>(saved?.character ?? null);
  const [origin, setOrigin] = useState<Origin>(saved?.origin ?? DEFAULT_ORIGIN);
  const originRef = useRef(origin);
  // standing with the factions (yakuza, suits, citizens, replicants): ally or enemy, by what you do
  const [standing, setStanding] = useState<Standing>(() => loadStanding(saved?.origin ?? DEFAULT_ORIGIN));
  const standingRef = useRef(standing);
  useEffect(() => { standingRef.current = standing; saveStanding(standing); }, [standing]);
  // stakes in NPC businesses: a share of each shop's takings, every hour
  const [stakes, setStakes] = useState<Stakes>(() => loadStakes());
  const stakesRef = useRef(stakes);
  const refugeeWorked = useRef(new Map<string, number>());
  // the owner's money report (only the owner's account gets one back from the server)
  const [report, setReport] = useState<MoneyReport | null>(null);
  useEffect(() => { stakesRef.current = stakes; saveStakes(stakes); }, [stakes]);
  const moveStanding = useCallback((d: Partial<Standing>) => setStanding((s) => shiftStanding(s, d)), []);
  // the bank is the suits: the rate you are offered follows your standing with them
  const aprNow = (score: number) => Math.round(aprBpsFromScore(score) * aprFactor(standingRef.current.suits));
  originRef.current = origin;
  // skill points from levels go into the body (stats) or the file cabinet (industry folders); saved on this device
  const [skillFile, setSkillFile] = useState<SkillFile>(() => loadFile());
  useEffect(() => { try { localStorage.setItem(SKILL_KEY, JSON.stringify(skillFile)); } catch { /* storage full */ } }, [skillFile]);
  const playerStats = useMemo(() => withFile(startStats(origin), skillFile), [origin, skillFile]);
  const statsRef = useRef(playerStats);
  statsRef.current = playerStats;
  const [employment, setEmployment] = useState<Employment | null>(saved?.employment ?? null);
  const [employments, setEmployments] = useState<Employment[]>([]);
  const employmentsRef = useRef<Employment[]>([]);
  employmentsRef.current = employments;
  const [companyOpen, setCompanyOpen] = useState(false);
  const [brandLogo, setBrandLogo] = useState<{ company: string; image: string } | null>(null);
  useEffect(() => {
    // the player's real orgs and titles, read from their account
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
    void loadEmployments((path) => fetch(`${base}${path}`, { credentials: "include" })).then(setEmployments);
    void loadBrandLogo((path) => fetch(`${base}${path}`, { credentials: "include" })).then(setBrandLogo);
  }, []);
  const [access, setAccess] = useState<Access>({ staff: false, plan: false });
  useEffect(() => {
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
    void loadAccess((path) => fetch(`${base}${path}`, { credentials: "include" })).then((a) => {
      setAccess(a);
    });
  }, []);
  const grantedRef = useRef(saved?.granted === true);
  const grantFiatRef = useRef(saved?.grantFiat ?? (saved?.granted ? 1000 : 0));
  /** Gold held in troy ounces (nothing buys it yet; it shows in the fiat board and the terminal). */
  const [goldOz] = useState(saved?.gold ?? 0);
  const employmentRef = useRef<Employment | null>(null);
  employmentRef.current = employment;
  const [snapshot, setSnapshot] = useState<SceneSnapshot | null>(null);
  // phones start a little wider so you can see where you are (user, Dec 17)
  const [danceScene, setDanceScene] = useState<number | null>(null);
  const [zoom, setZoom] = useState(Math.min(1.4, Math.max(0.6, liveView.current?.zoom ?? (typeof window !== "undefined" && window.matchMedia?.("(hover: none) and (pointer: coarse)").matches ? 0.75 : 1))));
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const rootRef = useRef<HTMLElement | null>(null);
  // while the game is live it owns the keyboard and the screen: Tab never walks out into the app, and the phone's own
  // gestures (pull to refresh, pinch zoom, swipe back, page bounce) do nothing underneath it
  useEffect(() => {
    const root = rootRef.current;
    // a menu that is open owns the keyboard: Tab, the arrows and W/A/S/D walk the highlight through its buttons, Enter picks
    const onTab = (e: KeyboardEvent) => {
      if (isTyping(e) && e.code !== "Tab") return;
      const modal = root?.querySelector<HTMLElement>("[data-ui-modal]");
      const isNav = ["Tab", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "KeyS", "KeyW", "KeyA", "KeyD"].includes(e.code);
      // F works as Enter in menus (user, Dec 18): it presses the highlighted button
      if (modal && e.code === "KeyF" && !e.repeat) {
        const at = document.activeElement as HTMLElement | null;
        if (at && modal.contains(at) && at.tagName !== "INPUT" && at.tagName !== "TEXTAREA") { e.preventDefault(); e.stopImmediatePropagation(); at.click(); return; }
      }
      if (modal && isNav) {
        const items = [...modal.querySelectorAll<HTMLElement>("button:not([disabled]), input, [role=button]")];
        if (items.length) {
          const at = items.indexOf(document.activeElement as HTMLElement);
          const back = e.code === "ArrowUp" || e.code === "ArrowLeft" || e.code === "KeyW" || e.code === "KeyA" || (e.code === "Tab" && e.shiftKey);
          const next = at < 0 ? (back ? items.length - 1 : 0) : (at + (back ? items.length - 1 : 1)) % items.length;
          const target = document.activeElement instanceof HTMLInputElement && e.code !== "Tab" ? null : items[next];
          if (target) { e.preventDefault(); e.stopImmediatePropagation(); target.focus({ preventScroll: false }); target.scrollIntoView({ block: "nearest" }); }
        }
        return;
      }
      if (e.code !== "Tab") return;
      e.preventDefault();
      e.stopPropagation();
      root?.focus({ preventScroll: true });
    };
    const scrollable = (node: EventTarget | null) => {
      let el = node instanceof Element ? node : null;
      while (el && el !== root) {
        const o = getComputedStyle(el).overflowY;
        if ((o === "auto" || o === "scroll") && el.scrollHeight > el.clientHeight) return true;
        el = el.parentElement;
      }
      return false;
    };
    const onTouchMove = (e: TouchEvent) => { if (!scrollable(e.target)) e.preventDefault(); };
    const onGesture = (e: Event) => e.preventDefault();
    const html = document.documentElement, body = document.body;
    const prev = { ho: html.style.overscrollBehavior, bo: body.style.overscrollBehavior, hv: html.style.overflow, bv: body.style.overflow, ta: html.style.touchAction };
    html.style.overscrollBehavior = body.style.overscrollBehavior = "none";
    html.style.overflow = body.style.overflow = "hidden";
    html.style.touchAction = "none";
    window.addEventListener("keydown", onTab, true);
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    for (const g of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(g, onGesture);
    root?.focus({ preventScroll: true });
    // full screen: ask the browser to hand over Tab and friends too (where it supports keyboard lock)
    const kb = (navigator as unknown as { keyboard?: { lock?: (keys: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
    const onFs = () => {
      if (document.fullscreenElement) kb?.lock?.(["Tab", "Escape", "KeyW", "KeyA", "KeyS", "KeyD"]).catch(() => undefined);
      else kb?.unlock?.();
      root?.focus({ preventScroll: true });
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      kb?.unlock?.();
      window.removeEventListener("keydown", onTab, true);
      document.removeEventListener("touchmove", onTouchMove);
      for (const g of ["gesturestart", "gesturechange", "gestureend"]) document.removeEventListener(g, onGesture);
      html.style.overscrollBehavior = prev.ho; body.style.overscrollBehavior = prev.bo;
      html.style.overflow = prev.hv; body.style.overflow = prev.bv; html.style.touchAction = prev.ta;
    };
  }, []);

  // zoom works from anywhere on the widget: mouse wheel, or a two-finger pinch, even over the on-screen controls
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const clamp = (v: number) => Math.min(3, Math.max(0.3, v)); // zooms out further (user, Dec 18: "the camera can zoom out more")
    const inPanel = (t: EventTarget | null) => t instanceof Element && !!t.closest("[data-ui-panel]");
    const onWheel = (e: WheelEvent) => { if (inPanel(e.target)) return; e.preventDefault(); setZoom((z) => clamp(z * Math.exp(-e.deltaY * 0.001))); };
    const pts = new Map<number, { x: number; y: number }>();
    let last = 0;
    let lastAngle = 0;
    let twist = 0;
    const ang = () => { const [a, b] = [...pts.values()]; return Math.atan2(b.y - a.y, b.x - a.x); };
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    // a finger on the walk stick, the wheel or any button is not half of a pinch (user, Dec 17: tapping to walk while
    // steering kept zooming in and out)
    const onControl = (t: EventTarget | null) => t instanceof Element && !!t.closest("button, input, [data-testid='sim-joystick'], [data-testid='panel-pockets'], [data-testid='panel-radar']");
    let pinchFrom = 0, zoomFrom = 1, pinching = false;
    const down = (e: PointerEvent) => { if (inPanel(e.target) || onControl(e.target)) return; if (pts.size === 2) { pinchFrom = 0; } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = pts.size === 2 ? dist() : 0; if (pts.size === 2) { lastAngle = ang(); twist = 0; } };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const d = dist();
        if (!pinchFrom) { pinchFrom = d; zoomFrom = zoomRef.current; pinching = false; }
        // only a real pinch zooms: the fingers have to spread or close by 12% first
        if (!pinching && Math.abs(d / pinchFrom - 1) > 0.12) { pinching = true; pinchFrom = d; zoomFrom = zoomRef.current; }
        if (pinching) setZoom(clamp(zoomFrom * (d / pinchFrom)));
        last = d;
        // twisting the two fingers turns the view, like Q and E on a keyboard
        if (USE_3D) { const a = ang(); const t = twistStep(twist, angleDelta(lastAngle, a)); twist = t.acc; lastAngle = a; if (t.turn) inputRef.current.pressTurn(t.turn); }
      }
    };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); last = 0; pinchFrom = 0; pinching = false; };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointermove", move, true);
    el.addEventListener("pointerup", up, true);
    el.addEventListener("pointercancel", up, true);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointermove", move, true);
      el.removeEventListener("pointerup", up, true);
      el.removeEventListener("pointercancel", up, true);
    };
  }, [identity]);
  const [panel, setPanel] = useState<LobbyPanel | null>(null);
  useEffect(() => { onlineShopRef.current = panel?.type === "shop" && panel.online ? panel.shop : null; }, [panel]);
  const [typedText, setTypedText] = useState("");
  const skipLineRef = useRef<() => void>(() => {});
  const openDialogue = useCallback((key: string, vars: Record<string, string> = {}, node = "start") => {
    // depth (user, Dec 17): who you are talking to remembers you; their story is there to ask about
    const pid = vars.pid ?? vars.fid ?? (vars.portrait && ROSTER.some((n) => n.id === vars.portrait) ? vars.portrait : `${key}:${vars.who ?? vars.shop ?? ""}`);
    const person = ROSTER.find((n) => n.id === (vars.portrait ?? ""));
    if (person && !vars.bio) vars = { ...vars, bio: `${person.backstory} They call me ${person.personality.traits.slice(0, 2).join(" and ")}. I'm ${person.title.toLowerCase()} with ${person.unitName}.` };
    vars = { ...vars, pid };
    const today = dayOf(Date.now());
    if (node === "start") {
      // a new day clears the day's once-only answers (haggling)
      updateRapport(pid, (r) => ({ ...r, flags: dayOf(r.last || 0) === today ? r.flags : r.flags.filter((f) => !f.endsWith("-today")) }));
    }
    // consequences (user, Dec 19): what they have heard you did since you last met changes how they feel, and they say so
    let heardLine = "";
    if (node === "start" && person) {
      const heard = newlyHeard(person.id, loadDeeds(), rapportOf(pid).flags);
      if (heard.length) {
        const worst = [...heard].sort((a, b) => deedDisp(person.id, a) - deedDisp(person.id, b))[0];
        heardLine = deedLine(person.id, worst);
        updateRapport(pid, (r) => ({ ...r, disp: Math.max(-100, Math.min(100, r.disp + heard.reduce((t, x) => t + deedDisp(person.id, x), 0))), flags: [...r.flags, ...heard.map((x) => `deed:${x.id}`)] }));
      }
    }
    const d0 = dialogueNode(key, node, vars, { rapport: rapportOf(pid), stats: statsRef.current });
    const d = heardLine ? { ...d0, script: `${heardLine} ${d0.script}` } : d0;
    if (node === "start") updateRapport(pid, (r) => ({ ...r, met: r.met + 1, last: Date.now() }));
    setPanel({ type: "dialogue", key, node, vars, ...d, ...(vars.portrait ? { portrait: vars.portrait } : {}), title: vars.employer ? `${d.title} · ${vars.employer.toUpperCase()}` : d.title });
  }, []);
  const replyDialogue = useCallback((index: number) => {
    const current = panelRef.current;
    if (!current || current.type !== "dialogue") return;
    let reply = current.replies[index];
    if (!reply || !meets(statsRef.current, reply.need)) return;
    // depth: what you say moves how they feel; once-only answers are spent; speech checks roll with the odds shown
    const pid = current.vars.pid ?? current.key;
    if (reply.disp || reply.once) updateRapport(pid, (r) => ({ ...r, disp: r.disp + (reply.disp && !(reply.once && r.flags.includes(reply.once)) ? reply.disp : 0), flags: reply.once ? [...r.flags, reply.once] : r.flags }));
    if (reply.next === "__about") updateRapport(pid, (r) => (r.flags.includes("about") ? r : { ...r, disp: r.disp + 2, flags: [...r.flags, "about"] }));
    if (reply.check) {
      const c = reply.check;
      const odds = checkOdds(c.kind, statsRef.current, rapportOf(pid).disp, c.base);
      const passed = Math.random() < odds;
      updateRapport(pid, (r) => ({ ...r, disp: r.disp + (passed ? c.passDisp ?? 1 : c.failDisp ?? -3) }));
      if (passed) sfx.coin(); else sfx.deny();
      const action = passed ? c.onPass : c.onFail;
      current.vars = { ...current.vars, checkText: `[${c.kind.toUpperCase()} · ${passed ? "SUCCESS" : "FAILED"}] ${passed ? c.pass : c.fail}`, checkMood: passed ? "happy" : "mad" };
      if (action === "engage" || action === "backoff") {
        // standoff checks show their outcome as a notice and then play out
        flash(`${c.kind.toUpperCase()} ${passed ? "SUCCESS" : "FAILED"} · ${(passed ? c.pass : c.fail).toUpperCase()}`);
        reply = { ...reply, action, next: null };
      } else {
        reply = { ...reply, action, next: "__check" };
      }
    }
    if (reply.action === "hire") {
      // anyone can be asked to work for you once you hold a suite (user, Dec 18)
      const n = ROSTER.find((x) => x.id === current.vars.portrait);
      const hs = hiresRef.current;
      if (!n) { current.vars = { ...current.vars, offerText: "Me? I'm spoken for. Not my call." }; reply = { ...reply, next: "declined" }; }
      else if (!leaseRef.current) { current.vars = { ...current.vars, offerText: "Work where? Get yourself a suite first. SHADOW SPACE, in the lobby." }; reply = { ...reply, next: "declined" }; }
      else if (hs.some((h) => h.rosterId === n.id)) { current.vars = { ...current.vars, offerText: "I already work for you, boss." }; reply = { ...reply, next: "declined" }; }
      else if (hs.length >= MAX_HIRES) { current.vars = { ...current.vars, offerText: "Your suite is full up. Let someone go first." }; reply = { ...reply, next: "declined" }; }
      else {
        // reputation and favors (user, Dec 18): how they feel about you and how big your house is set whether they come
        // and what they want; someone who would say no may ask a favor first (bring them something), and remembers it
        const disp = rapportOf(n.id).disp;
        const rs = Object.values(allRapport());
        const tier = influenceOf({ netWorth: moneyRef.current.cash + moneyRef.current.bank + safeSum() - moneyRef.current.debt, credit: creditRef.current, level: levelFromXp(xpRef.current).level, holdsSuite: true, ownsSuite: !!leaseRef.current.owned, title: employmentRef.current?.title, stakes: Object.values(stakesRef.current ?? {}).reduce((a, v) => a + v, 0), standing: standingRef.current ?? {}, warm: rs.filter((r) => r.disp >= 20 && r.disp < 55).length, close: rs.filter((r) => r.disp >= 55).length, record: loadRecord().offenses }).tier;
        const favors = loadFavors(), owed = favors[n.id];
        const held = [pocketRef.current.primary, pocketRef.current.secondary, ...extraRef.current, ...bagRef.current];
        let open = likesYouEnough(disp, tier) || willJoin(n, hashSeed(`${n.id}:join:${dayOf(Date.now())}`));
        let thanks = "";
        if (!open && owed && held.includes(owed.item)) {
          // the favor done: the item changes hands and they come
          const pk = pocketRef.current;
          if (pk.primary === owed.item) setPocketItems({ ...pk, primary: null });
          else if (pk.secondary === owed.item) setPocketItems({ ...pk, secondary: null });
          else if (extraRef.current.includes(owed.item)) setExtra((e) => { const i = e.indexOf(owed.item); return e.map((x, j) => (j === i ? null : x)); });
          else setBag((b) => { const i = b.indexOf(owed.item); return b.filter((_, j) => j !== i); });
          delete favors[n.id]; saveFavors(favors);
          updateRapport(n.id, (r) => ({ ...r, disp: Math.min(100, r.disp + 10) }));
          open = true; thanks = `My ${owed.item.toLowerCase()}. You remembered. `;
        }
        if (!open) {
          const seed = hashSeed(`${n.id}:favor:${dayOf(Date.now())}`);
          if (owed) current.vars = { ...current.vars, offerText: `Still waiting on that ${owed.item.toLowerCase()}. Bring it by and we'll talk.` };
          else if (asksFavor(n, seed)) {
            const item = favorFor(n, seed);
            favors[n.id] = { item, asked: Date.now() }; saveFavors(favors);
            current.vars = { ...current.vars, offerText: `Maybe. Do something for me first. Bring me a ${item.toLowerCase()} and we'll talk about it.` };
            flash(`FAVOR · BRING ${n.name.split(" ")[0].toUpperCase()} A ${item}`);
          } else current.vars = { ...current.vars, offerText: `I'm good at ${brandOf(n.unitName).name}. Ask me another day.` };
          reply = { ...reply, next: "declined" };
        } else {
          const wage = wageFor(n, rapportOf(n.id).disp, tier), role = roleFor(hs);
          const pay = wage === 0 ? "No pay. You've been good to me. 8 to 8." : `ƒ${wage} a day, 8 to 8.`;
          current.vars = { ...current.vars, wage: String(wage), role, dealline: wage === 0 ? "Glad to have you." : `Deal. ƒ${wage} a day.`, offerText: thanks + (isOutOfWork(n) ? `Yes. Please. I can start today. ${role === "RECEPTIONIST" ? "Front desk? I'll keep your door." : "Whatever you need."} ${pay}` : wage === 0 ? `For you? I'd walk out on ${brandOf(n.unitName).name} today. ${pay}` : `I'd have to walk out on ${brandOf(n.unitName).name}. ${pay}`) };
        }
      }
      reply = { ...reply, action: undefined };
    }
    if (reply.action === "hire-yes") {
      const n = ROSTER.find((x) => x.id === current.vars.portrait);
      const l = leaseRef.current;
      if (n && l) {
        const role = (current.vars.role as HireRole) || roleFor(hiresRef.current);
        setHires((h) => [...h.filter((x) => x.rosterId !== n.id), { rosterId: n.id, name: n.name, role, wage: current.vars.wage === "0" ? 0 : Number(current.vars.wage) || askingWage(n), slotId: l.slotId, hiredAt: Date.now(), paidThrough: Date.now(), ...(role === "RECEPTIONIST" ? { shift: openDeskShift(h, l.slotId) ?? 0 } : {}) }]);
        const w = worldRef.current; if (w) w.entities.delete(lifeId(n.id));
        sfx.coin(); flash(`${n.name.toUpperCase()} HIRED · ${role} · SUITE ${l.slotId}`);
      }
      reply = { ...reply, action: undefined };
    }
    if (reply.action === "train") {
      // send them to NIGHT SCHOOL for the next course (user, Dec 19: "people forget that they need to be trained")
      const id = current.vars.portrait; const h = hiresRef.current.find((x) => x.rosterId === id); const now = Date.now();
      const c = h ? nextCourse(levelOf(h, now)) : null;
      if (h && c) {
        const price = coursePrice(h, atCost(c.price));
        if (spendRef.current?.(price)) { sfx.coin(); setHires((hs) => hs.map((x) => (x.rosterId === id ? { ...x, trainingUntil: now + c.minutes * 60_000, trainingCourse: c.id } : x))); const w = worldRef.current; if (w) w.entities.delete(`hire:${id}`); flash(`${h.name.toUpperCase()} IS OFF TO NIGHT SCHOOL · ${c.name} · ${c.minutes} MIN · ƒ${price}`); }
        else { sfx.deny(); flash("NOT ENOUGH ƒ FOR THE COURSE"); }
      }
      reply = { ...reply, action: undefined };
    }
    if (reply.action === "desk") { setDeskOpen(true); reply = { ...reply, action: undefined }; }
    if (reply.action === "security") {
      // the front desk books a guard from the security firm, or sends ours home (user, Dec 22)
      const g = loadSuiteGuard(), l = leaseRef.current;
      if (g) { saveSuiteGuard(null); const e = worldRef.current?.entities.get(SUITE_GUARD_ID); if (e) { e.leaving = true; e.npcWaypoints = [carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; } sfx.click(); flash(`${SECURITY_FIRM} · YOUR GUARD GOES HOME`); }
      else if (!l) { sfx.deny(); flash("NO SUITE TO GUARD"); }
      else {
        const m = moneyRef.current;
        if (m.cash + m.bank < SUITE_GUARD_FEE) { sfx.deny(); flash(`ƒ${SUITE_GUARD_FEE.toLocaleString()} · NOT ENOUGH FOR THE FIRST DAY`); }
        else {
          const fromBank = Math.min(m.bank, SUITE_GUARD_FEE);
          setBankFiat(m.bank - fromBank); setCashFiat(m.cash - (SUITE_GUARD_FEE - fromBank));
          saveSuiteGuard({ slotId: l.slotId, hiredAt: Date.now(), paidThrough: Date.now() + DAY_MS });
          sfx.pay(); flash(`${SECURITY_FIRM} · A GUARD IS ON THE WAY · ƒ${SUITE_GUARD_FEE.toLocaleString()} A DAY`);
        }
      }
      reply = { ...reply, action: undefined };
    }
    if (reply.action === "fire") {
      const id = current.vars.portrait;
      setHires((h) => { const gone = h.find((x) => x.rosterId === id); if (gone && isSecretary(gone)) { nextOnLeg(gone.slotId, gone.shift ?? 0); return h.filter((x) => x.rosterId !== id); } if (gone?.role === "RECEPTIONIST") { try { localStorage.setItem("salaryman.recep.letgo", gone.slotId); } catch { /* storage blocked */ } } return h.filter((x) => x.rosterId !== id); });
      const w = worldRef.current; if (w) w.entities.delete(`hire:${id}`);
      reply = { ...reply, action: undefined };
    }
    if (reply.action === "haggle") { haggledRef.current.set(current.vars.shopName ?? "", dayOf(Date.now())); reply = { ...reply, action: undefined }; }
    let next = reply.next;
    if (reply.action === "tip") {
      // Toru works for tips: ƒ20 from cash
      if (moneyRef.current.cash >= TIP_FIAT) { setCashFiat((v) => Math.max(0, v - TIP_FIAT)); if (current.key === "refugee" || current.key === "beggar") moveStanding({ citizens: 2 }); } else next = "nocash";
    }
    if (reply.action === "waypoint" && reply.target) {
      goToRef.current?.(reply.target);
      panelRef.current = null; setPanel(null);
      return;
    }
    if (reply.action === "shop") {
      // the counter: each trade opens its own stock, or the tower panel it runs (teller, listings, medicine)
      const shopName = current.vars.shopName ?? "";
      const t = tradeFor(shopName);
      if (t.opens === "court") { panelRef.current = null; setPanel(null); setCourtOpen(true); return; }
      const p: LobbyPanel = t.opens === "bank" ? { type: "bank", title: "BANCO OMBRA · TELLER" } : t.opens === "atm" ? { type: "atm", title: "BANCO OMBRA" } : t.opens === "medicine" ? { type: "medicine", title: brandOf(shopName).name } : t.opens === "realestate" ? { type: "realestate", title: "SHADOW SPACE" } : { type: "shop", title: brandOf(shopName).name, shop: shopName };
      panelRef.current = p; setPanel(p);
      return;
    }
    if (reply.action === "freeheart") {
      freeHeartRef.current = true;
      setArtificial((a) => a + 1);
      sfx.pay();
    }
    if (reply.action === "dance") {
      // the dance plays as a scene (user, Dec 18: "we want to see the dance sequence"): the conversation closes, the
      // camera moves in on the two of you, warm bars close in with a title card, he copies your dance for 20 seconds
      setDanceId(toruDance(Date.now()));
      const z0 = zoomRef.current;
      setZoom(1.6); setDanceScene(Date.now());
      if (danceTimer.current) window.clearTimeout(danceTimer.current);
      danceTimer.current = window.setTimeout(() => { setDanceId(undefined); setDanceScene(null); setZoom(z0); }, 20000);
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "deal" && reply.term) {
      // a collector's deal beats the ATM: 20% off the bank's rate, half off if you haggled
      const cut = current.node === "haggle" ? 0.5 : 0.8;
      const next = enrollPlan(moneyRef.current.debt, Math.round(aprNow(creditRef.current) * cut), reply.term, Date.now());
      if (next) { setDebtFiat(0); setPlan(next); sfx.pay(); flash(`PLAN SET · ${reply.term} × ƒ${next.installment} · PAY AT ANY ATM`); }
      collectorBackAt.current = Date.now() + 3600e3;
      sendCollectorAway(worldRef.current);
      panelRef.current = null; setPanel(null); return;
    }
    if (current.key === "yakuza" && (reply.action === "protect" || reply.action === "yakjob" || reply.action === "refuse")) {
      const w = worldRef.current;
      const e = w?.entities.get(YAKUZA_ID);
      const m = moneyRef.current;
      if (reply.action === "protect") {
        const fee = protectionFee(m.cash, m.bank);
        if (m.cash + m.bank < fee) { sfx.deny(); flash("YOU CANNOT COVER IT · HE REMEMBERS THAT"); moveStanding(STANDING_EVENTS.refusedYakuza); }
        else {
          const fromCash = Math.min(m.cash, fee);
          setCashFiat(m.cash - fromCash); setBankFiat(m.bank - (fee - fromCash));
          moveStanding(STANDING_EVENTS.paidProtection); sfx.pay();
          flash(`PROTECTION PAID · ƒ${fee} · THE FAMILY WILL LEAVE YOU BE FOR A DAY`);
          yakuzaNextAt.current = Date.now() + 24 * 3600e3;
        }
      } else if (reply.action === "yakjob") {
        const black = reply.term === 2;
        const pay = black ? BLACKMAIL_PAY : YAKUZA_JOB_PAY;
        setCashFiat((v) => v + pay); tagFiat("earned", pay);
        moveStanding(black ? STANDING_EVENTS.blackmailJob : STANDING_EVENTS.yakuzaJob); sfx.coin();
        flash(black ? `THE ENVELOPE IS DELIVERED · +ƒ${pay} · THE CITIZENS WILL HEAR` : `A COLLECTIONS RUN FOR THE FAMILY · +ƒ${pay} · THE SUITS NOTICE`);
        yakuzaNextAt.current = Date.now() + 3600e3;
      } else {
        moveStanding(STANDING_EVENTS.refusedYakuza);
        // muscle: he answers with his fists
        if (e) { e.hostileTo = PLAYER_ID; e.fightTicks = 200; e.standoffDone = true; }
        sfx.deny(); flash("WRONG ANSWER");
        yakuzaNextAt.current = Date.now() + enforcerEveryMs(shiftStanding(standingRef.current, STANDING_EVENTS.refusedYakuza));
        panelRef.current = null; setPanel(null); return;
      }
      if (e && w) { e.leaving = true; e.npcWaypoints = [carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; e.pauseTicks = 30; }
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "famloan") {
      if (loadFamilyLoan()) { sfx.deny(); flash("PAY THE TABLE FIRST"); }
      else {
        saveFamilyLoan({ owed: FAMILY_LOAN.owe, due: Date.now() + FAMILY_LOAN.days * 864e5 });
        setCashFiat((v) => v + FAMILY_LOAN.amount);
        sfx.coin();
        flash(`THE FAMILY LENDS YOU ƒ${FAMILY_LOAN.amount.toLocaleString()} · ƒ${FAMILY_LOAN.owe.toLocaleString()} BACK IN ${FAMILY_LOAN.days} DAYS`);
      }
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "blackterm") {
      // the black market terminal (data/terminals.ts): associates of the family only, cash only, shipped to B1
      panelRef.current = null; setPanel(null);
      const m = BLACK_MARKET_TERMINAL;
      if (!canHireMuscle(standingRef.current.yakuza)) { sfx.deny(); flash("THE FAMILY SELLS THAT TO FRIENDS · NOT YET"); return; }
      if (moneyRef.current.cash < m.price) { sfx.deny(); flash(`CASH ONLY · ƒ${m.price.toLocaleString()} · YOU HAVE ƒ${Math.floor(moneyRef.current.cash).toLocaleString()} ON YOU`); return; }
      setCashFiat((v) => v - m.price);
      setWarehouse((w) => shipIn(w, m.piece));
      moveStanding({ yakuza: 4 });
      sfx.pay();
      flash(`${m.name} · SHIPPED TO THE B1 WAREHOUSE · INSTALL IT FROM SUITE SETTINGS › YOUR GEAR`);
      return;
    }
    if (reply.action === "famcollect") {
      // the family buys your late player debts: 80% of what is still owed now, and the borrower owes the family
      panelRef.current = null; setPanel(null);
      if (!canHireMuscle(standingRef.current.yakuza)) { sfx.deny(); flash("THE FAMILY COLLECTS FOR FRIENDS · NOT YET"); return; }
      const now = Date.now();
      const owed = (dealsRef.current ?? []).filter((d) => d.mine && d.status === "accepted" && late(d, now));
      if (!owed.length) { sfx.click(); flash("NOBODY IS LATE ON A DEAL WITH YOU"); return; }
      void (async () => {
        let got = 0, n = 0;
        for (const d of owed) { const r = await dealStep(d.id, "family"); if (r.ok && r.pay) { got += r.pay; n++; } }
        if (got) { setCashFiat((v) => v + got); moveStanding({ yakuza: 3 * n }); sfx.pay(); flash(`THE FAMILY BUYS ${n} DEBT${n > 1 ? "S" : ""} · +ƒ${got.toLocaleString()} · THEY COLLECT NOW`); }
        else { sfx.deny(); flash("THOSE DEALS HAVE MOVED ON"); }
        refreshDealsRef.current?.();
      })();
      return;
    }
    if (reply.action === "doorguard") {
      const w = worldRef.current;
      if (loadDoorGuard()) {
        saveDoorGuard(null);
        const g = w?.entities.get(DOORGUARD_ID);
        if (g) { g.leaving = true; g.npcWaypoints = [carExit("E1")]; g.npcWaypointIndex = 0; g.npcPath = []; }
        sfx.click(); flash("THE MAN ON YOUR DOOR GOES BACK TO THE TABLE");
      } else if (canHireMuscle(standingRef.current.yakuza) && leaseRef.current) {
        const m = moneyRef.current;
        if (m.cash + m.bank < DOORGUARD_FEE) { sfx.deny(); flash(`ƒ${DOORGUARD_FEE.toLocaleString()} · NOT ENOUGH FOR THE FIRST DAY`); }
        else {
          const fromBank = Math.min(m.bank, DOORGUARD_FEE);
          setBankFiat(m.bank - fromBank); setCashFiat(m.cash - (DOORGUARD_FEE - fromBank));
          const now = Date.now();
          saveDoorGuard({ hiredAt: now, paidThrough: now + DAY_MS });
          sfx.pay(); flash(`A FAMILY MAN WATCHES SUITE ${leaseRef.current.slotId} · ƒ${DOORGUARD_FEE.toLocaleString()} A DAY`);
        }
      }
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "muscle") {
      const w = worldRef.current;
      if (loadBodyguard()) {
        saveBodyguard(null);
        const g = w?.entities.get(BODYGUARD_ID);
        if (g) { g.leaving = true; g.hostileTo = undefined; g.npcWaypoints = [carExit("E1")]; g.npcWaypointIndex = 0; g.npcPath = []; }
        sfx.click(); flash("YOUR MAN GOES BACK TO THE TABLE");
      } else if (canHireMuscle(standingRef.current.yakuza)) {
        const m = moneyRef.current;
        if (m.cash + m.bank < BODYGUARD_FEE) { sfx.deny(); flash(`ƒ${BODYGUARD_FEE.toLocaleString()} · NOT ENOUGH FOR THE FIRST DAY`); }
        else {
          const fromBank = Math.min(m.bank, BODYGUARD_FEE);
          setBankFiat(m.bank - fromBank); setCashFiat(m.cash - (BODYGUARD_FEE - fromBank));
          const now = Date.now();
          saveBodyguard({ hiredAt: now, paidThrough: now + DAY_MS });
          sfx.pay(); flash(`A FAMILY MAN WALKS WITH YOU · ƒ${BODYGUARD_FEE.toLocaleString()} A DAY`);
        }
      }
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "fampay") {
      const loan = loadFamilyLoan();
      const m = moneyRef.current;
      if (loan) {
        if (m.cash + m.bank < loan.owed) { sfx.deny(); flash(`ƒ${loan.owed.toLocaleString()} · YOU DO NOT HAVE IT`); }
        else {
          const fromCash = Math.min(m.cash, loan.owed);
          setCashFiat(m.cash - fromCash); setBankFiat(m.bank - (loan.owed - fromCash));
          saveFamilyLoan(null);
          moveStanding({ yakuza: 5 });
          sfx.pay(); flash("PAID IN FULL · THE TABLE IS SQUARE");
        }
      }
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "talkdown" || reply.action === "backoff" || reply.action === "engage") {
      const w2 = worldRef.current, foe = w2?.entities.get(current.vars.fid ?? "");
      standoffRef.current = null;
      panelRef.current = null; setPanel(null);
      if (!foe) return;
      foe.pauseTicks = 0;
      let fight = reply.action === "engage";
      if (reply.action === "talkdown") {
        // BRAINS and the media folder (public speaking) talk people down; the suits' trust helps with their own people
        const chance = Math.min(0.85, talkOdds(statsRef.current.brains ?? 0, loadFile().folders[SPEAKING_FOLDER] ?? 0));
        if (Math.random() < chance) { sfx.coin(); flash(`${(foe.displayName ?? "THEY").toUpperCase()} BACKS OFF · TALKED DOWN`); if (foe.id === YAKUZA_ID) yakuzaNextAt.current = Date.now() + 3600e3; minderRef.current?.(foe.id, true); }
        else { fight = true; flash("THE TALK GOES NOWHERE"); }
      }
      if (reply.action === "backoff") { sfx.click(); flash("YOU WALK AWAY · THIS TIME"); if (foe.id === YAKUZA_ID) yakuzaNextAt.current = Date.now() + 1800e3; foe.leaving = foe.id === YAKUZA_ID ? true : foe.leaving; minderRef.current?.(foe.id, !!reply.check); }
      if (fight) { foe.hostileTo = PLAYER_ID; foe.fightTicks = 240; }
      return;
    }
    if (reply.action === "refwork") {
      // a refugee works an hour on the building with your crew: an hour off the backlog, once a day each
      const id = current.vars.rid ?? "";
      const day = dayOf(Date.now());
      if (!crewPostRef.current) { flash("YOU NEED A CREW POST TO TAKE ANYONE ON"); }
      else if (refugeeWorked.current.get(id) === day) { flash("THEY ALREADY PUT IN TODAY"); }
      else {
        refugeeWorked.current.set(id, day);
        setCare(careAt(day, addHours(day, 1)));
        moveStanding({ citizens: 3 });
        sfx.coin();
        flash("THEY WORK AN HOUR WITH YOUR CREW · THE BUILDING IS BETTER FOR IT");
      }
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "stake" && reply.term) {
      const shop = current.vars.shopName ?? "";
      const amount = Math.min(reply.term, STAKE_CAP - (stakesRef.current[shop] ?? 0));
      const m = moneyRef.current;
      if (!shop || amount <= 0) { sfx.deny(); flash("YOU HOLD AS BIG A STAKE AS WE SELL"); panelRef.current = null; setPanel(null); return; }
      if (m.cash + m.bank < amount) { sfx.deny(); flash(`ƒ${amount.toLocaleString()} · NOT ENOUGH`); panelRef.current = null; setPanel(null); return; }
      const fromBank = Math.min(m.bank, amount);
      setBankFiat(m.bank - fromBank); setCashFiat(m.cash - (amount - fromBank));
      setStakes((st) => addStake(st, shop, amount));
      moveStanding(current.vars.faction === "yakuza" ? { yakuza: stakeStanding(amount) } : { citizens: stakeStanding(amount) });
      sfx.pay();
      flash(`STAKE BOUGHT · ƒ${amount.toLocaleString()} IN ${(current.vars.shop ?? shop).toUpperCase()} · YOUR SHARE IS PAID HOURLY`);
      panelRef.current = null; setPanel(null); return;
    }
    if (reply.action === "labor") {
      saveDetail({ since: Date.now(), lastWork: Date.now(), paid: 0 });
      openDialogue(current.key, { ...current.vars, rate: String(CREW_RATE) }, "labor");
      return;
    }
    if (current.key === "collector" && next === "later") collectorAnger.current += 1;
    if (reply.action === "plan" || reply.action === "dismiss") {
      // the agent walks off either way; back in an hour if you are still in debt with no plan (a week after talking your way out)
      collectorBackAt.current = Date.now() + (reply.action === "dismiss" && current.node === "talk" ? 7 * 864e5 : returnAfterMs(3600e3, loadRecord().offenses));
      sendCollectorAway(worldRef.current);
      if (reply.action === "plan") { panelRef.current = { type: "atm", title: "BANCO OMBRA" }; setPanel(panelRef.current); return; }
    }
    if (next === null || next === undefined) { panelRef.current = null; setPanel(null); return; }
    if (reply.action === "talkout" || reply.action === "payfine") {
      const rec = loadRecord();
      const st = statsRef.current;
      const amount = Number(current.vars.pick ?? 0);
      let verdict: string;
      if (reply.action === "talkout" && Math.random() < talkOdds(st.brains ?? 0, loadFile().folders[SPEAKING_FOLDER] ?? 0) * securityTrust(standingRef.current.suits)) {
        saveRecord({ ...rec, talkedOut: rec.talkedOut + 1 });
        verdict = "Hm. Crowded lobby, people bump. Fine. But I know your face now.";
      } else {
        const offense = rec.offenses + 1, fine = fineFor(offense);
        saveRecord({ ...rec, offenses: offense });
        moveStanding(STANDING_EVENTS.pickpocketCaught);
        if (offense >= SENTENCE_FROM_OFFENSE) {
          // no more fines: the stolen ƒ goes back, the fine is served on the crews
          setCashFiat((c) => Math.max(0, c - amount));
          const d = loadDetail();
          saveDetail({ since: d?.since ?? Date.now(), lastWork: Date.now(), paid: d?.paid ?? 0, sentence: sentenceLeft(d) + fine });
          sfx.deny();
          openDialogue(current.key, { ...current.vars, verdict: `Offense number ${offense}. We're done taking your money. ƒ${amount} goes back, and you work off ƒ${fine} on the building crews: bins, dead lamps. I keep your elevator pass until it's done. Stairs are open.` }, "verdict");
          return;
        }
        const m = moneyRef.current;
        const bill = splitCharge(fine + amount, m.cash, m.bank);
        setCashFiat(m.cash - bill.fromCash); setBankFiat(m.bank - bill.fromBank); setDebtFiat(m.debt + bill.toDebt);
        sfx.deny();
        verdict = `${reply.action === "talkout" ? "Nice story. " : ""}ƒ${amount} goes back to its owner, plus a ƒ${fine} fine${offense > 1 ? `: offense number ${offense}` : ""}. It's on your record.${bill.toDebt > 0 ? " What you can't cover goes to Banco Ombra." : ""}`;
      }
      openDialogue(current.key, { ...current.vars, verdict }, "verdict");
      return;
    }
    if (reply.action === "report") {
      // telling security about a lifted wallet: if the thief is still on this floor they find him and hand it back
      const t = loadTheft();
      const here = !!(t && worldRef.current?.entities.has(t.thiefId));
      const out = reportOutcome(t, Date.now(), here);
      if (out.refund > 0 && t) {
        setCashFiat((v) => v + out.refund);
        saveTheft({ ...t, settled: true });
        const thief = worldRef.current?.entities.get(t.thiefId);
        if (thief) { thief.npcWaypoints = [{ x: thief.x, y: thief.y }]; thief.leaveAtEnd = true; }
      }
      openDialogue(current.key, { ...current.vars, report: out.line }, next ?? "report");
      return;
    }
    openDialogue(current.key, current.vars, next);
  }, [openDialogue]);
  const [danceId, setDanceId] = useState<string | undefined>(undefined);
  const collectorBackAt = useRef(0);
  const lastPitch = useRef(0);
  const collectorAnger = useRef(0);
  const breakRef = useRef<{ startedAt: number; until: number; kind?: "toilet" | "iv" | "held" } | null>(null);
  // medicine buffs from Lumen Care Clinic: each runs until its time (ms since epoch)
  const buffRef = useRef<Partial<Record<Buff, number>>>({});
  const buffOn = (b: Buff) => (buffRef.current[b] ?? 0) > Date.now();
  // food, drink and medicine regenerate hearts over time (points per second until each runs out)
  const regenRef = useRef<Array<Regen & { until: number }>>([]);
  const [regenCount, setRegenCount] = useState(0);
  const startRegen = useCallback((r: Regen) => {
    regenRef.current = [...regenRef.current, { ...r, until: Date.now() + r.seconds * 1000 }];
    setRegenCount(regenRef.current.length);
  }, []);
  // out of hearts inside your own office: a break where you sit, no clinic (user, Dec 22)
  const [officeBreak, setOfficeBreak] = useState<number | null>(() => { try { const v = Number(localStorage.getItem("salaryman.sim.officeBreak")); return v > Date.now() ? v : null; } catch { return null; } });
  useEffect(() => { try { if (officeBreak) localStorage.setItem("salaryman.sim.officeBreak", String(officeBreak)); else localStorage.removeItem("salaryman.sim.officeBreak"); } catch { /* storage off */ } }, [officeBreak]);
  const [breakTime, setBreakTime] = useState<{ startedAt: number; until: number; kind?: "toilet" | "iv" | "held" } | null>(null);
  const guardRef = useRef(false);
  const heldSlotRef = useRef(0);
  const hotwireAtRef = useRef(0);
  const markStolenRef = useRef<(() => void) | null>(null);
  const offensesRef = useRef(0);
  const assaultArmRef = useRef<{ id: string; at: number } | null>(null);
  const assaultedRef = useRef(new Set<string>());
  const [hitAt, setHitAt] = useState(0);
  const runOverAtRef = useRef(new Map<string, number>()); // who you ran over and when (one hit per person per 8 s)
  const danceTimer = useRef<number | null>(null);
  const [stamina, setStamina] = useState(saved?.stamina ?? MAX_STAMINA);
  const [cashFiat, setCashRaw] = useState(floorCents(saved?.cash ?? 0));
  const [bankFiat, setBankRaw] = useState(floorCents(saved?.bank ?? 0));
  // where every ƒ came from: earned, house ("ours") or dev tokens (real money)
  const [fiatLedger, setFiatLedger] = useState<FiatLedger>(() => loadLedger());
  useEffect(() => { saveLedger(fiatLedger); }, [fiatLedger]);
  // earned ƒ is also kept by the org you earned it with, for payout requests (data/payouts.ts)
  const [earnedByOrg, setEarnedByOrg] = useState<EarnedByOrg>(() => loadEarned());
  const earnedRef = useRef(earnedByOrg); earnedRef.current = earnedByOrg;
  const [spendEarned, setSpendEarned] = useState(() => loadSpendEarned());
  const spendEarnedRef = useRef(spendEarned); spendEarnedRef.current = spendEarned;
  useEffect(() => { saveEarned(earnedByOrg); }, [earnedByOrg]);
  const tagFiat = useCallback((source: FiatSource, amount: number) => {
    setFiatLedger((l) => recordFiat(l, source, amount));
    const emp = employmentRef.current;
    if (source === "earned" && emp && amount > 0) setEarnedByOrg((e) => addEarned(e, emp.orgId, emp.orgName, amount));
  }, []);
  // money is held to the cent: fractions of a cent round down and go to the bank (Pablo Corp owns Banco Ombra)
  const bankSkimRef = useRef(0);
  const centsSetter = (raw: typeof setCashRaw, round: (v: number) => number) => (v: number | ((prev: number) => number)) =>
    raw((prev) => { const n = typeof v === "function" ? v(prev) : v; const c = round(n); bankSkimRef.current += Math.abs(n - c); return c; });
  const setCashFiat = useMemo(() => centsSetter(setCashRaw, floorCents), []);
  const setBankFiat = useMemo(() => centsSetter(setBankRaw, floorCents), []);
  /** Owed to Banco Ombra. Only involuntary charges (like the clinic) can create it; it accrues interest. */
  const [debtFiat, setDebtRaw] = useState(ceilCents(saved?.debt ?? 0));
  const setDebtFiat = useMemo(() => centsSetter(setDebtRaw, ceilCents), []);
  const [creditScore, setCreditScore] = useState(saved?.credit ?? DEFAULT_CREDIT_SCORE);
  const creditRef = useRef(creditScore);
  creditRef.current = creditScore;
  // Banco Ombra: the card and anything pledged against a loan (saved on this device)
  const [bank, setBank] = useState<BankState>(() => loadBank());
  const bankRef = useRef(bank);
  bankRef.current = bank;
  useEffect(() => { try { localStorage.setItem(BANK_KEY, JSON.stringify(bank)); } catch { /* storage full */ } }, [bank]);
  // new debt is reported to the bureau at once: a hit of 20 points plus 1 per ƒ50 owed
  const lastDebtRef = useRef(debtFiat);
  useEffect(() => {
    const added = debtFiat - lastDebtRef.current;
    lastDebtRef.current = debtFiat;
    if (added > 0.5) setCreditScore((c) => Math.max(300, c - 20 - Math.floor(added / 50)));
  }, [debtFiat]);
  const [lockUntil, setLockUntil] = useState<number | null>(saved?.lockUntil ?? null);
  const lockRef = useRef<number | null>(null);
  lockRef.current = lockUntil;
  const [lease, setLease] = useState<Lease | null>(saved?.lease ?? null);
  // the garage's guest code (data/parking.ts): your vehicles always get in, guests with the code too
  const [parkCode, setParkCode] = useState(() => loadParkCode());
  const parkCodeRef = useRef(parkCode); parkCodeRef.current = parkCode;
  const [gatePad, setGatePad] = useState<{ gate: string; code: string } | null>(null);
  ownSuite = lease ? { slotId: lease.slotId, name: lease.name } : null;
  // where your suite's door is on this floor (the middle of its sliding glass), for its lit sign
  const doorOf = useCallback((slotId: string) => {
    if (slotId.slice(0, 2) !== floorId || !floor) return null;
    const doors = floor.props.filter((p) => p.id.startsWith(`slide-${slotId}-`));
    if (!doors.length) return null;
    return { x: Math.round(doors.reduce((a, d) => a + d.x, 0) / doors.length), y: Math.round(doors.reduce((a, d) => a + d.y, 0) / doors.length) };
  }, [floorId, floor]);
  // a suite with no logo of its own takes the business's uploaded logo from the app
  useEffect(() => {
    if (!lease || lease.logoImage) return;
    const name = lease.name ?? employment?.orgName;
    // the owner's office carries the SALARYMAN logo; anyone else's carries their own uploaded brand logo
    if (isHouseBusiness(name)) { void squareLogo(SITE_LOGO_URL).then((img) => { if (img) setLease((l) => (l && !l.logoImage ? { ...l, logoImage: img } : l)); }); return; }
    if (brandLogo && brandFits(brandLogo.company, name)) setLease((l) => (l ? { ...l, logoImage: brandLogo.image } : l));
  }, [brandLogo, lease?.slotId, lease?.name, employment?.orgName]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownSignAt = useMemo(() => {
    if (!lease || lease.slotId.slice(0, 2) !== floorId || !floor) return null;
    const doors = floor.props.filter((p) => p.id.startsWith(`slide-${lease.slotId}-`));
    if (!doors.length) return null;
    const name = lease.name ?? employment?.orgName?.toUpperCase() ?? "";
    if (!name) return null;
    return { x: Math.round(doors.reduce((a, d) => a + d.x, 0) / doors.length), y: Math.round(doors.reduce((a, d) => a + d.y, 0) / doors.length), name, logo: lease.logo ?? generateLogo(name), image: lease.logoImage };
  }, [lease, floorId, floor, employment]);
  const [job, setJob] = useState<ActiveJob | null>(saved?.job ?? null);
  const jobRef = useRef<ActiveJob | null>(null);
  jobRef.current = job;
  const [built, setBuilt] = useState<Piece[]>(saved?.built ?? []);
  // private rooms on this floor (data/privacy.ts): yours and every other player's held suite, cached by their layouts
  const privCache = useRef<{ key: string; rects: Rect[] }>({ key: "", rects: [] });
  const privacyRects = (): Rect[] => {
    const f = floorId;
    const mine = leaseRef.current && leaseRef.current.slotId.slice(0, 2) === f ? [{ slotId: leaseRef.current.slotId, layout: built }] : [];
    const others = [...othersHeld.values()].filter((h) => !h.mine && h.slotId.slice(0, 2) === f).map((h) => ({ slotId: h.slotId, layout: h.layout }));
    const all = [...mine, ...others];
    const key = `${f}|${all.map((a) => `${a.slotId}:${a.layout.length}:${a.layout.filter((p) => p.priv).length}`).join(",")}`;
    if (key !== privCache.current.key) privCache.current = { key, rects: all.flatMap((a) => privateRooms(a.slotId, a.layout)) };
    return privCache.current.rects;
  };
  // every walled room built in a suite on this floor: talk through those walls is only a murmur
  const roomCache = useRef<{ key: string; rects: Rect[] }>({ key: "", rects: [] });
  const officeRooms = (): Rect[] => {
    const f = floorIdRef.current.replace(/^floor-/, "").slice(0, 2);
    const mine = leaseRef.current && leaseRef.current.slotId.slice(0, 2) === f ? [{ slotId: leaseRef.current.slotId, layout: builtRef.current }] : [];
    const all = [...mine, ...[...othersHeld.values()].filter((h) => !h.mine && h.slotId.slice(0, 2) === f).map((h) => ({ slotId: h.slotId, layout: h.layout }))];
    const key = `${f}|${all.map((a) => `${a.slotId}:${a.layout.length}`).join(",")}`;
    if (key !== roomCache.current.key) roomCache.current = { key, rects: all.flatMap((a) => builtRooms(a.slotId, a.layout)) };
    return roomCache.current.rects;
  };
  const walled = (a: { x: number; y: number }, b: { x: number; y: number }): boolean => {
    if (soundPath(a, b) === "wall") return true;
    const rs = officeRooms();
    return roomIndex(rs, a.x, a.y) !== roomIndex(rs, b.x, b.y);
  };
  // (user, Dec 21) the office you stand in: its door, whose suite, and whether its fog is on
  const officeHere = (): { slotId: string; door: Piece; own: boolean } | null => {
    const me = worldRef.current?.entities.get(PLAYER_ID);
    if (!me) return null;
    const f = floorIdRef.current.replace(/^floor-/, "").slice(0, 2);
    const own = leaseRef.current && leaseRef.current.slotId.slice(0, 2) === f ? [{ slotId: leaseRef.current.slotId, layout: builtRef.current, own: true }] : [];
    const all = [...own, ...[...othersHeld.values()].filter((h) => !h.mine && h.slotId.slice(0, 2) === f).map((h) => ({ slotId: h.slotId, layout: h.layout, own: false }))];
    for (const a of all) for (const d of a.layout) {
      if (!d.plate || (d.type !== "door" && d.type !== "doorv")) continue;
      const r = roomBehind(a.slotId, a.layout, d);
      if (r && me.x >= r.x0 - 0.5 && me.x <= r.x1 + 0.5 && me.y >= r.y0 - 0.5 && me.y <= r.y1 + 0.5) return { slotId: a.slotId, door: d, own: a.own };
    }
    return null;
  };
  const localFogAt = useRef(0);
  const toggleFog = (): void => {
    const o = officeHere();
    if (!o) { flash("STAND IN AN OFFICE TO SET ITS FOG"); return; }
    const on = !o.door.priv;
    sfx.click();
    if (o.own) {
      localFogAt.current = Date.now();
      setBuilt((v) => v.map((p) => (p.id === o.door.id ? (on ? { ...p, priv: true } : (({ priv: _p, ...rest }) => rest)(p)) : p)));
      flash(on ? "PRIVACY FOG ON · VISITORS RING THE BELL" : "PRIVACY FOG OFF");
    } else void officeCall(o.slotId, "fog", { door: o.door.id, on }).then((r) => flash(r.ok ? (on ? "PRIVACY FOG ON · THIS OFFICE IS PRIVATE" : "PRIVACY FOG OFF") : (r.error ?? "COULDN'T SET THE FOG").toUpperCase()));
  };
  const toggleFogRef = useRef(toggleFog);
  toggleFogRef.current = toggleFog;
  // ringing a fogged office's bell (a knock, or walking into its locked door)
  const rangAt = useRef(0);
  const ringDoor = (key: string): void => {
    if (Date.now() - rangAt.current < 8000) return;
    rangAt.current = Date.now();
    const [, slot, ...rest] = key.split(":");
    sfx.knock();
    void officeCall(slot, "ring", { door: rest.join(":") }).then((r) => flash(!r.ok ? (r.error ?? "THE BELL DIDN'T RING").toUpperCase() : r.heard ? "DING · PRIVATE OFFICE · WAIT TO BE LET IN" : "DING · PRIVATE OFFICE · NOBODY ANSWERS"));
  };
  const ringRef = useRef(ringDoor);
  ringRef.current = ringDoor;
  const letInKeys = useRef(new Set<string>());
  const [officeTeamList, setOfficeTeamList] = useState<Array<{ pick: string; name: string }> | null>(null);
  const [ringAt, setRingAt] = useState<{ slot: string; door: string; from: string; name: string; note?: string } | null>(null);
  const answerCallerRef = useRef<((ok: boolean) => void) | null>(null);
  const [ringLog, setRingLog] = useState<ContactRing[]>([]);
  const [contactOpen, setContactOpen] = useState(false);
  const answerRing = (ok: boolean) => {
    const r = ringAt; if (!r) return;
    setRingAt(null); sfx.click();
    setRingLog((l) => [{ name: r.name, at: Date.now(), answered: ok ? "in" as const : "no" as const }, ...l].slice(0, 12));
    if (r.from === "caller") { answerCallerRef.current?.(ok); return; } // someone from another building, not a player
    void officeCall(r.slot, "letin", { door: r.door, to: r.from, ok }).then((x) => flash(!x.ok ? (x.error ?? "COULDN'T ANSWER").toUpperCase() : ok ? `LET ${r.name} IN` : `TOLD ${r.name} NOT NOW`));
  };
  // how your office's inner doors are protected (user, Dec 18: "doors should be automatic, even locked ones, if you have
  // the clearance; you choose how you protect your personal office: pin code, face scan, fingerprint"): every door
  // inside your suite stays automatic; a lock only decides who it opens for. You always do; staff you hire carry the
  // PIN and the keycard, never your face or your finger.
  const [officeLock, setOfficeLockState] = useState<OfficeLock>(() => { try { const v = localStorage.getItem("salaryman.suite.lock"); return (OFFICE_LOCKS as readonly string[]).includes(v ?? "") ? (v as OfficeLock) : "none"; } catch { return "none"; } });
  const officeLockRef = useRef(officeLock);
  officeLockRef.current = officeLock;
  const setOfficeLock = useCallback((v: OfficeLock) => { try { localStorage.setItem("salaryman.suite.lock", v); } catch { /* private mode */ } setOfficeLockState(v); }, []);
  // the CITY WAREHOUSE on B1: furniture and electronics bought in the tower wait here to be placed in your suite
  const [warehouse, setWarehouse] = useState<Warehouse>(() => loadWarehouse());
  const warehouseRef = useRef(warehouse);
  useEffect(() => { warehouseRef.current = warehouse; saveWarehouse(warehouse); }, [warehouse]);
  const shareNowRef = useRef<((floor: string) => void) | null>(null);
  const builtRef = useRef<Piece[]>([]);
  builtRef.current = built;
  const leaseRef = useRef<Lease | null>(null);
  leaseRef.current = lease;
  const [plan, setPlan] = useState<Plan | null>(saved?.plan ?? null);
  const planRef = useRef<Plan | null>(null);
  planRef.current = plan;
  const identityRef = useRef<PlayerCharacter | null>(null);
  identityRef.current = identity;
  const skipSaveRef = useRef(false);
  const saveNow = useCallback(() => {
    const who = identityRef.current;
    if (!who || skipSaveRef.current) return;
    const m = moneyRef.current;
    writeSave({ v: 1, character: who, origin: originRef.current, employment: employmentRef.current, lease: leaseRef.current, bed: bedRef.current, built: builtRef.current, job: jobRef.current, lockUntil: lockRef.current, granted: grantedRef.current, grantFiat: grantFiatRef.current, gold: goldOz, credit: creditRef.current, bag: bagRef.current, pockets: pocketRef.current, extra: extraRef.current, xp: xpRef.current, artificial: artificialRef.current, freeHeart: freeHeartRef.current, body: bodyRef.current, deaths: deathsRef.current, cash: m.cash, bank: m.bank, debt: m.debt, plan: planRef.current, stamina: staminaRef.current, voucher: voucherRef.current, savedAt: Date.now() });
  }, []);
  useEffect(() => {
    const t = window.setInterval(saveNow, 15000);
    window.addEventListener("pagehide", saveNow);
    return () => { window.clearInterval(t); window.removeEventListener("pagehide", saveNow); saveNow(); };
  }, [saveNow]);
  const moneyRef = useRef({ cash: 0, bank: 0, debt: 0 });
  moneyRef.current = { cash: cashFiat, bank: bankFiat, debt: debtFiat };
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [clock, setClock] = useState(realTime);
  const [nearLabel, setNearLabel] = useState("");
  const [useHint, setUseHint] = useState("");
  const stillRef = useRef({ x: -1, y: -1, since: 0, done: false });
  const [radios, setRadios] = useState<RadarPoi[]>([]);
  const radioScan = useRef(0); const radioKey = useRef("");
  const [nearAt, setNearAt] = useState<{ x: number; y: number } | null>(null);
  /** Starting kit: a water bottle in the primary pocket and, from Reception, a 7-day hostel voucher. */
  const [pocketItems, setPocketItems] = useState<{ primary: string | null; secondary: string | null }>(saved?.pockets ?? { primary: "WATER BOTTLE", secondary: null });
  const [bag, setBag] = useState<string[]>(saved?.bag ?? []);
  // the body: what kills you (exhaustion only ever knocks you out)
  const bodyRef = useRef(parseBody(saved?.body));
  // levels and hearts: one heart per level; ten hearts can be packed into one blue artificial heart
  const [xp, setXp] = useState(saved?.xp ?? 0);
  const xpRef = useRef(xp);
  xpRef.current = xp;
  const lvl = levelFromXp(xp);
  const maxRef = useRef(capacityQuarters(lvl.level));
  maxRef.current = capacityQuarters(lvl.level);
  const [artificial, setArtificial] = useState(saved?.artificial ?? 0);
  const artificialRef = useRef(artificial);
  artificialRef.current = artificial;
  const freeHeartRef = useRef(saved?.freeHeart ?? false);
  const deathsRef = useRef(saved?.deaths ?? 0);
  const [bodyTick, setBodyTick] = useState(0);
  const [deathCause, setDeathCause] = useState<CauseOfDeath | null>(null);
  const [extra, setExtra] = useState<(string | null)[]>(saved?.extra ?? [null, null, null, null]);
  const extraRef = useRef(extra);
  extraRef.current = extra;
  const bagRef = useRef(bag);
  bagRef.current = bag;
  const [suitcaseOpen, setSuitcaseOpen] = useState(false);
  const pocketRef = useRef(pocketItems);
  pocketRef.current = pocketItems;

  const [voucherDays, setVoucherDays] = useState<number | null>(saved?.voucher ?? null);
  const voucherRef = useRef<number | null>(saved?.voucher ?? null);
  const [notice, setNotice] = useState("");
  type Ride = { label: string; to: string; stairs: boolean; startedAt: number; endAt: number; riders: Rider[]; car?: CarId; from?: string };
  const [ride, setRide] = useState<Ride | null>(null);
  const rideRef = useRef<Ride | null>(null);
  const arriveRef = useRef<{ x: number; y: number } | null>(null);
  const worldRef = useRef<World | null>(null);
  const lifeSpotsRef = useRef<LifeSpots | null>(null);
  const homesRef = useRef<HomeSuite[]>([]);
  const inputRef = useRef(new InputState());
  const talkToRef = useRef<{ id: string; until: number } | null>(null);
  const offerLiftRef = useRef<((t: Entity) => void) | null>(null);
  const rideHereRef = useRef<(() => { item: string; sc: Scooter } | null) | null>(null);
  const glanceRef = useRef(new Map<string, number>());
  const greetedRef = useRef(new Set<string>());
  const friendRef = useRef(new Map<string, number>());
  const feudSceneRef = useRef(new Map<string, number>());
  const pathRef = useRef<LobbyPoint[]>([]);
  const panelRef = useRef<LobbyPanel | null>(null);
  // NET orders: the shop the open panel came from, if it was opened from a terminal's quick link (delivered, +10%)
  const onlineShopRef = useRef<string | null>(null);
  const deliveriesRef = useRef<Array<{ id: string; give: () => void; at: number }>>([]);
  const quarterRef = useRef(liveView.current?.quarter ?? 0);
  const [viewQuarter, setViewQuarter] = useState(liveView.current?.quarter ?? 0);
  const exitSim = useCallback(() => {
    // The sim runs full screen at its own route; leaving returns to THE OFFICE.
    try {
      if (window.top && window.top !== window) window.top.location.assign("/");
      else window.location.assign("/");
    } catch {
      window.location.assign("/");
    }
  }, []);
  const staminaRef = useRef(saved?.stamina ?? MAX_STAMINA);
  const wakeAtClinicRef = useRef(!!(saved?.lockUntil && saved.lockUntil > Date.now()));
  const [challenge, setChallenge] = useState<{ c: Challenge; wage: number } | null>(null);
  const challengeRef = useRef<{ c: Challenge; wage: number } | null>(null);
  challengeRef.current = challenge;
  const [towerMap, setTowerMap] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // sitting at a terminal (data/terminals.ts): the model you are at, and which TERMINAL LINK view a terminal app opened
  const [term, setTerm] = useState<TermModel | null>(null);
  const [payouts, setPayouts] = useState<{ mine: Payout[]; toPay: Payout[] }>({ mine: [], toPay: [] });
  const payoutsRef = useRef(payouts); payoutsRef.current = payouts;
  const refreshPayouts = useCallback(async () => {
    const p = await loadPayouts();
    if (!p) return;
    setPayouts(p);
    // a paid request leaves the Banco Ombra account (bank, then cash), once
    const settled = loadSettled();
    const due = unsettled(p.mine, settled);
    if (!due.length) return;
    let total = due.reduce((a, x) => a + x.amount, 0);
    const fromBank = Math.min(total, Math.max(0, moneyRef.current.bank)); total -= fromBank;
    const fromCash = Math.min(total, Math.max(0, moneyRef.current.cash));
    if (fromBank) setBankFiat((v) => v - fromBank);
    if (fromCash) setCashFiat((v) => v - fromCash);
    saveSettled([...settled, ...due.map((x) => x.id)]);
    flash(`PAID OUT BY ${due[0].orgName.toUpperCase()} · ƒ${due.reduce((a, x) => a + x.amount, 0).toLocaleString()} LEFT YOUR ACCOUNT FOR YOUR REAL ONE`);
  }, []);
  useEffect(() => { void refreshPayouts(); const t = window.setInterval(() => void refreshPayouts(), 300_000); return () => window.clearInterval(t); }, [refreshPayouts]);
  const [arcadeOn, setArcadeOn] = useState(false);
  const [tableGame, setTableGame] = useState<"pool" | "chess" | null>(null);
  // the office safe (data/safe.ts): one per suite, off your person and out of the bank's reach
  const [safes, setSafes] = useState<Safes>(() => loadSafes());
  const safesRef = useRef(safes);
  const [safeOpen, setSafeOpen] = useState(false);
  const safeSet = useCallback((slotId: string, fiat: number) => { const v = { ...safesRef.current, [slotId]: fiat }; if (fiat <= 0) delete v[slotId]; safesRef.current = v; saveSafes(v); setSafes(v); }, []);
  // your box in Banco Ombra's vault (data/vault.ts): cash and things nobody else can reach
  const [box, setBox] = useState<DepositBox>(() => loadBox());
  const boxRef = useRef(box);
  const boxSet = useCallback((b: DepositBox) => { boxRef.current = b; saveBox(b); setBox(b); }, []);
  const [boxOpen, setBoxOpen] = useState(false);
  const safeTotal = Object.values(safes).reduce((a, v) => a + v, 0) + box.fiat;
  const [menuView, setMenuView] = useState<"standing" | "deals" | "money" | "skills" | undefined>(undefined);
  const [termCal, setTermCal] = useState<Array<{ title: string; at: string }>>([]);
  /** the best terminal within reach of you, for its work perks */
  useEffect(() => {
    if (!term?.apps.includes("calendar")) return;
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d1 = new Date(d0.getTime() + 86_400_000);
    void fetch(`${base}api/calendar/appointments?from=${d0.toISOString()}&to=${d1.toISOString()}`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null)).then((j: { appointments?: Array<{ title: string; startAt: string }> } | null) => { if (j?.appointments) setTermCal(j.appointments.map((a) => ({ title: a.title, at: a.startAt }))); }).catch(() => {});
  }, [term]);
  const termNear = (): TermModel | null => {
    const w = worldRef.current; const me = w?.entities.get(PLAYER_ID);
    if (!w || !me) return null;
    let best: TermModel | null = null;
    for (const p of w.props.values()) if (p.interaction === "terminal" && Math.abs(p.x - me.x) <= 2 && Math.abs(p.y - me.y) <= 2) { const m = modelBySprite(p.sprite); if (m && (!best || m.price > best.price)) best = m; }
    return best;
  };
  const menuOpenRef = useRef(false);
  const [simSettings, setSimSettings] = useState<SimSettings>(() => { const l = loadSimSettings(); setPaintLevel(l.paint); setQuality(l.quality); setLook({ brightness: l.brightness, shadows: l.shadows, clean: l.clean }); setMix(l.volume); return l; });
  const toggleMenu = useCallback((open?: boolean) => {
    const next = open ?? !menuOpenRef.current;
    menuOpenRef.current = next;
    setMenuOpen(next);
    inputRef.current.clear();
    pathRef.current = [];
  }, []);
  const changeSettings = useCallback((next: SimSettings) => { setSimSettings(next); saveSimSettings(next); sfx.setMuted(next.muted); setMix(next.volume); setLook({ brightness: next.brightness, shadows: next.shadows, clean: next.clean }); setPaintLevel(next.paint); setQuality(next.quality); if (!next.muted) sfx.click(); }, []);
  // U (rebindable) mutes and unmutes the whole game (user, Dec 18)
  const settingsRef = useRef(simSettings);
  settingsRef.current = simSettings;
  useEffect(() => {
    const fk = (e: KeyboardEvent) => { if (e.code === "KeyO" && !e.repeat && !isTyping(e)) toggleFogRef.current(); };
    window.addEventListener("keydown", fk);
    // J switches the radio you can hear on or off, L turns to the next station (user, Dec 23: "hard to toggle and change station")
    const rk = (e: KeyboardEvent) => { if (e.repeat || isTyping(e)) return; if (e.code === "KeyJ") radioKeyRef.current("power"); if (e.code === "KeyL") radioKeyRef.current("next"); };
    window.addEventListener("keydown", rk);
    const k = (e: KeyboardEvent) => { if (e.code !== "KeyU" || e.repeat || isTyping(e)) return; const next = { ...settingsRef.current, muted: !settingsRef.current.muted }; changeSettings(next); flash(next.muted ? "SOUND OFF" : "SOUND ON"); };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); window.removeEventListener("keydown", fk); window.removeEventListener("keydown", rk); };
  }, [changeSettings]);
  useEffect(() => { sfx.setMuted(simSettings.muted); if (simSettings.muted) music.stop(); }, [simSettings.muted]);
  // Music comes only from the radio device: it plays while the radio is on and you are near it.
  const [radioOn, setRadioOn] = useState(true);
  const radioOnRef = useRef(true);
  radioOnRef.current = radioOn;
  const radioOffAt = useRef(0);
  const openRadioRef = useRef<(slot: string, on: boolean) => void>(() => {});
  const radioKeyRef = useRef<(what: "power" | "next") => void>(() => {});
  // offices are quiet (user, Dec 23): inside a held suite you hear only its own radio, which is off until switched on
  const [officeMusic, setOfficeMusicState] = useState<Record<string, boolean>>(() => loadOfficeMusic());
  const officeMusicRef = useRef(officeMusic); officeMusicRef.current = officeMusic;
  const setOfficeMusic = useCallback((slot: string, on: boolean) => { const v = { ...officeMusicRef.current, [slot]: on }; officeMusicRef.current = v; saveOfficeMusic(v); setOfficeMusicState(v); }, []);
  /** The held office a spot on this floor is in, if any. */
  const officeAt = useCallback((x: number, y: number): string | null => {
    const f = floorIdRef.current.replace(/^floor-/, "").slice(0, 2);
    const l = leaseRef.current;
    for (const id of [...(l ? [l.slotId] : []), ...othersHeld.keys()]) { if (id.slice(0, 2) !== f) continue; const q = suiteRect(id); if (q && insideRect(q, Math.round(x), Math.round(y))) return id; }
    return null;
  }, []);
  // The building strip shows who is really on this floor right now.
  const [people, setPeople] = useState<{ x: number; y: number; you: boolean }[]>([]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const world = worldRef.current;
      if (!world) return;
      const width = Math.max(1, world.floor.width);
      const height = Math.max(1, world.floor.height);
      setPeople([...world.entities.values()].map((e) => ({ x: Math.max(0, Math.min(1, e.x / width)), y: Math.max(0, Math.min(1, e.y / height)), you: e.kind === "player" })));
    }, 500);
    return () => window.clearInterval(timer);
  }, []);
  const waitingRef = useRef(false);
  waitingRef.current = !!ride || !!breakTime || (lockUntil !== null && lockUntil > Date.now()) || (officeBreak !== null && officeBreak > Date.now());
  // what you are listening to (user, Dec 18: stations you change, tapes and CDs you own, devices of different quality)
  const [tuning, setTuningState] = useState<Tuning>(() => loadTuning());
  const tuningRef = useRef(tuning);
  tuningRef.current = tuning;
  const setTuning = useCallback((t: Tuning) => { saveTuning(t); setTuningState(t); }, []);
  const tuningStartRef = useRef(Date.now());
  useEffect(() => {
    tuningStartRef.current = Date.now();
    if (tuning.kind === "station") void music.play(STYLES[stationById(tuning.stationId).style]);
    else { const a = albumById(tuning.albumId); if (a) void music.play(STYLES[a.style], a); }
  }, [tuning]);
  /** The carried player in your hand right now, if any. */
  const heldDevice = (): Device | null => {
    const item = (heldSlotRef.current === 0 ? pocketRef.current.primary : pocketRef.current.secondary) ?? "";
    return CARRIED_DEVICE[item] ? DEVICES[CARRIED_DEVICE[item]] : null;
  };
  useEffect(() => {
    if (simSettings.muted || (!radioOn && !Object.values(officeMusic).some(Boolean))) { music.stop(); return; }
    sfx.unlock();
    void music.start().catch(() => undefined);
    const timer = window.setInterval(() => {
      const w = worldRef.current;
      const me = w?.entities.get(PLAYER_ID);
      // which sets can play what you chose: any radio or TV plays a station; an album needs a deck that takes it
      // (a stereo, or a boombox or CD player in your hand). The loudest set's quality is how clean it sounds.
      const t = tuningRef.current;
      const dev = heldDevice();
      const fmt = t.kind === "album" ? t.format : null;
      const rooms = officeRooms();
      const ear = me ? { slot: officeAt(me.x, me.y), room: roomIndex(rooms, me.x, me.y) } : { slot: null, room: -1 };
      const sets = w ? [...w.props.values()].filter((p) => p.interaction === "radio" || /^radio|^crt-tv/.test(p.sprite)).flatMap((p) => {
        const slot = officeAt(p.x, p.y), set: SoundSet = { x: p.x, y: p.y, slot, room: slot ? roomIndex(rooms, p.x, p.y) : -1 };
        const h = heard(set, ear, radioOnRef.current, officeMusicRef.current);
        return h ? [{ ...h, p }] : [];
      }).map(({ p, factor, muffle }) => ({ x: p.x, y: p.y, factor, muffle, d: DEVICES[p.sprite.startsWith("radio-stereo") ? "stereo" : p.sprite === "crt-tv" ? "tv" : "radio"] })) : [];
      const playable = sets.filter((s) => (fmt ? canPlay(s.d, fmt) : s.d.stations));
      const mine = dev && me && (fmt ? canPlay(dev, fmt) : dev.stations) ? [{ x: me.x, y: me.y, factor: 1, muffle: 0, d: dev }] : [];
      const all = [...mine, ...playable];
      const best = me ? all.reduce<{ q: number; l: number; m: number }>((acc, s) => { const src = [{ x: s.x, y: s.y, range: s.d.range }]; const l = radioLoudness(floorId, me.x, me.y, src) * s.factor; return l > acc.l ? { q: s.d.quality, l, m: Math.max(s.muffle, radioMuffle(me.x, me.y, src)) } : acc; }, { q: 0.5, l: 0, m: 0.8 }) : { q: 0.5, l: 0, m: 0.8 };
      music.setQuality(best.q);
      // waiting has music (user, Dec 17: "wait time should have music"): the elevator ride, a stall break, the IV
      // drip and the clinic lock all play the station clearly, like elevator music
      // the score can only start after the first tap, so keep trying until it plays (user, Dec 17: "yet no music")
      if (!music.playing) void music.start().catch(() => undefined);
      if (waitingRef.current && !ear.slot && radioOnRef.current && t.kind === "station") { music.setLevel(0.55); music.setMuffle(0); return; }
      music.setLevel(best.l);
      music.setMuffle(best.m);
    }, 250);
    return () => window.clearInterval(timer);
  }, [radioOn, officeMusic, simSettings.muted, floorId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => music.stop(), []);
  useEffect(() => { music.setFloor(floorId); }, [floorId]);
  useEffect(() => {
    const unlock = () => sfx.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); };
  }, []);
  const floorIdRef = useRef("01");
  floorIdRef.current = floorId;
  const lastStaminaChangeTick = useRef(0);
  const lastPlayerMoveTick = useRef(0);
  const lastInputAt = useRef(Date.now());
  useEffect(() => {
    const touch = () => { lastInputAt.current = Date.now(); };
    for (const ev of ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"]) window.addEventListener(ev, touch, { passive: true });
    return () => { for (const ev of ["keydown", "pointerdown", "pointermove", "wheel", "touchstart"]) window.removeEventListener(ev, touch); };
  }, []);
  const lastRestTick = useRef(0);
  const lastStepSoundTick = useRef(0);
  // the tower's prices follow the live bitcoin price (user, Dec 17); checked on open and every 10 minutes
  useEffect(() => {
    const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
    void refreshLiveBtc(b);
    const t = window.setInterval(() => void refreshLiveBtc(b), 600_000);
    return () => window.clearInterval(t);
  }, []);
  // the tower's ambience (user, Dec 17: "the world is quiet; everything makes noise: workers, air con"): room tone,
  // the murmur of people nearby, machine hum, fire crackle, idling trucks, worn vents; and the life of the place in
  // one-shots (registers, typing, desk phones, elevator dings, coughs, a truck backing up, other people's footsteps)
  const careRefA = useRef(care);
  careRefA.current = care;
  const soundSpots = useMemo(() => {
    const ps = floorData?.props ?? [];
    const pick = (re: RegExp) => ps.filter((p) => re.test(p.sprite)).map((p) => ({ x: p.x, y: p.y }));
    return {
      machine: pick(/^(vending|atm|payphone|cooler|crt-tv)/),
      fire: pick(/^barrel-fire/),
      register: pick(/^countertop/),
      desk: pick(/^(reception-desk|desk)/),
      ding: ps.filter((p) => p.kind === "elevator" || /^elevator/.test(p.sprite)).map((p) => ({ x: p.x, y: p.y })),
      radio: ps.filter((p) => p.interaction === "radio").map((p) => ({ x: p.x, y: p.y })),
    };
  }, [floorData]);
  useEffect(() => {
    if (simSettings.muted) { ambience.silence(); return; }
    const near = (spots: Array<{ x: number; y: number }>, x: number, y: number, r: number) => {
      let best = 0;
      // the same rule as the radio: clear in your room, softer through glass or a doorway, faint through a wall
      for (const s of spots) { const d = Math.hypot(s.x - x, s.y - y); if (d < r && 1 - d / r > best) best = Math.max(best, (1 - d / r) * PATH_SOUND[soundPath({ x, y }, s)][0]); }
      return best;
    };
    const t = window.setInterval(() => {
      const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
      if (!w || !me) return;
      if (waitingRef.current) { ambience.update({ crowd: 0, machine: 0, fire: 0, engine: 0, hvac: 0.6, wear: 0 }); return; }
      let crowd = 0;
      const movers: Array<{ x: number; y: number }> = [];
      for (const e of w.entities.values()) {
        if (e.id === PLAYER_ID) continue;
        const d = Math.hypot(e.x - me.x, e.y - me.y);
        if (d >= 16) continue;
        const heard = PATH_SOUND[soundPath(me, e)][0]; // voices and steps carry through walls the same way
        crowd += (1 - d / 16) * heard;
        if (d < 6 && heard >= 0.6 && e.npcPath && e.npcPath.length > 0) movers.push(e);
      }
      const dock = floorId === "B1";
      const yard = dock && me.y >= 80;
      const trucks = dock ? [...w.props.values()].filter((p) => p.sprite === "truck").map((p) => ({ x: p.x, y: p.y })) : [];
      const engine = near(trucks, me.x, me.y, 34);
      ambience.update({
        hvac: yard ? 0.25 : 1,
        crowd: Math.min(1, crowd / 5),
        machine: near(soundSpots.machine, me.x, me.y, 7),
        fire: near(soundSpots.fire, me.x, me.y, 11),
        engine,
        wear: Math.max(0, Math.min(1, (0.95 - careRefA.current) / 0.5)),
      });
      // one-shots, by what is near you
      const r = Math.random;
      const reg = near(soundSpots.register, me.x, me.y, 14);
      if (reg > 0 && r() < 0.01) ambience.oneShot("register", reg);
      const desk = near(soundSpots.desk, me.x, me.y, 10);
      if (desk > 0 && r() < 0.025) ambience.oneShot("typing", desk);
      const ding = near(soundSpots.ding, me.x, me.y, 24);
      if (ding > 0 && r() < 0.01) ambience.oneShot("ding", ding);
      if (!yard && r() < 0.002) ambience.oneShot("phone", 0.35 + r() * 0.4);
      if (crowd > 1 && r() < 0.004) ambience.oneShot("cough", Math.min(1, crowd / 6));
      if (engine > 0 && r() < 0.004) ambience.oneShot("beep", engine);
      for (const mv of movers.slice(0, 1)) if (r() < 0.2) sfx.step(surfaceAt(w.floor, Math.round(mv.x), Math.round(mv.y)));
      // people like music too: anyone standing idle near a playing radio dances to it, each in their own way
      const playing = radioOnRef.current ? soundSpots.radio : [];
      for (const e of w.entities.values()) {
        if (e.id === PLAYER_ID || e.npcRole === "dancer" || e.npcRole === "security" || e.yields) continue;
        const idle = !(e.npcPath && e.npcPath.length) && !e.hostileTo && !(e.fightTicks ?? 0) && e.pose !== "sit" && e.pose !== "sleep";
        let h = 0; for (let i = 0; i < e.id.length; i++) h = (h * 31 + e.id.charCodeAt(i)) >>> 0;
        const likes = h % 10 < 6;
        const near = idle && likes && !officeAt(e.x, e.y) && playing.some((s) => Math.abs(s.x - e.x) + Math.abs(s.y - e.y) <= 7);
        e.groove = near ? (["sway", "shuffle", "twist"] as const)[h % 3] : undefined;
        if (near && r() < 0.004 && Math.hypot(e.x - me.x, e.y - me.y) < 8) ambience.oneShot("hum", 0.6);
      }
      // someone who was enjoying it switches the radio back on after a while
      if (!radioOnRef.current && radioOffAt.current && Date.now() - radioOffAt.current > 25_000) {
        radioOffAt.current = 0;
        setRadioOn(true);
        flash("SOMEONE SWITCHED THE RADIO BACK ON");
      }
    }, 250);
    return () => { window.clearInterval(t); ambience.silence(); };
  }, [simSettings.muted, floorId, soundSpots]);

  useEffect(() => {
    panelRef.current = panel;
  }, [panel]);

  // One heart is earned every real hour; the daily wage is paid out hourly (wage / 24) into the bank.
  useEffect(() => {
    const timer = window.setInterval(() => {
      staminaRef.current = Math.min(maxRef.current, staminaRef.current + QUARTERS_PER_HEART);
      setStamina(staminaRef.current);
    }, MS_PER_HEART_EARNED);
    let lastPaidHour = new Date().getHours();
    const payTimer = window.setInterval(() => {
      // autopay (user, Dec 17): when an installment falls due, Banco Ombra takes it from the bank, then cash; it never
      // runs you into debt, so if you cannot cover it the payment is late as before
      const due = planRef.current;
      if (due && Date.now() >= due.nextDueAt) {
        const amt = nextPayment(due), m = moneyRef.current;
        if (m.bank + m.cash >= amt) {
          const fromBank = Math.min(m.bank, amt), fromCash = amt - fromBank;
          setBankFiat(m.bank - fromBank); setCashFiat(m.cash - fromCash);
          const paid = payPlan(due, amt);
          planRef.current = paid.plan; setPlan(paid.plan);
          if (due.loan) setCreditScore((c) => Math.min(850, c + 3));
          flash(`AUTOPAY · BANCO OMBRA · ƒ${amt}${due.mortgageSlot ? " MORTGAGE" : ""}${paid.plan ? "" : " · PAID OFF"}`);
        }
      }
      // missed installments cost late fees; three misses default the plan and the collectors take it back as debt
      const ticked = tickPlan(planRef.current, Date.now());
      if (ticked.plan !== planRef.current) {
        // every missed installment is a mark on your credit
        const newMisses = (ticked.plan?.missed ?? 3) - (planRef.current?.missed ?? 0);
        if (newMisses > 0) { setCreditScore((c) => Math.max(300, c - 15 * newMisses)); flash(`MISSED PAYMENT · CREDIT −${15 * newMisses}`); }
        setPlan(ticked.plan);
        if (ticked.defaultedAmount > 0) {
          // a defaulted secured loan: the bank keeps what was pledged and sells it against the balance
          const pv = bankRef.current.pledged.reduce((s, n) => s + (COLLATERAL_VALUE[n] ?? 0), 0);
          if (planRef.current?.mortgageSlot && leaseRef.current?.slotId === planRef.current.mortgageSlot) { setLease(null); flash("MORTGAGE DEFAULTED · BANCO OMBRA TOOK THE SUITE BACK"); }
          if (pv > 0) setBank((b) => ({ ...b, pledged: [] }));
          setDebtFiat((v) => v + Math.max(0, ticked.defaultedAmount - pv));
          flash(pv > 0 ? "LOAN DEFAULTED · THE BANK KEPT YOUR COLLATERAL" : "PLAN DEFAULTED · COLLECTORS"); sfx.deny();
        }
      }
      // rent comes out of cash, then the bank, every hour; three days behind and the suite is gone
      const rent = tickLease(leaseRef.current, moneyRef.current.cash, moneyRef.current.bank, Date.now());
      if (rent.lease !== leaseRef.current) {
        setLease(rent.lease);
        if (rent.fromCash) setCashFiat((v) => Math.max(0, v - rent.fromCash));
        if (rent.fromBank) setBankFiat((v) => Math.max(0, v - rent.fromBank));
        if (rent.evicted) { setDebtFiat((v) => v + rent.debtAdded); flash("EVICTED · RENT OWED IS NOW DEBT"); sfx.deny(); }
      }
      const hour = new Date().getHours();
      if (hour === lastPaidHour) return;
      lastPaidHour = hour;
      setBankFiat((value) => value + hourlyPay(atMarket(DAILY_WAGE_FIAT)));
      tagFiat("earned", hourlyPay(atMarket(DAILY_WAGE_FIAT)));
      // stakes in NPC businesses pay their share of the takings
      const share = stakesPerHour(stakesRef.current);
      if (share > 0) { setBankFiat((value) => value + share); tagFiat("earned", share); window.setTimeout(() => flash(`YOUR STAKES · +ƒ${share} FROM THE SHOPS' TAKINGS`), 5000); }
      // partners in a faction's NPC businesses draw a share of the income every hour
      for (const f of STANDING_FACTIONS) {
        if (labelOf(standingRef.current[f.id]) !== "PARTNERS") continue;
        const p = PARTNER_INCOME[f.id];
        setBankFiat((value) => value + p.perHour); tagFiat("earned", p.perHour);
        window.setTimeout(() => flash(`PARTNERS · ${f.name} · +ƒ${p.perHour} · ${p.from}`), 3500);
      }
      setDebtFiat((value) => accrueInterest(value, aprNow(creditRef.current)));
      // in debt the credit score slips a few points every hour; clear of debt it slowly recovers
      // credit, hour by hour: open debt with no plan sinks it fast; a plan being paid slows the fall to a trickle;
      // debt-free, it slowly recovers
      setCreditScore((c) => (moneyRef.current.debt > 0 ? Math.max(300, c - 8) : planRef.current && !planRef.current.loan ? Math.max(300, c - 1) : Math.min(850, c + 1)));
      {
        // the card: unpaid balances grow 1.5% an hour; running it over 80% of the limit costs credit
        const c = bankRef.current.card;
        if (c && c.balance > 0) {
          setBank((b) => ({ ...b, card: b.card ? accrueCard(b.card, 1) : b.card }));
          if (c.balance > c.limit * 0.8) setCreditScore((v) => Math.max(300, v - 2));
        }
      }
      sfx.pay();
      flash("PAY RECEIVED");
    }, 20000);
    return () => { window.clearInterval(timer); window.clearInterval(payTimer); };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(realTime()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (panel?.type !== "dialogue") {
      setTypedText("");
      return;
    }
    let offset = 0;
    setTypedText("");
    // the line is murmured (voices from the murmur lab) and the text types at the same pace
    const voiceId = panel.portrait === "Reception" ? "lobby-receptionist" : panel.portrait === "Security" ? "lobby-security-west" : `portrait:${panel.portrait}`;
    // major NPCs and your office staff speak in their own ElevenLabs voice (PABLO PRIME players); everyone else murmurs
    const eleven = accessRef.current.prime ? elevenVoiceFor(panel.portrait) : null;
    let seconds = 0;
    if (eleven) { seconds = panel.script.length * 0.06; void speakVoiced(panel.script, eleven, settingsRef.current.muted).then((n) => { if (n < 0) { murmur(panel.script, voiceFor(voiceId), moodFor(panel.mood)); return; } }); }
    else seconds = murmur(panel.script, voiceFor(voiceId), moodFor(panel.mood));
    const perChar = Math.max(24, Math.min(140, seconds > 0 ? (seconds * 1000) / Math.max(1, panel.script.length) : 24));
    let tail = 0;
    const timer = window.setInterval(() => {
      offset = Math.min(panel.script.length, offset + 1);
      setTypedText(panel.script.slice(0, offset));
      // the voice stops when the words do: no murmur running on after the line is on screen
      if (offset >= panel.script.length) { window.clearInterval(timer); tail = window.setTimeout(hush, 180); }
    }, perChar);
    skipLineRef.current = () => { offset = panel.script.length; window.clearInterval(timer); hush(); setTypedText(panel.script); };
    return () => { window.clearInterval(timer); window.clearTimeout(tail); hush(); stopVoiced(); };
  }, [panel]);

  useEffect(() => {
    if (!identity) return;
    const world = createWorld(floor);
    lastStaminaChangeTick.current = world.tick;
    lastPlayerMoveTick.current = world.tick;
    const player = world.entities.get(PLAYER_ID);
    if (!player) throw new Error("Could not create the local player");
    player.character = identity;
    // keycards: your own suite, and any suite you are touring
    player.keys = [
      ...(leaseRef.current ? [`card:${suiteKey(leaseRef.current.slotId)}`, `card:office:${leaseRef.current.slotId}`, `pass:office:${leaseRef.current.slotId}`] : []),
      ...(tourRef.current && tourRef.current.until > Date.now() ? [`card:${suiteKey(tourRef.current.slotId)}`] : []),
      ...(loadPost() ? [SERVICE_KEY] : []),
      ...(boxRef.current.owned ? [`card:${VAULT_LOCK}`] : []),
      ...(onGarageShift() ? [`card:staff:${VEHICLES_ID}`] : []),
    ];
    const wokeInClinic = wakeAtClinicRef.current && floorId === CLINIC_FLOOR_ID;
    if (wokeInClinic) {
      player.x = CLINIC_SPAWN.x;
      player.y = CLINIC_SPAWN.y;
      wakeAtClinicRef.current = false;
      wakeInBedRef.current = false;
      arriveRef.current = null;
    }
    if (wakeInBedRef.current && bedRef.current && bedRef.current.floorId === floorId) {
      // tied to your bed: back from logging off, you wake where you slept
      player.x = bedRef.current.x;
      player.y = bedRef.current.y;
    }
    const lv = liveView.current;
    if (lv && lv.floorId === floorId && !wokeInClinic && !(lockRef.current && lockRef.current > Date.now())) { player.x = lv.x; player.y = lv.y; liveView.current = null; }
    wakeInBedRef.current = false;
    if (arriveRef.current) {
      // stepping out of the lift or the stairwell: the core stacks at the same west spot on every floor
      player.x = arriveRef.current.x;
      player.y = arriveRef.current.y;
      arriveRef.current = null;
    }
    // a spot saved on an older floor plan may now be inside a wall: start at the floor's spawn instead
    if (player.x < 1 || player.y < 1 || player.x >= floor.width - 1 || player.y >= floor.height - 1 || !isWorldWalkable(world, player.x, player.y, PLAYER_ID)) {
      player.x = floor.spawn.x; player.y = floor.spawn.y;
    }
    if (floorId === "01") {
      for (const npc of LOBBY_NPCS) {
        if (npc.id === "lobby-toru" && whereToru(new Date().getHours(), Math.floor(Date.now() / 864e5)) !== "lobby") continue;
        world.entities.set(npc.id, createNpc(
          npc.id,
          incumbentName(npc.id, npc.displayName, Date.now()),
          npc.npcRole,
          npc.x,
          npc.y,
          [...npc.waypoints],
        ));
      }
    }
    if (floorId === "01") for (const p of BANK_POSTS) { const e = bankGuard(world, p); if (e) world.entities.set(e.id, e); }
    for (const npc of floorNpcs) {
      const keeper = createNpc(npc.id, npc.displayName, "visitor", npc.x, npc.y, [{ x: npc.x, y: npc.y }]);
      keeper.yields = true;
      world.entities.set(npc.id, keeper);
    }
    // tower life: crews on shift, shift changes, breaks, off-duty visitors and B1 couriers (lobby, where every shop is)
    lifeSpotsRef.current = floorId === "01" ? lifeSpots(world, LOBBY_SHOP_NPCS) : null;
    if (lifeSpotsRef.current) syncTowerLife(world, lifeSpotsRef.current, new Date());
    homesRef.current = floorHomes;
    if (floorHomes.length) syncHomeLife(world, floorHomes, new Date());
    const l0 = leaseRef.current;
    if (l0 && floorId === l0.slotId.slice(0, 2)) {
      for (const piece of builtRef.current) {
        const prop = pieceToProp(piece);
        if (prop) world.props.set(prop.id, prop);
      }
    }
    // what was left lying on this floor (litter, drops, cash, lamps) is still there
    for (const it of loadItems(floorId)) world.props.set(it.id, { ...it });
    worldRef.current = world;
    setSnapshot(sceneSnapshot(world));
    const keepTimer = window.setInterval(() => saveItems(world.floor.id, world.props.values()), 5000);
    // the shared floor: everyone in this city sees the same litter, drops, cash and lamps
    const known: Known = new Map();
    let since = 0, syncing = false, alive = true;
    const shareTick = async () => {
      if (syncing || !alive) return;
      syncing = true;
      try {
        const got = await fetchItems(world.floor.id, since);
        if (!got || !alive) return;
        if (since === 0) {
          // first contact: the server's floor replaces the device copy (except what only this device has, sent below)
          for (const [id, p] of [...world.props]) if (/^(litter-|lamp-|cash-|leak-|tag-|liftpanel-|air-|fuse-)/.test(id) && !got.items.some((i) => i.id === id) && !/^(lamp-dead|pipe-leak|wall-tag|liftpanel-dead|airfilter-clogged|fusebox-blown)/.test(p.sprite ?? "")) world.props.delete(id);
        }
        // your own parked ride gone from the server without you riding it off: someone stole it
        {
          const pk = parkedRef.current;
          if (pk && pk.floor === world.floor.id && !ridingRef.current) {
            const alive = got.items.some((i) => i.id === PARK_ID && !i.removed);
            const gone = since === 0 ? !alive && !!pk.at && Date.now() - pk.at > 30_000 : got.items.some((i) => i.id === PARK_ID && i.removed);
            if (gone) markStolenRef.current?.();
          }
        }
        applyServer(world.props, known, got.items);
        since = got.now;
        const c = localChanges(world.props, known);
        if (await sendChanges(world.floor.id, c.put, c.remove)) { for (const p of c.put) known.set(p.id, p.sprite); for (const id of c.remove) known.delete(id); }
      } finally { syncing = false; }
    };
    void shareTick();
    shareNowRef.current = (floor: string) => { if (floor === world.floor.id) void shareTick(); };
    // the live stream pokes this the moment someone changes the floor; the slow poll is the safety net
    const shareTimer = window.setInterval(() => { void shareTick(); }, 8000);

    const loop = createLoop({
      stepMs: STEP_SECONDS * 1000,
      update: () => {
        const current = worldRef.current;
        if (!current) return;
        const playerEntity = current.entities.get(PLAYER_ID);
        if (!playerEntity) return;

        const turns = inputRef.current.takeTurns();
        if (turns && USE_3D) {
          quarterRef.current += turns;
          setViewQuarter(quarterRef.current);
        }
        const held = (lockRef.current && lockRef.current > Date.now()) || !!breakRef.current;
        if (held) { inputRef.current.clear(); pathRef.current = []; }
        const userIntents = held ? [] : inputRef.current.drain(PLAYER_ID, USE_3D ? quarterRef.current : 0);
        const userMove = userIntents.some((intent) => intent.type === "move");
        if (userMove) pathRef.current = [];
        const intents = [...userIntents];

        if (!userMove && pathRef.current.length) {
          const next = pathRef.current[0];
          if (playerEntity.x === next.x && playerEntity.y === next.y) pathRef.current.shift();
          const stepTo = pathRef.current[0];
          if (stepTo) {
            intents.push({
              type: "move",
              entityId: PLAYER_ID,
              dx: Math.sign(stepTo.x - playerEntity.x) as -1 | 0 | 1,
              dy: Math.sign(stepTo.y - playerEntity.y) as -1 | 0 | 1,
            });
          }
        }
        // T walks you over to the nearest person and starts talking (AUTOPILOT 4: quick keys)
        if (talkToRef.current) {
          const t = current.entities.get(talkToRef.current.id);
          if (!t || Date.now() > talkToRef.current.until || userMove) talkToRef.current = null;
          else if (Math.abs(t.x - playerEntity.x) + Math.abs(t.y - playerEntity.y) === 1) {
            playerEntity.facing = t.x > playerEntity.x ? "e" : t.x < playerEntity.x ? "w" : t.y > playerEntity.y ? "s" : "n";
            pathRef.current = []; talkToRef.current = null;
            if (ridingRef.current) offerLiftRef.current?.(t); else intents.push({ type: "interact", entityId: PLAYER_ID });
          } else if (!pathRef.current.length) {
            const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy })).filter((p) => isWorldWalkable(current, p.x, p.y));
            const best = spots.sort((a, b) => Math.abs(a.x - playerEntity.x) + Math.abs(a.y - playerEntity.y) - (Math.abs(b.x - playerEntity.x) + Math.abs(b.y - playerEntity.y)))[0];
            if (best) pathRef.current = nearestWalkablePath(current, best); else talkToRef.current = null;
          }
        }
        intents.push(...npcMovementIntents(current));
        const events = step(current, intents);
        // staged encounters (user, Dec 17): whoever turns on you first stops and squares up; the standoff talk opens
        let foes = 0, foeName = "";
        for (const e of current.entities.values()) {
          if ((e.downTicks ?? 0) > 0 || e.dead) continue;
          if (e.hostileTo === PLAYER_ID && !e.standoffDone) {
            e.standoffDone = true;
            // the violent ones do not talk first: an ambush (user, Dec 17), by trade, temper and how they feel about you
            const person = ROSTER.find((n) => n.id === e.id);
            const role = e.id === YAKUZA_ID ? "enforcer" : e.id.startsWith("yakuza-guard") ? "guard" : e.id.startsWith("yakuza-lieutenant") ? "lieutenant" : e.npcRole === "collector" ? "collector" : e.npcRole === "security" ? "security" : e.lifeSig?.startsWith("thief") ? "thief" : undefined;
            const pid = person?.id ?? e.id;
            if (Math.random() < violenceOf({ role, personality: person?.personality, disp: rapportOf(pid).disp })) { ambushRef.current.add(e.id); }
            else { e.hostileTo = undefined; e.pendingStandoff = true; e.pauseTicks = 60 * 60; }
          }
          if (e.pendingStandoff && !panelRef.current && !standoffRef.current) { e.pendingStandoff = false; standoffRef.current = e.id; openStandoffRef.current(e as typeof e & { displayName: string }); }
          if (e.hostileTo === PLAYER_ID) { foes++; foeName = e.displayName ?? ""; }
        }
        if ((foes > 0) !== encounterRef.current) {
          encounterRef.current = foes > 0;
          if (foes > 0) { const amb = [...current.entities.values()].some((x) => x.hostileTo === PLAYER_ID && ambushRef.current.has(x.id)); setEncounter({ at: Date.now(), foe: foeName, ambush: amb }); sfx.hit(); if (amb) setHitAt(Date.now()); }
          else { setEncounter(null); ambushRef.current.clear(); flash("ENCOUNTER OVER"); }
        }
        // holding a guard is work too: it drains breath while a fight is on
        if (foes > 0 && guardRef.current) { staminaRef.current = Math.max(0, staminaRef.current - 0.0008 * staminaCost(originRef.current)); if (current.tick % 30 === 0) setStamina(staminaRef.current); }
        // fights: hostile people close in and swing; blows on the player come off their hearts
        { const pm = current.entities.get(PLAYER_ID); if (pm) pm.armed = weaponFor(heldSlotRef.current === 0 ? pocketRef.current.primary : pocketRef.current.secondary).id !== "fists"; }
        for (const b of combatTick(current, PLAYER_ID, guardRef.current)) {
          if (b.gun) {
            sfx.gun();
            if (!b.damage) { flash(b.dodged ? "SLIPPED THE SHOT" : "THE SHOT WENT WIDE"); continue; }
            staminaRef.current = Math.max(0, staminaRef.current - (buffOn("iron") ? Math.ceil(b.damage / 2) : b.damage)); setStamina(staminaRef.current);
            setHitAt(Date.now()); woundRef.current?.(buffOn("iron") ? 1 : 2, "gunshot");
            continue;
          }
          if (b.dodged) { sfx.click(); flash("SLIPPED IT"); continue; }
          if (b.damage > 0) {
            staminaRef.current = Math.max(0, staminaRef.current - (buffOn("iron") ? Math.ceil(b.damage / 2) : b.damage));
            setStamina(staminaRef.current);
            sfx.hit();
            setHitAt(Date.now());
            woundRef.current?.(b.damage, "blunt");
          } else { sfx.click(); flash("BLOCKED"); }
        }
        for (const ev of events) {
          if (ev.type === "door-toggled") { bumpProps(current); if (ev.open) sfx.door(); }
          if (ev.type === "vaulted" && ev.entityId === PLAYER_ID) sfx.click();
          if (ev.type === "door-denied" && ev.entityId === PLAYER_ID) { const dp = current.props.get(ev.propId); if (dp?.lock?.key.startsWith("garage:")) { setGatePad({ gate: dp.lock.key, code: "" }); } }
          if (ev.type === "door-denied" && current.props.get(ev.propId)?.lock?.key.startsWith("fog:")) { if (ev.entityId === PLAYER_ID) ringRef.current(current.props.get(ev.propId)!.lock!.key); continue; }
          if (ev.type === "door-denied" && current.props.get(ev.propId)?.lock?.key === VAULT_LOCK) { sfx.deny(); flash("BANCO OMBRA'S VAULT · BOX HOLDERS ONLY · ASK THE TELLER"); continue; }
          if (ev.type === "door-denied") { sfx.deny(); flash(ev.method === "keycard" ? "LOCKED · KEYCARD NEEDED" : ev.method === "fingerprint" ? "LOCKED · FINGERPRINT NOT RECOGNISED" : ev.method === "face" ? "LOCKED · FACE NOT RECOGNISED" : "LOCKED · PIN CODE NEEDED"); }
        }
        const knocked = events.find((event) => event.type === "knocked" && event.entityId === PLAYER_ID);
        if (knocked?.type === "knocked") {
          sfx.knock();
          if (knocked.target === "door") {
            const door = knocked.targetId ? current.props.get(knocked.targetId) : undefined;
            if (door?.lock?.key.startsWith("fog:")) ringRef.current(door.lock.key);
            const owner = door?.lock?.method === "fingerprint" ? ROSTER.find((n) => n.id === door.lock!.key) : undefined;
            if (door && owner) {
              const a = answerKnock(owner, new Date().getHours());
              flash(`KNOCK KNOCK · ${a.line}`);
              if (a.admit) {
                const me = current.entities.get(PLAYER_ID);
                if (me) { me.keys = [...(me.keys ?? []), `visit:${door.id}`]; window.setTimeout(() => { me.keys = (me.keys ?? []).filter((k) => k !== `visit:${door.id}`); }, 20000); }
              }
            } else if (door) {
              // a home door (staff quarters, hotel rooms, the residences): whoever is home and awake answers
              const home = homesRef.current.find((hs) => door.id.startsWith(`slide-${hs.slotId}-`));
              const h = home ? HOUSEHOLDS.find((x) => x.id === home.householdId) : undefined;
              const inside = h ? homeNow(h, new Date().getHours()) : [];
              const adult = inside.find((p) => p.adult)?.adult;
              if (!h) flash("KNOCK KNOCK · NO ANSWER");
              else if (!inside.length) flash(`KNOCK KNOCK · NOBODY HOME · ${blockName(h)}`);
              else if (!adult) flash(`KNOCK KNOCK · "${inside[0].name.split(" ")[0].toUpperCase()}: MY PARENTS SAY DON'T OPEN THE DOOR"`);
              else {
                const warm = ["warm", "calm", "brisk"].includes(adult.personality.temper);
                flash(`KNOCK KNOCK · ${adult.name.toUpperCase()} · ${warm ? "OH, HELLO! COME IN." : adult.personality.temper === "anxious" ? "WHO IS IT? ... NOT TODAY." : "WHAT DO YOU WANT? ... FINE, HELLO."}`);
                if (warm && home) {
                  const me = current.entities.get(PLAYER_ID);
                  if (me) { const k = `card:${suiteKey(home.slotId)}`; me.keys = [...(me.keys ?? []), k]; window.setTimeout(() => { me.keys = (me.keys ?? []).filter((x) => x !== k); }, 60000); }
                }
              }
            } else flash("KNOCK KNOCK · NO ANSWER");
          }
        }
        // walk over it and it's yours (user, Dec 18: one-hand play, "automate most inherent actions"): dropped cash and
        // dropped belongings are picked up as you pass; trash stays for a bin run, so hands don't fill with litter
        let autoPick = false;
        if (!events.some((event) => event.type === "interacted")) {
          const me = current.entities.get(PLAYER_ID);
          if (me) for (const pr of current.props.values()) {
            if (pr.interaction !== "pickup" || Math.abs(pr.x - me.x) > 1 || Math.abs(pr.y - me.y) > 1) continue;
            const isCash = !!pr.fiat, isItem = pr.id.startsWith("litter-") && (litterItem(pr.id) ?? TRASH_ITEM) !== TRASH_ITEM;
            if (!isCash && !isItem) continue;
            events.push({ type: "interacted", entityId: PLAYER_ID, targetId: pr.id, targetKind: "prop" });
            autoPick = true; break;
          }
        }
        const interaction = events.find((event) => event.type === "interacted");
        if (interaction?.type === "interacted") {
          if (!autoPick) { inputRef.current.clear(); pathRef.current = []; }
          if (interaction.targetKind === "npc") {
            const target = current.entities.get(interaction.targetId);
            const me0 = current.entities.get(PLAYER_ID);
            if (target && me0?.sneaking && target.npcRole !== "security" && !floorNpcs.some((n) => n.id === target.id)) { if (SIMPLE_VIEW) openLiftRef.current?.(target.id); else pickPocket(target.id); return; }
            if (target) {
              const shop = floorNpcs.find((n) => n.id === target.id);
              if (shop?.businessId.endsWith("pablo-corp-real-estate")) setPanel({ type: "realestate", title: "SHADOW SPACE" });
              else if (shop && [pocketRef.current.primary, pocketRef.current.secondary].some(isTrolley) && loadTrolley().some((it) => crateBrand(it) === brandOf(shop.name).name)) {
                // the hand trolley: every crate for this shop comes off at once
                const brand = brandOf(shop.name).name;
                const { left, n } = unloadFor(loadTrolley(), brand); saveTrolley(left);
                setShelves((s) => restockShop(s, shop.name, tradeFor(shop.name).stock));
                void restockOnServer(shop.name);
                const day = dayOf(Date.now());
                crewDeed(); setCare(careAt(day, addHours(day, n * HAUL_HOURS * (crewPostRef.current ? 2 : 1))));
                setXp((x) => x + HAUL_XP * n); sfx.coin();
                const hr = recordHaul(n); if (hr.up) setTimeout(() => flash(`HAULING RANK · ${hr.up}`), 2500);
                const note = creditWorkRef.current?.(Math.round(HAUL_DEBT * n * hr.mult), `${n} CRATE${n === 1 ? "" : "S"} DELIVERED`);
                if (note) flash(note);
                else { setCashFiat((c) => c + Math.round(HAUL_TIP * n * hr.mult)); flash(`${n} CRATE${n === 1 ? "" : "S"} OFF THE TROLLEY · ${brand} RESTOCKED · +ƒ${HAUL_TIP * n} · ${left.length}/${TROLLEY_CAP} LEFT`); }
              }
              else if (shop && (rideHereRef.current?.()?.sc.cargo ?? []).some((it) => crateBrand(it) === brandOf(shop.name).name)) {
                // crates on the ride you came in on: every crate for this shop is handed over at once
                const rh = rideHereRef.current!()!;
                const brand = brandOf(shop.name).name;
                const n = rh.sc.cargo!.filter((it) => crateBrand(it) === brand).length;
                rh.sc.cargo = rh.sc.cargo!.filter((it) => crateBrand(it) !== brand); scootersRef.current[rh.item] = rh.sc; saveScooters(scootersRef.current);
                setShelves((s) => restockShop(s, shop.name, tradeFor(shop.name).stock));
                void restockOnServer(shop.name);
                const day = dayOf(Date.now());
                crewDeed(); setCare(careAt(day, addHours(day, n * HAUL_HOURS * (crewPostRef.current ? 2 : 1))));
                setXp((x) => x + HAUL_XP * n); sfx.coin();
                const hr = recordHaul(n); if (hr.up) setTimeout(() => flash(`HAULING RANK · ${hr.up}`), 2500);
                const note = creditWorkRef.current?.(Math.round(HAUL_DEBT * n * hr.mult), `${n} CRATE${n === 1 ? "" : "S"} DELIVERED`);
                if (note) flash(note);
                else { setCashFiat((c) => c + Math.round(HAUL_TIP * n * hr.mult)); flash(`${n} CRATE${n === 1 ? "" : "S"} DELIVERED · ${brand} RESTOCKED · +ƒ${HAUL_TIP * n} · +${HAUL_XP * n} XP`); }
              }
              else if (shop && [pocketRef.current.primary, pocketRef.current.secondary].some((it) => crateBrand(it) === brandOf(shop.name).name)) {
                // the moving crew: the crate is handed over at its shop's counter and goes on the shelves
                const pk = pocketRef.current;
                const slot = crateBrand(pk.primary) === brandOf(shop.name).name ? "primary" : "secondary";
                setPocketItems({ ...pk, [slot]: null });
                setShelves((s) => restockShop(s, shop.name, tradeFor(shop.name).stock));
                void restockOnServer(shop.name);
                const day = dayOf(Date.now());
                crewDeed(); setCare(careAt(day, addHours(day, HAUL_HOURS * (crewPostRef.current ? 2 : 1))));
                setXp((x) => x + HAUL_XP); sfx.coin();
                const hr = recordHaul(1); if (hr.up) setTimeout(() => flash(`HAULING RANK · ${hr.up}`), 2500);
                const note = creditWorkRef.current?.(Math.round(HAUL_DEBT * hr.mult), "CRATE DELIVERED");
                if (note) flash(note);
                else { setCashFiat((c) => c + Math.round(HAUL_TIP * hr.mult)); flash(`CRATE DELIVERED · ${brandOf(shop.name).name} RESTOCKED · +ƒ${HAUL_TIP} · +${HAUL_XP} XP`); }
              }
              else if (shop && closure(feudsNow(new Date(), dayOf), shop.businessId, dayOf(Date.now()))) {
                // NPCs against NPCs (user, Dec 19): a wrecked shop or a killed boss shuts it for the day, for everyone
                sfx.deny(); flash(`${brandOf(shop.name).name} · CLOSED · ${closure(feudsNow(new Date(), dayOf), shop.businessId, dayOf(Date.now()))!.why.toUpperCase()}`);
              }
              else if (shop) {
                const F = feudsNow(new Date(), dayOf), today = dayOf(Date.now());
                let who = shop.businessId === CORNER_STORE.id ? cornerKeeper(new Date().getHours()) : counterPerson(shop.businessId, new Date().getHours());
                // the dead don't come back to the counter: someone else on the crew serves
                if (who && F.dead.has(who.id)) who = ROSTER.find((n) => n.unitId === shop.businessId && !F.dead.has(n.id)) ?? null;
                const succ = underNewManagement(F, shop.businessId, today) ? F.closed.get(shop.businessId)?.successor : undefined;
                const helloLine = (succ ? `Under new management. ${succ.split(" ")[0]} runs it now. ` : "") + tradeHello(tradeFor(shop.name));
                if (who) registerPortrait(who.id, who.face);
                const job = errands.find((e) => e.shop === shop.name);
                openDialogue("shopkeeper", { stakeline: stakesRef.current[shop.name] ? `You already hold ƒ${stakesRef.current[shop.name].toLocaleString()} of us.` : "Nobody has asked us that in years.", ...(job ? { errand: `Of course I remember you. ${job.title}: done. ${job.story[0]} Anything else you need, you know where we are.` } : {}), manner: manner(originRef.current), gossip: (who && somethingHeard(mindsRef.current, who.id)) || latestTalk(F, today) || "Nothing worth repeating. Quiet day.", shop: brandOf(shop.name).name, shopName: shop.name, hello: helloLine, ask: tradeFor(shop.name).ask, who: who ? who.name.split(" ")[0] : "Counter", ...(who ? { portrait: who.id } : {}) });
              }
              else if (target.id.startsWith("stray-")) {
                // a stray takes food from your hands or case and follows you home (user, Dec 22: pets can be found)
                const b = PET_BREEDS.find((x) => petKind(x) === target.petKind) ?? breedOf("STREET MUTT");
                const pk = pocketRef.current;
                const held = [pk.primary, pk.secondary, ...extraRef.current, ...bagRef.current];
                const food = held.find((x): x is string => !!x && isPetFood(x));
                if (loadCompanion()) sayOver(target.id, `The ${b.breed.toLowerCase()} sniffs you, then your pet, and keeps its distance.`, 3000);
                else if (!food) { sayOver(target.id, `The ${b.breed.toLowerCase()} sniffs your hands. Nothing to eat.`, 3000); flash("A STRAY · SHARE SOME FOOD AND IT MAY FOLLOW YOU"); }
                else {
                  if (pk.primary === food) setPocketItems({ ...pk, primary: null });
                  else if (pk.secondary === food) setPocketItems({ ...pk, secondary: null });
                  else if (extraRef.current.includes(food)) setExtra((e) => { const i = e.indexOf(food); return e.map((x, j) => (j === i ? null : x)); });
                  else setBag((bg) => { const i = bg.indexOf(food); return bg.filter((_, j) => j !== i); });
                  const name = nameFor(b, target.id);
                  saveCompanion({ breed: b.breed, name, since: Date.now(), stray: target.id } as never);
                  const w = worldRef.current; w?.entities.delete(target.id);
                  sfx.pay(); flash(`${b.breed} · ATE YOUR ${food} · ${name} FOLLOWS YOU NOW`);
                }
              }
              else if (target.id.startsWith("agent:")) {
                // a HUSTLE agent at its desk: says what it is on, and opens HUSTLE
                const list = hustleRef.current, i = list.findIndex((a) => `agent:${a.id}` === target.id);
                if (i >= 0) { sayOver(target.id, agentStatus(list[i], i, hustleSlotsRef.current, hustleBusyRef.current, Date.now(), macro(Date.now()).priceIndex).text, 3000); sfx.click(); setHustleOpen(true); }
              }
              else if (target.id.startsWith("held-")) freeHeldRef.current?.(target.id);
              else if (target.id.startsWith("minder-")) sayOver(target.id, "You didn't see anything.", 2500);
              else if (target.id.startsWith("caller-")) sayOver(target.id, "Is this the right office?", 2500);
              else if (target.id === COMPANION_ID) {
                const c = loadCompanion();
                if (c) {
                  const b = breedOf(c.breed), line = PET_LINES[b.species][Math.floor(Date.now() / 5000) % 4];
                  sayOver(COMPANION_ID, `${c.name} ${line}`, 3000);
                  if (Date.now() - (c.pettedAt ?? 0) > PET_LIFT_MS) {
                    saveCompanion({ ...c, pettedAt: Date.now() });
                    staminaRef.current = Math.min(maxRef.current, staminaRef.current + 1); setStamina(staminaRef.current);
                    flash(`YOU PET ${c.name} · A LITTLE LIGHTER`);
                  }
                }
              }
              else if (target.id === SUITE_GUARD_ID) sayOver(SUITE_GUARD_ID, SUITE_GUARD_LINES[Math.floor(Date.now() / 7000) % SUITE_GUARD_LINES.length], 3000);
              else if (target.id === DOORGUARD_ID) sayOver(DOORGUARD_ID, ["Quiet so far.", "Nobody gets in without you.", "I watch. You work."][Math.floor(Date.now() / 7000) % 3], 3000);
              else if (target.id === BODYGUARD_ID) {
                target.facing = Math.abs(playerEntity.x - target.x) >= Math.abs(playerEntity.y - target.y) ? (playerEntity.x > target.x ? "e" : "w") : (playerEntity.y > target.y ? "s" : "n");
                sayOver(BODYGUARD_ID, MUSCLE_LINES[Math.floor(Date.now() / 7000) % MUSCLE_LINES.length], 3000);
              }
              else if (target.id === "yakuza-lieutenant") {
                target.pauseTicks = 60 * 20;
                const tag = labelOf(standingRef.current.yakuza);
                const loan = loadFamilyLoan();
                if (tag.includes("COMPETITORS")) openDialogue("towerlife", { who: "THE LIEUTENANT", job: "THE FAMILY", line: "You have a lot of nerve coming up here. Walk back to the elevator while you still can.", gossip: "The family remembers. So should you.", portrait: "Yakuza" });
                else openDialogue("family", { greet: loan ? `You owe this table ƒ${loan.owed.toLocaleString()}. ${Date.now() > loan.due ? "You are late." : "The clock is running."}` : tag === "PARTNERS" ? "Partner. Sit. What do you need?" : "Sit down. This is Jiro's table. People only come up here when they want something.", loan: FAMILY_LOAN.amount.toLocaleString(), owe: FAMILY_LOAN.owe.toLocaleString(), days: String(FAMILY_LOAN.days), payline: loan ? `Here is what I owe. ƒ${loan.owed.toLocaleString()}.` : "Nothing for now.", ...(loadBodyguard() ? { musclelabel: "About the man you lent me.", muscletext: "He stays with you while you pay. Done with him? Say so and he comes back to the table.", muscleyes: "Send him back." } : canHireMuscle(standingRef.current.yakuza) ? { musclelabel: "I could use someone watching my back.", muscletext: `One of ours walks with you, every floor. Anyone turns on you, he answers. ƒ${BODYGUARD_FEE.toLocaleString()} a day, from your bank. Miss a day and he comes home.`, muscleyes: `Deal. ƒ${BODYGUARD_FEE.toLocaleString()} a day.` } : { musclelabel: "I could use someone watching my back.", muscletext: "The family lends its men to friends. You are not there yet. Do some work for us first.", muscleyes: "Understood." }), ...(loadDoorGuard() ? { doorlabel: "About the man on my door.", doortext: "He stands there day and night while you pay. Want him back here?", dooryes: "Bring him home." } : !canHireMuscle(standingRef.current.yakuza) ? { doorlabel: "Could you watch my door?", doortext: "Doors are for friends of the family. Not yet.", dooryes: "Understood." } : !leaseRef.current ? { doorlabel: "Could you watch my door?", doortext: "What door? Get yourself a suite first.", dooryes: "Fair." } : { doorlabel: "Could you watch my door?", doortext: `One of ours stands outside suite ${leaseRef.current.slotId}, day and night. Thieves and trouble walk the other way. ƒ${DOORGUARD_FEE.toLocaleString()} a day.`, dooryes: `Deal. ƒ${DOORGUARD_FEE.toLocaleString()} a day.` }), shopName: FAMILY_BUSINESS, shop: "THE FAMILY", faction: "yakuza" });
              }
              else if (target.id.startsWith("dealer-")) {
                target.pauseTicks = 60 * 15;
                const y = standingRef.current.yakuza;
                const dl = dealerAt(target.id, new Date());
                if (y < DEALER_MIN_YAKUZA) openDialogue("towerlife", { who: dl.name, job: "THE PLUG", line: "Don't know you. Keep walking.", gossip: "Do something for the family first.", portrait: `Dealer-${dl.name}` });
                else { sfx.click(); flash(`${dl.name}: ${(Math.floor(Date.now() / 9000) % 2 ? dl.line : DEALER_LINES[Math.floor(Date.now() / 9000) % DEALER_LINES.length]).toUpperCase()}`); setPanel({ type: "shop", title: `THE PLUG · ${dl.name} · CASH ONLY`, shop: "Black Market" }); }
              }
              else if (target.id.startsWith("yakuza-guard-")) {
                target.pauseTicks = 60 * 10;
                openDialogue("towerlife", { who: "A FAMILY MAN", job: "THE FAMILY", line: GUARD_LINES[Number(target.id.slice(-1)) % GUARD_LINES.length], gossip: "Ask the Lieutenant. Not me.", portrait: "Yakuza" });
              }
              else if (target.id.startsWith("outsider-")) {
                target.pauseTicks = 60 * 20;
                const o = outsidersAt(Date.now()).find((p) => p.id === target.id);
                if (o) {
                  const truck = trucksAt(Date.now()).find((t) => t.driver.id === o.id);
                  openDialogue("outsider", { who: o.name.toUpperCase(), role: o.role, from: o.from.toUpperCase(), greet: greetOf(o, truck) + (truck ? ` ${truck.carrier.what[0].toUpperCase()}${truck.carrier.what.slice(1)}.` : ""), tale: taleOf(o), rumor: rumorOf(o), tailq: o.tail ? "About the tail..." : "Where are you headed after this?", tailline: o.tail ? tailLineOf(o) : "Back out the gate and down the road. Same as always. The road's the only place nobody owns yet.", pid: o.id });
                }
              }
              else if (target.id === "dock-officer") {
                target.pauseTicks = 60 * 10;
                const n = trucksToday(Date.now());
                openDialogue("towerlife", { who: "DOCK OFFICER", job: "B1 · PERMITS", line: `Nobody comes in without a permit, lockdown or not. ${n} truck${n === 1 ? "" : "s"} unloaded today. Everything upstairs came through this gate first.`, gossip: "The drivers talk. I just stamp the papers. Don't believe half of what they tell you. Maybe a quarter.", portrait: "Security" });
              }
              else if (target.id.startsWith("tunnel-")) {
                target.pauseTicks = 60 * 20;
                const h = HIDDEN.find((p) => p.id === target.id);
                openDialogue("tunnels", { who: (target.displayName ?? "Someone").toUpperCase(), line: h?.line ?? "Wrong tunnel, friend. Watch your pockets.", gossip: h?.gossip ?? "I never saw you. You never saw me." });
              }
              else if (target.id.startsWith("refugee-") || target.id.startsWith("thief-")) {
                target.pauseTicks = 60 * 20;
                const thief = target.id.startsWith("thief-");
                const k = Number(target.id.split("-")[1]);
                const r = thief ? undefined : campPeople(k).find((p) => p.id === target.id);
                if (!thief) { openDialogue("refugee", { who: (target.displayName ?? "Someone").toUpperCase(), from: (r?.from ?? "from outside").toUpperCase(), rid: target.id, line: REFUGEE_LINES[(k * 3 + Number(target.id.split("-")[2] ?? 0)) % REFUGEE_LINES.length], workline: crewPostRef.current ? `Work? Yes. Anything. Put me with your crew for an hour and I will show you.` : "Work? Who would hire us? You would need a crew post to take anyone on.", workreply: crewPostRef.current ? "Come with me. An hour with my crew." : "I'll find a post and come back." }); }
                else openDialogue("towerlife", { who: (target.displayName ?? "Someone").toUpperCase(), job: thief ? "WORKS THE CAMPS" : `REFUGEE · ${r?.from.toUpperCase() ?? "FROM OUTSIDE"}`, line: thief ? "Keep walking. Nice shoes, though." : REFUGEE_LINES[(k * 3 + Number(target.id.split("-")[2] ?? 0)) % REFUGEE_LINES.length], gossip: `Pablo's hold on this place: ${pabloHold(care).toLowerCase()}. ${thief ? "Guards can't be everywhere." : "Security walks past us now."}`, portrait: "Visitor" });
              }
              else if (target.lifeSig === "builder-crew") openDialogue("towerlife", { who: (target.displayName ?? "Builder").toUpperCase(), job: "B1 CONSTRUCTION", line: lifeLine("builder-crew", "B1 Construction", false), gossip: "Half the tower wants new walls this week. Good for us." });
              else if (target.id.startsWith("hire:")) {
                const h = hiresRef.current.find((x) => `hire:${x.rosterId}` === target.id);
                const tl = h ? levelOf(h, Date.now()) : 0; const tc = nextCourse(tl);
                const trainask = tc ? `Let's get you some training. (${tc.name} · ƒ${h ? coursePrice(h, atCost(tc.price)) : atCost(tc.price)})` : "You're fully trained. Keep it sharp.";
                const sl = h ? staffLevel(h) : 1; const pk = h ? perksOf(h).map((p) => p.name).join(", ") : "";
                const trainline = ` [LV ${sl} · ${tierOf(tl)} ${tl}/100${pk ? ` · ${pk}` : ""}]`;
                if (h?.role === "RECEPTIONIST") {
                  // the front desk: she runs the office's business from her terminal (user, Dec 18: "think of it like a real office")
                  const unread = errandsRef.current.filter((e) => !e.read);
                  const msgs = unread.length ? `${unread.length} for you. ${unread.slice(0, 3).map((e) => `${e.title}.`).join(" ")}${unread.length > 3 ? " And more on the bell." : ""}` : "No new messages. Nothing on the bell.";
                  const cal = calendarRef.current.today;
                  const agenda = cal === null ? "I can't reach your calendar from here right now." : cal.length ? `Today: ${cal.slice(0, 4).map((a) => `${new Date(a.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}, ${a.title}`).join(". ")}.` : "Nothing on your calendar today.";
                  const hour = new Date().getHours();
                  const sec = isSecretary(h) ? secretaryById(h.rosterId) : null;
                  openDialogue("frontdesk", { who: `${h.name.toUpperCase()}${trainline}`, line: sec ? `${deskGreeting(sec, hour, unread.length)} ${deskAside(sec, new Date().getMinutes())}` : `${hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}. ${unread.length ? `You have ${unread.length} message${unread.length === 1 ? "" : "s"}.` : "Desk's in order."}`, messages: msgs, agenda, portrait: h.rosterId, trainask, line2: "", seclabel: loadSuiteGuard() ? `Send our ${SECURITY_FIRM} guard home.` : `Book us a guard from ${SECURITY_FIRM}. (ƒ${SUITE_GUARD_FEE.toLocaleString()} a day)` });
                } else if (h) { if (isSecretary(h)) secretaryById(h.rosterId); openDialogue("staff", { who: `${h.name.toUpperCase()}${trainline}`, role: h.role, trainask, line: `${["Working on it.", "Busy day. Good busy.", "Need anything, I'm right here."][new Date().getMinutes() % 3]} ƒ${h.wage} a day.`, portrait: h.rosterId }); }
              }
              else if (isLifeId(target.id)) {
                // someone on shift, on a break, off duty or on the B1 run: they tell you what they are doing
                const who = ROSTER.find((n) => lifeId(n.id) === target.id);
                target.pauseTicks = 60 * 30;
                const pt = !who ? patronById(target.id.slice(5)) : undefined;
                if (pt) {
                  // a patron: where they work, where they live (upstairs homes are real doors you can knock on)
                  registerPortrait(pt.id, pt.face);
                  const ph = householdOf(pt.id);
                  const where = patronWhere(pt, new Date());
                  openDialogue("towerlife", { who: pt.name.toUpperCase(), job: `${pt.job.toUpperCase()} · ${pt.workplace}`, line: `${where === "lobby" ? ["Just in for a bit after work.", "Grabbing something before I head home.", "My one hour of peace today."][new Date().getMinutes() % 3] : "Heading home."} I live at ${homeLine(pt, ph ? `${ph.surname} residence` : undefined)}${rideTalk(pt.id) ? ` ${rideTalk(pt.id)}` : ""}`, gossip: pt.home.kind === "outside" ? "They let us in with a city pass. Essential workers. Funny what counts as essential." : "Rent goes up every month. Pablo owns the ground we stand on, you know.", portrait: pt.id });
                  return;
                }
                const kid = !who ? householdOf(target.id.slice(5)) : undefined;
                const child = kid?.children.find((c) => lifeId(c.id) === target.id);
                if (kid && child) openDialogue("towerlife", { who: child.name.toUpperCase(), job: `${child.age} · ${kid.surname.toUpperCase()} HOME`, line: childLine(child.age, kid), gossip: child.age < 9 ? "My dad says the elevators are haunted. They are not. Probably." : "Everyone on this floor knows everything. Nobody says it out loud.", portrait: "Visitor" });
                else if (who && target.lifeSig?.startsWith("jobless")) {
                  const fate = target.lifeSig.split(":")[1];
                  const line = fateLine(who.id, brandOf(who.unitName).name);
                  if (fate === "begging") openDialogue("beggar", { who: who.name.toUpperCase(), line, story: `I was ${who.title.toLowerCase()} at ${brandOf(who.unitName).name}. Two of the same shop in one tower, and they closed ours. ${who.backstory}`, portrait: who.id });
                  else openDialogue("towerlife", { who: who.name.toUpperCase(), job: fate === "crook" ? "LOITERING" : "OUT OF WORK", line, gossip: fate === "crook" ? "I hear nothing. I see nothing. You should do the same." : somethingHeard(mindsRef.current, who.id) || "Nothing worth repeating. Quiet day.", portrait: who.id });
                }
                else if (who) openDialogue("towerlife", { who: who.name.toUpperCase(), job: who.title.toUpperCase(), line: `${lifeLine(target.lifeSig ?? "crew", brandOf(who.unitName).name, (target.pace ?? 1) > 1.25)}${rideTalk(who.id) ? ` ${rideTalk(who.id)}` : ""}`, gossip: somethingHeard(mindsRef.current, who.id) || "Nothing worth repeating. Quiet day.", portrait: who.id });
              }
              else {
                // they stop to talk, and can tell you where they were going
                target.pauseTicks = 60 * 90;
                const goal = target.npcWaypoints?.[(target.npcWaypointIndex ?? 0) % (target.npcWaypoints.length || 1)];
                const rid = goal ? roomAt(goal.x, goal.y).id : "";
                const place = !goal ? "nowhere" : rid === "walkway" ? "walkway" : rid === "corridor" ? "back corridor" : rid.startsWith("back") ? "back rooms" : "suites along the wall";
                openDialogue(target.npcRole ?? "visitor", { ...(target.npcRole === "collector" ? collectorVars() : {}), ...(jobFor(target.id) ? { employer: PUBLIC_EMPLOYER } : {}), where: headingLine(isBankGuard(target.id) ? "bank" : target.npcRole ?? "visitor", place) });
              }
            }
          } else {
            const target = current.props.get(interaction.targetId);
            if (target?.interaction === "door" && target.lock) {
              // a locked door you have no key for. STAFF ONLY doors can be picked (a LOCKPICK and tech) or forced
              // (a crowbar, pipe or bat and strength); bare hands rarely do it. Loud tries can be heard.
              const me = current.entities.get(PLAYER_ID);
              const held = (heldSlotRef.current === 0 ? pocketRef.current.primary : pocketRef.current.secondary) ?? "";
              const st = statsRef.current as Record<string, number | undefined>;
              const staff = target.lock.key.startsWith("staff:") || target.lock.key === "service";
              const pick = held === "LOCKPICK", force = /CROWBAR|PIPE|BAT/.test(held);
              if (target.lock.key === VAULT_LOCK) { sfx.deny(); flash("BANCO OMBRA'S VAULT · BOX HOLDERS ONLY · ASK THE TELLER"); }
              else if (!staff || !me) { sfx.deny(); flash("LOCKED"); }
              else {
                const odds = pick ? 0.2 + (st.tech ?? 0) * 0.1 + (st.hands ?? 0) * 0.05 : force ? 0.15 + (st.attack ?? 0) * 0.08 : 0.02 + (st.attack ?? 0) * 0.02;
                if (Math.random() < Math.min(0.9, odds)) {
                  me.keys = [...(me.keys ?? []), `visit:${target.id}`];
                  window.setTimeout(() => { me.keys = (me.keys ?? []).filter((k) => k !== `visit:${target.id}`); }, 60000);
                  sfx.door();
                  flash(pick ? "LOCK PICKED · STAFF ONLY" : "DOOR FORCED · STAFF ONLY");
                } else {
                  if (force || !pick) sfx.hit(); else sfx.deny();
                  flash(pick ? "THE PICK SLIPS" : force ? "THE DOOR HOLDS · THAT WAS LOUD" : target.lock.key === "service" ? "LOCKED · COMES WITH A CREW POST, A LOCKPICK OR A CROWBAR" : "STAFF ONLY · NEEDS A LOCKPICK OR A CROWBAR");
                }
              }
            } else
            if (target?.id === "reception") {
              // whoever is on shift at the front desk right now (three shifts, around the clock)
              const desk = frontDesk(new Date().getHours());
              const face = deskFace(desk.name);
              if (face && desk.portrait !== "Reception") registerPortrait(desk.portrait, face);
              openDialogue("receptionist", { desk: desk.name.toUpperCase(), deskHome: desk.home, portrait: desk.portrait });
              if (voucherRef.current === null) {
                voucherRef.current = 7;
                setVoucherDays(7);
                flash("HOSTEL VOUCHER · 7 FREE DAYS");
              }
            } else if (target?.interaction === "sleep") {
              if (voucherRef.current === null) flash("CHECK IN AT THE BUNK 69 COUNTER");
              else if (voucherRef.current <= 0) flash("NO NIGHTS LEFT · BUY ONE AT THE BUNK 69 COUNTER");
              else {
                voucherRef.current -= 1;
                setVoucherDays(voucherRef.current);
                staminaRef.current = maxRef.current;
                setStamina(maxRef.current);
                const meNow = worldRef.current?.entities.get(PLAYER_ID);
                if (meNow) { bedRef.current = { floorId, x: Math.round(meNow.x), y: Math.round(meNow.y) }; setBedMark(bedRef.current); }
                flash(`RESTED · SAVED · ${voucherRef.current} FREE DAYS LEFT`);
                saveNow();
              }
            } else if (target?.interaction === "douse") {
              // a firebomb's fire in your suite: smother it before it takes the piece under it
              current.props.delete(target.id); sfx.click(); flash("FIRE OUT");
            } else if (target?.interaction === "repair") {
              // a dead hall lamp: a new bulb in, the light comes back, the building's backlog shrinks
              target.sprite = "lamp-lit"; target.interaction = undefined;
              const day = dayOf(Date.now());
              crewDeed(); setCare(careAt(day, addHours(day, BULB_HOURS * (crewPostRef.current ? 2 : 1))));
              setXp((x) => x + BULB_XP); sfx.click();
              const note = creditWorkRef.current?.(BULB_DEBT, "BULB IN");
              if (note) flash(note);
              else { setCashFiat((c) => c + BULB_TIP); flash(`BULB IN · +ƒ${BULB_TIP} · +${BULB_XP} XP · THE HALL IS BRIGHTER`); }
            } else if (target?.interaction === "climb") {
              // a hatch down to the tunnels or a ladder up: on foot, whatever the elevators are doing
              const way = climb(target.id);
              if (ridingRef.current) { sfx.deny(); flash("NOT ON WHEELS · PARK IT FIRST"); }
              else if (way && !rideRef.current) {
                const from = floorIdRef.current, now = Date.now();
                sfx.step("metal"); closePanel();
                beginRide({ label: way.down ? "LADDER · DOWN TO THE TUNNELS" : `LADDER · UP TO ${way.floor}`, from, to: way.floor, stairs: true, startedAt: now, endAt: now + CLIMB_SECONDS * 1000, riders: [] }, way.at);
              }
            } else if (target?.interaction === "stash") {
              const got = searchStash(target.id, dayOf(Date.now()));
              sfx.click();
              if (!got) flash("ALREADY SEARCHED TODAY");
              else if (got.item) { const item = got.item; setBag((b) => [...b, item]); sfx.coin(); flash(`FOUND · ${item}`); }
              else if (got.cash) { setCashFiat((c) => c + got.cash); sfx.coin(); flash(`FOUND · ƒ${got.cash}`); }
              else flash("NOTHING BUT RAGS");
            } else if (target?.interaction === "riser") {
              // the rounds: every riser panel gets a look once a day
              const day = dayOf(Date.now());
              if (!checkRound(`${current.floor.id}:${target.id}`, day)) { sfx.click(); flash("GAUGES READ NORMAL · CHECKED TODAY"); }
              else {
                crewDeed(); setCare(careAt(day, addHours(day, ROUND_HOURS * (crewPostRef.current ? 2 : 1))));
                setXp((x) => x + ROUND_XP); sfx.click();
                const note = creditWorkRef.current?.(ROUND_DEBT, "RISER CHECKED");
                if (note) flash(note);
                else { setCashFiat((c) => c + ROUND_TIP); flash(`RISER CHECKED · +ƒ${ROUND_TIP} · +${ROUND_XP} XP`); }
              }
            } else if (target?.interaction === "fusefix") {
              // a blown fuse box: new fuse in, the lamp goes green, the floor's power and the backlog recover
              target.sprite = "fusebox-ok"; target.interaction = undefined;
              const day = dayOf(Date.now());
              crewDeed(); setCare(careAt(day, addHours(day, FUSE_HOURS * (crewPostRef.current ? 2 : 1))));
              setXp((x) => x + FUSE_XP); sfx.click();
              const note = creditWorkRef.current?.(FUSE_DEBT, "FUSE REPLACED");
              if (note) flash(note);
              else { setCashFiat((c) => c + FUSE_TIP); flash(`FUSE REPLACED · +ƒ${FUSE_TIP} · +${FUSE_XP} XP · THE CIRCUIT IS LIVE`); }
            } else if (target?.interaction === "liftfix") {
              // a faulted elevator call panel: reset, the fault lamp goes green, the backlog shrinks
              target.sprite = "liftpanel-ok"; target.interaction = undefined;
              const day = dayOf(Date.now());
              crewDeed(); setCare(careAt(day, addHours(day, LIFT_HOURS * (crewPostRef.current ? 2 : 1))));
              setXp((x) => x + LIFT_XP); sfx.click();
              const note = creditWorkRef.current?.(LIFT_DEBT, "PANEL RESET");
              if (note) flash(note);
              else { setCashFiat((c) => c + LIFT_TIP); flash(`PANEL RESET · +ƒ${LIFT_TIP} · +${LIFT_XP} XP · THE ELEVATORS ANSWER AGAIN`); }
            } else if (target?.interaction === "haul") {
              // a staged crate in the dock yard: one at a time, labelled for a lobby shop
              const pk = pocketRef.current;
              const rh = rideHereRef.current?.();
              if (rh) {
                // on a ride (user, Dec 19: weight capacity): crates go in the back, as many as it carries (a crate is 10 units)
                const cargo = rh.sc.cargo ?? [];
                if (loadOf(cargo) + 10 > capacityOf(rh.sc)) { sfx.deny(); flash(`FULL · ${loadOf(cargo)}/${capacityOf(rh.sc)} UNITS ON THE ${rh.item}`); return; }
                const shops = LOBBY_SHOP_NPCS.filter((n) => tradeFor(n.name).stock.length);
                const shop = shops[Math.floor(Math.random() * shops.length)];
                if (!shop) return;
                rh.sc.cargo = [...cargo, crateFor(brandOf(shop.name).name)]; scootersRef.current[rh.item] = rh.sc; saveScooters(scootersRef.current);
                sfx.click(); flash(`CRATE FOR ${brandOf(shop.name).name} LOADED · ${loadOf(rh.sc.cargo)}/${capacityOf(rh.sc)} UNITS`);
                return;
              }
              if (isTrolley(pk.primary) || isTrolley(pk.secondary)) {
                const stack = loadTrolley();
                if (stack.length >= TROLLEY_CAP) { sfx.deny(); flash(`TROLLEY FULL · ${TROLLEY_CAP}/${TROLLEY_CAP} CRATES`); return; }
                const shops = LOBBY_SHOP_NPCS.filter((n) => tradeFor(n.name).stock.length);
                const shop = shops[Math.floor(Math.random() * shops.length)];
                if (!shop) return;
                const next = [...stack, crateFor(brandOf(shop.name).name)]; saveTrolley(next); sfx.click();
                flash(`CRATE FOR ${brandOf(shop.name).name} ON THE TROLLEY · ${next.length}/${TROLLEY_CAP}`);
                return;
              }
              if (crateBrand(pk.primary) || crateBrand(pk.secondary)) { sfx.deny(); flash("ONE CRATE AT A TIME"); return; }
              const slot = !pk.primary ? "primary" : !pk.secondary ? "secondary" : null;
              if (!slot) { sfx.deny(); flash("HANDS FULL · PUT SOMETHING AWAY"); return; }
              const shops = LOBBY_SHOP_NPCS.filter((n) => tradeFor(n.name).stock.length);
              const shop = shops[Math.floor(Math.random() * shops.length)];
              if (!shop) return;
              const brand = brandOf(shop.name).name;
              setPocketItems({ ...pk, [slot]: crateFor(brand) }); sfx.click();
              flash(`CRATE FOR ${brand} · TAKE IT UP TO THEIR COUNTER`);
            } else if (target?.interaction === "paint") {
              // a tagged wall: rolled over in fresh paint, the tag is gone, the backlog shrinks
              target.sprite = "wall-clean"; target.interaction = undefined;
              const day = dayOf(Date.now());
              crewDeed(); setCare(careAt(day, addHours(day, PAINT_HOURS * (crewPostRef.current ? 2 : 1))));
              setXp((x) => x + PAINT_XP); sfx.click();
              const note = creditWorkRef.current?.(PAINT_DEBT, "WALL PAINTED");
              if (note) flash(note);
              else { setCashFiat((c) => c + PAINT_TIP); flash(`WALL PAINTED · +ƒ${PAINT_TIP} · +${PAINT_XP} XP · THE TAG IS GONE`); }
            } else if (target?.interaction === "bay") {
              // a service bay in ORIGINAL PAINT's garage: on shift, whatever is up on the hoist is a job
              if (!onGarageShift()) { sfx.deny(); flash("STAFF ONLY · SIGN ON AT THE ORIGINAL PAINT COUNTER"); return; }
              const job = bayJobsRef.current.get(target.id);
              if (!job) { flash("BAY EMPTY · NOTHING ON THE HOIST RIGHT NOW"); return; }
              const pay = Math.round(atMarket(MECH_PAY));
              bayJobsRef.current.delete(target.id); bayDoneRef.current.add(`${target.id}@${bayHourKey()}`);
              target.sprite = "hoist-empty"; target.plate = `SERVICED · ${job.owner.toUpperCase()} COLLECTS IT`;
              setCashFiat((c) => c + pay); tagFiat("earned", pay); setXp((x) => x + MECH_XP); sfx.coin();
              flash(`${PARTS[job.part].name} DONE ON ${job.owner.toUpperCase()}'S ${npcRideName(job.ride)} · +ƒ${pay} · +${MECH_XP} XP`);
            } else if (target?.interaction === "airfix") {
              // a clogged air filter: cleaned out, the lamp goes green, the floor breathes again
              target.sprite = "airfilter-ok"; target.interaction = undefined;
              const day = dayOf(Date.now());
              crewDeed(); setCare(careAt(day, addHours(day, AIR_HOURS * (crewPostRef.current ? 2 : 1))));
              setXp((x) => x + AIR_XP); sfx.click();
              const note = creditWorkRef.current?.(AIR_DEBT, "AIR FILTER CLEANED");
              if (note) flash(note);
              else { setCashFiat((c) => c + AIR_TIP); flash(`AIR FILTER CLEANED · +ƒ${AIR_TIP} · +${AIR_XP} XP · THE AIR CLEARS`); }
            } else if (target?.interaction === "plumb") {
              // a leaking pipe: tightened and sealed, the puddle dries, the backlog shrinks
              target.sprite = "pipe-fixed"; target.interaction = undefined;
              const day = dayOf(Date.now());
              crewDeed(); setCare(careAt(day, addHours(day, LEAK_HOURS * (crewPostRef.current ? 2 : 1))));
              setXp((x) => x + LEAK_XP); sfx.click();
              const note = creditWorkRef.current?.(LEAK_DEBT, "PIPE SEALED");
              if (note) flash(note);
              else { setCashFiat((c) => c + LEAK_TIP); flash(`PIPE SEALED · +ƒ${LEAK_TIP} · +${LEAK_XP} XP · THE FLOOR IS DRY`); }
            } else if (target?.interaction === "cooler") {
              // water is free only in your own office, or to a shop's customers; public PAY COOLERS charge
              // (user, Dec 18; data/water.ts)
              const shopOf = COOLER_SHOP[target.id];
              const mine = target.id.startsWith("built-") && insideOwnSuite();
              const customer = shopOf ? Date.now() - (customerRef.current[shopOf] ?? 0) < CUSTOMER_MS : false;
              const fee = mine || customer ? 0 : atCost(PAY_COOLER_FIAT);
              if (shopOf && !customer) { sfx.deny(); flash(`FOR ${brandOf(shopOf).name} CUSTOMERS · BUY SOMETHING FIRST`); return; }
              if (!mine && !shopOf && !isPayCooler(target.id) && target.id.startsWith("built-")) { sfx.deny(); flash("SOMEONE ELSE'S COOLER"); return; }
              if (fee > 0 && moneyRef.current.cash + moneyRef.current.bank < fee) { sfx.deny(); flash(`PAY COOLER · ƒ${fee} · NOT ENOUGH IN CASH OR THE BANK`); return; }
              const charge = () => { if (fee > 0) spend(fee); };
              const pk = pocketRef.current;
              const key = pk.primary === "EMPTY BOTTLE" ? "primary" : pk.secondary === "EMPTY BOTTLE" ? "secondary" : null;
              if (key) { charge(); setPocketItems({ ...pk, [key]: "WATER BOTTLE" }); sfx.coin(); flash(`BOTTLE REFILLED · CLEAN WATER${fee ? ` · ƒ${fee}` : ""}`); }
              else if (Date.now() - lastSipAt < 600000) flash("YOU ARE NOT THIRSTY");
              else { charge(); lastSipAt = Date.now(); bodyRef.current.lastDrinkAt = Date.now(); startRegen(CONSUMABLE_REGEN.SIP); sfx.rest(); flash(`A SIP OF CLEAN WATER · +6 PTS/S · 20S${fee ? ` · ƒ${fee}` : ""}`); }
            } else if (target?.interaction === "pickup" && target.fiat) {
              // dropped cash is shared: only the first hand on it gets it (offline, the device copy decides)
              const found = target.fiat, floorNow = current.floor.id, pid = target.id;
              current.props.delete(pid);
              void claimCash(floorNow, pid).then((got) => {
                if (got === 0) { sfx.deny(); flash("SOMEONE GOT THERE FIRST"); return; }
                const amt = got ?? found;
                setCashFiat((c) => c + amt);
                sfx.coin();
                flash(`YOU PICK UP ƒ${amt}`);
              });
            } else if (target?.interaction === "pickup" && target.id.startsWith("litter-")) {
              // litter or something someone dropped: into an empty hand, else the SUITCASE
              const name = litterItem(target.id) ?? TRASH_ITEM;
              current.props.delete(target.id);
              const pk = pocketRef.current;
              if (!pk.primary || !pk.secondary) setPocketItems(!pk.primary ? { ...pk, primary: name } : { ...pk, secondary: name });
              else setBag((b) => [...b, name]);
              sfx.click();
              flash(name === TRASH_ITEM ? "TRASH · IN HAND · A BIN PAYS ƒ2 A PIECE" : `${name} · PICKED UP`);
            } else if (target?.interaction === "trash") {
              // a bin takes what you hold; litter pays the cleaning rate
              const key = heldSlotRef.current === 1 ? "secondary" : "primary";
              const pk = pocketRef.current;
              const item = pk[key] ?? (key === "primary" ? pk.secondary : pk.primary);
              const k2 = pk[key] ? key : key === "primary" ? "secondary" : "primary";
              if (!item) { flash("NOTHING IN HAND · PICK UP TRASH OR HOLD WHAT YOU WANT TO THROW AWAY"); }
              else {
                setPocketItems({ ...pk, [k2]: null });
                sfx.click();
                if (item === TRASH_ITEM) {
                  const note = creditWorkRef.current?.(CREW_RATE, "CREW");
                  if (note) { setXp((x) => x + CLEANUP_XP); flash(note); }
                  else { setCashFiat((c) => c + CLEANUP_FIAT); setXp((x) => x + CLEANUP_XP); flash(`BINNED · +ƒ${CLEANUP_FIAT} · +${CLEANUP_XP} XP · THANKS FOR KEEPING IT CLEAN`); }
                }
                else flash(`${item} · THROWN AWAY`);
              }
            } else if (target?.interaction === "pickup") {
              const pk = pocketRef.current;
              if (pk.secondary && pk.primary) { sfx.deny(); flash("POCKETS FULL"); }
              else {
                setPocketItems(pk.secondary ? { ...pk, primary: "BRIEFCASE" } : { ...pk, secondary: "BRIEFCASE" });
                current.props.delete(target.id);
                sfx.coin();
                flash("BRIEFCASE · IN YOUR POCKETS");
              }
            } else if (target?.interaction === "toilet") {
              // a real break: five minutes in the stall, a heart back at the end (less if you leave early)
              const until = Date.now() + TOILET_BREAK_MS;
              breakRef.current = { startedAt: Date.now(), until };
              setBreakTime(breakRef.current);
              sfx.door();
            } else if (target?.interaction === "forrent") {
              // the FOR RENT sign: rent or buy right here, or walk to SHADOW SPACE for the full list
              const m = /^sign-(\d{2}-\d{2})-/.exec(target.id);
              const lm = /^lobby-sign-(\d+)-/.exec(target.id);
              const slotId = m ? m[1] : lm ? `01-${String(Number(lm[1]) + 1).padStart(2, "0")}` : null;
              const held = slotId ? othersHeld.get(slotId) : undefined;
              if (held) { setDoorSuite(held); sfx.click(); }
              else if (slotId && leaseRef.current?.slotId === slotId && insideOwnSuite()) openSuiteSettings();
              else if (slotId) setPanel({ type: "forrent", title: leaseRef.current?.slotId === slotId ? `YOUR SUITE · ${slotId}` : `FOR RENT · SUITE ${slotId}`, slotId });
              else flash("ASK AT SHADOW SPACE");
            } else if (target?.interaction === "directory") {
              setPanel({ type: "directory", title: "SHADOW TOWER DIRECTORY" });
            } else if (target?.interaction === "jobs") {
              setPanel({ type: "jobs", title: "CLASSIFIEDS" });
            } else if (target?.interaction === "radio") {
              // an office's own radio: one press switches it on and opens the dial
              const slot = officeAt(target.x, target.y);
              if (slot) { openRadioRef.current(slot, true); return; }
              // people dancing nearby mind (user, Dec 17: "NPCs need more agency, they like music too")
              if (radioOnRef.current) {
                const fan = [...current.entities.values()].find((e) => e.groove && Math.hypot(e.x - target.x, e.y - target.y) < 10);
                if (fan) { flash(`${(fan.displayName ?? "SOMEONE").split(" ")[0].toUpperCase()}: "HEY, I WAS LISTENING TO THAT."`); radioOffAt.current = Date.now(); }
              }
              // F opens the tuner (stations, and your tapes and CDs if this set takes them); the power switch is inside
              setRadioOn(true);
              setPanel({ type: "radio", title: target.sprite.startsWith("radio-stereo") ? "STEREO SYSTEM" : target.sprite.startsWith("crt-tv") ? "CRT TV" : "RADIO" });
            } else if (target?.interaction === "stairs") {
              setPanel({ type: "stairs", title: "STAIRWELL" });
            } else if (target?.interaction === "lift" && target.kind === "service_elevator") {
              setPanel({ type: "lift", title: "SERVICE ELEVATOR" });
            } else if (target?.interaction === "lift") {
              // the elevator board shows by itself at the top of the screen when you are by the banks; nothing to open
            } else if (target?.interaction === "ride" && target.id !== PARK_ID) {
              // someone else's parked ride: only a LOCKPICK gets you on it, and low skill rarely pulls it off
              // (user, Dec 18). A try near security gets you caught; a slip can snap the pick.
              const me = current.entities.get(PLAYER_ID);
              const slotK = heldSlotRef.current === 0 ? "primary" : "secondary";
              const held = pocketRef.current[slotK] ?? "";
              const look = rideFromSprite(target.sprite);
              if (held !== "LOCKPICK" || !me || !look) { sfx.deny(); flash("SOMEONE ELSE'S RIDE · LOCKED"); }
              else if (Date.now() - hotwireAtRef.current < 4000) { sfx.deny(); flash("STEADY · GIVE IT A SECOND"); }
              else {
                hotwireAtRef.current = Date.now();
                const st = statsRef.current as Record<string, number | undefined>;
                const guard = [...current.entities.values()].find((e) => e.npcRole === "security" && Math.hypot(e.x - me.x, e.y - me.y) <= 8);
                if (guard) {
                  const fine = atCost(HOTWIRE_FINE);
                  const m = moneyRef.current;
                  const bill = splitCharge(fine, m.cash, m.bank);
                  setCashFiat(m.cash - bill.fromCash); setBankFiat(m.bank - bill.fromBank); setDebtFiat(m.debt + bill.toDebt);
                  setStanding((sd) => ({ ...sd, citizens: Math.max(-100, sd.citizens - 6), suits: Math.max(-100, sd.suits - 4) }));
                  setPocketItems({ ...pocketRef.current, [slotK]: null });
                  sfx.deny(); flash(`CAUGHT AT SOMEONE'S RIDE · SECURITY TOOK THE PICK · ƒ${fine} FINE${bill.toDebt > 0 ? " · THE REST ON BANCO OMBRA DEBT" : ""}`);
                } else if (Math.random() < hotwireOdds(st.tech ?? 0, st.hands ?? 0, target.sprite)) {
                  const floorNow = current.floor.id, pid = target.id, sprite = target.sprite;
                  current.props.delete(pid);
                  void claimItem(floorNow, pid).then((ok) => {
                    if (ok === false) { sfx.deny(); flash("GONE · SOMEONE GOT THERE FIRST"); return; }
                    const stock = tradeFor("Vehicles").stock;
                    const use = `ride:${look.paint}${look.ape ? (look.engine === "gas" ? ":apegas" : ":ape") : look.cart ? ":cart" : look.engine === "gas" ? ":gas" : ""}`;
                    const name = stock.find((x) => x.use === use)?.name ?? (look.ape ? "ACE" : look.cart ? "GOLF CART" : "150");
                    scootersRef.current[name] = { paint: look.paint, engine: look.engine, mods: look.mods, cond: 70, charge: 40, ...(look.cart ? { body: "cart" as const } : look.ape ? { body: "ape" as const } : {}) };
                    saveScooters(scootersRef.current);
                    const pk = pocketRef.current;
                    if (!pk.primary || !pk.secondary) setPocketItems(!pk.primary ? { ...pk, primary: name } : { ...pk, secondary: name });
                    else setBag((b) => [...b, name]);
                    setStanding((sd) => ({ ...sd, citizens: Math.max(-100, sd.citizens - 3), yakuza: Math.min(100, sd.yakuza + 2) }));
                    sfx.door(); flash(`HOTWIRED · ${name} IS YOURS NOW · USE THE KEYS TO RIDE`);
                    void sprite;
                  });
                } else if (Math.random() < PICK_BREAKS) {
                  setPocketItems({ ...pocketRef.current, [slotK]: null });
                  sfx.hit(); flash("THE PICK SNAPS IN THE IGNITION");
                } else { sfx.deny(); flash("THE PICK SLIPS · TRY AGAIN"); }
              }
            } else if (target?.interaction === "ride") {
              const pk = parkedRef.current;
              const pkt = pocketRef.current;
              if (pk && (pkt.primary === pk.item || pkt.secondary === pk.item)) toggleRideRef.current?.(pk.item, pk.use);
              else { sfx.deny(); flash("YOU NEED ITS KEYS IN HAND"); }
            } else if (target?.interaction === "quest") {
              questUseRef.current?.(target.id);
            } else if (target?.interaction === "vault") {
              if (boxRef.current.owned) { sfx.click(); setBoxOpen(true); } else { sfx.deny(); flash("ASK THE TELLER FOR A BOX"); }
            } else if (target?.interaction === "safe") {
              const ls = leaseRef.current, sr = ls ? suiteRect(ls.slotId) : null;
              if (ls && sr && slotById(ls.slotId)?.floorId === plateNo(current) && insideRect(sr, target.x, target.y)) { sfx.click(); setSafeOpen(true); } else { sfx.deny(); flash("SOMEONE ELSE'S SAFE · LOCKED"); }
            } else if (target?.interaction === "pool" || target?.interaction === "chess") {
              sfx.click(); setTableGame(target.interaction);
            } else if (target?.interaction === "arcade") {
              // the one floor model you can use (user, Dec 18): a coin, one game; a cabinet in an office plays free
              if (!target.id.startsWith("floormodel-")) { sfx.coin(); setArcadeOn(true); }
              else if (spendRef.current?.(atCost(ARCADE_PLAY_FIAT))) { sfx.coin(); setArcadeOn(true); } else { sfx.deny(); flash("NO COIN"); }
            } else if (target?.interaction === "terminal") {
              const m = modelBySprite(target.sprite);
              if (m) { sfx.click(); ambience.oneShot("typing", 0.6); setTerm(m); }
            } else if (target?.interaction === "dockboard") {
              setPanel({ type: "dockboard", title: "DOCK BOARD · B1" });
            } else if (target?.interaction === "atm") {
              setPanel({ type: "atm", title: "BANCO OMBRA" });
            } else if (target?.interaction === "vending") {
              setPanel({ type: "vending", title: "VEND KING" });
            } else if (target?.interaction === "street") {
              sfx.deny();
              setPanel({ type: "street", title: `EXIT TO ${cityName()}` });
            } else if (target?.interaction === "medicine" || target?.interaction === "iv") {
              setPanel({ type: "medicine", title: "LUMEN CARE CLINIC" });
            } else if (target?.interaction === "payphone") {
              setPanel({ type: "payphone", title: "PAYPHONE · FIAT" });
            }
          }
        }
        const moved = events.some((event) => event.type === "moved" && event.entityId === PLAYER_ID);
        // left alone in the browser, standing around: you slowly wear down and eventually pass out at the clinic.
        // Resting on a bench or in a bed, or logging off, does not.
        // standing still now brings a little back instead (user, Dec 17: "if the player is still not doing anything
        // hearts should regenerate a little naturally"); sitting still rests four times faster
        const idleDrain = false;
        if (!moved && playerEntity.pose !== "sit" && current.tick - lastPlayerMoveTick.current > 60 * 30
          && staminaRef.current < maxRef.current && current.tick - lastRestTick.current >= TICKS_PER_QUARTER_RESTED * 4) {
          lastRestTick.current = current.tick;
          staminaRef.current += 1;
          setStamina(staminaRef.current);
        }
        if (moved) {
          lastPlayerMoveTick.current = current.tick;
          if (current.tick - lastStepSoundTick.current >= 14 && !current.entities.get(PLAYER_ID)?.sneaking) { lastStepSoundTick.current = current.tick; const me = current.entities.get(PLAYER_ID); sfx.step(me ? surfaceAt(current.floor, Math.round(me.x), Math.round(me.y)) : "tile"); }
        }
        if (moved || idleDrain) {
          if (current.tick - lastStaminaChangeTick.current >= (current.entities.get(PLAYER_ID)?.running && moved ? TICKS_PER_QUARTER_SPENT / 2 : TICKS_PER_QUARTER_SPENT) * (buffOn("steady") ? 2 : 1) / staminaCost(originRef.current)) {
            staminaRef.current = Math.max(0, staminaRef.current - 1);
            lastStaminaChangeTick.current = current.tick;
            setStamina(staminaRef.current);
            if (staminaRef.current <= 0) {
              // out of hearts inside your own office: a forced break where you are; no clinic, no bill (user, Dec 22)
              const obSid = officeSlotRef.current, obSl = obSid ? slotById(obSid) : undefined, obR = obSid ? suiteRect(obSid) : null;
              if (obSid && obSl && obR && obSl.floorId === floorIdRef.current && insideRect(obR, Math.round(playerEntity.x), Math.round(playerEntity.y))) {
                sfx.collapse();
                setOfficeBreak(Date.now() + PASS_OUT_LOCK_MS);
                staminaRef.current = maxRef.current;
                setStamina(maxRef.current);
                pathRef.current = [];
                flash("OUT OF HEARTS · TAKE A BREAK · THE OFFICE KEEPS WORKING");
              } else {
              // out of hearts: you collapse and wake at Lumen Care Clinic, fully rested, and the clinic bills you
              sfx.collapse();
              setLockUntil(Date.now() + PASS_OUT_LOCK_MS);
              // the doctors give fluids: bleeding stopped, blood topped up
              bodyRef.current.bleed = 0; bodyRef.current.blood = Math.max(bodyRef.current.blood, 90); bodyRef.current.lastDrinkAt = Date.now();
              staminaRef.current = maxRef.current;
              setStamina(maxRef.current);
              pathRef.current = [];
              const m = moneyRef.current;
              const bill = splitCharge(atCost(CLINIC_FEE_FIAT), m.cash, m.bank);
              setCashFiat(m.cash - bill.fromCash);
              setBankFiat(m.bank - bill.fromBank);
              setDebtFiat(m.debt + bill.toDebt);
              flash(bill.toDebt > 0 ? "CLINIC BILL · THE REST IS DEBT TO BANCO OMBRA" : "CLINIC BILL PAID · FULLY RESTED");
              if (floorIdRef.current === CLINIC_FLOOR_ID) {
                playerEntity.x = CLINIC_SPAWN.x;
                playerEntity.y = CLINIC_SPAWN.y;
              } else {
                wakeAtClinicRef.current = true;
                setFloorId(CLINIC_FLOOR_ID);
              }
              }
            }
          }
        }
        // sitting where no work is done counts as resting
        if (playerEntity.pose === "sit" && playerEntity.activity === "resting"
          && staminaRef.current < maxRef.current && current.tick - lastRestTick.current >= TICKS_PER_QUARTER_RESTED) {
          lastRestTick.current = current.tick;
          sfx.rest();
          staminaRef.current += 1;
          setStamina(staminaRef.current);
        }
        if (current.tick % 4 === 0) {
          setSnapshot(sceneSnapshot(current));
          {
            const nb = nearbyLabel(current, playerEntity.x, playerEntity.y);
            // a shop's name floats inside its room, not on the wall line
            const onFront = [PLATE.walkX0, PLATE.walkX1, PLATE.showX0, PLATE.showX1].includes(nb.x);
            const lx = onFront ? nb.x + (nb.x < PLATE.width / 2 ? -12 : 12) : nb.x;
            setNearLabel(nb.label); setNearAt(nb.label ? { x: lx, y: nb.y } : null);
            // the phone's USE button: the thing you're by, or TALK when someone is within reach
            let talk = false;
            if (!nb.label) for (const en of current.entities.values()) { if (en.id !== PLAYER_ID && Math.abs(en.x - playerEntity.x) <= 1.5 && Math.abs(en.y - playerEntity.y) <= 1.5) { talk = true; break; } }
            setUseHint(nb.label || (talk ? "TALK" : ""));
            // detained: the guard who saw an assault reaches you, the fight stops and you are held at the security desk
            if (detainRef.current && !breakRef.current) {
              const g = current.entities.get(detainRef.current);
              if (!g || g.dead || (g.downTicks ?? 0) > 0) detainRef.current = null;
              else if (Math.abs(g.x - playerEntity.x) <= 1.5 && Math.abs(g.y - playerEntity.y) <= 1.5) {
                detainRef.current = null;
                for (const o of current.entities.values()) if (o.hostileTo === PLAYER_ID) { o.hostileTo = undefined; o.npcPath = undefined; }
                setPanel(null);
                breakRef.current = { startedAt: Date.now(), until: Date.now() + detainMs(offensesRef.current), kind: "held" };
                setBreakTime(breakRef.current);
                sayOver(g.id, "Hands where I can see them. You're coming with me.", 2600);
              }
            }
            // people notice you (AUTOPILOT 5): someone standing within 3 tiles turns to look at you as you pass (once
            // every 20 seconds each), and a person who likes you says hello the first time you pass them each day
            const nowG = Date.now(), dayG = new Date(nowG).toDateString();
            for (const en of current.entities.values()) {
              if (en.kind !== "npc" || en.dead || en.npcPath?.length || en.pose !== "stand" || (en.fightTicks ?? 0) > 0) continue;
              const dx = playerEntity.x - en.x, dy = playerEntity.y - en.y;
              if (Math.abs(dx) > 3 || Math.abs(dy) > 3 || (!dx && !dy)) continue;
              if ((glanceRef.current.get(en.id) ?? 0) > nowG - 20_000) continue;
              glanceRef.current.set(en.id, nowG);
              en.facing = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
              const rid = en.id.startsWith("life:") ? en.id.slice(5) : en.id;
              const r = rapportOf(rid);
              // people you wronged say so as you pass (once an hour each); the angriest may square up (a STANDOFF),
              // unless a friend of theirs nearby talks them down
              if (r.disp <= -15 && en.id.startsWith("life:") && (grudgeSeenRef.current.get(rid) ?? 0) < nowG - GRUDGE_GAP_MS) {
                grudgeSeenRef.current.set(rid, nowG);
                const p = ROSTER.find((n) => n.id === rid);
                const friend = [...current.entities.values()].find((o) => o.id !== en.id && o.id.startsWith("life:") && !o.dead && Math.abs(o.x - en.x) <= 6 && Math.abs(o.y - en.y) <= 6 && ["friend", "family"].includes(tieBetween(o.id.slice(5), rid) ?? ""));
                const mv = grudgeMove(rid, r.disp, violenceOf({ personality: p?.personality, disp: r.disp }), Math.floor(nowG / GRUDGE_GAP_MS), !!friend);
                if (mv) {
                  sayOver(en.id, mv.line, 3500);
                  if (soundPath(playerEntity, en) !== "wall") murmur(mv.line, voiceFor(en.id), moodFor("mad"));
                  if (mv.squareUp) { en.hostileTo = PLAYER_ID; en.standoffDone = false; }
                  else if (friend && r.disp <= -50) { const fr = friend; window.setTimeout(() => sayOver(fr.id, calmLine(`${rid}:${nowG}`), 3000), 2500); }
                }
                continue;
              }
              if (r.met > 0 && r.disp >= 20 && !greetedRef.current.has(`${rid}:${dayG}`)) {
                greetedRef.current.add(`${rid}:${dayG}`);
                const h = new Date(nowG).getHours();
                sayOver(en.id, r.disp >= 55 ? `There you are. Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}.` : "Oh, hey. Good to see you.");
              }
            }
            // friends who meet (AUTOPILOT 5): two friends idle within 2 tiles face each other and trade two lines
            for (const c of friendChats(current.entities.values(), nowG, friendRef.current, new Date(nowG).getHours())) {
              const face = (p: typeof c.a, q: typeof c.a) => { const dx = q.x - p.x, dy = q.y - p.y; return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n"); };
              (c.a as any).facing = face(c.a, c.b); (c.b as any).facing = face(c.b, c.a);
              (c.a as any).pauseTicks = Math.max((c.a as any).pauseTicks ?? 0, 160); (c.b as any).pauseTicks = Math.max((c.b as any).pauseTicks ?? 0, 160);
              const near = (e: typeof c.a) => Math.abs(e.x - playerEntity.x) <= 10 && Math.abs(e.y - playerEntity.y) <= 10 && soundPath(playerEntity, e) !== "wall"; // no chatter through a solid wall
              sayOver(c.a.id, c.first, 3500);
              if (near(c.a)) murmur(c.first, voiceFor(c.a.id), moodFor("neutral"));
              const b = c.b, second = c.second;
              window.setTimeout(() => { sayOver(b.id, second, 3500); if (near(b)) murmur(second, voiceFor(b.id), moodFor("happy")); }, 3200);
            }
            // feuds you can see (user, Dec 19: NPCs against NPCs): enemies and grudge holders who end up close square up
            // and trade words; one of the victim's crew, family or friends steps in if they are near
            for (const c of feudScenes(current.entities.values(), nowG, feudSceneRef.current, feudsNow(new Date(nowG), dayOf).grudges)) {
              const face = (p: typeof c.a, q: typeof c.a) => { const dx = q.x - p.x, dy = q.y - p.y; return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n"); };
              (c.a as any).facing = face(c.a, c.b); (c.b as any).facing = face(c.b, c.a);
              (c.a as any).pauseTicks = Math.max((c.a as any).pauseTicks ?? 0, 200); (c.b as any).pauseTicks = Math.max((c.b as any).pauseTicks ?? 0, 200);
              const near = (e: typeof c.a) => Math.abs(e.x - playerEntity.x) <= 12 && Math.abs(e.y - playerEntity.y) <= 12 && soundPath(playerEntity, e) !== "wall";
              sayOver(c.a.id, c.first, 3500);
              if (near(c.a)) murmur(c.first, voiceFor(c.a.id), moodFor("mad"));
              const b = c.b, second = c.second, look = c.lookout;
              window.setTimeout(() => { sayOver(b.id, second, 3500); if (near(b)) murmur(second, voiceFor(b.id), moodFor("mad")); }, 3000);
              // sometimes it goes physical: a shove (they flinch back), a swing that lands, or one that puts them down
              if (c.escalate) {
                const a = c.a, kind = c.escalate;
                window.setTimeout(() => {
                  if ((a as any).dead || (b as any).dead) return;
                  (a as any).punchTicks = 36; (a as any).fightTicks = Math.max((a as any).fightTicks ?? 0, 90);
                  (b as any).hurtTicks = 18;
                  if (kind === "down") { (b as any).downTicks = 60 * 12; (b as any).pauseTicks = 60 * 12; }
                  if (near(a)) { sfx.hit(); if (kind !== "shove") murmur(kind === "down" ? "Ugh!" : "Hey!", voiceFor(b.id), moodFor("mad")); }
                  if (kind === "down") sayOver(b.id, "…", 2500);
                }, 4600);
              }
              if (look) window.setTimeout(() => {
                (look.body as any).facing = face(look.body, b); (look.body as any).pauseTicks = Math.max((look.body as any).pauseTicks ?? 0, 120);
                sayOver(look.body.id, look.line, 3500); if (near(look.body)) murmur(look.line, voiceFor(look.body.id), moodFor("neutral"));
              }, 6000);
            }
            // one-hand play (user, Dec 18: "automate most inherent actions"): on a phone, stop beside a free seat for three
            // seconds and you sit down; walk off and you stand. Once per stop, so standing up yourself is never undone.
            {
              const st = stillRef.current;
              if (st.x !== playerEntity.x || st.y !== playerEntity.y) { st.x = playerEntity.x; st.y = playerEntity.y; st.since = Date.now(); st.done = false; }
              else if (!st.done && playerEntity.pose !== "sit" && Date.now() - st.since > 3000 && window.matchMedia?.("(pointer: coarse)").matches && !inputRef.current.isSteering() && reachableSeat(current, playerEntity)) {
                st.done = true; inputRef.current.pressInteract();
              }
            }
            // radios on the radar (user, Dec 18: "radio hard to find"): every set within reach as ♪, your own always
            if (++radioScan.current % 40 === 0) {
              const found: RadarPoi[] = [];
              for (const pr of current.props.values()) if (pr.interaction === "radio" && (pr.id.startsWith("built-") || Math.hypot(pr.x - playerEntity.x, pr.y - playerEntity.y) < 60)) { const slot = officeAt(pr.x, pr.y); found.push({ x: pr.x, y: pr.y, kind: "radio", mine: pr.id.startsWith("built-") && pr.sprite !== "crt-tv", on: slot ? !!officeMusicRef.current[slot] : radioOnRef.current }); }
              const key = found.map((f) => `${f.x},${f.y},${f.on}`).join(";");
              if (key !== radioKey.current) { radioKey.current = key; setRadios(found); }
            }
          }
        }
      },
      render: () => undefined,
    });
    return () => {
      loop.stop();
      window.clearInterval(keepTimer); saveItems(world.floor.id, world.props.values());
      alive = false; window.clearInterval(shareTimer); shareNowRef.current = null;
      worldRef.current = null;
      inputRef.current.clear();
      pathRef.current = [];
    };
  }, [floor, floorNpcs, floorId, identity]);

  useEffect(() => {
    if (!identity) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event)) return;
      if (event.code === "Escape" && panelRef.current) {
        event.preventDefault();
        dropStandoffRef.current?.();
        panelRef.current = null;
        setPanel(null);
        inputRef.current.clear();
        return;
      }
      // H: say hello in passing (AUTOPILOT 4 quick keys): the nearest person turns to you and answers in a word or two,
      // without opening a conversation
      if (event.code === "Slash" && !panelRef.current && !event.repeat) { event.preventDefault(); chatOpenRef.current(true); return; }
      if (event.code === "KeyH" && !panelRef.current && !event.repeat) {
        const w = worldRef.current; const me = w?.entities.get(PLAYER_ID);
        if (w && me) {
          let best: { e: (typeof me); d: number } | null = null;
          for (const e of w.entities.values()) {
            if (e.kind !== "npc" || e.dead || (e.downTicks ?? 0) > 0 || e.hostileTo === PLAYER_ID) continue;
            const d = Math.hypot(e.x - me.x, e.y - me.y);
            if (d <= 6 && (!best || d < best.d)) best = { e, d };
          }
          if (best) {
            const t = best.e; const dx = me.x - t.x, dy = me.y - t.y;
            if (!t.npcPath?.length && (dx || dy)) t.facing = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
            const h = new Date().getHours();
            const tod = h >= 5 && h < 12 ? "Morning." : h < 17 ? "Afternoon." : h < 22 ? "Evening." : "Late one, huh?";
            const lines = [tod, "Hey.", "Hi there.", "How's it going?", "Busy day.", "Mm-hm.", "Oh, hello."];
            sayOver("me", "Hey.", 2500);
            sayOver(t.id, lines[(t.id.length + h + Math.floor(Date.now() / 60000)) % lines.length]);
          } else flash("NOBODY CLOSE ENOUGH TO HEAR YOU");
        }
        return;
      }
      // T: talk to the nearest person (walks you over if they are a few steps away)
      if (event.code === "KeyT" && !panelRef.current && !event.repeat) {
        const w = worldRef.current; const me = w?.entities.get(PLAYER_ID);
        if (w && me) {
          let best: { id: string; d: number } | null = null;
          for (const e of w.entities.values()) {
            if (e.kind !== "npc" || e.dead || (e.downTicks ?? 0) > 0) continue;
            const d = Math.hypot(e.x - me.x, e.y - me.y);
            if (d <= 7 && (!best || d < best.d)) best = { id: e.id, d };
          }
          if (best) { talkToRef.current = { id: best.id, until: Date.now() + 6000 }; pathRef.current = []; }
          else flash("NOBODY CLOSE ENOUGH TO TALK TO");
        }
        return;
      }
      if (event.code === "Escape") {
        event.preventDefault();
        toggleMenu();
        return;
      }
      if (event.code === "KeyM" && !event.repeat) { event.preventDefault(); setTowerMap((v) => !v); return; }
      if (menuOpenRef.current) return;
      if (!isSimKey(event.code)) return;
      event.preventDefault();
      inputRef.current.keyDown(event.code, event.repeat);
    };
    const onKeyUp = (event: KeyboardEvent) => { if (!isTyping(event)) inputRef.current.keyUp(event.code); };
    const onBlur = () => { inputRef.current.clear(); guardRef.current = false; };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    // a right-button release anywhere (even over a menu) drops the guard
    const onUp = (e: PointerEvent) => { if (e.button === 2) guardRef.current = false; };
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [identity, exitSim]);

  // closing the talk is walking away: before, the stand-off stayed open for good and nobody could square up again
  const dropStandoffRef = useRef<(() => void) | null>(null);
  dropStandoffRef.current = () => {
    const id = standoffRef.current, foe = id ? worldRef.current?.entities.get(id) : undefined;
    standoffRef.current = null;
    if (!foe) return;
    foe.pauseTicks = 0; flash("YOU WALK AWAY · THIS TIME");
    if (foe.id === YAKUZA_ID) { yakuzaNextAt.current = Date.now() + 1800e3; foe.leaving = true; }
    minderRef.current?.(foe.id, false);
  };
  const closePanel = useCallback(() => {
    dropStandoffRef.current?.();
    panelRef.current = null;
    setPanel(null);
    inputRef.current.clear();
  }, []);

  const tapToWalk = useCallback((destination: LobbyPoint) => {
    const world = worldRef.current;
    if (!world || panelRef.current) return;
    // desktop: the mouse is for actions (left use, right fight); only touch screens tap to walk
    if (!window.matchMedia?.("(pointer: coarse)").matches) { inputRef.current.pressInteract(); return; }
    pathRef.current = nearestWalkablePath(world, destination);
  }, []);

  const noticeTimer = useRef(0);
  const flash = useCallback((text: string) => {
    setNotice(text);
    // longer messages stay up longer (about a word every 0.3 s, 2.4 s at least)
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), Math.max(2400, text.split(/\s+/).length * 300));
  }, []);
  // staged encounters (user, Dec 17): inside the tower nobody fights without words first, and players cannot start
  // fights; anyone who wants to brawl takes it outside (the street, not built yet: the city is on lockdown)
  const standoffRef = useRef<string | null>(null);
  const minderRef = useRef<((id: string, goes: boolean) => void) | null>(null);
  // a haggle that worked: 10% off at that shop for the rest of the day
  const haggledRef = useRef(new Map<string, number>());
  // B2B (user, Dec 21: equipment for any manufacturer who starts a business, "b2b solutions to promote competitors"):
  // anyone playing as a business (an org) gets the business-account price at MILLWRIGHT & CO., 15% off
  const b2b = (shopName: string) => (/industrial|millwright/i.test(shopName) && (employmentRef.current || employmentsRef.current.length) ? 0.85 : 1);
  const haggle = (shopName: string) => (haggledRef.current.get(shopName) === dayOf(Date.now()) ? 0.9 : 1) * eventPrice(shopName) * b2b(shopName);
  const encounterRef = useRef(false);
  const [encounter, setEncounter] = useState<{ at: number; foe: string; ambush?: boolean } | null>(null);
  const ambushRef = useRef(new Set<string>());
  const openStandoffRef = useRef<(e: { id: string; displayName: string; npcRole?: string }) => void>(() => {});
  openStandoffRef.current = (e) => {
    const why = e.id.startsWith("yakuza") ? "The family does not like how this is going." : e.npcRole === "collector" ? "Banco Ombra is done waiting." : e.npcRole === "security" ? "Security wants a word, and not a polite one." : "Something about you has set them off.";
    sfx.deny();
    openDialogue("standoff", { name: e.displayName, why, fid: e.id, ...(e.id.startsWith("yakuza") ? {} : { portrait: "Security" }) });
  };
  // deals with other players: loans and investments, kept on the city's server
  const [deals, setDeals] = useState<Deal[]>([]);
  const dealsRef = useRef<Deal[]>([]);
  dealsRef.current = deals;
  const seenOffers = useRef(new Set<number>());
  const refreshDealsRef = useRef<(() => void) | null>(null);
  const refreshDeals = useCallback(() => {
    void listDeals().then((list) => {
      if (!list) return;
      // a lender sold your late debt to the family: from now on you owe them, and they know your name
      for (const d of list) if (!d.mine && d.status === "family" && !seenOffers.current.has(-d.id)) {
        seenOffers.current.add(-d.id);
        let sold: number[] = [];
        try { sold = JSON.parse(localStorage.getItem("salaryman.sim.dealSold") || "[]"); } catch { /* fresh */ }
        if (!sold.includes(d.id)) { sold.push(d.id); try { localStorage.setItem("salaryman.sim.dealSold", JSON.stringify(sold.slice(-50))); } catch { /* full */ } moveStanding({ yakuza: -10 }); flash(`${d.from} SOLD YOUR DEBT TO THE FAMILY · ƒ${(d.owe - d.repaid).toLocaleString()} · PAY THEM IN DEALS`); }
      }
      for (const d of list) if (!d.mine && d.status === "offered" && !seenOffers.current.has(d.id)) { seenOffers.current.add(d.id); flash(`${d.from} OFFERS YOU A ${d.kind === "loan" ? "LOAN" : "INVESTMENT"} · ƒ${d.amount.toLocaleString()} · TERMINAL LINK › DEALS`); }
      // late on a deal with another player: a credit mark and the citizens hear of it, once a day per deal (user, Dec 17)
      const now = Date.now();
      let marks: Record<string, number> = {};
      try { marks = JSON.parse(localStorage.getItem("salaryman.sim.dealLate") || "{}"); } catch { /* fresh */ }
      for (const d of list) {
        if (d.mine || !late(d, now)) continue;
        const k = String(d.id);
        if (now - (marks[k] ?? 0) < 864e5) continue;
        marks[k] = now;
        setCreditScore((c) => Math.max(300, c - 15));
        moveStanding({ citizens: -5 });
        flash(`LATE ON A DEAL WITH ${d.from} · ƒ${(d.owe - d.repaid).toLocaleString()} OWED · CREDIT −15`);
      }
      try { localStorage.setItem("salaryman.sim.dealLate", JSON.stringify(marks)); } catch { /* full */ }
      setDeals(list);
    });
  }, [flash, moveStanding]);
  refreshDealsRef.current = refreshDeals;
  useEffect(() => { refreshDeals(); const t = window.setInterval(refreshDeals, 60_000); return () => window.clearInterval(t); }, [refreshDeals]);
  const makeOffer = useCallback(async (to: string, which: number) => {
    const o = OFFERS[which];
    if (!o) return;
    if (moneyRef.current.cash < o.amount) { sfx.deny(); flash(`ƒ${o.amount.toLocaleString()} IN CASH · WITHDRAW AT AN ATM FIRST`); return; }
    const r = await offerDeal(to, o);
    if (!r.ok) { sfx.deny(); flash(r.error ?? "COULD NOT MAKE THE OFFER"); return; }
    setCashFiat((v) => v - o.amount);
    sfx.pay(); flash(`OFFER MADE · ƒ${o.amount.toLocaleString()} HELD UNTIL THEY ANSWER`);
    refreshDeals();
  }, [flash, refreshDeals]);
  const stepDeal = useCallback(async (d: Deal, step: "accept" | "decline" | "cancel" | "repay" | "claim") => {
    const repay = step === "repay" ? d.owe - d.repaid : 0;
    if (repay && moneyRef.current.cash < repay) { sfx.deny(); flash(`ƒ${repay.toLocaleString()} IN CASH TO PAY IT OFF`); return; }
    const r = await dealStep(d.id, step, repay || undefined);
    if (!r.ok) { sfx.deny(); flash(r.error ?? "THAT DEAL HAS MOVED ON"); refreshDeals(); return; }
    const pay = r.pay ?? 0;
    if (pay) setCashFiat((v) => v + pay);
    if (step === "cancel") { const c = await dealStep(d.id, "claim"); if (c.ok && c.pay) setCashFiat((v) => v + c.pay!); }
    sfx.coin();
    flash(step === "accept" ? `DEAL · +ƒ${pay.toLocaleString()} FROM ${d.from} · ƒ${d.owe.toLocaleString()} BACK BY ${new Date(d.due).toLocaleDateString()}` : step === "repay" ? (d.status === "family" ? "PAID THE FAMILY IN FULL" : `PAID ${d.from} BACK IN FULL`) : step === "claim" ? `COLLECTED ƒ${pay.toLocaleString()}` : step === "decline" ? "OFFER DECLINED" : "OFFER CANCELLED · YOUR CASH IS BACK");
    refreshDeals();
  }, [flash, refreshDeals]);
  // the bell: poll the app's notifications; each one becomes work a shop did for you
  useEffect(() => {
    const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
    let stop = false;
    const pull = async () => {
      try {
        const res = await fetch(`${base}api/notifications`, { credentials: "include" });
        if (!res.ok) return;
        const data = (await res.json()) as { notifications?: AppNotice[] };
        if (stop) return;
        setErrands((prev) => {
          const known = new Set(prev.map((e) => e.id));
          const fresh = (data.notifications ?? []).filter((n) => !known.has(n.id) && isPlayerNotice(n)).map((n) => errandFor(n, sessionStart.current));
          if (!fresh.length) return prev;
          const live = fresh.find((e) => e.live);
          if (live) { sfx.knock(); flash(`🔔 ${live.shop.toUpperCase()} · ${live.title.toUpperCase()}`); }
          return [...fresh, ...prev].sort((a, b) => b.at - a.at).slice(0, 40);
        });
      } catch { /* offline: try again later */ }
    };
    void pull();
    const t = window.setInterval(pull, 45_000);
    return () => { stop = true; window.clearInterval(t); };
  }, [flash]);
  /** Where a shop's head worker stands (the lobby, where every business is now). */
  const shopSpot = useCallback((name: string) => {
    const l = LOBBY_SHOPS.find((s) => s.name === name);
    if (!l) return null;
    const [x, y] = shopFit(unitGeom(l.index, PLATE.lobbyEdges), l.name).keeper;
    return { floorId: "01", x, y };
  }, []);
  /** Mark a lobby business on the map (directory boards, reception, any "show me the way"). */
  const goTo = useCallback((tradeName: string) => {
    const s = shopSpot(tradeName);
    if (!s) { flash("THAT PLACE IS NOT IN THE TOWER YET"); return; }
    const name = brandOf(tradeName).name;
    setWaypoint({ ...s, shop: name });
    sfx.click();
    flash(`WAYPOINT · ${name} · FOLLOW THE MAGENTA MARKER`);
  }, [flash, shopSpot]);
  goToRef.current = goTo;
  const errandWaypoint = useCallback((e: Errand) => {
    const s = shopSpot(e.shop);
    if (!s) { flash("THAT SHOP IS NOT IN THE TOWER YET"); return; }
    setWaypoint({ ...s, shop: brandOf(e.shop).name });
    flash(`WAYPOINT · ${brandOf(e.shop).name} · LOBBY`);
  }, [flash, shopSpot]);
  const errandWatch = useCallback((e: Errand) => {
    const s = shopSpot(e.shop);
    if (!s) { flash("THAT SHOP IS NOT IN THE TOWER YET"); return; }
    setWaypoint({ ...s, shop: brandOf(e.shop).name });
    if (floorIdRef.current !== "01") { flash(`THEY WORK IN THE LOBBY · WAYPOINT SET`); return; }
    setWatch({ x: s.x, y: s.y });
    flash(`WATCHING ${brandOf(e.shop).name} · ANY KEY OR TAP TO COME BACK`);
  }, [flash, shopSpot]);
  // any key, tap, wheel or a real mouse move brings the camera back to you
  useEffect(() => {
    if (!watch) return;
    const since = Date.now();
    let moved = 0;
    const back = () => { if (Date.now() - since > 500) setWatch(null); };
    const onMove = (ev: PointerEvent) => { moved += Math.abs(ev.movementX) + Math.abs(ev.movementY); if (moved > 40) back(); };
    window.addEventListener("keydown", back); window.addEventListener("pointerdown", back); window.addEventListener("wheel", back); window.addEventListener("pointermove", onMove);
    return () => { window.removeEventListener("keydown", back); window.removeEventListener("pointerdown", back); window.removeEventListener("wheel", back); window.removeEventListener("pointermove", onMove); };
  }, [watch]);
  // reaching the waypoint clears it
  useEffect(() => {
    if (!waypoint) return;
    const t = window.setInterval(() => {
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (me && floorIdRef.current === waypoint.floorId && Math.abs(me.x - waypoint.x) + Math.abs(me.y - waypoint.y) <= 3) { setWaypoint(null); flash(`ARRIVED · ${waypoint.shop}`); }
    }, 1000);
    return () => window.clearInterval(t);
  }, [waypoint, flash]);
  // XP for playing: a little for every real minute you are up and about
  useEffect(() => {
    const t = window.setInterval(() => { if (Date.now() - lastInputAt.current < 60_000) setXp((x) => x + Math.round(XP_PER_ACTIVE_MINUTE * (buffOn("focus") ? 1.25 : 1))); }, 60_000);
    return () => window.clearInterval(t);
  }, []);
  // a new level: one more heart, filled; the first time you carry ten hearts the mechanic finds you with a free red heart
  const lastLevel = useRef(lvl.level);
  useEffect(() => {
    if (lvl.level <= lastLevel.current) { lastLevel.current = lvl.level; return; }
    const gained = lvl.level - lastLevel.current;
    lastLevel.current = lvl.level;
    staminaRef.current = Math.min(maxRef.current, staminaRef.current + gained * 4);
    setStamina(staminaRef.current);
    sfx.pay();
    flash(`LEVEL ${lvl.level} · +${gained} HEART${gained > 1 ? "S" : ""}`);
    if (lvl.level >= FREE_HEART_LEVEL && !freeHeartRef.current && canConvert(lvl.level, artificialRef.current)) {
      freeHeartRef.current = true;
      window.setTimeout(() => openDialogue("mechanic"), 2600);
    }
  }, [lvl.level, flash, openDialogue]);
  /** The replicant mechanic packs ten hearts into one blue one: ƒ100,000 from cash, then bank (never into debt). */
  const buyArtificialHeart = useCallback(() => {
    if (atWar(standingRef.current.replicants)) { sfx.deny(); flash("RUNNERS WILL NOT TOUCH YOU · VIOLENT COMPETITORS"); return; }
    const m = moneyRef.current;
    if (!canConvert(levelFromXp(xpRef.current).level, artificialRef.current)) { sfx.deny(); flash("YOU NEED TEN HEARTS TO PACK"); return; }
    const price = heartPrice(rapportOf("Mechanic").disp);
    if (m.cash + m.bank < price) { sfx.deny(); flash(`ƒ${price.toLocaleString()} · NOT ENOUGH`); return; }
    moveStanding(STANDING_EVENTS.artificialHeart);
    const split = splitCharge(price, m.cash, m.bank);
    setCashFiat(m.cash - split.fromCash); setBankFiat(m.bank - split.fromBank);
    setArtificial((a) => a + 1);
    sfx.pay();
    flash(`ARTIFICIAL HEART · TEN HEARTS IN ONE · ƒ${price.toLocaleString()} (HER PRICE)`);
  }, [flash]);
  useEffect(() => {
    let last = powerLine(powerRef.current);
    const t = window.setInterval(() => {
      const p = powerAt(Date.now(), POWER_FLOORS);
      setPower(p);
      const line = powerLine(p);
      if (line && line !== last) { flash(line); sfx.deny(); }
      if (!line && last) flash("POWER RESTORED");
      last = line;
    }, 20000);
    return () => window.clearInterval(t);
  }, [flash]);
  // testers, moderators and admins get ƒ1000 cash to play with, once per save, paid in as soon as they are in the game
  useEffect(() => {
    const owed = STAFF_GRANT_FIAT - grantFiatRef.current;
    if (!access.staff || !identity || owed <= 0) return;
    grantedRef.current = true;
    grantFiatRef.current = STAFF_GRANT_FIAT;
    setCashFiat((v) => v + owed);
    tagFiat("house", owed);
    flash(`STAFF GRANT · ƒ${owed.toLocaleString()} CASH`);
    window.setTimeout(() => saveNow(), 400);
  }, [access.staff, identity, flash, saveNow]);
  const placeCall = useCallback((line: PhoneLine): string | null => {
    if (!access.plan) {
      if (!spend(PAYPHONE_CALL_FIAT)) return null;
    }
    sfx.coin();
    const m = moneyRef.current;
    return line.answer({ cash: m.cash, bank: m.bank, debt: m.debt, credit: creditRef.current, hour: new Date().getHours() });
  }, [access.plan, flash]);


  /** Moving between floors takes real time: wait for a car (or climb), then the overlay runs until you step out. */
  const travelTimer = useRef<number | null>(null);
  const selectFloor = useCallback((to: string, stairs = false, viaService = false) => {
    if (rideRef.current) return;
    if (SIMPLE_VIEW) { sfx.deny(); flash("THE PHONE STAYS IN YOUR OFFICE · RIDE THE ELEVATORS ON THE DESKTOP"); return; }
    const from = floorIdRef.current;
    if (to === from) return;
    if (!stairs && sentenceLeft(loadDetail()) > 0) { sfx.deny(); flash(`SECURITY HAS YOUR ELEVATOR PASS · ƒ${Math.ceil(sentenceLeft(loadDetail()))} OF CREW WORK LEFT · BINS AND DEAD LAMPS`); return; }
    if (!stairs && (!elevatorsRun(powerRef.current, from) || !elevatorsRun(powerRef.current, to))) { sfx.deny(); flash("ELEVATORS DOWN · NO POWER · TAKE THE STAIRS"); return; }
    // the basements: the service elevator only, between the lobby and the open basements (B1, the dock)
    const service = viaService || to.startsWith("B") || from.startsWith("B");
    if (service) {
      const base = to.startsWith("B") ? to : from.startsWith("B") ? from : "";
      if (base && !OPEN_BASEMENTS.includes(base)) { flash(`${base} · CLOSED`); return; }
      if (stairs) { sfx.deny(); flash("THE STAIRS TO THE BASEMENTS ARE LOCKED · TAKE THE SERVICE ELEVATOR"); return; }
      if (to !== "01" && !OPEN_BASEMENTS.includes(to) && !SERVED_FLOORS.includes(to)) { sfx.deny(); flash(`${to} · UNDER CONSTRUCTION`); return; }
    }
    if (!service && !SERVED_FLOORS.includes(to)) { flash(`${to} · UNDER CONSTRUCTION`); return; }
    // rides take the service elevator (user, Dec 21: "vehicles are not allowed in regular elevator, they must take service"):
    // the public cars and the stairs turn a scooter, cart or cargo truck away
    if (!service && ridingRef.current) { sfx.deny(); flash("NO VEHICLES IN THE PUBLIC ELEVATORS · TAKE THE SERVICE ELEVATOR AT THE BACK"); return; }
    let seconds: number;
    let label: string;
    let exit: { x: number; y: number } = ARRIVAL.stairs;
    if (service) {
      seconds = 7;
      label = `SERVICE · ${from} → ${to}`;
      exit = SERVICE_EXIT;
      sfx.lift();
    } else if (stairs) {
      const plan = stairsPlan(from, to, staminaRef.current);
      if (!plan.ok) { sfx.deny(); flash(plan.reason); return; }
      staminaRef.current = Math.max(0, staminaRef.current - plan.quarters * staminaCost(originRef.current));
      setStamina(staminaRef.current);
      seconds = plan.seconds;
      label = `STAIRS · ${from} → ${to}`;
      sfx.step("metal");
    } else if (hasLive()) {
      // live (user, Dec 19): call a car from the city's server; it comes, you wait at the doors, and everyone else in
      // the city rides the same cars, so you share it with whoever else called it and it stops on the way for them
      closePanel();
      if (liftWaitRef.current) { flash(`${liftWaitRef.current.car} IS ALREADY ON ITS WAY`); return; }
      sfx.click();
      void callElevator(from, to, identity === "girl" ? "girl" : "boy").then((call) => {
        if (!call) { flash("NO ANSWER FROM THE ELEVATOR · TRY AGAIN"); return; }
        const skew = liveNow() - Date.now();
        const boardAt = call.board - skew, arriveAt = call.arrive - skew;
        const secs = Math.max(0, Math.ceil((boardAt - Date.now()) / 1000));
        flash(secs <= 1 ? `${call.car} · DOORS OPEN · STEP IN` : `${call.car} CALLED · ON ITS WAY · ${secs}S`);
        const exitTile = carExit(call.car);
        const wait = window.setTimeout(() => {
          liftWaitRef.current = null;
          const me = worldRef.current?.entities.get(PLAYER_ID);
          const door = exitTile;
          if (!me || floorIdRef.current !== from || Math.hypot(me.x - door.x, me.y - door.y) > 14) {
            cancelElevator(call.car); sfx.deny(); flash(`${call.car} LEFT WITHOUT YOU`); return;
          }
          sfx.lift();
          const riders = ridersFor(from, to, new Date(), ELEVATOR_CAPACITY, false);
          beginRide({ label: `${call.car} · ${from} → ${to}`, to, stairs: false, startedAt: Date.now(), endAt: Math.max(Date.now() + 2000, arriveAt), riders, car: call.car, from }, exitTile);
        }, Math.max(0, boardAt - Date.now()));
        liftWaitRef.current = { car: call.car, timer: wait };
      });
      return;
    } else {
      const next = nextCar(from, Date.now());
      // you are already inside the car: the ride takes the same time wherever it started
      seconds = rideSeconds(from, to);
      label = `${next.car} · ${from} → ${to}`;
      exit = carExit(next.car);
      sfx.lift();
    }
    closePanel();
    const startedAt = Date.now();
    // the people actually riding with you (residents, crews changing shift, the B1 run on the service car)
    const riders = stairs ? [] : ridersFor(from, to, new Date(), ELEVATOR_CAPACITY, /SERVICE/i.test(label));
    beginRide({ label, to, stairs, startedAt, endAt: startedAt + seconds * 1000, riders }, exit);
  }, [closePanel, flash]);
  const liftWaitRef = useRef<{ car: CarId; timer: number } | null>(null);
  // the live cars: load them on open and every 30 s as a safety net (the city stream says when they change)
  useEffect(() => { void loadElevators(); const t = window.setInterval(() => { void loadElevators(); }, 30_000); return () => window.clearInterval(t); }, []);
  const beginRide = (r: Ride, exit: { x: number; y: number }) => {
    rideRef.current = r;
    setRide(r);
    travelTimer.current = window.setTimeout(() => {
      arriveRef.current = exit;
      rideRef.current = null;
      setRide(null);
      if (r.stairs) sfx.step("metal"); else sfx.lift();
      setFloorId(r.to);
      flash(`${r.to} · ${floorLabel(r.to)}`.toUpperCase());
    }, Math.max(0, r.endAt - Date.now()));
  };
  // the regen ticker: four times a second, add what every active regen gave since the last tick
  useEffect(() => {
    let last = Date.now();
    const t = window.setInterval(() => {
      const now = Date.now(), ms = now - last; last = now;
      const live = regenRef.current.filter((r) => r.until > now - ms);
      if (!live.length) return;
      const q = regenQuarters(live, ms);
      if (staminaRef.current < maxRef.current) { staminaRef.current = Math.min(maxRef.current, staminaRef.current + q); setStamina(staminaRef.current); }
      const keep = live.filter((r) => r.until > now);
      if (keep.length !== regenRef.current.length) { regenRef.current = keep; setRegenCount(keep.length); }
    }, 250);
    return () => window.clearInterval(t);
  }, []);
  /** Pay for something: cash first; if cash is short, the Banco Ombra card covers it (up to its limit). */
  const spendRef = useRef<((price: number) => boolean) | null>(null);
  const spend = useCallback((price: number): boolean => {
    // earned ƒ is protected (user, Dec 18: "you go into debt before spending earned money"): free ƒ first, cash then
    // debit, then the card, and the rest goes on Banco Ombra debt; what you earned with a real org stays for cashing out
    const m = moneyRef.current;
    const card = bankRef.current.card;
    const protect = spendEarnedRef.current ? 0 : protectedFiat(earnedRef.current, payoutsRef.current.mine, Math.max(0, m.cash + m.bank));
    const pay = splitPayment(price, m.cash, m.bank, protect, card ? cardRoom(card) : 0);
    if (pay.fromCash) setCashFiat((v) => v - pay.fromCash);
    if (pay.fromBank) setBankFiat((v) => v - pay.fromBank);
    if (pay.fromCard) setBank((b) => ({ ...b, card: b.card ? { ...b.card, balance: Math.round((b.card.balance + pay.fromCard) * 100) / 100 } : b.card }));
    if (pay.toDebt) setDebtFiat((v) => v + pay.toDebt);
    if (pay.toDebt) flash(`EARNED ƒ PROTECTED · ƒ${Math.ceil(pay.toDebt).toLocaleString()} ON BANCO OMBRA DEBT`);
    else if (pay.fromCard) flash(`ON YOUR CARD · ƒ${pay.fromCard}`);
    else if (pay.fromBank) flash(`DEBIT · BANCO OMBRA · ƒ${pay.fromBank}`);
    return true;
  }, [flash]);
  spendRef.current = spend;
  const takeLoan = useCallback((amount: number, term: number, items: string[]) => {
    if (atWar(standingRef.current.suits)) { sfx.deny(); flash("BANCO OMBRA DOES NOT LEND TO VIOLENT COMPETITORS"); return; }
    if (planRef.current) { sfx.deny(); flash("ONE LOAN OR PLAN AT A TIME"); return; }
    const have = [...bagRef.current];
    const pledge: string[] = [];
    for (const it of items) { const i = have.indexOf(it); if (i >= 0) { pledge.push(it); have.splice(i, 1); } }
    const pv = pledge.reduce((s, n) => s + (COLLATERAL_VALUE[n] ?? 0), 0);
    if (amount > loanLimit(creditRef.current, pv)) { sfx.deny(); flash("OVER YOUR LIMIT"); return; }
    const p = enrollPlan(amount, securedApr(aprNow(creditRef.current), pv), term, Date.now());
    if (!p) return;
    setPlan({ ...p, loan: true });
    setBag(have);
    setBank((b) => ({ ...b, pledged: [...b.pledged, ...pledge] }));
    // a set-up fee comes off the top
    const fee = Math.ceil(amount * LOAN_FEE);
    setCashFiat((v) => v + amount - fee);
    sfx.coin();
    flash(`LOAN · +ƒ${(amount - fee).toLocaleString()} · ƒ${fee} SET-UP FEE · ${term} HOURLY PAYMENTS${pledge.length ? " · SECURED" : ""}`);
  }, [flash]);
  const applyCard = useCallback(() => {
    if (atWar(standingRef.current.suits)) { sfx.deny(); flash("BANCO OMBRA DOES NOT ISSUE CARDS TO VIOLENT COMPETITORS"); return; }
    const lim = cardOffer(creditRef.current);
    if (!lim || bankRef.current.card) { sfx.deny(); return; }
    setBank((b) => ({ ...b, card: { limit: lim, balance: 0, secured: false, deposit: 0, lastPaidAt: Date.now() } }));
    sfx.coin(); flash(`BANCO OMBRA CARD · LIMIT ƒ${lim.toLocaleString()}`);
  }, [flash]);
  const securedCard = useCallback((deposit: number) => {
    if (bankRef.current.card || moneyRef.current.cash < deposit) { sfx.deny(); return; }
    setCashFiat((v) => v - deposit);
    setBank((b) => ({ ...b, card: { limit: deposit, balance: 0, secured: true, deposit, lastPaidAt: Date.now() } }));
    sfx.coin(); flash(`SECURED CARD · LIMIT ƒ${deposit} · PAY IT DOWN TO BUILD CREDIT`);
  }, [flash]);
  const payCard = useCallback(() => {
    const c = bankRef.current.card;
    if (!c || c.balance <= 0) return;
    const m = moneyRef.current;
    const split = splitCharge(c.balance, m.cash, m.bank);
    const paid = split.fromCash + split.fromBank;
    if (paid <= 0) { sfx.deny(); return; }
    setCashFiat(m.cash - split.fromCash); setBankFiat(m.bank - split.fromBank);
    const left = Math.round((c.balance - paid) * 100) / 100;
    setBank((b) => ({ ...b, card: b.card ? { ...b.card, balance: left, lastPaidAt: Date.now() } : b.card }));
    sfx.pay();
    if (left <= 0) { setCreditScore((v) => Math.min(850, v + 5)); flash("CARD PAID OFF · CREDIT +5"); } else flash(`CARD · ƒ${left.toFixed(2)} LEFT`);
  }, [flash]);
  /** Drop something where you stand: it lies on the floor until someone picks it up. */
  const dropItem = useCallback((where: "hand" | "case", index: number) => {
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
    if (!w || !me) return;
    let name: string | null = null;
    if (where === "hand") {
      if (index < 2) { const key = index === 0 ? "primary" : "secondary"; name = pocketRef.current[key]; if (name) setPocketItems({ ...pocketRef.current, [key]: null }); }
      else { name = extraRef.current[index - 2] ?? null; if (name) setExtra((e) => e.map((v, i) => (i === index - 2 ? null : v))); }
    } else { name = bagRef.current[index] ?? null; if (name) setBag((b) => b.filter((_, i) => i !== index)); }
    if (!name) return;
    const id = litterId(name);
    w.props.set(id, { id, kind: "item", sprite: "litter", x: Math.round(me.x), y: Math.round(me.y), solid: false, interaction: "pickup" });
    sfx.click();
    flash(`${name} · DROPPED`);
  }, [flash]);
  // tower life follows the clock: every 15 seconds people start or end breaks, shifts change, couriers come up
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, spots = lifeSpotsRef.current;
      if (w && spots) syncTowerLife(w, spots, new Date());
      if (w && homesRef.current.length) syncHomeLife(w, homesRef.current, new Date());
    }, 15000);
    return () => window.clearInterval(t);
  }, []);
  /** Crew work pays off a sentence first, then Banco Ombra debt on the detail; returns the notice, or null when off duty. */
  const creditWork = useCallback((amount: number, what: string): string | null => {
    const d = loadDetail();
    if (!d || !onDetail(d, Date.now())) return null;
    const owed = sentenceLeft(d);
    if (owed > 0) {
      const left = Math.max(0, owed - amount);
      const next = { ...d, lastWork: Date.now(), paid: d.paid + Math.min(amount, owed), sentence: left };
      saveDetail(left > 0 || moneyRef.current.debt > 0 ? next : null);
      return left > 0 ? `${what} · SENTENCE −ƒ${Math.min(amount, owed)} · ƒ${Math.ceil(left)} TO SERVE` : `${what} · SENTENCE SERVED · SECURITY HANDS BACK YOUR ELEVATOR PASS`;
    }
    if (moneyRef.current.debt <= 0) { saveDetail(null); return null; }
    const off = Math.min(amount, moneyRef.current.debt), left = Math.max(0, moneyRef.current.debt - off);
    setDebtFiat(left);
    saveDetail(left > 0 ? { ...d, lastWork: Date.now(), paid: d.paid + off } : null);
    return left > 0 ? `${what} · −ƒ${off} DEBT · ƒ${Math.ceil(left)} TO GO` : `${what} · DEBT CLEARED · YOU'RE OFF THE DETAIL`;
  }, []);

  const creditWorkRef = useRef<typeof creditWork | null>(null);
  creditWorkRef.current = creditWork;
  // picking pockets: sneak up and press F on anyone who is not behind a counter or in uniform
  const reportRef = useRef<Report | null>(null);
  const pickedRef = useRef<Set<string>>(new Set());
  const pickPocket = useCallback((targetId: string, bonus = 0) => {
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID), t = w?.entities.get(targetId);
    if (!w || !me || !t) return;
    if (Math.hypot(t.x - me.x, t.y - me.y) > PICK_REACH) { flash("GET CLOSER"); return; }
    if (pickedRef.current.has(targetId)) { flash("NOTHING LEFT IN THAT POCKET"); return; }
    pickedRef.current.add(targetId);
    const st = statsRef.current;
    const amount = takeOf(carried(targetId), st.hands ?? 0);
    setCashFiat((v) => v + amount);
    const victimName = ROSTER.find((n) => lifeId(n.id) === targetId)?.name ?? t.displayName ?? "someone";
    if (Math.random() >= Math.max(0.05, noticeOdds(st.stealth ?? 0, st.hands ?? 0) - bonus)) { sfx.click(); flash(`ƒ${amount} · CLEAN`); return; }
    // felt it: they turn round; anyone who saw may go and find security
    t.pauseTicks = 60 * 4; t.hostileTo = undefined;
    sfx.deny(); flash(`ƒ${amount} · ${victimName.split(" ")[0].toUpperCase()} FELT THAT`);
    addDeed({ id: `theft-${targetId}-${Date.now()}`, kind: "theft", victim: isLifeId(targetId) ? targetId.slice(5) : undefined, victimName, at: Date.now(), seen: true });
    tell(mindsRef.current, targetId.replace(/^life:/, ""), { id: `pick-${Date.now()}`, about: "player", text: "Someone went through my pockets in the lobby. New face. Watch yours.", kind: "scandal", negative: true });
    if (reportRef.current) return;
    const seen = [...w.entities.values()].find((e) => e.id !== targetId && e.id !== PLAYER_ID && e.npcRole !== "security" && (e.downTicks ?? 0) === 0 && Math.hypot(e.x - me.x, e.y - me.y) <= WITNESS_SIGHT && Math.random() < SEE_ODDS);
    if (!seen) return;
    const witnessName = ROSTER.find((n) => lifeId(n.id) === seen.id)?.name ?? seen.displayName ?? "A witness";
    reportRef.current = { witnessId: seen.id, witnessName, victimName, amount, floor: w.floor.id, at: Date.now(), stage: "walking" };
  }, [flash]);

  // [SIMPLE] stealing as a turn: the choice and its odds laid out (LiftPanel)
  const [lift, setLift] = useState<{ id: string; name: string; distracted: boolean; log: string | null } | null>(null);
  const cineFoeRef = useRef<{ id: string; until: number } | null>(null);
  const openLiftRef = useRef<((id: string) => void) | null>(null);
  openLiftRef.current = (id: string) => {
    const t = worldRef.current?.entities.get(id); if (!t) return;
    if (pickedRef.current.has(id)) { flash("NOTHING LEFT IN THAT POCKET"); return; }
    const name = ROSTER.find((n) => lifeId(n.id) === id)?.name ?? t.displayName ?? "someone";
    setLift({ id, name, distracted: false, log: null });
  };
  const liftMove = useCallback((m: LiftMove) => {
    const l = lift; if (!l) return;
    if (m === "leave") { setLift(null); return; }
    if (m === "lift") { setLift(null); pickPocket(l.id, l.distracted ? 0.2 : 0); return; }
    // distract: most of the time they glance away (+20% clean); otherwise they clock you and the moment is gone
    if (Math.random() < 0.7) { sfx.click(); setLift({ ...l, distracted: true, log: `${l.name.split(" ")[0]} glances away.` }); }
    else { pickedRef.current.add(l.id); sfx.deny(); setLift(null); flash(`${l.name.split(" ")[0].toUpperCase()} IS WATCHING YOU NOW`); }
  }, [lift, pickPocket, flash]);
  // the witness walks to the nearest guard; the guard then walks to you
  useEffect(() => {
    const t = window.setInterval(() => {
      const r = reportRef.current, w = worldRef.current, me = w?.entities.get(PLAYER_ID);
      if (!r || !w || !me) return;
      // left the floor, or ten minutes went by: nobody follows it up
      if (w.floor.id !== r.floor || Date.now() - r.at > 10 * 60_000) { reportRef.current = null; return; }
      const guards = [...w.entities.values()].filter((e) => e.npcRole === "security" && (e.downTicks ?? 0) === 0);
      if (!guards.length) { reportRef.current = null; return; }
      if (r.stage === "walking") {
        const wit = w.entities.get(r.witnessId);
        if (!wit) { reportRef.current = null; return; }
        const g = guards.reduce((a, b) => (Math.hypot(a.x - wit.x, a.y - wit.y) <= Math.hypot(b.x - wit.x, b.y - wit.y) ? a : b));
        if (Math.hypot(g.x - wit.x, g.y - wit.y) <= REPORT_REACH) { r.stage = "coming"; flash(`${r.witnessName.split(" ")[0].toUpperCase()} IS TALKING TO SECURITY`); return; }
        wit.npcWaypoints = [{ x: Math.round(g.x), y: Math.round(g.y) }]; wit.npcWaypointIndex = 0; wit.pauseTicks = 0;
        return;
      }
      const g = guards.reduce((a, b) => (Math.hypot(a.x - me.x, a.y - me.y) <= Math.hypot(b.x - me.x, b.y - me.y) ? a : b));
      if (Math.hypot(g.x - me.x, g.y - me.y) <= 2.5) {
        reportRef.current = null; g.pauseTicks = 60 * 30;
        openDialogue("security", { witness: r.witnessName.split(" ")[0], victim: r.victimName.split(" ")[0], amount: String(r.amount), pick: String(r.amount) }, "accused");
        return;
      }
      g.npcWaypoints = [{ x: Math.round(me.x), y: Math.round(me.y) }]; g.npcWaypointIndex = 0; g.pauseTicks = 0;
    }, 1000);
    return () => window.clearInterval(t);
  }, [flash, openDialogue]);

  // the wallet lifter: brushing past him costs a little cash, at most once an hour; security in sight stops it on the spot
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      const me = w?.entities.get(PLAYER_ID);
      if (!w || !me) return;
      const thief = [...w.entities.values()].find((e) => (e.lifeSig === "jobless:crook" || e.lifeSig === "camp:thief") && Math.hypot(e.x - me.x, e.y - me.y) <= LIFT_REACH);
      if (!thief || Math.hypot(thief.x - me.x, thief.y - me.y) > LIFT_REACH) return;
      const now = Date.now();
      if (!canLift(loadTheft(), now) || moneyRef.current.cash < 20) return;
      const amount = liftAmount(moneyRef.current.cash);
      const name = ROSTER.find((n) => lifeId(n.id) === thief.id)?.name ?? thief.displayName ?? "Someone";
      // not enough security to stop them all: with camps in the lobby, a guard in sight only sometimes steps in
      const guard = Math.random() < guardOdds(campsRef.current) ? [...w.entities.values()].find((e) => e.npcRole === "security" && Math.hypot(e.x - thief.x, e.y - thief.y) <= SECURITY_SIGHT) : undefined;
      if (guard) {
        // seen: security steps in before the money leaves your pocket
        saveTheft({ at: now, amount: 0, thiefId: thief.id, thiefName: name, settled: true });
        thief.npcWaypoints = [{ x: thief.x, y: thief.y }]; thief.leaveAtEnd = true;
        flash(`SECURITY · CAUGHT ${name.toUpperCase()} WITH HIS HAND IN YOUR POCKET`);
        return;
      }
      setCashFiat((v) => Math.max(0, v - amount));
      saveTheft({ at: now, amount, thiefId: thief.id, thiefName: name, settled: false });
      if (Math.random() < noticeChance(statsRef.current.stealth ?? 0)) { sfx.deny(); flash(`YOUR POCKET FEELS LIGHTER · ƒ${amount} GONE · TELL SECURITY`); }
    }, 1000);
    return () => window.clearInterval(t);
  }, [flash]);
  // people drop litter: a new piece every few minutes near the lounges and benches, up to a cap per floor
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      if (!w) return;
      const litter = [...w.props.values()].filter((p) => p.id.startsWith("litter-"));
      if (litter.length >= LITTER_CAP) return;
      const seats = floorData.restSeats ?? [];
      if (!seats.length) return;
      const s = seats[Math.floor(Math.random() * seats.length)];
      const x = s.x + (Math.random() < 0.5 ? -2 : 2), y = s.y + (Math.random() < 0.5 ? -1 : 1);
      if (!isWorldWalkable(w, x, y)) return;
      const id = litterId(TRASH_ITEM);
      w.props.set(id, { id, kind: "item", sprite: "litter", x, y, solid: false, interaction: "pickup" });
    }, LITTER_EVERY_MS);
    return () => window.clearInterval(t);
  }, [floorData]);
  // camps (user, Dec 17): refugees from outside make camps round fire barrels when the building is neglected, and
  // thieves work out of them. Same for everyone, from the care of the last seven days; gone when care comes back.
  const campsRef = useRef(0);
  const campsSeenFloor = useRef("");
  useEffect(() => {
    const w = worldRef.current;
    if (!w) return;
    const day = dayOf(Date.now());
    const camps = floorCamps(floorId, campCount(care, neglectDays(day)));
    // the building cared for again: security moves a camp on (user, Dec 17)
    if (campsRef.current > camps && campsSeenFloor.current === floorId) flash(camps === 0 ? "SECURITY CLEARED THE LAST CAMP ON THIS FLOOR" : "SECURITY MOVED A CAMP ON");
    campsSeenFloor.current = floorId;
    campsRef.current = camps;
    for (const id of [...w.props.keys()]) if (id.startsWith("camp-")) { const k = Number(id.split("-")[1]); if (k >= camps) w.props.delete(id); }
    for (const id of [...w.entities.keys()]) if (id.startsWith("refugee-") || id.startsWith("thief-")) { const k = Number(id.split("-")[1]); if (id.startsWith("refugee-") ? k >= camps : k >= thiefCount(camps)) w.entities.delete(id); }
    for (let k = 0; k < camps; k++) {
      const c = CAMP_SPOTS[k];
      if (!isWorldWalkable(w, c.x, c.y)) continue;
      const put = (id: string, sprite: string, x: number, y: number, solid: boolean) => { if (!w.props.has(id) && isWorldWalkable(w, x, y)) w.props.set(id, { id, kind: "camp", sprite, x, y, solid }); };
      put(`camp-${k}-barrel`, "barrel-fire", c.x, c.y, true);
      put(`camp-${k}-tent`, "tent", c.x + 3, c.y - 2, true);
      put(`camp-${k}-bed-a`, "bedroll", c.x - 3, c.y + 1, false);
      put(`camp-${k}-bed-b`, "bedroll", c.x + 2, c.y + 2, false);
      for (const r of campPeople(k)) if (!w.entities.has(r.id) && isWorldWalkable(w, r.x, r.y)) { const e = createNpc(r.id, r.name, "visitor", r.x, r.y, [{ x: r.x, y: r.y }]); e.lifeSig = "camp:refugee"; w.entities.set(r.id, e); }
    }
    // thieves drift from camp to camp
    for (let k = 0; k < thiefCount(camps); k++) {
      const id = `thief-${k}`;
      if (w.entities.has(id)) continue;
      const route = CAMP_SPOTS.slice(0, camps).map((c) => ({ x: c.x + 1, y: c.y + 3 })).filter((p) => isWorldWalkable(w, p.x, p.y));
      if (!route.length) continue;
      const start = route[k % route.length];
      const e = createNpc(id, ["Vex", "Moth", "Crane", "Silk"][k % 4], "visitor", start.x, start.y, [...route.slice(k % route.length), ...route.slice(0, k % route.length)]);
      e.lifeSig = "camp:thief";
      w.entities.set(id, e);
    }
  }, [floorData, care, floorId]);
  // B1, the dock (user, Dec 17): trucks back into the bays on the real clock and leave again; their drivers stand by
  // them, permitted visitors come in at the gate, show their permit at the booth and walk the yard and the hall.
  // The same trucks and faces for everyone (data/shipments.ts). When a truck pulls in, the shops' stock follows.
  // B2 to B6 (data/basements.ts): each floor's departments are staffed by the roster people on shift now, walking
  // between their own rooms (security on B2 patrols as security). The same people for everyone, by the real clock.
  useEffect(() => {
    if (!isLowerBasement(floorId)) return;
    const base = floorId;
    const sync = () => {
      const w = worldRef.current;
      if (!w) return;
      const hour = new Date().getHours();
      const want = new Map<string, { n: (typeof ROSTER)[number]; unit: string }>();
      for (const unit of BASEMENT_PLAN[base].units) for (const n of ROSTER) if (n.unitId === unit && isWorking(n, hour) && !HIRED.has(n.id) && !DEAD.has(n.id) && want.size < 40) want.set(lifeId(n.id), { n, unit });
      for (const [id, e] of [...w.entities]) if (e.lifeSig?.startsWith("basement") && !want.has(id)) w.entities.delete(id);
      let k = 0;
      for (const [id, { n, unit }] of want) {
        k++;
        if (w.entities.has(id)) continue;
        const rooms = unitRooms(base, unit);
        const pts = [0, 1, 2].map((j) => rooms[(k + j * 3) % rooms.length]).map((r) => ({ x: Math.floor((r.x0 + r.x1) / 2) + ((k % 5) - 2) * 2, y: Math.floor((r.y0 + r.y1) / 2) + ((k % 3) - 1) * 3 })).filter((p) => isWorldWalkable(w, p.x, p.y));
        const start = pts[0] ?? nearestWalkable(w, BASEMENT_EXIT.x, BASEMENT_EXIT.y + 4, 8);
        if (!start) continue;
        const role = unit.endsWith("security") || unit.endsWith("jail") ? "security" : "builder";
        const e = createNpc(id, n.name, role, start.x, start.y, pts.length ? pts : [start]);
        e.restsAtStops = true;
        e.lifeSig = `basement:${rooms[k % rooms.length].name}`;
        w.entities.set(id, e);
      }
    };
    sync();
    const t = window.setInterval(sync, 60_000);
    return () => window.clearInterval(t);
  }, [floorData, floorId]);
  // the tunnels (data/tunnels.ts): the hidden people round their fires, and two thieves working the dark
  useEffect(() => {
    const w = worldRef.current;
    if (floorId !== TUNNEL_FLOOR || !w) return;
    for (const h of HIDDEN) if (!w.entities.has(h.id)) { const e = createNpc(h.id, h.name, "visitor", h.x, h.y, [{ x: h.x, y: h.y }]); e.lifeSig = "tunnel:hidden"; w.entities.set(h.id, e); }
    for (const t of PROWLERS) if (!w.entities.has(t.id)) { const e = createNpc(t.id, t.name, "visitor", t.route[0].x, t.route[0].y, [...t.route]); e.lifeSig = "camp:thief"; w.entities.set(t.id, e); }
  }, [floorData, floorId]);
  const dockTrucksSeen = useRef(new Set<string>());
  useEffect(() => {
    if (floorId !== DOCK_FLOOR) return;
    const sync = () => {
      const w = worldRef.current;
      if (!w) return;
      const now = Date.now();
      const trucks = trucksAt(now);
      const live = new Set(trucks.map((t) => `truck-bay-${t.bay}`));
      const before = [...w.props.keys()].filter((id) => id.startsWith("truck-bay-")).sort().join();
      for (const id of [...w.props.keys()]) if (id.startsWith("truck-bay-") && !live.has(id)) w.props.delete(id);
      for (const t of trucks) {
        const id = `truck-bay-${t.bay}`, b = BAYS[t.bay];
        if (!w.props.has(id)) w.props.set(id, { id, kind: "truck", sprite: "truck", x: b.x, y: b.y, solid: true });
        if (!dockTrucksSeen.current.has(t.id)) { dockTrucksSeen.current.add(t.id); if (dockTrucksSeen.current.size > 1) { sfx.lift(); flash(`BAY ${t.bay + 1} · ${t.carrier.name} IN FROM ${t.from.toUpperCase()}`); } }
      }
      if ([...w.props.keys()].filter((id) => id.startsWith("truck-bay-")).sort().join() !== before) invalidateCollision(w);
      if (!w.entities.has("dock-officer")) w.entities.set("dock-officer", createNpc("dock-officer", "Dock Officer", "security", PERMIT_BOOTH.x, PERMIT_BOOTH.y - 2, [{ x: PERMIT_BOOTH.x, y: PERMIT_BOOTH.y - 2 }]));
      const here = outsidersAt(now);
      const ids = new Set(here.map((o) => o.id));
      for (const id of [...w.entities.keys()]) if (id.startsWith("outsider-") && !ids.has(id)) w.entities.delete(id);
      here.forEach((o: Outsider, k) => {
        if (w.entities.has(o.id)) return;
        const route: Array<{ x: number; y: number }> = [];
        if (o.role === "DRIVER" && o.bay !== undefined) { const b = BAYS[o.bay]; route.push({ x: b.x + 3, y: b.y - 4 }, { x: b.x + 3, y: b.y - 1 }); }
        else route.push({ x: PERMIT_BOOTH.x + 2, y: PERMIT_BOOTH.y - 2 }, { x: 108 + ((k * 23) % 60) - 30, y: 130 + ((k * 17) % 40) }, { x: 108 + ((k * 31) % 140) - 70, y: 21 }, { x: 108, y: 100 });
        const start = isWorldWalkable(w, GATE_IN.x, GATE_IN.y) ? GATE_IN : route[0];
        const e = createNpc(o.id, o.name, "visitor", start.x + (k % 3) - 1, start.y, route.filter((p) => isWorldWalkable(w, p.x, p.y)));
        e.lifeSig = "dock:outsider";
        w.entities.set(o.id, e);
      });
    };
    sync();
    const t = window.setInterval(sync, 5000);
    return () => window.clearInterval(t);
  }, [floorData, floorId, flash]);
  // the family's table on floor 09: the lieutenant and two of his men; at war, the men come for you
  useEffect(() => {
    const w = worldRef.current;
    if (!w || floorId !== FAMILY_FLOOR) return;
    const t = FAMILY_TABLE;
    const put = (id: string, sprite: string, x: number, y: number, solid: boolean) => { if (!w.props.has(id) && isWorldWalkable(w, x, y)) w.props.set(id, { id, kind: "family", sprite, x, y, solid }); };
    put("family-table", "table-low", t.x, t.y, true);
    put("family-chair-w", "chair-south", t.x - 2, t.y, true);
    put("family-chair-e", "chair-south", t.x + 2, t.y, true);
    put("family-lamp", "floorlamp", t.x + 4, t.y - 2, true);
    for (const m of FAMILY_MEMBERS) {
      if (w.entities.has(m.id)) continue;
      const x = t.x + m.dx, y = t.y + m.dy;
      if (!isWorldWalkable(w, x, y)) continue;
      const e = createNpc(m.id, m.name, "visitor", x, y, [{ x, y }]);
      if (m.role === "guard" && atWar(standingRef.current.yakuza)) { e.hostileTo = PLAYER_ID; e.fightTicks = 200; }
      w.entities.set(m.id, e);
    }
  }, [floorData, floorId]);
  // the family's dealers (data/drugs.ts): one by the family's table at any hour, two in the lobby's back walkways after dark
  useEffect(() => {
    const spots = floorId === FAMILY_FLOOR ? [{ id: "dealer-09", x: FAMILY_TABLE.x + 8, y: FAMILY_TABLE.y + 3 }] : floorId === "01" ? [{ id: "dealer-01w", x: X(40), y: Y(70) }, { id: "dealer-01e", x: X(188), y: Y(150) }] : [];
    const place = () => {
      const w = worldRef.current;
      if (!w) return;
      const out = floorId === FAMILY_FLOOR || dealerOut(new Date().getHours());
      for (const sp of spots) {
        const has = w.entities.get(sp.id);
        if (!out) { if (has) w.entities.delete(sp.id); continue; }
        const who = dealerAt(sp.id, new Date());
        if (has && has.displayName === who.name) continue;
        if (has) w.entities.delete(sp.id);
        let at: { x: number; y: number } | null = null;
        for (let r = 0; r <= 4 && !at; r++) for (let dx = -r; dx <= r && !at; dx++) for (let dy = -r; dy <= r && !at; dy++) if (isWorldWalkable(w, sp.x + dx, sp.y + dy)) at = { x: sp.x + dx, y: sp.y + dy };
        if (!at) continue;
        w.entities.set(sp.id, createNpc(sp.id, dealerAt(sp.id, new Date()).name, "visitor", at.x, at.y, [at]));
      }
    };
    place();
    const t = window.setInterval(place, 60_000);
    return () => window.clearInterval(t);
  }, [floorData, floorId]);
  // withdrawal: hooked and two hours without, the hearts drain slowly until a dose or a day clean
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!inWithdrawal(loadHabit(), Date.now())) return;
      staminaRef.current = Math.max(1, staminaRef.current - 1); setStamina(staminaRef.current);
      flash("WITHDRAWAL · SHAKING · A DAY CLEAN AND IT PASSES");
    }, 10 * 60_000);
    return () => window.clearInterval(t);
  }, [flash]);
  // limping (body follow-up): hurt legs or feet slow your walk (1 / legFactor), never while riding or on a speed perk
  const limpPaceRef = useRef(0);
  useEffect(() => {
    const t = window.setInterval(() => {
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (!me || ridingRef.current) return;
      // carrying more than you have room for (user, Dec 22: hands, pockets, a briefcase and a suitcase) slows you too
      const pk = pocketRef.current;
      const over = packCarry(bagRef.current, boardsFor([pk.primary, pk.secondary, ...extraRef.current, ...bagRef.current])).over.length;
      const leg = 1 / legFactor(bodyRef.current);
      const want = Math.round(leg * (over > 0 ? 1.4 : 1) * 100) / 100;
      const limping = want > 1.02;
      if (limping && (me.pace === 1 || me.pace === limpPaceRef.current)) {
        if (me.pace !== want) { if (!limpPaceRef.current) flash(over > 0 && leg <= 1.02 ? "OVERLOADED · TOO MUCH TO CARRY · DROP SOMETHING OR BUY A BAG AT LAST & LEATHER" : "LIMPING · YOUR LEG SLOWS YOU DOWN · A SPLINT FROM THE CLINIC HELPS"); me.pace = want; }
        limpPaceRef.current = want;
      } else if (!limping && limpPaceRef.current && me.pace === limpPaceRef.current) { me.pace = 1; limpPaceRef.current = 0; }
    }, 1000);
    return () => window.clearInterval(t);
  }, [flash]);
  // busts: holding a black-market drug in hand within 3 tiles of security gets it taken and fined (once per 10 min)
  const lastBustRef = useRef(0);
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
      if (!w || !me || Date.now() - lastBustRef.current < 10 * 60_000) return;
      const pk = pocketRef.current;
      const slot = pk.primary && drugByName(pk.primary) ? "primary" : pk.secondary && drugByName(pk.secondary) ? "secondary" : null;
      if (!slot) return;
      const guard = [...w.entities.values()].find((e) => e.npcRole === "security" && Math.hypot(e.x - me.x, e.y - me.y) <= 3);
      if (!guard) return;
      lastBustRef.current = Date.now();
      const what = pk[slot] as string;
      setPocketItems({ ...pk, [slot]: null });
      const fine = atCost(BUST_FINE);
      const m = moneyRef.current;
      const bill = splitCharge(fine, m.cash, m.bank);
      setCashFiat(m.cash - bill.fromCash); setBankFiat(m.bank - bill.fromBank); setDebtFiat(m.debt + bill.toDebt);
      setStanding((st) => ({ ...st, suits: Math.max(-100, st.suits - 5), yakuza: Math.min(100, st.yakuza + 2) }));
      sfx.deny();
      flash(`BUSTED · SECURITY TOOK THE ${what} · ƒ${fine} FINE${bill.toDebt > 0 ? " · THE REST ON BANCO OMBRA DEBT" : ""}`);
    }, 2000);
    return () => window.clearInterval(t);
  }, [flash]);
  // the family's loan: late, and you are at war with them
  useEffect(() => {
    const t = window.setInterval(() => {
      const loan = loadFamilyLoan();
      if (!loan || !overdue(loan, Date.now()) || loan.punished) return;
      saveFamilyLoan({ ...loan, punished: true });
      setStanding((s) => ({ ...s, yakuza: Math.min(s.yakuza, -65) }));
      sfx.deny(); flash("YOU ARE LATE WITH THE FAMILY'S MONEY · YOU ARE NOT A CUSTOMER ANY MORE");
    }, 60_000);
    return () => window.clearInterval(t);
  }, [flash]);
  // standing at a camp fire warms you: a little heart back every twenty seconds while you stay
  useEffect(() => {
    let lastWarm = 0;
    const t = window.setInterval(() => {
      const w = worldRef.current;
      const me = w?.entities.get(PLAYER_ID);
      if (!w || !me) return;
      const near = [...w.props.values()].some((p) => (p.sprite === "barrel-fire" || p.sprite === "campfire") && Math.hypot(p.x - me.x, p.y - me.y) <= FIRE_REACH);
      if (!near || Date.now() - lastWarm < FIRE_WARMTH.seconds * 1000) return;
      lastWarm = Date.now();
      startRegen(FIRE_WARMTH);
      flash(`THE FIRE'S WARMTH · +${FIRE_WARMTH.pointsPerSec} PTS/S`);
    }, 1000);
    return () => window.clearInterval(t);
  }, [flash, startRegen]);
  // the yakuza enforcer (user, Dec 17): the family comes for the criminal and the connected (a record on file, or a
  // building crew post). He steps out of an elevator, walks up and makes his offer: pay, work for them, or refuse.
  const yakuzaNextAt = useRef(Date.now() + 10 * 60_000);
  const yakuzaBeaten = useRef(false);
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      const me = w?.entities.get(PLAYER_ID);
      if (!w || !me || rideRef.current) return;
      let e = w.entities.get(YAKUZA_ID);
      if (e?.leaving) { const exit = carExit("E1"); if (Math.abs(e.x - exit.x) + Math.abs(e.y - exit.y) <= 1) w.entities.delete(YAKUZA_ID); return; }
      if (e && (e.downTicks ?? 0) > 0 && !yakuzaBeaten.current) { yakuzaBeaten.current = true; moveStanding(STANDING_EVENTS.beatEnforcer); flash("YOU PUT THE FAMILY'S MAN ON THE FLOOR · THEY WILL REMEMBER"); }
      if (e?.hostileTo) return;
      const want = yakuzaTarget(loadRecord().offenses, !!crewPostRef.current, standingRef.current) && Date.now() >= yakuzaNextAt.current;
      if (!want) return;
      if (!e) {
        const start = carExit("E1");
        e = createNpc(YAKUZA_ID, "The Family's Man", "visitor", start.x, start.y, [{ x: me.x, y: me.y }]);
        w.entities.set(YAKUZA_ID, e);
        yakuzaBeaten.current = false;
      }
      e.npcWaypoints = [{ x: me.x, y: me.y }]; e.npcWaypointIndex = 0;
      if (Math.abs(e.x - me.x) + Math.abs(e.y - me.y) <= 4 && atWar(standingRef.current.yakuza)) {
        // at war with the family: no offer, just muscle
        e.hostileTo = PLAYER_ID; e.fightTicks = 240;
        flash("THE FAMILY'S MAN · NO TALKING THIS TIME");
        yakuzaNextAt.current = Date.now() + enforcerEveryMs(standingRef.current);
        return;
      }
      if (Math.abs(e.x - me.x) + Math.abs(e.y - me.y) <= 2 && !panelRef.current) {
        const m = moneyRef.current;
        const why = loadRecord().offenses > 0 ? "you have a record with security, and that makes you ours to look after" : "you work a building crew, and connected people get noticed";
        openDialogue("yakuza", { why, fee: String(protectionFee(m.cash, m.bank)), jobpay: String(YAKUZA_JOB_PAY), blackpay: String(BLACKMAIL_PAY) });
        yakuzaNextAt.current = Date.now() + 10 * 60_000; // if you walk off, he tries again later
      }
    }, 1500);
    return () => window.clearInterval(t);
  }, [flash, moveStanding, openDialogue]);
  // NPCs look after their own (user, Dec 22, the Defilade clip; data/rescue.ts): someone knocked down is reached by
  // the person who cares most nearby, who kneels and gets them up; their own errand resumes afterwards
  const rescueRef = useRef(new Map<string, { by: string; bond: Exclude<Bond, null>; kneelAt?: number; saved?: { wp: Array<{ x: number; y: number }>; i: number } }>());
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      if (!w) return;
      const all = [...w.entities.values()];
      const R = rescueRef.current;
      const bond = (a: string, b: string): Bond => {
        const tie = a.startsWith("life:") && b.startsWith("life:") ? tieBetween(a.slice(5), b.slice(5)) : null;
        if (tie === "family" || tie === "friend") return tie;
        const ua = unitOfId(a), ub = unitOfId(b);
        return ua && ua === ub ? "coworker" : null;
      };
      const release = (downId: string) => {
        const job = R.get(downId); R.delete(downId);
        const r = job && w.entities.get(job.by);
        if (r && job?.saved) { r.npcWaypoints = job.saved.wp; r.npcWaypointIndex = job.saved.i; r.npcPath = []; r.pace = undefined; }
      };
      for (const [downId, job] of R) {
        const v = w.entities.get(downId), r = w.entities.get(job.by);
        if (!v || !r || v.dead || r.dead || (r.downTicks ?? 0) > 0 || r.hostileTo || (v.downTicks ?? 0) === 0) { release(downId); continue; }
        const near = Math.max(Math.abs(r.x - v.x), Math.abs(r.y - v.y)) <= 1;
        if (!near) { if (!r.npcPath?.length) { r.npcWaypoints = [{ x: v.x + (r.x < v.x ? -1 : 1), y: v.y }]; r.npcWaypointIndex = 0; r.npcPath = []; r.pauseTicks = 0; } continue; }
        if (!job.kneelAt) {
          job.kneelAt = Date.now(); r.workUntil = Date.now() + RESCUE_KNEEL_MS; r.pauseTicks = 60 * 5;
          r.facing = Math.abs(v.x - r.x) >= Math.abs(v.y - r.y) ? (v.x > r.x ? "e" : "w") : (v.y > r.y ? "s" : "n");
        } else if (Date.now() - job.kneelAt >= RESCUE_KNEEL_MS) {
          v.downTicks = 0; v.hp = Math.max(v.hp ?? 0, 6);
          sayOver(v.id, RESCUE_LINES[job.bond][1], 3000);
          release(downId);
        }
      }
      const busyIds = new Set([...R.values()].map((j) => j.by));
      for (const v of all) {
        if (v.kind !== "npc" || v.dead || (v.downTicks ?? 0) <= 0 || R.has(v.id) || v.petKind) continue;
        if (all.some((e) => e.hostileTo === v.id && !e.dead && (e.downTicks ?? 0) === 0)) continue; // not while the fight goes on
        const pick = pickRescuer(v, all.filter((e) => e.kind === "npc" && !e.petKind).map((e) => ({ id: e.id, x: e.x, y: e.y, security: e.npcRole === "security", busy: busyIds.has(e.id) || !!e.dead || (e.downTicks ?? 0) > 0 || !!e.hostileTo || !!e.leaving || e.pose === "sit" })), bond);
        if (!pick) continue;
        const r = w.entities.get(pick.id)!;
        R.set(v.id, { by: r.id, bond: pick.bond, saved: { wp: r.npcWaypoints ?? [], i: r.npcWaypointIndex ?? 0 } });
        busyIds.add(r.id);
        r.npcWaypoints = [{ x: v.x + (r.x < v.x ? -1 : 1), y: v.y }]; r.npcWaypointIndex = 0; r.npcPath = []; r.pauseTicks = 0; r.pace = 0.6;
        sayOver(r.id, RESCUE_LINES[pick.bond][0], 3000);
      }
    }, 500);
    return () => window.clearInterval(t);
  }, [floorId]);
  // pets (user, Dec 22): today's strays wait in the lobby's quiet corners, and your companion trots at your heel on
  // every floor (data/pets.ts)
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
      if (!w || !me) return;
      const c = loadCompanion() as (ReturnType<typeof loadCompanion> & { stray?: string }) | null;
      if (floorId === "01") {
        const spots = [[40, 60], [40, 100], [40, 150], [188, 60], [188, 100], [188, 150], [60, 200], [168, 200]].map(([x, y]) => ({ x: X(x), y: Y(y) })).filter((q) => isWorldWalkable(w, q.x, q.y));
        for (const st of straysToday(dayOf(Date.now()), spots)) {
          if (w.entities.has(st.id) || c?.stray === st.id) continue;
          const pts = [{ x: st.x, y: st.y }, { x: st.x + 2, y: st.y }, { x: st.x, y: st.y + 2 }].filter((q) => isWorldWalkable(w, q.x, q.y));
          const e = createNpc(st.id, "A Stray", "visitor", st.x, st.y, pts.length ? pts : [{ x: st.x, y: st.y }]);
          e.petKind = petKind(st.breed); e.standoffDone = true; e.pace = 1.3;
          w.entities.set(st.id, e);
        }
      }
      let p = w.entities.get(COMPANION_ID);
      if (!c) { if (p) w.entities.delete(COMPANION_ID); return; }
      const s = heelSpot(me), ok = isWorldWalkable(w, s.x, s.y);
      if (!p) {
        p = createNpc(COMPANION_ID, c.name, "visitor", ok ? s.x : me.x, ok ? s.y : me.y, [{ x: me.x, y: me.y }]);
        p.petKind = petKind(breedOf(c.breed)); p.standoffDone = true;
        w.entities.set(COMPANION_ID, p);
      }
      const far = Math.max(Math.abs(p.x - me.x), Math.abs(p.y - me.y));
      if (far > 20) { p.x = ok ? s.x : me.x; p.y = ok ? s.y : me.y; p.npcPath = []; return; }
      if (far > 2) { p.npcWaypoints = [ok ? s : { x: me.x, y: me.y }]; p.npcWaypointIndex = 0; p.npcPath = []; p.pauseTicks = 0; p.pace = 0.75; }
    }, 500);
    return () => window.clearInterval(t);
  }, [flash, floorId]);
  // the family's man walks with you (user, Dec 18: "the family works for you"): he keeps a step behind you on every
  // floor, steps in when anyone turns on you, and is paid by the day (bank, then cash; miss a day and he goes home)
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
      if (!w || !me || rideRef.current) return;
      let g = w.entities.get(BODYGUARD_ID);
      if (g?.leaving) { const exit = carExit("E1"); if (Math.abs(g.x - exit.x) + Math.abs(g.y - exit.y) <= 1) w.entities.delete(BODYGUARD_ID); return; }
      const b = loadBodyguard();
      if (!b) return;
      const due = daysDue(b, Date.now());
      if (due > 0) {
        const m = moneyRef.current, fee = BODYGUARD_FEE * due;
        if (m.cash + m.bank < fee) {
          saveBodyguard(null);
          if (g) { g.leaving = true; g.hostileTo = undefined; g.npcWaypoints = [carExit("E1")]; g.npcWaypointIndex = 0; g.npcPath = []; }
          sfx.deny(); flash("YOU MISSED THE FAMILY'S FEE · YOUR MAN GOES HOME"); return;
        }
        const fromBank = Math.min(m.bank, fee);
        setBankFiat(m.bank - fromBank); setCashFiat(m.cash - (fee - fromBank));
        saveBodyguard({ ...b, paidThrough: b.paidThrough + DAY_MS * due });
        flash(`THE FAMILY · ƒ${fee.toLocaleString()} FOR YOUR MAN`);
      }
      if (!g || g.dead) {
        if (g?.dead) w.entities.delete(BODYGUARD_ID);
        const s = heelSpot(me);
        const x = isWorldWalkable(w, s.x, s.y) ? s.x : me.x, y = isWorldWalkable(w, s.x, s.y) ? s.y : me.y;
        g = createNpc(BODYGUARD_ID, "Your Family Man", "visitor", x, y, [{ x, y }]);
        g.hp = BODYGUARD_HP; g.standoffDone = true;
        w.entities.set(BODYGUARD_ID, g);
      }
      if ((g.downTicks ?? 0) > 0) return;
      // anyone squaring up to you: he takes them on
      const foe = [...w.entities.values()].find((e) => e.hostileTo === PLAYER_ID && !e.dead && (e.downTicks ?? 0) === 0 && Math.abs(e.x - me.x) + Math.abs(e.y - me.y) <= 12);
      if (foe) { if (g.hostileTo !== foe.id) { g.hostileTo = foe.id; g.fightTicks = 240; sayOver(BODYGUARD_ID, "Back off.", 2500); } return; }
      if (g.hostileTo) { const f = w.entities.get(g.hostileTo); if (!f || (f.downTicks ?? 0) > 0 || f.dead || f.hostileTo !== g.id) g.hostileTo = undefined; else return; }
      const s = heelSpot(me);
      const far = Math.max(Math.abs(g.x - me.x), Math.abs(g.y - me.y));
      if (far > 25) { const x = isWorldWalkable(w, s.x, s.y) ? s.x : me.x, y = isWorldWalkable(w, s.x, s.y) ? s.y : me.y; g.x = x; g.y = y; g.npcPath = []; return; }
      if (far > 2) { g.npcWaypoints = [isWorldWalkable(w, s.x, s.y) ? s : { x: me.x, y: me.y }]; g.npcWaypointIndex = 0; g.npcPath = []; g.pauseTicks = 0; g.pace = 0.8; }
    }, 600);
    return () => window.clearInterval(t);
  }, [flash, floorId]);
  // the family's man on your door: stands outside the suite you hold, day and night, and turns away thieves and
  // anyone squaring up to you. Paid by the day like the bodyguard; losing the suite or the fee sends him home.
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      if (!w || rideRef.current) return;
      let g = w.entities.get(DOORGUARD_ID);
      if (g?.leaving) { const exit = carExit("E1"); if (Math.abs(g.x - exit.x) + Math.abs(g.y - exit.y) <= 1) w.entities.delete(DOORGUARD_ID); return; }
      const b = loadDoorGuard(), l = leaseRef.current;
      if (!b) return;
      const send = (why: string) => { saveDoorGuard(null); if (g) { g.leaving = true; g.npcWaypoints = [carExit("E1")]; g.npcWaypointIndex = 0; g.npcPath = []; } sfx.deny(); flash(why); };
      if (!l) { send("NO SUITE · THE MAN ON YOUR DOOR GOES HOME"); return; }
      const due = daysDue(b, Date.now());
      if (due > 0) {
        const m = moneyRef.current, fee = DOORGUARD_FEE * due;
        if (m.cash + m.bank < fee) { send("YOU MISSED THE FAMILY'S FEE · YOUR DOOR IS UNGUARDED"); return; }
        const fromBank = Math.min(m.bank, fee);
        setBankFiat(m.bank - fromBank); setCashFiat(m.cash - (fee - fromBank));
        saveDoorGuard({ ...b, paidThrough: b.paidThrough + DAY_MS * due });
        flash(`THE FAMILY · ƒ${fee.toLocaleString()} FOR YOUR DOOR`);
      }
      const sl = slotById(l.slotId);
      if (!sl || sl.floorId !== plateNo(w)) return;
      const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
      let post = doorPost({ x: u.doorX, y: u.doorY }, u.face);
      // the post is taken (a machine, a plant): stand just outside the door instead, to one side of it
      if (!isWorldWalkable(w, post.x, post.y, DOORGUARD_ID)) post = { x: u.doorX + ({ e: 2, w: -2, n: 1, s: 1 }[u.face]), y: u.doorY + ({ n: -2, s: 2, e: 1, w: 1 }[u.face]) };
      if (!g || g.dead) {
        if (g?.dead) w.entities.delete(DOORGUARD_ID);
        g = createNpc(DOORGUARD_ID, "The Man On Your Door", "visitor", post.x, post.y, [{ x: post.x, y: post.y }]);
        g.hp = BODYGUARD_HP; g.standoffDone = true;
        w.entities.set(DOORGUARD_ID, g);
      }
      if ((g.downTicks ?? 0) > 0) return;
      // trouble near the door walks the other way
      for (const e of w.entities.values()) {
        if (e.kind !== "npc" || e.dead || e.id === DOORGUARD_ID || !turnsAway(e, PLAYER_ID)) continue;
        if (Math.abs(e.x - u.doorX) + Math.abs(e.y - u.doorY) > DOOR_WATCH) continue;
        e.hostileTo = undefined; e.fightTicks = 0; e.pendingStandoff = false;
        const away = { x: e.x + Math.sign(e.x - u.doorX) * 12, y: e.y + Math.sign(e.y - u.doorY) * 12 };
        e.npcWaypoints = [isWorldWalkable(w, away.x, away.y) ? away : carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; e.pauseTicks = 0;
        sayOver(DOORGUARD_ID, "Not this door.", 2500);
      }
      if (Math.abs(g.x - post.x) + Math.abs(g.y - post.y) > 0) { g.npcWaypoints = [post]; g.npcWaypointIndex = 0; g.pauseTicks = 0; }
      else g.facing = u.face;
    }, 1500);
    return () => window.clearInterval(t);
  }, [flash, floorId]);
  // the security firm's guard: just inside your suite door, day and night. Trouble near the door is turned away;
  // trouble inside the suite, or anyone squaring up to you near it, gets a fight (user, Dec 22).
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      if (!w) return;
      let g = w.entities.get(SUITE_GUARD_ID);
      if (g?.leaving) { const exit = carExit("E1"); if (Math.abs(g.x - exit.x) + Math.abs(g.y - exit.y) <= 1) w.entities.delete(SUITE_GUARD_ID); return; }
      const b = loadSuiteGuard(), l = leaseRef.current;
      if (!b) return;
      const send = (why: string) => { saveSuiteGuard(null); if (g) { g.leaving = true; g.npcWaypoints = [carExit("E1")]; g.npcWaypointIndex = 0; g.npcPath = []; } sfx.deny(); flash(why); };
      if (!l || l.slotId !== b.slotId) { send(`NO SUITE · ${SECURITY_FIRM} TAKES ITS GUARD BACK`); return; }
      const due = daysDue(b, Date.now());
      if (due > 0) {
        const m = moneyRef.current, fee = SUITE_GUARD_FEE * due;
        if (m.cash + m.bank < fee) { send(`YOU MISSED ${SECURITY_FIRM}'S FEE · YOUR SUITE IS UNGUARDED`); return; }
        const fromBank = Math.min(m.bank, fee);
        setBankFiat(m.bank - fromBank); setCashFiat(m.cash - (fee - fromBank));
        saveSuiteGuard({ ...b, paidThrough: b.paidThrough + DAY_MS * due });
        flash(`${SECURITY_FIRM} · ƒ${fee.toLocaleString()} FOR YOUR GUARD`);
      }
      const sl = slotById(l.slotId), r = suiteRect(l.slotId);
      if (!sl || !r || sl.floorId !== plateNo(w)) return;
      const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
      // his post: a step inside the door, toward the middle of the suite
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      let post = { x: Math.min(r.x1, Math.max(r.x0, u.doorX + Math.sign(cx - u.doorX))), y: Math.min(r.y1, Math.max(r.y0, u.doorY + Math.sign(cy - u.doorY))) };
      for (let k = 0; k < 4 && !isWorldWalkable(w, post.x, post.y, SUITE_GUARD_ID); k++) post = { x: post.x + Math.sign(cx - post.x), y: post.y + Math.sign(cy - post.y) + (k === 2 ? 1 : 0) };
      if (!g || g.dead) {
        if (g?.dead) { w.entities.delete(SUITE_GUARD_ID); flash(`YOUR ${SECURITY_FIRM} GUARD IS DOWN · A NEW ONE IS ON THE WAY`); }
        // newly hired, or replacing one who went down, he walks up from the elevators; otherwise he is already on his post
        const s0 = g?.dead || b.paidThrough - Date.now() > DAY_MS - 120_000 || !isWorldWalkable(w, post.x, post.y, SUITE_GUARD_ID) ? carExit("E1") : post;
        g = createNpc(SUITE_GUARD_ID, `${SECURITY_FIRM} Guard`, "visitor", s0.x, s0.y, [post]);
        g.hp = SUITE_GUARD_HP; g.armored = true; g.standoffDone = true;
        g.keys = [`card:${suiteKey(l.slotId)}`]; // the suite's door is locked to anyone without its card
        w.entities.set(SUITE_GUARD_ID, g);
      }
      if ((g.downTicks ?? 0) > 0) return;
      // already in a fight: keep at it while the other one is up and still at it
      if (g.hostileTo) { const f = w.entities.get(g.hostileTo); if (!f || f.dead || (f.downTicks ?? 0) > 0) { g.hostileTo = undefined; sayOver(SUITE_GUARD_ID, "Handled.", 2000); } else return; }
      for (const e of w.entities.values()) {
        if (e.kind !== "npc" || e.dead || e.id === SUITE_GUARD_ID || (e.downTicks ?? 0) > 0 || !isThreat(e, PLAYER_ID)) continue;
        const inside = insideRect(r, Math.round(e.x), Math.round(e.y));
        if (!inside && Math.abs(e.x - u.doorX) + Math.abs(e.y - u.doorY) > GUARD_WATCH) continue;
        if (guardAnswer(inside, e.hostileTo === PLAYER_ID, !!e.lifeSig?.startsWith("raid:")) === "fight") {
          g.hostileTo = e.id; g.fightTicks = 240; e.hostileTo = SUITE_GUARD_ID; e.fightTicks = 240; e.pendingStandoff = false;
          sayOver(SUITE_GUARD_ID, inside ? "Security. You're done here." : "Security! Back off.", 2500);
          return;
        }
        const away = { x: e.x + Math.sign(e.x - u.doorX) * 12, y: e.y + Math.sign(e.y - u.doorY) * 12 };
        e.npcWaypoints = [isWorldWalkable(w, away.x, away.y) ? away : carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; e.pauseTicks = 0;
        sayOver(SUITE_GUARD_ID, "Keep moving.", 2500);
      }
      // to the door first, then in: one long search from the elevators into the suite gives up before it finds the way
      if (!insideRect(r, g.x, g.y) && Math.abs(g.x - u.doorX) + Math.abs(g.y - u.doorY) > 5) post = outsideDoor(w, u);
      if (Math.abs(g.x - post.x) + Math.abs(g.y - post.y) > 0) { g.npcWaypoints = [post]; g.npcWaypointIndex = 0; g.pauseTicks = 0; }
      else g.facing = u.face === "n" ? "s" : u.face === "s" ? "n" : u.face === "e" ? "w" : "e";
    }, 1200);
    return () => window.clearInterval(t);
  }, [flash, floorId]);
  const hustleSlotsRef = useRef(0);
  const hustleSetRef = useRef<((l: HustleAgent[]) => void) | null>(null);
  const hustleBusyRef = useRef<string | null>(null);
  // MISSING PERSONS (user, Dec 22; data/missing.ts): whoever is held on this floor sits in its storeroom with a minder;
  // open the door, deal with him and bring them home. First one there settles it for the whole city.
  const freeHeldRef = useRef<((id: string) => void) | null>(null);
  /** The minder after words: he goes (you talked him out of it), or you do, back out the door, and he stays put. */
  minderRef.current = (id, goes) => {
    const w = worldRef.current, g = w?.entities.get(id), me = w?.entities.get(PLAYER_ID), room = serviceRoom("storage");
    if (!w || !g || !me || !id.startsWith("minder-")) return;
    if (goes) { g.keys = [SERVICE_KEY]; g.hostileTo = undefined; g.leaveAtEnd = true; g.npcWaypoints = [{ ...SERVICE_EXIT }]; g.npcWaypointIndex = 0; g.npcPath = []; g.pauseTicks = 10; sayOver(id, "I was never here.", 2500); return; }
    g.standoffDone = false; g.hostileTo = undefined; g.pauseTicks = 0;
    me.x = room.doorX; me.y = room.doorY + 2; me.facing = "s";
  };
  freeHeldRef.current = (id) => {
    const w = worldRef.current, e = w?.entities.get(id), c = missingCases(Date.now()).find((x) => `held-${x.id}` === id);
    if (!w || !e || !c || e.leaveAtEnd) return;
    const m = w.entities.get(`minder-${c.id}`);
    if (m && !m.dead && (m.downTicks ?? 0) <= 0 && !m.leaveAtEnd) { sayOver(id, "Careful. He's still here.", 3000); return; }
    markFound(c.id);
    w.props.set(`missing-${c.id}`, { id: `missing-${c.id}`, kind: "decor", sprite: "missing-free", x: e.x, y: e.y, solid: false });
    for (const who of [e, m]) if (who) { who.keys = [SERVICE_KEY]; who.pose = "stand"; who.leaveAtEnd = true; who.npcWaypoints = [{ ...SERVICE_EXIT }]; who.npcWaypointIndex = 0; who.npcPath = []; who.pauseTicks = who === e ? 40 : 200; }
    sayOver(id, "You came. Nobody comes.", 4000);
    updateRapport(c.person.id, (r) => ({ ...r, disp: Math.min(100, r.disp + 60) }));
    moveStanding(c.by === "umbra" ? { citizens: 8, suits: -8 } : { citizens: 8, yakuza: -6 });
    setBankFiat((v) => v + REWARD); tagFiat("house", REWARD); setXp((x) => x + 60);
    sfx.pay(); flash(`${c.person.name.toUpperCase()} IS COMING HOME · THEIR PEOPLE SENT ƒ${REWARD}`);
  };
  useEffect(() => {
    loadFound();
    const tick = () => {
      const w = worldRef.current;
      if (!w) return;
      const now = Date.now(), fl = plateNo(w);
      // someone else in the city got there first
      for (const p of w.props.values()) if (p.sprite === "missing-free") { const cid = p.id.slice(8); const c = missingCases(now).find((x) => x.id === cid); if (c && statusOf(c, now) !== "found") markFound(cid); }
      const c = heldOn(fl, now), room = serviceRoom("storage");
      for (const e of [...w.entities.values()]) if (/^(held|minder)-/.test(e.id) && !e.leaveAtEnd && !(c && e.id.endsWith(`-${c.id}`))) w.entities.delete(e.id);
      if (!c) return;
      if (!w.entities.has(`held-${c.id}`)) {
        const h = createNpc(`held-${c.id}`, c.person.name, "visitor", room.doorX, room.y0 + 1, [{ x: room.doorX, y: room.y0 + 1 }]);
        h.pose = "sit"; h.standoffDone = true; h.lifeSig = "held"; w.entities.set(h.id, h);
        const g = createNpc(`minder-${c.id}`, "The Minder", "visitor", room.doorX, room.y0 + 4, [{ x: room.doorX, y: room.y0 + 4 }]);
        g.hp = 14; g.lifeSig = "minder"; w.entities.set(g.id, g);
      }
      const me = w.entities.get(PLAYER_ID), g = w.entities.get(`minder-${c.id}`), h = w.entities.get(`held-${c.id}`);
      if (!me || !g || !h || g.dead || h.leaveAtEnd) return;
      const inside = me.x > room.x0 && me.x < room.x1 && me.y > room.y0 && me.y <= room.y1;
      // put on the floor and back up again, he has had enough
      if ((g.hp ?? 14) < 14 && !g.hostileTo && !g.leaveAtEnd && g.standoffDone && (g.downTicks ?? 0) <= 0 && standoffRef.current !== g.id && !g.pendingStandoff) { minderRef.current?.(g.id, true); return; }
      if (inside && !g.leaveAtEnd && !g.hostileTo && !g.pendingStandoff && !g.standoffDone && (g.downTicks ?? 0) <= 0) { g.hostileTo = PLAYER_ID; sayOver(g.id, "Wrong door, friend.", 2500); }
      else if (!inside && Math.abs(me.x - room.doorX) + Math.abs(me.y - room.doorY) <= 5 && now % 9000 < 1500) sayOver(h.id, "knock knock knock", 1400);
    };
    tick();
    const t = window.setInterval(tick, 1500);
    return () => window.clearInterval(t);
  }, [floorId]);
  // your HUSTLE agents work at the free desks of your office (after your staff), seen by you; paused ones leave the desk
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, l = leaseRef.current;
      if (!w) return;
      const want = new Map<string, { x: number; y: number; facing: "n" | "s" | "e" | "w"; kind: string; name: string }>();
      if (l && l.slotId.slice(0, 2) === plateNo(w)) {
        let nth = hiresRef.current.filter((h) => h.role !== "RECEPTIONIST" && h.slotId === l.slotId).length;
        for (const [i, a] of hustleRef.current.entries()) {
          if (a.paused || i >= hustleSlotsRef.current) continue;
          const seat = staffSeat(l.slotId, builtRef.current, nth++);
          if (!seat) break;
          want.set(`agent:${a.id}`, { ...seat.chair, facing: seat.facing, kind: agentKind(a.model), name: a.business });
        }
      }
      for (const id of [...w.entities.keys()]) if (id.startsWith("agent:") && !want.has(id)) w.entities.delete(id);
      for (const [id, s] of want) {
        let e = w.entities.get(id);
        if (!e) {
          if ([...w.entities.values()].some((o) => o.id !== id && o.x === s.x && o.y === s.y)) continue; // someone is in the chair
          e = createNpc(id, s.name, "visitor", s.x, s.y, [{ x: s.x, y: s.y }]);
          e.petKind = s.kind; e.standoffDone = true; w.entities.set(id, e);
        }
        e.x = s.x; e.y = s.y; e.npcPath = []; e.facing = s.facing; e.activity = "working";
      }
    }, 3000);
    return () => window.clearInterval(t);
  }, [floorId]);
  // people call at your office (user, Dec 22; data/callers.ts): the front desk announces them, you let them in or not;
  // with you elsewhere the desk handles it alone
  const callerRef = useRef<{ c: Caller; state: "coming" | "ringing" | "in"; at: number; slotId: string } | null>(null);
  const callerLeaves = (id: string) => { const e = worldRef.current?.entities.get(id); if (e) { e.leaving = true; e.leaveAtEnd = true; e.npcWaypoints = [carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; e.pauseTicks = 0; } };
  const settleCaller = useCallback((c: Caller, delta: number) => {
    if (delta > 0) { setBankFiat((v) => v + delta); tagFiat("house", delta); }
    if (delta < 0) {
      const m = moneyRef.current, bill = splitCharge(-delta, m.cash, m.bank);
      setBankFiat((v) => v - bill.fromBank); setCashFiat((v) => v - bill.fromCash); // never into debt: they take what there is
      courtSet({ ...courtRef.current, claim: { by: c.by, damages: Math.max(1500, -delta * 4), at: Date.now(), what: "STOLEN CLIENT LIST" } });
      // and if one of your businesses is worth copying, the plans went with the list (data/ip.ts)
      const a = c.by === "rival" ? bestToSteal(hustleRef.current) : undefined;
      if (a) { const shop = copycatFor(a.id, Math.floor(Date.now() / 3_600_000)); hustleSetRef.current?.(hustleRef.current.map((x) => (x.id === a.id ? copyIt(x, shop, Date.now()) : x))); window.setTimeout(() => flash(`THE SPY TOOK YOUR ${a.business.toUpperCase()} PLANS · ${brandOf(shop).name} IS SELLING A COPY`), 6000); }
    }
  }, [tagFiat]); // eslint-disable-line react-hooks/exhaustive-deps
  const answerCaller = (ok: boolean) => {
    const v = callerRef.current, w = worldRef.current, l = leaseRef.current;
    if (!v || v.state !== "ringing") return;
    const e = w?.entities.get(v.c.id);
    if (!ok || !e || !l) { callerRef.current = null; callerLeaves(v.c.id); sayOver(v.c.id, "Another time, then.", 2500); return; }
    e.keys = [...(e.keys ?? []), `card:${suiteKey(l.slotId)}`];
    const fd = receptionSpot(l.slotId, builtRef.current), r = suiteRect(l.slotId);
    const aim = fd ? fd.desk : r ? { x: Math.round((r.x0 + r.x1) / 2), y: Math.round((r.y0 + r.y1) / 2) } : { x: e.x, y: e.y };
    const to = (w && nearestWalkable(w, aim.x, aim.y, 4)) || { x: e.x, y: e.y };
    e.npcWaypoints = [to]; e.npcWaypointIndex = 0; e.npcPath = []; e.pauseTicks = 0;
    sayOver(v.c.id, "Thank you. This won't take long.", 2500);
    callerRef.current = { ...v, state: "in", at: Date.now() };
  };
  answerCallerRef.current = answerCaller;
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, l = leaseRef.current, now = Date.now();
      const v = callerRef.current;
      if (v) {
        const e = w?.entities.get(v.c.id);
        // you left the floor or gave up the suite: they give up too
        if (!e || !l || l.slotId !== v.slotId || l.slotId.slice(0, 2) !== plateNo(w)) { callerRef.current = null; setRingAt((r) => (r?.from === "caller" ? null : r)); return; }
        const sl = slotById(l.slotId); if (!sl) return;
        const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
        if (v.state === "coming" && Math.abs(e.x - u.doorX) + Math.abs(e.y - u.doorY) <= 4) {
          const desk = hiresRef.current.find((h) => h.role === "RECEPTIONIST" && h.slotId === l.slotId && hireOnShift(h, new Date(now).getHours()) && !inTraining(h, now));
          const odd = deskSpots(v.c, desk ? levelOf(desk, now) : null);
          callerRef.current = { ...v, state: "ringing", at: now };
          setRingAt({ slot: l.slotId, door: "front", from: "caller", name: v.c.name.toUpperCase(), note: `${v.c.from} · ${v.c.says}${odd ? ` · ${desk!.name.split(" ")[0].toUpperCase()} SAYS SOMETHING IS OFF` : ""}` });
          sfx.coin();
        } else if (v.state === "coming" && now - v.at > 180_000) { callerRef.current = null; callerLeaves(v.c.id); }
        else if (v.state === "ringing" && now - v.at > CALLER_WAIT_MS) { callerRef.current = null; setRingAt((r) => (r?.from === "caller" ? null : r)); callerLeaves(v.c.id); sayOver(v.c.id, "Nobody home. Figures.", 2500); }
        else if (v.state === "in" && now - v.at > CALLER_STAY_MS) {
          callerRef.current = null; callerLeaves(v.c.id);
          const d = visitResult(v.c); settleCaller(v.c, d);
          if (v.c.kind === "client") { moveStanding({ citizens: 1 }); sfx.pay(); flash(`${v.c.name.toUpperCase()} HIRED YOU · +ƒ${d}`); }
          else if (v.c.kind === "sales") flash(`${v.c.name.toUpperCase()} ONLY WANTED TO SELL YOU SOMETHING`);
          else { sfx.deny(); flash(`${v.c.name.toUpperCase()} WAS A SPY · YOUR CLIENT LIST IS GONE · -ƒ${-d} · SEE LAWYERUP`); }
        }
        return;
      }
      if (!w || !l) return;
      const d0 = new Date(now), hour = Math.floor(now / 3_600_000);
      let last = -1; try { last = Number(localStorage.getItem(CALLER_KEY) ?? -1); } catch { /* blocked */ }
      if (last >= hour) return;
      const c = callerAt(l.slotId, hour, d0.getHours());
      if (!c || d0.getMinutes() < c.minute) return;
      // only an office someone works in: a front desk stands in it
      const fd = receptionSpot(l.slotId, builtRef.current), sl = slotById(l.slotId);
      if (!fd || !sl) return;
      try { localStorage.setItem(CALLER_KEY, String(hour)); } catch { /* blocked */ }
      if (sl.floorId !== plateNo(w)) {
        const desk = hiresRef.current.find((h) => h.role === "RECEPTIONIST" && h.slotId === l.slotId && hireOnShift(h, d0.getHours()) && !inTraining(h, now));
        const r = deskAlone(c, desk ? levelOf(desk, now) : null);
        settleCaller(c, r.delta); flash(r.text);
        return;
      }
      const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
      const post = outsideDoor(w, u);
      const s0 = carExit("E1");
      const e = createNpc(c.id, c.name, "visitor", s0.x, s0.y, [post]);
      e.standoffDone = true; e.lifeSig = "caller";
      w.entities.set(c.id, e);
      callerRef.current = { c, state: "coming", at: now, slotId: l.slotId };
    }, 1500);
    return () => window.clearInterval(t);
  }, [floorId, flash, moveStanding, settleCaller]); // eslint-disable-line react-hooks/exhaustive-deps
  // SHADOW COURT and LAWYERUP (user, Dec 22; data/lawsuit.ts): rivals sue as well as burn, and a firebomb that lands
  // gives you standing to sue back. The verdict belongs to the case, so a reload never rolls it again.
  const [court, setCourt] = useState<Court>(() => loadCourt());
  const courtRef = useRef(court);
  const [courtOpen, setCourtOpen] = useState(false);
  const courtSet = useCallback((c: Court) => { courtRef.current = c; setCourt(c); saveCourt(c); }, []);
  const courtBench = () => ({ brains: statsRef.current.brains ?? 0, suits: standingRef.current?.suits ?? 0, dead: DEAD, now: Date.now() });
  const serveSuit = useCallback((by: RaidBy, slotId: string, over?: string) => {
    const m = moneyRef.current;
    const made = newCase("defendant", by, damagesFor(m.cash + m.bank + safeSum() - m.debt), slotId, Date.now(), DEAD), c = over ? { ...made, claim: over } : made;
    courtSet({ ...courtRef.current, open: c });
    sfx.deny(); flash(`YOU'VE BEEN SERVED · ${RAID_BY[by]} SUES YOU FOR ƒ${c.damages.toLocaleString()} · ${c.claim} · TERMINAL LINK › SHADOW COURT`);
  }, [courtSet, flash]);
  const grantClaim = useCallback((by: RaidBy, burned: string[], what: "ARSON" | "BURGLARY" | "HEIST" = "ARSON", cash = 0) => {
    const worth = burned.reduce((a, t) => a + (catalogItem(t)?.priceFiat ?? 0), 0) * 2 + cash;
    if (worth <= 0) return;
    courtSet({ ...courtRef.current, claim: { by, damages: Math.min(25_000, Math.max(1500, Math.round(worth / 100) * 100)), at: Date.now(), what } });
    window.setTimeout(() => flash(`YOU CAN SUE ${RAID_BY[by]} OVER THIS · SEE LAWYERUP`), 9000);
  }, [courtSet, flash]);
  // the hearing itself (user, Dec 23; ui/HearingScene.tsx): you before the judge, a sphere of letters. When the hour comes
  // you're called and have ten minutes to join; after that it is heard without you.
  const [hearing, setHearing] = useState<{ c: Case; bench: ReturnType<typeof courtBench> } | null>(null);
  const hearingRef = useRef(hearing); hearingRef.current = hearing;
  const [called, setCalled] = useState<string | null>(null);
  const calledRef = useRef(called); calledRef.current = called;
  const joinCourt = useCallback(() => {
    const c = courtRef.current.open; if (!c || hearingRef.current) return;
    setCourtOpen(false); setCalled(null); setPanel(null); panelRef.current = null; toggleMenu(false);
    setHearing({ c, bench: courtBench() });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hearCase = useCallback((bench?: ReturnType<typeof courtBench>) => {
    const c = courtRef.current.open;
    if (!c) return;
    const won = verdict(c, bench ?? courtBench()) === "won";
    courtSet(closeCase(courtRef.current, won ? "won" : "lost", Date.now()));
    const m = moneyRef.current;
    if (won) {
      // the loser pays the winner's lawyer; damages go to whoever sued. Never earned ƒ, so never cashable
      const due = c.feePaid + (c.side === "plaintiff" ? damagesDue(c) : 0);
      if (due > 0) { setBankFiat((v) => v + due); if (c.side === "plaintiff") tagFiat("house", damagesDue(c)); }
      sfx.pay(); flash(`SHADOW COURT · ${caseLine(c)} · YOU WON${due > 0 ? ` · +ƒ${due.toLocaleString()}` : ""}`);
    } else if (c.side === "defendant") {
      const bill = splitCharge(damagesDue(c), m.cash, m.bank);
      setCashFiat((v) => v - bill.fromCash); setBankFiat((v) => v - bill.fromBank); setDebtFiat((v) => v + bill.toDebt);
      sfx.deny(); flash(`SHADOW COURT · ${caseLine(c)} · YOU LOST · ƒ${damagesDue(c).toLocaleString()} IN DAMAGES`);
    } else { sfx.deny(); flash(`SHADOW COURT · ${caseLine(c)} · YOU LOST · NO DAMAGES`); }
  }, [courtSet, flash, tagFiat]); // eslint-disable-line react-hooks/exhaustive-deps
  const courtMove = (mv: CourtMove) => {
    const c = courtRef.current.open, m = moneyRef.current;
    const afford = (n: number) => { if (Math.max(0, m.cash) + Math.max(0, m.bank) >= n) return spend(n); sfx.deny(); flash(`YOU NEED ƒ${n.toLocaleString()}`); return false; };
    if (mv.kind === "file") {
      const cl = courtRef.current.claim;
      if (c || !cl || !afford(atCost(FILING_FEE))) return;
      courtSet({ ...courtRef.current, claim: null, open: { ...newCase("plaintiff", cl.by, cl.damages, leaseRef.current?.slotId ?? "you", Date.now(), DEAD, cl.what), ...(cl.proof ? { proof: true } : {}) } });
      sfx.click(); flash(`SUIT FILED · YOU v. ${RAID_BY[cl.by]}`);
      return;
    }
    if (!c) return;
    if (mv.kind === "counsel") {
      const fee = atCost(COUNSEL[mv.tier].fee);
      if (mv.tier <= c.counsel || !afford(fee)) return;
      courtSet({ ...courtRef.current, open: { ...c, counsel: mv.tier, feePaid: c.feePaid + fee } });
      sfx.pay(); flash(`LAWYERUP · YOUR ${COUNSEL[mv.tier].name} TAKES YOUR CASE`);
    } else if (mv.kind === "lean") {
      if (c.side !== "defendant" || c.tampered || !afford(atCost(WITNESS_PRICE))) return;
      const n = leanOn(c, mv.witness);
      courtSet({ ...courtRef.current, open: n });
      if (n.tampered) { moveStanding({ suits: -5, citizens: -3 }); sfx.deny(); flash("THE WITNESS TOLD THE JUDGE"); }
      else { sfx.click(); flash("THE WITNESS REMEMBERS NOTHING"); }
    } else if (mv.kind === "guard") {
      if (c.side !== "plaintiff" || !afford(atCost(GUARD_PRICE))) return;
      courtSet({ ...courtRef.current, open: guardWitness(c, mv.witness) });
      sfx.pay(); flash("MUSCLE HAS YOUR WITNESS · SAFE UNTIL THE HEARING");
    } else if (mv.kind === "settle") {
      const n = settlement(c);
      if (c.side === "defendant") { if (!afford(n)) return; }
      else { setBankFiat((v) => v + n); tagFiat("house", n); }
      courtSet(closeCase(courtRef.current, "settled", Date.now()));
      sfx.pay(); flash(`SETTLED OUT OF COURT · ${c.side === "defendant" ? "-" : "+"}ƒ${n.toLocaleString()}`);
    } else joinCourt();
  };
  useEffect(() => {
    const t = window.setInterval(() => {
      const c = courtRef.current, now = Date.now();
      if (c.open) {
        const s = scareWitnesses(c.open, now, DEAD);
        if (s.scared.length) { courtSet({ ...c, open: s.c }); sfx.deny(); flash(`${RAID_BY[s.c.by]} GOT TO YOUR WITNESS · ${s.scared.map((w) => w.name.toUpperCase()).join(" AND ")} WON'T TALK`); }
      }
      if (c.open && now >= c.open.hearingAt && !hearingRef.current) {
        if (now >= c.open.hearingAt + JOIN_MS) { setCalled(null); hearCase(); }
        else if (calledRef.current !== c.open.id) { setCalled(c.open.id); sfx.lift(); }
      }
      if (c.claim && now - c.claim.at > CLAIM_MS) courtSet({ ...courtRef.current, claim: null });
    }, 5000);
    return () => window.clearInterval(t);
  }, [hearCase, courtSet]);
  // QUESTS and PARTIES (user, Dec 23; data/quests.ts, data/party.ts): one run at a time. Alone it lives here; in a party the
  // city's server keeps it and every device follows, so whoever does a step does it for everyone.
  const [questLog, setQuestLog] = useState<QuestLog>(() => loadQuests());
  const questLogRef = useRef(questLog);
  const questSet = useCallback((l: QuestLog) => { questLogRef.current = l; saveQuests(l); setQuestLog(l); }, []);
  const [party, setParty] = useState<PartyView | null>(null);
  const partyRef = useRef(party);
  const [asks, setAsks] = useState<PartyInvite[]>([]);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [questCode, setQuestCode] = useState<{ stage: number; c: Challenge } | null>(null);
  const [questEnd, setQuestEnd] = useState<{ quest: Quest; won: boolean; why?: string; names: string[] } | null>(null);
  const questClock = useCallback(() => (questLogRef.current.run?.names ? partyNow() : Date.now()), []);
  /** what the server says about the party wins over what this device thought */
  const takeParty = useCallback((p: PartyView | null) => {
    partyRef.current = p; setParty(p);
    const l = questLogRef.current, r = p?.run;
    if (!r || !r.mine || l.paid.includes(r.key) || (r.state !== "on" && l.run?.key !== r.key)) return;
    questSet({ ...l, run: r });
  }, [questSet]);
  const refreshParty = useCallback(() => { void loadParty().then((v) => { if (!v) return; takeParty(v.party); setAsks((old) => { if (v.invites.some((i) => !old.some((o) => o.party === i.party))) sfx.lift(); return v.invites; }); }); }, [takeParty]);
  const refreshPartyRef = useRef(refreshParty); refreshPartyRef.current = refreshParty;
  useEffect(() => { refreshParty(); const t = window.setInterval(() => refreshPartyRef.current(), 15_000); return () => window.clearInterval(t); }, [refreshParty]);
  useEffect(() => { if (!questLog.run?.names) return; const t = window.setInterval(() => refreshPartyRef.current(), 3000); return () => window.clearInterval(t); }, [questLog.run?.names]);
  const questDo = useCallback((a: Act) => {
    const l = questLogRef.current; if (!l.run) return;
    const shared = !!l.run.names && !!partyRef.current;
    // the last step of a party's quest waits for the server's word
    const last = a.kind === "next" && l.run.stage + 1 >= l.run.stages;
    if (!shared || !last) { const next = questAct(l.run, a, questClock()); if (next !== l.run) questSet({ ...l, run: next }); }
    if (shared) void partyAct(a).then((r) => { if (r.ok && r.party) takeParty(r.party); });
  }, [questClock, questSet, takeParty]);
  const questStart = useCallback((q: Quest) => {
    const l = questLogRef.current, now = Date.now(); if (l.run || opensAt(l, q.id, now)) { sfx.deny(); return; }
    const go = () => { sfx.lift(); setQuestsOpen(false); flash(`${q.name} · THE CLOCK IS RUNNING`); };
    if (partyRef.current && partyRef.current.members.length > 1) { void startPartyQuest(q.id, q.stages.length).then((r) => { if (!r.ok) { sfx.deny(); flash(r.error ?? "COULDN'T START"); return; } takeParty(r.party ?? null); go(); }); return; }
    questSet({ ...l, run: newRun(q, now) }); go();
  }, [flash, questSet, takeParty]);
  const questUseRef = useRef<((propId: string) => void) | null>(null);
  questUseRef.current = (propId) => {
    const m = /^quest-(\d+)-(\d+)$/.exec(propId), r = questLogRef.current.run, s = r && questById(r.quest)?.stages[r.stage];
    if (!m || !r || !s || Number(m[1]) !== r.stage || r.state !== "on") return;
    if (s.kind === "code") { sfx.click(); setQuestCode({ stage: r.stage, c: challengeFor(Math.floor(r.startedAt / 1000) + r.stage * 17, 3) }); return; }
    if (s.kind === "hold" || s.kind === "exit") return;
    sfx.coin(); flash(`${s.at[Number(m[2])]?.name ?? "DONE"} · DONE`); questDo({ kind: "use", stage: r.stage, key: m[2] });
  };
  const questSeenRef = useRef(""), questWaveRef = useRef({ key: "", n: 0 }), questMarkRef = useRef("");
  useEffect(() => {
    const clear = (w: World, keep = "") => {
      for (const id of [...w.props.keys()]) if (/^quest-\d/.test(id) && !(keep && id.startsWith(keep))) w.props.delete(id);
      if (!keep) for (const e of [...w.entities.values()]) if (e.id.startsWith("guard-quest-") && !e.leaving) { e.hostileTo = undefined; e.fightTicks = 0; e.leaving = true; e.leaveAtEnd = true; e.npcWaypoints = [{ ...(plateNo(w).startsWith("B") ? SERVICE_EXIT : carExit("E1")) }]; e.npcWaypointIndex = 0; e.npcPath = []; }
    };
    const sees = (w: World, a: { x: number; y: number }, b: { x: number; y: number }) => { const n = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); for (let k = 1; k < n; k++) if (!isWalkable(w.floor, Math.round(a.x + ((b.x - a.x) * k) / n), Math.round(a.y + ((b.y - a.y) * k) / n))) return false; return true; };
    const doors = (w: World) => [...w.props.values()].flatMap((p) => (p.interaction === "door" && p.lock ? [`forced:${p.id}`] : []));
    const t = window.setInterval(() => {
      const w = worldRef.current, l = questLogRef.current, r = l.run; if (!w) return;
      const q = r && questById(r.quest);
      if (!r || !q) { clear(w); if (questMarkRef.current) { questMarkRef.current = ""; setWaypoint(null); } return; }
      if (r.state !== "on") {
        // the end: everyone who was in it from the start is paid in full, once
        clear(w); setWaypoint(null); questMarkRef.current = ""; setQuestCode(null);
        const won = r.state === "done", now = Date.now();
        questSet({ ...l, run: null, paid: [...l.paid, r.key].slice(-20), ...(won ? { doneAt: now, done: { ...l.done, [q.id]: now } } : { failedAt: { ...l.failedAt, [q.id]: now } }) });
        if (won && !l.paid.includes(r.key)) { setBankFiat((v) => v + q.pay); tagFiat("house", q.pay); setXp((x) => x + q.xp); moveStanding(q.standing); sfx.gavel(true); } else sfx.gavel(false);
        setQuestEnd({ quest: q, won, why: r.why, names: (r.names ?? []).map((n) => n) });
        const me0 = w.entities.get(PLAYER_ID); if (q.vault && me0 && !boxRef.current.owned) me0.keys = (me0.keys ?? []).filter((k) => k !== `card:${VAULT_LOCK}`);
        return;
      }
      const s = q.stages[r.stage], now = questClock(), tag = `${r.key}:${r.stage}`, me = w.entities.get(PLAYER_ID); if (!s || !me) return;
      const down = !!lockRef.current && lockRef.current > Date.now();
      if (timeLeft(s, r, now) <= 0) { questDo({ kind: "fail", stage: r.stage, why: "OUT OF TIME" }); return; }
      if (down && !(partyRef.current && (r.names?.length ?? 1) > 1)) { questDo({ kind: "fail", stage: r.stage, why: "YOU WENT DOWN" }); return; }
      if (stageDone(s, r)) { sfx.pay(); questDo({ kind: "next", stage: r.stage }); return; }
      if (q.vault && !me.keys?.includes(`card:${VAULT_LOCK}`)) me.keys = [...(me.keys ?? []), `card:${VAULT_LOCK}`];
      // mark the next place to be
      const has = standingUses(s, r), want = s.at.findIndex((_, i) => !has.includes(String(i))), mk = `${tag}:${Math.max(0, want)}`;
      if (questMarkRef.current !== mk) { questMarkRef.current = mk; const p = s.at[Math.max(0, want)]; setWaypoint({ floorId: s.floor, x: p.x, y: p.y, shop: p.name }); }
      const fl = plateNo(w);
      if (fl !== s.floor || down) { clear(w); return; }
      clear(w, `quest-${r.stage}-`);
      s.at.forEach((p, i) => { const id = `quest-${r.stage}-${i}`; if (w.props.has(id)) return; const n = nearestWalkable(w, p.x, p.y, 4); if (n) w.props.set(id, { id, kind: "decor", sprite: s.kind === "code" ? "desk-terminal-amber" : s.kind === "exit" || s.kind === "hold" ? "quest-spot" : "quest-box", x: n.x, y: n.y, solid: false, interaction: s.kind === "exit" || s.kind === "hold" ? undefined : "quest", plate: `▾ ${p.name}` }); });
      const spot = w.props.get(`quest-${r.stage}-0`), foes = [...w.entities.values()].filter((e) => e.id.startsWith("guard-quest-") && !e.dead && !e.leaving);
      if (!spot) return;
      const near = Math.max(Math.abs(me.x - spot.x), Math.abs(me.y - spot.y));
      // they come from somewhere they can really walk from, never out of a wall or the shop next door
      const spawn = (k: number, hostile: boolean) => {
        const foe = s.foe ?? { name: "A Guard", hp: 16 }, id = `guard-quest-${r.stage}-${k}`, keys = doors(w);
        for (let tryN = 0; tryN < 14; tryN++) {
          const a = k * 2.4 + r.stage + tryN * 0.9, far = (hostile ? 11 : 5 + (k % 3) * 2) - (tryN % 4) * 1.5;
          const n = nearestWalkable(w, Math.round(spot.x + Math.cos(a) * far), Math.round(spot.y + Math.sin(a) * far), 3); if (!n) continue;
          const e = createNpc(id, foe.name, "visitor", n.x, n.y, [n]);
          e.hp = foe.hp; e.standoffDone = true; e.lifeSig = "quest"; e.keys = keys; e.pace = hostile ? 0.75 : 1;
          w.entities.set(id, e);
          const way = findPath(w, n, nearestWalkable(w, spot.x + 1, spot.y, 2) ?? spot, id);
          if (!way.length || way.length > 45) { w.entities.delete(id); continue; }
          if (hostile) { e.hostileTo = PLAYER_ID; e.fightTicks = 60 * 30; } else e.npcWaypoints = [n, way[Math.floor(way.length / 2)]];
          return;
        }
      };
      if (s.kind === "exit" && near <= 4) { questDo({ kind: "use", stage: r.stage, key: "0" }); return; }
      if (s.kind === "hold") {
        if (near <= 5) questDo({ kind: "beat", stage: r.stage });
        if (questWaveRef.current.key !== tag) questWaveRef.current = { key: tag, n: 0 };
        while (questWaveRef.current.n < wavesDue(s, r)) { const v = questWaveRef.current.n++;
          // the bank's own guards are the first through the vault door, guns out; nobody else has to be sent for
          const own = q.vault && v === 0 ? [...w.entities.values()].filter((e) => isBankGuard(e.id) && !e.dead && (e.downTicks ?? 0) === 0).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, s.foes ?? 1) : [];
          for (const e of own) { e.keys = doors(w); e.gunsOut = true; e.standoffDone = true; e.hostileTo = PLAYER_ID; e.fightTicks = 60 * 60; }
          if (own.length) { sayOver(own[0].id, "The vault! They're in the vault!", 3000); sfx.deny(); flash("THE GUARDS ARE COMING · THEY'RE ARMED"); continue; }
          for (let k = 0; k < (s.foes ?? 1) + (v > 0 && v + 1 >= (s.waves ?? 0) ? 1 : 0); k++) spawn(v * 10 + k, true); sfx.deny(); flash(v === 0 ? "HERE THEY COME" : v + 1 >= (s.waves ?? 0) ? "THE LAST OF THEM" : "MORE OF THEM"); }
      }
      if (s.kind === "quiet") {
        if (questSeenRef.current !== tag && !foes.length) for (let k = 0; k < (s.foes ?? 2); k++) spawn(k, false);
        if (questSeenRef.current !== tag && foes.some((e) => (e.downTicks ?? 0) === 0 && Math.hypot(e.x - me.x, e.y - me.y) < (me.sneaking ? SEEN_SNEAKING : SEEN_WALKING) && sees(w, e, me))) {
          questSeenRef.current = tag; for (const e of foes) { e.hostileTo = PLAYER_ID; e.fightTicks = 60 * 30; } sayOver(foes[0].id, "Hey! You!", 2500);
          sfx.deny(); flash(`SEEN · ${SEEN_COST} SECONDS LOST`); questDo({ kind: "penalty", stage: r.stage, secs: SEEN_COST });
        }
      }
      // they don't lose interest while the job is on
      if (q.vault && s.kind === "hold") for (const e of w.entities.values()) if (isBankGuard(e.id) && e.gunsOut && !e.dead && (e.downTicks ?? 0) === 0 && !e.hostileTo) e.hostileTo = PLAYER_ID;
      for (const e of foes) if (e.hostileTo === PLAYER_ID && (e.fightTicks ?? 0) < 60 * 10) e.fightTicks = 60 * 30;
    }, 500);
    return () => window.clearInterval(t);
  }, [flash, questClock, questDo, questSet, moveStanding, tagFiat]); // eslint-disable-line react-hooks/exhaustive-deps
  // bills on the front desk, some of them fakes (user, Dec 22: "scams"; data/bills.ts)
  const [bills, setBills] = useState<Bill[]>(() => loadBills());
  const billsRef = useRef(bills);
  const billsSet = useCallback((b: Bill[]) => { billsRef.current = b; setBills(b); saveBills(b); }, []);
  const onBill = useCallback((id: string, pay: boolean) => {
    const b = billsRef.current.find((x) => x.id === id), a = answerBill(billsRef.current, id, pay);
    if (!b || !a) return;
    if (a.pay && !spend(atCost(a.pay))) return;
    billsSet(a.bills);
    if (a.result === "paid") { sfx.pay(); flash(`PAID ${b.from} · ƒ${atCost(a.pay).toLocaleString()}`); }
    else if (a.result === "caught") { setXp((x) => x + CAUGHT_XP); moveStanding({ citizens: 1 }); sfx.coin(); flash(`YOU CAUGHT A FAKE BILL · +${CAUGHT_XP} XP`); }
    else if (a.result === "late") { sfx.deny(); flash(`${b.from} SAYS IT'S REAL · LATE FEE ADDED · NOW ƒ${atCost(owes({ ...b, refused: true })).toLocaleString()}`); }
    else {
      courtSet({ ...courtRef.current, claim: { by: b.by, damages: Math.max(1500, a.pay * 4), at: Date.now(), what: "FRAUD" } });
      sfx.deny(); flash(`THAT BILL WAS A FAKE · ƒ${atCost(a.pay).toLocaleString()} GONE · SEE LAWYERUP`);
    }
  }, [spend, billsSet, courtSet, flash, moveStanding]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const l = leaseRef.current, now = Date.now(), d0 = new Date(now), hour = Math.floor(now / 3_600_000);
      const old = billsOverdue(billsRef.current, now);
      if (old.bills.length !== billsRef.current.length) {
        billsSet(old.bills);
        if (old.collect.length) { const due = old.collect.reduce((s, b) => s + atCost(owes(b)), 0); spend(due); flash(`YOUR FRONT DESK PAID ${old.collect.length === 1 ? old.collect[0].from : `${old.collect.length} BILLS`} · ƒ${due.toLocaleString()}`); }
      }
      if (!l || !receptionSpot(l.slotId, builtRef.current)) return;
      let last = -1; try { last = Number(localStorage.getItem("salaryman.sim.billHour") ?? -1); } catch { /* blocked */ }
      if (last >= hour) return;
      try { localStorage.setItem("salaryman.sim.billHour", String(hour)); } catch { /* blocked */ }
      const b = billAt(l.slotId, hour, d0.getHours());
      if (!b || billsRef.current.some((x) => x.id === b.id)) return;
      const desk = hiresRef.current.find((h) => h.role === "RECEPTIONIST" && h.slotId === l.slotId && hireOnShift(h, d0.getHours()) && !inTraining(h, now));
      billsSet([{ ...b, flagged: deskFlags(b, desk ? levelOf(desk, now) : null) }, ...billsRef.current].slice(0, 12));
      sfx.click(); flash(`A BILL IS ON YOUR FRONT DESK · ${b.from} · TERMINAL LINK › STATIC`);
    }, 7000);
    return () => window.clearInterval(t);
  }, [spend, billsSet, flash]);
  // firebombs (user, Dec 22): your enemies come for your suite; a guard on the door stops them, without one a fire
  // takes pieces of your office. Decided by the hour, the same on every device.
  const raidRef = useRef<{ id: string; by: string; kind: RaidBy; slotId: string; heldAt?: number; heist?: { hour: number; inside?: boolean; drillAt?: number; loot?: number } } | null>(null);
  const burnPiece = useCallback((x: number, y: number, by: string) => {
    let gone: string | null = null;
    setBuilt((v) => { const hit = v.find((p) => p.x === x && p.y === y && !/^(wall|door)/.test(p.type)); if (!hit) return v; gone = catalogItem(hit.type)?.label ?? hit.type; return v.filter((p) => p !== hit); });
    window.setTimeout(() => { if (gone) { sfx.deny(); flash(`THE FIRE TOOK YOUR ${String(gone).toUpperCase()} · ${by}`); } }, 0);
  }, [flash]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, l = leaseRef.current;
      if (!w || !l) return;
      const now = Date.now(), hour = Math.floor(now / 3_600_000);
      let last = -1e9; try { last = Number(localStorage.getItem("salaryman.sim.raidAt") ?? -1e9); } catch { /* blocked */ }
      const sl = slotById(l.slotId), r = suiteRect(l.slotId);
      if (!sl || !r) return;
      const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
      const here = sl.floorId === plateNo(w);
      // a raider on the way: at the door he throws; put down or turned away, it's foiled
      const rr = raidRef.current;
      if (rr) {
        const e = w.entities.get(rr.id);
        if (rr.heist) {
          const down = !!e && (!!e.dead || (e.downTicks ?? 0) > 0), me0 = w.entities.get(PLAYER_ID);
          if (rr.heist.loot) {
            if (down) { raidRef.current = null; if (courtRef.current.claim?.what === "HEIST") courtSet({ ...courtRef.current, claim: null }); safeSet(rr.slotId, (safesRef.current[rr.slotId] ?? 0) + rr.heist.loot); sfx.pay(); flash(`YOU GOT IT BACK · ƒ${rr.heist.loot.toLocaleString()} IS IN THE SAFE AGAIN`); }
            else if (!e) { raidRef.current = null; flash(`HE GOT AWAY WITH ƒ${rr.heist.loot.toLocaleString()} · ${rr.by}`); }
            else if (me0 && !e.hostileTo && Math.abs(me0.x - e.x) + Math.abs(me0.y - e.y) <= 4) { e.hostileTo = PLAYER_ID; e.fightTicks = 60 * 8; } // corner him and he turns
            return;
          }
          if (rr.heist.inside && !here) { // you left him to it
            raidRef.current = null;
            const had = safesRef.current[rr.slotId] ?? 0, loot = heistLoot(rr.slotId, rr.heist.hour, had, bestSafe(builtRef.current)?.type);
            safeSet(rr.slotId, had - loot); grantClaim(rr.kind, [], "HEIST", loot);
            sfx.deny(); flash(`THEY CRACKED YOUR SAFE · ƒ${loot.toLocaleString()} GONE · ${rr.by}`); return;
          }
          if (e?.leaving) { raidRef.current = null; sfx.click(); flash(`HEIST STOPPED · ${rr.by}`); return; } // talked down or sent off
        }
        const aim = e?.npcWaypoints?.[0], turned = !rr.heist?.inside && !!aim && Math.abs(aim.x - u.doorX) + Math.abs(aim.y - u.doorY) > 6; // the man on the door sent him off
        // a guard on his feet at the door never lets him throw: they have it out, and after 15 seconds he runs
        const gd = w.entities.get(SUITE_GUARD_ID);
        const atDoor = !!e && Math.abs(e.x - u.doorX) + Math.abs(e.y - u.doorY) <= 4;
        const held = !!gd && !gd.dead && (gd.downTicks ?? 0) === 0 && ((atDoor && Math.abs(gd.x - u.doorX) + Math.abs(gd.y - u.doorY) <= 8) || e?.hostileTo === SUITE_GUARD_ID);
        if (held && !rr.heldAt) rr.heldAt = now;
        const ranOff = held && now - (rr.heldAt ?? now) >= 15_000;
        if (ranOff && gd) { gd.hostileTo = undefined; sayOver(SUITE_GUARD_ID, "And stay out.", 2500); }
        if (!e || e.dead || turned || ranOff || (e.downTicks ?? 0) > 0) { raidRef.current = null; if (e) { e.leaving = true; e.leaveAtEnd = true; e.lifeSig = undefined; e.hostileTo = undefined; e.npcWaypoints = [carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; }
          sfx.click(); flash(`${rr.heist ? "HEIST" : "FIREBOMB"} STOPPED${rr.heist?.inside ? "" : " AT YOUR DOOR"} · ${rr.by}`); return; }
        if (held) return;
        // a crew that wants the safe: in through the door, 45 seconds on the drill, then out with what they could carry
        if (rr.heist) {
          const safe = bestSafe(builtRef.current.filter((p) => insideRect(r, p.x, p.y)));
          const run = () => { e.npcWaypoints = [outsideDoor(w, u), carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; e.leaving = true; e.leaveAtEnd = true; e.lifeSig = undefined; };
          const me = w.entities.get(PLAYER_ID);
          if (!rr.heist.inside) {
            if (!atDoor) return;
            if (!safe) { raidRef.current = null; run(); return; }
            rr.heist.inside = true; e.pace = 0.7;
e.keys = [...w.props.values()].flatMap((p) => (p.interaction === "door" && insideRect({ x0: r.x0 - 2, y0: r.y0 - 2, x1: r.x1 + 2, y1: r.y1 + 2 }, p.x, p.y) ? [`forced:${p.id}`] : []));
            const by = nearestWalkable(w, safe.x, safe.y, 3) ?? { x: safe.x, y: safe.y };
            e.npcWaypoints = [by]; e.npcWaypointIndex = 0; e.npcPath = []; e.pauseTicks = 0;
            sfx.deny(); flash("SOMEONE IS IN YOUR SUITE · THEY WANT THE SAFE");
            return;
          }
          // walk in on him and he turns on you: no asking first
          if (me && !e.hostileTo && Math.abs(me.x - e.x) + Math.abs(me.y - e.y) <= 8 && insideRect(r, me.x, me.y)) { e.hostileTo = PLAYER_ID; e.fightTicks = 60 * 12; return; }
          if (e.hostileTo) return;
          if (!safe) { raidRef.current = null; run(); return; }
          if (Math.abs(e.x - safe.x) + Math.abs(e.y - safe.y) > 5) { if (!e.npcWaypoints?.length) { const by = nearestWalkable(w, safe.x, safe.y, 3); if (by) { e.npcWaypoints = [by]; e.npcWaypointIndex = 0; } } return; }
          if (!rr.heist.drillAt) { rr.heist.drillAt = now; e.pauseTicks = 60 * 60; sayOver(rr.id, "Hold the light still.", 3000); return; }
          if (now - rr.heist.drillAt < SAFE_SIZES[safe.type].drillMs) { sfx.hit(); return; }
          const had = safesRef.current[l.slotId] ?? 0, loot = heistLoot(l.slotId, rr.heist.hour, had, safe.type);
          e.pauseTicks = 0; e.pace = 0.5; run();
          safeSet(l.slotId, had - loot);
          rr.heist.loot = loot; grantClaim(rr.kind, [], "HEIST", loot);
          sfx.deny(); flash(`THEY CRACKED YOUR SAFE · ƒ${loot.toLocaleString()} IS WALKING TO THE ELEVATORS · STOP HIM`);
          return;
        }
        if (atDoor) {
          raidRef.current = null;
          e.leaving = true; e.leaveAtEnd = true; e.lifeSig = undefined; e.npcWaypoints = [carExit("E1")]; e.npcWaypointIndex = 0; e.npcPath = []; e.pace = 0.5;
          const spots = builtRef.current.filter((p) => insideRect(r, p.x, p.y) && !/^(wall|door|safe)/.test(p.type)).sort(() => Math.random() - 0.5).slice(0, RAID_FIRES);
          sfx.hit(); flash(`FIREBOMB · ${rr.by} HIT YOUR SUITE · PUT THE FIRES OUT (F)`);
          grantClaim(rr.kind, spots.map((p) => p.type));
          for (const s0 of spots) {
            const id = `raidfire-${s0.x}-${s0.y}`;
            w.props.set(id, { id, kind: "fire", sprite: "campfire", x: s0.x, y: s0.y, solid: false, interaction: "douse" });
            window.setTimeout(() => { const w2 = worldRef.current; if (w2?.props.delete(id)) burnPiece(s0.x, s0.y, rr.by); }, FIRE_MS);
          }
          return;
        }
        return;
      }
      if (hour - last < RAID_GAP_H) return;
      const rs = Object.values(allRapport());
      const tier = influenceOf({ netWorth: moneyRef.current.cash + moneyRef.current.bank + safeSum() - moneyRef.current.debt, credit: creditRef.current, level: levelFromXp(xpRef.current).level, holdsSuite: true, ownsSuite: !!l.owned, title: employmentRef.current?.title, stakes: Object.values(stakesRef.current ?? {}).reduce((a, v) => a + v, 0), standing: standingRef.current ?? {}, warm: rs.filter((x) => x.disp >= 20 && x.disp < 55).length, close: rs.filter((x) => x.disp >= 55).length, record: loadRecord().offenses }).tier;
      const threat = raidThreat({ yakuza: standingRef.current?.yakuza ?? 0, citizens: standingRef.current?.citizens ?? 0, tier, offenses: loadRecord().offenses, suits: standingRef.current?.suits ?? 0 });
      if (!threat || !raidThisHour(l.slotId, hour, threat.chance) || new Date(now).getMinutes() < raidMinute(l.slotId, hour)) return;
      try { localStorage.setItem("salaryman.sim.raidAt", String(hour)); } catch { /* blocked */ }
      const by = RAID_BY[threat.by];
      // lawyers, not only guns (user, Dec 22): the same enemy may sue instead; one case at a time
      if (sendsLawyer(threat.by, l.slotId, hour)) { if (!courtRef.current.open) serveSuit(threat.by, l.slotId); return; }
      const guarded = loadSuiteGuard()?.slotId === l.slotId || !!loadDoorGuard();
      // the safe draws a crew of its own once there's enough in it (data/safe.ts); only if a safe stands in the suite
      const mySafe = bestSafe(builtRef.current.filter((p) => insideRect(r, p.x, p.y)));
      const inSafe = mySafe ? safesRef.current[l.slotId] ?? 0 : 0;
      const heist = wantsSafe(l.slotId, hour, inSafe);
      if (heist && !here) {
        if (guarded) { flash(`YOUR GUARD RAN A CREW OFF YOUR SAFE · SUITE ${l.slotId} · ${by}`); return; }
        const loot = heistLoot(l.slotId, hour, inSafe, mySafe?.type);
        safeSet(l.slotId, inSafe - loot); grantClaim(threat.by, [], "HEIST", loot);
        sfx.deny(); flash(`A CREW CRACKED YOUR SAFE AT SUITE ${l.slotId} · ƒ${loot.toLocaleString()} GONE · ${by}`);
        return;
      }
      if (here) {
        // he walks up from the elevators to your door; your guard (if any) meets him
        const s0 = carExit("E1"), id = `thief-raid-${hour}`;
        const e = createNpc(id, heist ? "A Safecracker" : "A Firebomber", "visitor", s0.x, s0.y, [outsideDoor(w, u)]);
        e.lifeSig = `raid:${threat.by}`; e.standoffDone = true; e.hp = 10; e.pace = 0.7;
        w.entities.set(id, e);
        raidRef.current = { id, by, kind: threat.by, slotId: l.slotId, ...(heist ? { heist: { hour } } : {}) };
        return;
      }
      // away from your floor: it's settled without you. Half the time they come to rob the place, not burn it
      if (hour % 2 === 0) {
        if (guarded) { flash(`YOUR GUARD CAUGHT BURGLARS AT SUITE ${l.slotId} · ${by}`); return; }
        const haul = burglaryHaul(builtRef.current.filter((p) => insideRect(r, p.x, p.y)));
        if (!haul.length) { flash(`BURGLARS WENT THROUGH SUITE ${l.slotId} · NOTHING WORTH CARRYING · ${by}`); return; }
        setBuilt((v) => v.filter((p) => !haul.includes(p)));
        grantClaim(threat.by, haul.map((p) => p.type), "BURGLARY");
        sfx.deny(); flash(`BURGLARS HIT SUITE ${l.slotId} · THEY TOOK YOUR ${haul.map((p) => (catalogItem(p.type)?.label ?? p.type).toUpperCase()).join(" AND ")} · ${by}`);
        return;
      }
      if (guarded) { flash(`YOUR GUARD STOPPED A FIREBOMB AT SUITE ${l.slotId} · ${by}`); return; }
      const spots = builtRef.current.filter((p) => insideRect(r, p.x, p.y) && !/^(wall|door|safe)/.test(p.type)).sort(() => Math.random() - 0.5).slice(0, 2);
      if (spots.length) grantClaim(threat.by, spots.map((p) => p.type));
      for (const p of spots) burnPiece(p.x, p.y, by);
      if (!spots.length) flash(`SOMEONE FIREBOMBED SUITE ${l.slotId} · NOTHING TO BURN · ${by}`);
    }, 3_000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorId, burnPiece]);
  // a safe that is gone (sold back, sent to B1, the suite given up) never eats what was in it: it goes to the bank
  useEffect(() => {
    let missed = 0;
    const t = window.setInterval(() => {
      const l = leaseRef.current;
      const held = l ? safesRef.current[l.slotId] ?? 0 : Object.values(safesRef.current).reduce((a, v) => a + v, 0);
      const r = l ? suiteRect(l.slotId) : null;
      // what the safes left standing can't hold goes to the bank (a smaller safe, or none)
      const cap = r ? safeCap(builtRef.current.filter((p) => insideRect(r, p.x, p.y))) : 0;
      if (held <= cap) { missed = 0; return; }
      if (++missed < 3) return;
      missed = 0;
      const over = held - cap;
      if (l) safeSet(l.slotId, cap); else for (const k of Object.keys(safesRef.current)) safeSet(k, 0);
      setBankFiat((v) => v + over); if (!cap) setSafeOpen(false); flash(`ƒ${over.toLocaleString()} FROM YOUR SAFE WENT TO BANCO OMBRA`);
    }, 10_000);
    return () => window.clearInterval(t);
  }, [flash, safeSet]);
  // dead hall lamps: as many as the building's neglect calls for (more while you are on a detail)
  useEffect(() => {
    const w = worldRef.current;
    const seats = floorData.restSeats ?? [];
    if (!w || !seats.length) return;
    const n = deadLamps(care, onDetail(loadDetail(), Date.now()));
    let made = [...w.props.values()].filter((p) => p.sprite === "lamp-dead").length;
    for (let i = 0; made < n && i < n * 6; i++) {
      const s = seats[(i * 7 + 3) % seats.length];
      const x = s.x + ((i % 2) ? 3 : -3), y = s.y + ((i % 3) - 1) * 2;
      if (!isWorldWalkable(w, x, y)) continue;
      const id = `lamp-${w.floor.id}-${x}-${y}`;
      if (w.props.has(id)) continue;
      w.props.set(id, { id, kind: "item", sprite: "lamp-dead", x, y, solid: false, interaction: "repair" });
      made++;
    }
  }, [floorData, care]);
  // blown fuse boxes: the engineering crew's work, on walls near the lounges
  useEffect(() => {
    const w = worldRef.current;
    const seats = floorData.restSeats ?? [];
    if (!w || !seats.length) return;
    const n = blownFuses(care, onDetail(loadDetail(), Date.now()));
    let made = [...w.props.values()].filter((p) => p.sprite === "fusebox-blown").length;
    for (let i = 0; made < n && i < n * 6; i++) {
      const s = seats[(i * 17 + 5) % seats.length];
      const x = s.x + ((i % 2) ? 6 : -6), y = s.y + ((i % 3) - 1) * 2;
      if (!isWorldWalkable(w, x, y)) continue;
      const id = `fuse-${w.floor.id}-${x}-${y}`;
      if (w.props.has(id)) continue;
      w.props.set(id, { id, kind: "item", sprite: "fusebox-blown", x, y, solid: false, interaction: "fusefix" });
      made++;
    }
  }, [floorData, care]);
  // faulted elevator call panels: the elevator crew's work, by the lounges
  useEffect(() => {
    const w = worldRef.current;
    const seats = floorData.restSeats ?? [];
    if (!w || !seats.length) return;
    const n = faultedPanels(care, onDetail(loadDetail(), Date.now()));
    let made = [...w.props.values()].filter((p) => p.sprite === "liftpanel-dead").length;
    for (let i = 0; made < n && i < n * 6; i++) {
      const s = seats[(i * 13 + 2) % seats.length];
      const x = s.x + ((i % 2) ? 4 : -4), y = s.y + ((i % 3) - 1) * 3 + 1;
      if (!isWorldWalkable(w, x, y)) continue;
      const id = `liftpanel-${w.floor.id}-${x}-${y}`;
      if (w.props.has(id)) continue;
      w.props.set(id, { id, kind: "item", sprite: "liftpanel-dead", x, y, solid: false, interaction: "liftfix" });
      made++;
    }
  }, [floorData, care]);
  // tagged walls: the painting crew's work, on open tiles that stand against a wall
  useEffect(() => {
    const w = worldRef.current;
    const seats = floorData.restSeats ?? [];
    if (!w || !seats.length) return;
    const n = taggedWalls(care, onDetail(loadDetail(), Date.now()));
    let made = [...w.props.values()].filter((p) => p.sprite?.startsWith("wall-tag")).length;
    for (let i = 0; made < n && i < n * 10; i++) {
      const s = seats[(i * 11 + 5) % seats.length];
      for (let r = 2; r < 9; r++) {
        const x = s.x + ((i % 2) ? r : -r), y = s.y + ((i % 3) - 1) * 2;
        if (!isWorldWalkable(w, x, y)) break;
        if (isWorldWalkable(w, x + ((i % 2) ? 1 : -1), y)) continue;
        const id = `tag-${w.floor.id}-${x}-${y}`;
        if (!w.props.has(id)) { w.props.set(id, { id, kind: "item", sprite: (i % 2) ? "wall-tag-e" : "wall-tag-w", x, y, solid: false, interaction: "paint" }); made++; }
        break;
      }
    }
  }, [floorData, care]);
  // ORIGINAL PAINT's hoists: whose scooter is up this hour (data/garage.ts), the same for everyone; a bay you serviced stays
  // down until the next hour
  const bayJobsRef = useRef(new Map<string, ReturnType<typeof baysAt>[number] & object>());
  const bayDoneRef = useRef(new Set<string>());
  const bayHourKey = () => { const d = new Date(); return `${d.toDateString()}:${d.getHours()}`; };
  useEffect(() => {
    const sync = () => {
      const w = worldRef.current;
      if (!w) return;
      const bays = [...w.props.values()].filter((p) => p.id.startsWith(HOIST_PREFIX)).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
      if (!bays.length) return;
      const jobs = baysAt(new Date(), bays.length), hk = bayHourKey();
      bayJobsRef.current.clear();
      bays.forEach((b, k) => {
        const j = jobs[k];
        if (!j || bayDoneRef.current.has(`${b.id}@${hk}`)) { if (!bayDoneRef.current.has(`${b.id}@${hk}`)) { b.sprite = "hoist-empty"; b.plate = "SERVICE BAY"; } return; }
        bayJobsRef.current.set(b.id, j);
        b.sprite = `hoist-${j.ride.paint}_${j.ride.engine}_${j.ride.cart ? "cart" : ""}`;
        b.plate = `IN FOR ${PARTS[j.part].name} · ${j.owner.toUpperCase()}'S ${npcRideName(j.ride)}`;
      });
    };
    sync();
    const t = window.setInterval(sync, 60_000);
    return () => window.clearInterval(t);
  }, [floorData]);
  // air filters (user, Dec 19): clogged by neglect and by gas engines on this floor (crews' gas cargo trucks, gas riders);
  // they stand against the walls by the lounges; three or more clogged and the air turns thick
  const airWarned = useRef("");
  useEffect(() => {
    const sync = () => {
      const w = worldRef.current;
      const seats = floorData.restSeats ?? [];
      if (!w || !seats.length) return;
      const gas = [...w.entities.values()].filter((e) => e.ride?.split("|")[1] === "gas").length + (ridingRef.current?.look?.split("|")[1] === "gas" ? 1 : 0);
      const n = cloggedFilters(careRefA.current, onDetail(loadDetail(), Date.now()), gas);
      let made = [...w.props.values()].filter((p) => p.sprite === "airfilter-clogged").length;
      for (let i = 0; made < n && i < n * 6; i++) {
        const s0 = seats[(i * 7 + 3) % seats.length];
        const x = s0.x + ((i % 2) ? 6 : -6), y = s0.y + ((i % 3) - 1) * 4;
        if (!isWorldWalkable(w, x, y)) continue;
        const id = `air-${w.floor.id}-${x}-${y}`;
        const was = w.props.get(id);
        if (was?.sprite === "airfilter-clogged") continue;
        w.props.set(id, { id, kind: "item", sprite: "airfilter-clogged", x, y, solid: true, interaction: "airfix" });
        made++;
      }
      if (made >= 3 && airWarned.current !== w.floor.id) { airWarned.current = w.floor.id; flash("THE AIR IS THICK HERE · AIR FILTERS NEED CLEANING"); }
    };
    sync();
    const t = window.setInterval(sync, 60_000);
    return () => window.clearInterval(t);
  }, [floorData, care, flash]);
  // leaking pipes: the water crew's work, as many as neglect calls for (more on a detail)
  useEffect(() => {
    const w = worldRef.current;
    const seats = floorData.restSeats ?? [];
    if (!w || !seats.length) return;
    const n = leakingPipes(care, onDetail(loadDetail(), Date.now()));
    let made = [...w.props.values()].filter((p) => p.sprite === "pipe-leak").length;
    for (let i = 0; made < n && i < n * 6; i++) {
      const s = seats[(i * 5 + 1) % seats.length];
      const x = s.x + ((i % 2) ? 5 : -5), y = s.y + ((i % 3) - 1) * 3;
      if (!isWorldWalkable(w, x, y)) continue;
      const id = `leak-${w.floor.id}-${x}-${y}`;
      if (w.props.has(id)) continue;
      w.props.set(id, { id, kind: "item", sprite: "pipe-leak", x, y, solid: false, interaction: "plumb" });
      made++;
    }
  }, [floorData, care]);
  // phones: the game always fills what is visible (user, Dec 17: "can't scroll to center the game"): the page under it
  // is pinned to the top and re-pinned when the toolbar slides, the phone turns or the keyboard closes
  useEffect(() => {
    const pin = () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); };
    pin();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("scroll", pin, { passive: true });
    window.addEventListener("orientationchange", pin);
    window.visualViewport?.addEventListener("resize", pin);
    return () => { document.body.style.overflow = prev; window.removeEventListener("scroll", pin); window.removeEventListener("orientationchange", pin); window.visualViewport?.removeEventListener("resize", pin); };
  }, []);
  // everyone else on this floor of this city: send where you stand each second, draw who else is here
  const [remotes, setRemotes] = useState<RemotePlayer[]>([]);
  // talking nearby (user, Dec 18): the chat line and what was heard
  const [chatOpen, setChatOpen] = useState(false);
  const [chatLog, setChatLog] = useState<Array<{ name: string; text: string }>>([]);
  const chatOpenRef = useRef(setChatOpen);
  chatOpenRef.current = setChatOpen;
  // voice nearby (user, Dec 18): hold P or the mic button to talk to players in earshot
  const [voiceState, setVoiceState] = useState("");
  const voiceRef = useRef<VoiceNearby | null>(null);
  const remotesRef = useRef<RemotePlayer[]>([]);
  const remotePrevRef = useRef<Record<string, { x: number; y: number }>>({});
  remotesRef.current = remotes;
  const voice = useCallback((): VoiceNearby | null => {
    if (!VoiceNearby.supported()) return null;
    if (!voiceRef.current) voiceRef.current = new VoiceNearby(() => floorIdRef.current, (t) => {
      sayOver("me", t);
      setChatLog((l) => [...l.slice(-30), { name: "YOU", text: t }]);
      void sendSay(floorIdRef.current, t);
    }, setVoiceState);
    return voiceRef.current;
  }, []);
  const nearVoices = useCallback(() => {
    const me = worldRef.current?.entities.get(PLAYER_ID);
    return me ? remotesRef.current.map((r) => ({ id: r.id, d: Math.hypot(r.x - me.x, r.y - me.y) })) : [];
  }, []);
  // open mic (user, Dec 18: "automatic like in real life"): one tap (or P) turns the mic on and it stays on, live to
  // everyone nearby and fading with distance; tap again to mute. Remembered, and back on with your first tap next time.
  const talkStart = useCallback(() => { const v = voice(); if (!v) { flash("VOICE ISN'T AVAILABLE IN THIS BROWSER"); return; } try { localStorage.setItem("salaryman.voice.open", "1"); } catch { /* private mode */ } void v.start(nearVoices()); }, [voice, nearVoices]);
  const talkStop = useCallback(() => { try { localStorage.setItem("salaryman.voice.open", "0"); } catch { /* private mode */ } voiceRef.current?.stop(); }, []);
  const talkToggle = useCallback(() => { if (voiceRef.current?.on) talkStop(); else talkStart(); }, [talkStart, talkStop]);
  const voiceForSignal = useRef(voice);
  voiceForSignal.current = voice;
  useEffect(() => {
    // P toggles the mic; ` held speaks while the mic is off (push to talk, desktop; user, Dec 18). Both are rebindable.
    const ptt = { on: false };
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.repeat) return;
      if (e.code === "KeyP" && !panelRef.current) talkToggle();
      else if (e.code === "Backquote" && !voiceRef.current?.on) { const v = voice(); if (v) { ptt.on = true; void v.start(nearVoices()); } }
    };
    const up = (e: KeyboardEvent) => { if (e.code === "Backquote" && ptt.on) { ptt.on = false; voiceRef.current?.stop(); } };
    // a mic left on last time comes back on with the first tap or key (browsers need a gesture to open it)
    const resume = () => { let want = false; try { want = localStorage.getItem("salaryman.voice.open") !== "0"; /* passive: on unless switched off for privacy */ } catch { /* private mode */ } if (want && !voiceRef.current?.on) talkStart(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("pointerdown", resume, { once: true });
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("pointerdown", resume); };
  }, [talkStart, talkToggle, voice, nearVoices]);
  // a pulsing mic over whoever is talking to you (a transcript bubble wins when there is one)
  useEffect(() => {
    let beat = false;
    const t = window.setInterval(() => {
      voiceRef.current?.meter();
      beat = !beat;
      for (const id of TALKING) {
        const cur = speechFor(`remote-${id}`);
        if (!cur || cur.startsWith("🎙")) sayOver(`remote-${id}`, beat ? "🎙 ))" : "🎙 )", 500);
      }
    }, 250);
    return () => window.clearInterval(t);
  }, []);
  // a new floor means new people: hang up on the old one
  useEffect(() => {
    // the mic stays on across floors: it comes back on with the new floor's people once you arrive
    const t = window.setTimeout(() => { let want = false; try { want = localStorage.getItem("salaryman.voice.open") !== "0"; /* passive: on unless switched off for privacy */ } catch { /* private mode */ } if (want && navigator.userActivation?.hasBeenActive) talkStart(); }, 1500);
    return () => { window.clearTimeout(t); voiceRef.current?.close(); voiceRef.current = null; setVoiceState(""); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorId]);
  // the city's live stream: purchases, floor items and suites, the moment they change
  useEffect(() => openLiveStream((e) => {
    if (e.type === "shelf") setShelves((sh) => ({ ...sh, counts: { ...sh.counts, [`${e.shop}::${e.item}`]: e.count } }));
    else if (e.type === "restock") void fetchShelves().then((rows) => { if (rows) setShelves((sh) => { const counts = { ...sh.counts }; for (const r of rows) counts[`${r.shop}::${r.item}`] = r.count; return { ...sh, counts }; }); });
    else if (e.type === "items") shareNowRef.current?.(e.floor);
    else if (e.type === "suites") void refreshSuites().then(() => setSuitesTick((n) => n + 1));
    else if (e.type === "deals") refreshDealsRef.current?.();
    else if (e.type === "party") refreshPartyRef.current?.();
    else if (e.type === "market") refreshMarketRef.current?.();
    else if (e.type === "elevators") void loadElevators();
    else if (e.type === "say") {
      // only what is said on your floor and within earshot
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (!me || e.floor !== floorIdRef.current.replace(/^floor-/, "") || Math.hypot(e.x - me.x, e.y - me.y) > SAY_RANGE) return;
      // behind a wall you hear someone talking, not what they say
      if (walled(me, e)) { sayOver(`remote-${e.from}`, "· · ·"); murmur("mm hm mm", voiceFor(e.from), moodFor("neutral")); return; }
      sayOver(`remote-${e.from}`, e.text);
      murmur(e.text, voiceFor(e.from), moodFor("neutral"));
      setChatLog((l) => [...l.slice(-30), { name: e.name, text: e.text }]);
    }
    else if (e.type === "ring") {
      sfx.knock();
      setRingAt({ slot: e.slot, door: e.door, from: e.from, name: e.name });
      flash(e.door === "front" ? `FRONT DESK · ${e.name} IS WAITING AT YOUR DOOR` : `DING · ${e.name} IS AT THE OFFICE DOOR`);
    }
    else if (e.type === "letin") {
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (!e.ok) { sfx.deny(); flash(`${e.name}: NOT NOW · BUSY`); return; }
      const k = e.door === "front" ? `card:${suiteKey(e.slot)}` : `pass:fog:${e.slot}:${e.door}`;
      letInKeys.current.add(k);
      window.setTimeout(() => letInKeys.current.delete(k), 10 * 60_000);
      if (me && !me.keys?.includes(k)) me.keys = [...(me.keys ?? []), k];
      window.setTimeout(() => { const m = worldRef.current?.entities.get(PLAYER_ID); if (m) m.keys = (m.keys ?? []).filter((x) => x !== k); }, 10 * 60_000);
      sfx.click(); flash(`${e.name} LET YOU IN · COME IN`);
    }
    else if (e.type === "signal") {
      if (e.floor !== floorIdRef.current.replace(/^floor-/, "")) return;
      void voiceForSignal.current?.()?.onSignal(e.from, e.data as Parameters<VoiceNearby["onSignal"]>[1]);
    }
  }), []);
  useEffect(() => {
    let alive = true;
    const floorNow = floorId;
    const t = window.setInterval(() => {
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (!me || rideRef.current) return;
      void sendPresence(floorNow, me.x, me.y, identity === "girl" ? "girl" : "boy", false, withRiders(ridingRef.current?.look), myRoleRef.current, Date.now() < warpUntilRef.current).then((ps) => {
        if (!alive || !ps) return;
        setRemotes(ps);
        // the nearest other rider within 25 tiles: you hear their engine, fading with distance (one voice at a time)
        {
          let best: RemotePlayer | null = null; let bd = 25;
          for (const r of ps) { const d = Math.hypot(r.x - me.x, r.y - me.y); if (r.ride && d < bd) { bd = d; best = r; } }
          const kind = best?.ride?.split("|")[1] === "gas" ? "gas" : "electric";
          if (!best) { if (otherEngine.kind) otherEngine.stop(); }
          else {
            if (otherEngine.kind !== kind) otherEngine.start(kind);
            const prev = remotePrevRef.current[best.id];
            otherEngine.volume(1 - bd / 25);
            otherEngine.speed(prev ? Math.min(1, Math.hypot(best.x - prev.x, best.y - prev.y) / 3) : 0);
          }
          remotePrevRef.current = Object.fromEntries(ps.map((r) => [r.id, { x: r.x, y: r.y }]));
        }
        voiceRef.current?.place(ps.map((r) => ({ id: r.id, d: Math.hypot(r.x - me.x, r.y - me.y), walled: walled(me, r) })));
      });
    }, 1000);
    return () => { alive = false; window.clearInterval(t); setRemotes([]); otherEngine.stop(); void sendPresence(floorNow, 0, 0, "boy", true); };
  }, [floorId, identity]);
  // the city's suites: who holds what (refreshed every 20 s), and this player's own suite told to the city
  const [suitesTick, setSuitesTick] = useState(0);
  useEffect(() => {
    void refreshSuites().then(() => setSuitesTick((n) => n + 1));
    const t = window.setInterval(() => { void refreshSuites().then(() => setSuitesTick((n) => n + 1)); }, 60_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => { setActiveSuite(lease?.slotId ?? ""); }, [lease?.slotId]);
  // timed tower events (Star Citizen in mind): say so when one starts, and once when you arrive during one
  const eventToldRef = useRef(0);
  useEffect(() => {
    const t = window.setInterval(() => {
      const e = eventNow();
      if (!e || eventToldRef.current === e.start) return;
      eventToldRef.current = e.start;
      sfx.pay(); flash(`TOWER EVENT · ${e.title} · UNTIL ${new Date(e.end).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
    }, 5000);
    return () => window.clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // room echo follows where you stand (user, Dec 20: reverb by room): the lobby and Mezzanine ring, offices are dry
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current; const me = w?.entities.get(PLAYER_ID);
      if (!w || !me) return;
      const f = plateNo(w);
      if (f.startsWith("B")) { setRoom("hall"); return; }
      // carpet, rugs, paintings and furniture soak it up everywhere else (user, Dec 21): only the lobby's marble walkway
      // and the bare concrete basements keep a faint tail
      const id = f === "01" ? roomAt(me.x, me.y, PLATE.lobbyEdges).id : "";
      setRoom(id === "walkway" ? "grand" : "dry");
    }, 1000);
    return () => window.clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // your own suite while you work from a company one (kept on the device)
  const stashedSlot = (): string | null => { try { return (JSON.parse(localStorage.getItem("salaryman.suite.stash") ?? "null") as { lease?: { slotId?: string } } | null)?.lease?.slotId ?? null; } catch { return null; } };
  // a company suite's wages: the company account pays; someone who can't spend from it (a MANAGER) covers it themselves;
  // an account too short to pay and they quit
  const payFromCompany = async (orgId: number, amount: number, ids: string[]) => {
    const amt = Math.ceil(amount);
    if (amt <= 0) return;
    const r = await fetch(`${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/"}api/sim/world/org/${orgId}/account/spend`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: amt, note: `WAGES · ${ids.length} STAFF` }) }).catch(() => null);
    if (r?.ok) return;
    const m = moneyRef.current;
    if (r?.status === 403 || !r) {
      if (m.bank + m.cash >= amt) { const fb = Math.min(m.bank, amt); setBankFiat((v) => v - fb); setCashFiat((v) => v - (amt - fb)); moneyRef.current = { ...m, bank: m.bank - fb, cash: m.cash - (amt - fb) }; return; }
    }
    setHires((hs) => hs.filter((h) => !ids.includes(h.rosterId)));
    flash(`THE COMPANY ACCOUNT COULDN'T PAY · ${ids.length} STAFF QUIT · PAY IN AT TERMINAL LINK › COMPANY`);
  };
  // when this device last changed the suite's layout itself (an adopted city layout doesn't count)
  const localBuiltAt = useRef(0);
  const adoptingBuilt = useRef(false);
  useEffect(() => { if (adoptingBuilt.current) adoptingBuilt.current = false; else localBuiltAt.current = Date.now(); }, [built]);
  // the company gave up the suite you were working from: back to your own (user, Dec 21)
  useEffect(() => {
    const l = leaseRef.current;
    if (suitesLoaded() && l?.company && !companyHeld.get(l.slotId)?.canRun) backToOwnRef.current?.("THE COMPANY NO LONGER RUNS SUITE " + l.slotId);
  }, [suitesTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const heldKey = lease ? `${lease.slotId}|${JSON.stringify(lease.card ?? null)}|${lease.name ?? ""}|${JSON.stringify(lease.logo ?? null)}|${lease.logoImage?.length ?? 0}|${parkCode}|${built.map((p) => `${p.type}${p.x},${p.y}`).join(";")}` : "";
  const hadSuite = useRef(false);
  useEffect(() => {
    const l = lease;
    // only give a suite back when the player actually lost it here, never just because this device opened without one
    if (!l) { if (hadSuite.current) void releaseSuite(); hadSuite.current = false; return; }
    hadSuite.current = true;
    void holdSuite(l.slotId, l.name, l.logo ?? generateLogo(l.name ?? "SUITE"), l.logoImage, builtRef.current.map((p) => (p.plate === PARKING_PLATE ? { ...p, gate: gateKey(l.slotId, parkCodeRef.current) } : p)), l.card, employmentsRef.current.find((e) => e.orgName.toUpperCase() === (l.name ?? "").toUpperCase())?.orgId).then((ok) => {
      if (ok === false) { sfx.deny(); flash(`ANOTHER PLAYER ALREADY HOLDS SUITE ${l.slotId} IN THIS CITY · SEE SHADOW SPACE`); }
    });
  }, [heldKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // what other players built inside their suites on this floor: every visitor sees the same layout
  useEffect(() => {
    const w = worldRef.current;
    if (!w) return;
    for (const id of [...w.props.keys()]) if (id.startsWith("held-")) w.props.delete(id);
    for (const h of othersHeld.values()) {
      if (h.slotId.slice(0, 2) !== plateNo(w)) continue;
      if (h.slotId === leaseRef.current?.slotId) continue; // the company suite you work from: the game draws it
      for (const piece of h.layout) {
        const prop = pieceToProp(piece);
        if (!prop) continue;
        // a fogged office is private: its door is locked to you, so you ring its bell (user, Dec 21)
        const fog = piece.priv && (piece.type === "door" || piece.type === "doorv");
        w.props.set(`held-${h.slotId}-${prop.id}`, { ...prop, id: `held-${h.slotId}-${prop.id}`, ...(fog ? { auto: true, lock: { method: "passcode" as const, key: `fog:${h.slotId}:${piece.id}`, ...(((r) => (r ? { exitRect: r } : {}))(roomBehind(h.slotId, h.layout, piece))) } } : {}) });
      }

    }
    invalidateCollision(w);
    // a guest who set the fog in your own office: take their change, unless you just set it yourself
    const mine = leaseRef.current ? mineHeld.get(leaseRef.current.slotId) : undefined;
    if (mine && Date.now() - localFogAt.current > 6000) {
      const srv = new Map(mine.map((p) => [p.id, !!p.priv]));
      if (builtRef.current.some((p) => srv.has(p.id) && srv.get(p.id) !== !!p.priv)) setBuilt((v) => v.map((p) => (!srv.has(p.id) || srv.get(p.id) === !!p.priv ? p : srv.get(p.id) ? { ...p, priv: true } : (({ priv: _p, ...rest }) => rest)(p))));
    }
    // a company suite another manager changed (user, Dec 21): take the city's layout, unless you changed it just now
    if (mine && leaseRef.current?.company !== undefined && Date.now() - localBuiltAt.current > 15000 && buildJobsRef.current.length === 0 && !planJobRef.current) {
      const key = (ps: Piece[]) => ps.map((p) => `${p.type}${p.x},${p.y}`).sort().join(";");
      if (key(mine) !== key(builtRef.current)) { adoptingBuilt.current = true; setBuilt(mine.map(({ ...p }) => p)); flash("SOMEONE ELSE CHANGED THIS SUITE · YOUR VIEW IS UP TO DATE"); }
    }
    // whose office each of your doors is (the city keeps it): the name goes on the door plate
    if (mine) {
      const names = new Map(mine.filter((p) => p.occName).map((p) => [p.id, p.occName as string]));
      if (builtRef.current.some((p) => (names.get(p.id) ?? undefined) !== p.occName)) setBuilt((v) => v.map((p) => (names.get(p.id) === p.occName ? p : names.has(p.id) ? { ...p, occName: names.get(p.id) } : (({ occName: _o, ...rest }) => rest)(p))));
    }
    // offices given to you in anyone's suite open for you
    const me = w.entities.get(PLAYER_ID);
    if (me) {
      const ks = [...myOffices].map((k) => `pass:fog:${k}`);
      me.keys = [...(me.keys ?? []).filter((k) => !k.startsWith("pass:fog:") || ks.includes(k) || letInKeys.current.has(k)), ...ks.filter((k) => !me.keys?.includes(k))];
      // the company's suites open for MANAGER and up (user, Dec 21)
      const cs = [...companyHeld].filter(([, c]) => c.canRun).map(([slot]) => `card:${suiteKey(slot)}`);
      me.keys = [...(me.keys ?? []), ...cs.filter((k) => !me.keys?.includes(k))];
    }
  }, [suitesTick, floorId]);
  // the city's shelves, pulled every 30 s: what other players bought is gone here too
  useEffect(() => {
    const pull = () => void fetchShelves().then((rows) => { if (rows) setShelves((sh) => { const counts = { ...sh.counts }; for (const r of rows) counts[`${r.shop}::${r.item}`] = r.count; return { ...sh, counts }; }); });
    pull();
    const t = window.setInterval(pull, 120_000);
    return () => window.clearInterval(t);
  }, []);
  // B1 couriers restock each shop they reach (once per shop per run)
  useEffect(() => {
    const done = new Set<string>();
    const t = window.setInterval(() => {
      const w = worldRef.current, spots = lifeSpotsRef.current;
      if (!w || !spots) return;
      const hour = new Date().getHours();
      for (const e of w.entities.values()) {
        if (!e.lifeSig?.startsWith("courier")) continue;
        for (const [biz, at] of spots.shops) {
          const k = `${hour}:${e.id}:${biz}`;
          if (done.has(k) || Math.abs(at.x - e.x) + Math.abs(at.y - e.y) > 4) continue;
          done.add(k);
          const shop = LOBBY_SHOP_NPCS.find((n) => n.businessId === biz);
          if (!shop) continue;
          setShelves((s) => restockShop(s, shop.name, tradeFor(shop.name).stock));
          void restockOnServer(shop.name);
          const me = w.entities.get(PLAYER_ID);
          if (me && Math.abs(me.x - e.x) + Math.abs(me.y - e.y) <= 10) flash(`${e.lifeSig === SUPPLY_SIG ? "B4 VITAL SUPPLIES" : "B1 DELIVERY"} · ${brandOf(shop.name).name} RESTOCKED`);
        }
      }
      if (done.size > 400) done.clear();
    }, 1000);
    return () => window.clearInterval(t);
  }, [flash]);
  // the B1 construction crew, seen at work (user, Dec 18: "we need to see physically people building"): up to three
  // builders step in at your suite door, walk the crates still to build and swing their hammers at each one
  const crewUp = useCallback((w: World, targets: Array<{ x: number; y: number }>) => {
    const l = leaseRef.current;
    const door = l ? suiteFrame(l.slotId) : null;
    const startRaw = door ? door.at(door.aisle, 1) : lifeSpotsRef.current?.service ?? carExit("E1");
    const unit = ROSTER.filter((n) => /construct/i.test(n.unitId));
    const want = Math.min(3, Math.max(1, Math.ceil(targets.length / 4)));
    const crew = [...w.entities.values()].filter((e) => e.lifeSig === "builder-crew");
    for (let k = 0; k < want; k += 1) {
      const mine = targets.filter((_, i) => i % want === k).map((p) => nearestWalkable(w, p.x, p.y, 2)).filter((p): p is { x: number; y: number } => !!p);
      if (!mine.length) continue;
      let e = crew[k];
      if (!e) {
        const who = unit.length ? unit[(new Date().getHours() + k) % unit.length] : null;
        const start = nearestWalkable(w, startRaw.x, startRaw.y, 4) ?? startRaw;
        e = createNpc(`builder-crew-${k}`, who?.name ?? "Builder", "builder", start.x, start.y, mine);
        e.lifeSig = "builder-crew"; e.yields = true;
        w.entities.set(e.id, e);
      } else if (e.leaveAtEnd) continue;
      else { e.npcWaypoints = mine; e.npcWaypointIndex = (e.npcWaypointIndex ?? 0) % mine.length; }
      e.leaveAtEnd = false;
    }
    // at work (user, Dec 18: "more animation with workers"): a builder who reaches a crate stops there, turns to it and
    // works it: kneeling to fit and fasten, or standing to hammer, with a knock you can hear when you are near
    const me = w.entities.get(PLAYER_ID);
    for (const e of w.entities.values()) {
      if (e.lifeSig !== "builder-crew" || e.leaveAtEnd) continue;
      const crate = targets.find((p) => Math.max(Math.abs(p.x - e.x), Math.abs(p.y - e.y)) <= 1);
      if (!crate) continue;
      const dx = crate.x - e.x, dy = crate.y - e.y;
      if (dx || dy) e.facing = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
      e.pauseTicks = 110;
      if (Math.random() < 0.45) e.workUntil = Date.now() + 1900;
      else if ((e.punchTicks ?? 0) <= 0) { e.punchTicks = 36; e.workUntil = 0; }
      if (me && Math.abs(me.x - e.x) + Math.abs(me.y - e.y) < 14 && Math.random() < 0.6) sfx.click();
    }
  }, []);
  const crewDone = useCallback((w: World) => {
    const exit = lifeSpotsRef.current?.service ?? carExit("E1");
    for (const e of w.entities.values()) if (e.lifeSig === "builder-crew" && !e.leaveAtEnd) { e.npcWaypoints = [exit]; e.npcWaypointIndex = 0; e.npcPath = []; e.leaveAtEnd = true; }
  }, []);
  // construction orders waiting for a crew: the piece, the crate marking the spot, and when the builder started work
  const buildJobsRef = useRef<{ piece: Piece; crateId: string; at: number; workFrom: number }[]>([]);
  const finishBuild = useCallback((j: { piece: Piece; crateId: string }) => {
    const w = worldRef.current;
    if (w) { w.props.delete(j.crateId); const prop = pieceToProp(j.piece); if (prop) w.props.set(prop.id, prop); }
    setBuilt((v) => [...v, j.piece]);
  }, []);
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      const jobs = buildJobsRef.current;
      if (!w || !jobs.length) return;
      crewUp(w, jobs.map((j) => j.piece));
      const crew = [...w.entities.values()].filter((e) => e.lifeSig === "builder-crew");
      const now = Date.now();
      for (const j of [...jobs]) {
        const near = crew.some((c) => Math.abs(c.x - j.piece.x) + Math.abs(c.y - j.piece.y) <= 2);
        if (near && !j.workFrom) j.workFrom = now;
        // about five seconds of work a piece; a crew that cannot reach it still finishes in forty seconds (kept short for testing)
        const done = (j.workFrom && now - j.workFrom > 5000) || now - j.at > 40_000;
        if (done) { buildJobsRef.current = buildJobsRef.current.filter((x) => x !== j); finishBuild(j); sfx.coin(); flash(`${(catalogItem(j.piece.type)?.label ?? j.piece.type).toUpperCase()} IN PLACE`); }
      }
      if (!buildJobsRef.current.length && !planJobRef.current) crewDone(w);
    }, 500);
    return () => window.clearInterval(t);
  }, [finishBuild, flash, crewUp, crewDone]);
  // leaving the floor with orders open: the crew finishes them while you are away
  useEffect(() => () => { for (const j of buildJobsRef.current) finishBuild(j); buildJobsRef.current = []; }, [floorId, finishBuild]);
  // B3 Disaster Response: while a disaster holds this floor, responders come up the service elevator and work the floor
  const disasterHere = power.disaster?.floorId === floorId ? power.disaster.startedAt : 0;
  useEffect(() => {
    if (!disasterHere) return;
    const send = () => {
      const w = worldRef.current;
      const seats = floorData.restSeats ?? [];
      if (!w || !seats.length || [...w.entities.values()].some((e) => e.lifeSig === DISASTER_SIG)) return;
      const crew = ROSTER.filter((n) => n.unitId === DISASTER_UNIT);
      const start = lifeSpotsRef.current?.service ?? carExit("E1");
      for (let i = 0; i < Math.min(DISASTER_CREW, crew.length); i++) {
        const who = crew[(new Date().getHours() + i) % crew.length];
        if (w.entities.has(lifeId(who.id))) continue;
        const stops = [0, 1, 2].map((k) => seats[(i * 7 + k * 11 + disasterHere) % seats.length]);
        const e = createNpc(lifeId(who.id), who.name, "builder", start.x, start.y, [...stops, start]);
        e.lifeSig = DISASTER_SIG; e.leaveAtEnd = true; e.yields = true;
        w.entities.set(e.id, e);
      }
      flash("B3 DISASTER RESPONSE IS ON THE FLOOR");
    };
    const first = window.setTimeout(send, 4000);
    const again = window.setInterval(send, 120_000);
    return () => { window.clearTimeout(first); window.clearInterval(again); };
  }, [disasterHere, floorData, flash]);
  // B2 Corporate Security: two guards walk the halls of every upper floor without security of its own
  useEffect(() => {
    if (!patrolFloor(floorId)) return;
    const put = () => {
      const w = worldRef.current;
      const seats = floorData.restSeats ?? [];
      if (!w || seats.length < 2 || [...w.entities.values()].some((e) => e.npcRole === "security")) return;
      const guards = ROSTER.filter((n) => n.unitId === PATROL_UNIT);
      const start = lifeSpotsRef.current?.service ?? carExit("E1");
      for (let i = 0; i < Math.min(PATROL_GUARDS, guards.length); i++) {
        const who = guards[(new Date().getHours() * 2 + i) % guards.length];
        if (w.entities.has(lifeId(who.id))) continue;
        const loop = [0, 1, 2, 3].map((k) => seats[(i * 5 + k * Math.max(1, Math.floor(seats.length / 4))) % seats.length]);
        const e = createNpc(lifeId(who.id), who.name, "security", start.x, start.y, loop);
        e.lifeSig = PATROL_SIG; e.yields = true;
        w.entities.set(e.id, e);
      }
    };
    const first = window.setTimeout(put, 3000);
    return () => window.clearTimeout(first);
  }, [floorId, floorData]);
  // B4 Vital Supplies: every 20 minutes one of the store's people carries medicine, water and food to the vital counters
  useEffect(() => {
    let lastSlot = -1;
    const t = window.setInterval(() => {
      const w = worldRef.current, spots = lifeSpotsRef.current;
      if (!w || !spots) return;
      const now = new Date(), slot = now.getHours() * 60 + Math.floor(now.getMinutes() / SUPPLY_EVERY_MIN) * SUPPLY_EVERY_MIN;
      if (slot === lastSlot || [...w.entities.values()].some((e) => e.lifeSig === SUPPLY_SIG)) return;
      const stops = [...spots.shops].filter(([biz]) => isVitalShop(LOBBY_SHOP_NPCS.find((n) => n.businessId === biz)?.name ?? "")).map(([, at]) => at);
      if (!stops.length) return;
      const who = crewOnShift(ROSTER.filter((n) => n.unitId === SUPPLY_UNIT), Math.floor(slot / SUPPLY_EVERY_MIN));
      if (!who || w.entities.has(lifeId(who.id))) return;
      lastSlot = slot;
      const start = spots.service ?? carExit("E1");
      const e = createNpc(lifeId(who.id), who.name, "builder", start.x, start.y, [...stops, start]);
      e.ride = crewTruck(who.id);
      e.lifeSig = SUPPLY_SIG; e.leaveAtEnd = true; e.yields = true;
      w.entities.set(e.id, e);
    }, 30_000);
    return () => window.clearInterval(t);
  }, []);
  // basement crews (B5 power, B6 plumbing, B6 water & air) come up when broken things pile up, fix them and go back down
  useEffect(() => {
    const send = window.setInterval(() => {
      const w = worldRef.current;
      if (!w) return;
      for (const job of CREW_JOBS) {
        if ([...w.entities.values()].some((e) => e.lifeSig === crewSig(job.key))) continue;
        const broken = [...w.props.values()].filter((p) => p.sprite === job.broken);
        if (broken.length < CREW_AT) continue;
        const who = crewOnShift(ROSTER.filter((n) => n.unitId === job.unit), new Date().getHours());
        if (!who || w.entities.has(lifeId(who.id))) continue;
        const start = lifeSpotsRef.current?.service ?? carExit("E1");
        const route = sweepRoute(start, broken, CREW_TRIP);
        const e = createNpc(lifeId(who.id), who.name, "builder", start.x, start.y, [...route, start]);
        e.lifeSig = crewSig(job.key); e.leaveAtEnd = true; e.yields = true;
        w.entities.set(e.id, e);
      }
    }, CREW_CHECK_MS);
    const fix = window.setInterval(() => {
      const w = worldRef.current;
      if (!w) return;
      for (const e of w.entities.values()) {
        const job = CREW_JOBS.find((j) => e.lifeSig === crewSig(j.key));
        if (!job) continue;
        for (const p of w.props.values()) if (p.sprite === job.broken && Math.abs(p.x - e.x) + Math.abs(p.y - e.y) <= 1) { p.sprite = job.fixed; p.interaction = undefined; sfx.click(); }
      }
    }, 600);
    return () => { window.clearInterval(send); window.clearInterval(fix); };
  }, []);
  // the B1 trash crew comes up the service elevator when a floor gets messy, bins the litter and goes back down
  useEffect(() => {
    const send = window.setInterval(() => {
      const w = worldRef.current;
      if (!w || [...w.entities.values()].some((e) => e.lifeSig === "sweeper")) return;
      const litter = [...w.props.values()].filter((p) => p.sprite === "litter" && (litterItem(p.id) ?? TRASH_ITEM) === TRASH_ITEM);
      if (litter.length < SWEEP_AT) return;
      const crew = ROSTER.filter((n) => n.unitId === "B1-trash");
      if (!crew.length) return;
      const who = crew[new Date().getHours() % crew.length];
      if (w.entities.has(lifeId(who.id))) return;
      const start = lifeSpotsRef.current?.service ?? carExit("E1");
      const route = sweepRoute(start, litter);
      const e = createNpc(lifeId(who.id), who.name, "builder", start.x, start.y, [...route, start]);
      e.ride = crewTruck(who.id);
      e.lifeSig = "sweeper"; e.leaveAtEnd = true; e.yields = true;
      w.entities.set(e.id, e);
    }, SWEEP_CHECK_MS);
    // the sweeper picks up whatever piece they are standing by
    const pick = window.setInterval(() => {
      const w = worldRef.current;
      if (!w) return;
      for (const e of w.entities.values()) {
        if (e.lifeSig !== "sweeper") continue;
        for (const p of w.props.values()) if (p.sprite === "litter" && (litterItem(p.id) ?? TRASH_ITEM) === TRASH_ITEM && Math.abs(p.x - e.x) + Math.abs(p.y - e.y) <= 1) w.props.delete(p.id);
      }
    }, 500);
    return () => { window.clearInterval(send); window.clearInterval(pick); };
  }, []);
  // on the cleaning detail the floor gets dirty faster, so there is always a piece to bin
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      if (!w || !onDetail(loadDetail(), Date.now())) return;
      const seats = floorData.restSeats ?? [];
      if (!seats.length || [...w.props.values()].filter((p) => p.sprite === "litter").length >= LITTER_CAP) return;
      const s = seats[Math.floor(Math.random() * seats.length)];
      const x = s.x + (Math.random() < 0.5 ? -3 : 3), y = s.y + (Math.random() < 0.5 ? -2 : 2);
      if (!isWorldWalkable(w, x, y)) return;
      const id = litterId(TRASH_ITEM);
      w.props.set(id, { id, kind: "item", sprite: "litter", x, y, solid: false, interaction: "pickup" });
    }, DETAIL_LITTER_MS);
    return () => window.clearInterval(t);
  }, [floorData]);
  // speed perks: the player's walk speeds up for a while (soda, coffee, espresso, beer)
  const rushUntil = useRef(0);
  const applyRush = useCallback((name: string) => {
    const r = RUSH[name];
    const me = worldRef.current?.entities.get(PLAYER_ID);
    if (!r || !me) return;
    me.pace = r.pace;
    rushUntil.current = Date.now() + r.minutes * 60_000;
    window.setTimeout(() => { if (Date.now() >= rushUntil.current - 50) { const m2 = worldRef.current?.entities.get(PLAYER_ID); if (m2) m2.pace = 1; } }, r.minutes * 60_000);
  }, []);
  // making a fire (user, Dec 18, the @ansenjeo clip): kneel, strike, the kindling catches, and a small fire burns on the
  // ground in front of you with sparks rising and a warm pool of light; it warms you like a camp barrel and burns out
  // after ten minutes. Security doesn't like open fires: one in sight puts it out.
  const makeFireRef = useRef<(() => void) | null>(null);
  makeFireRef.current = () => {
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
    if (!w || !me) return;
    const d = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[me.facing ?? "s"] ?? [0, 1];
    const x = Math.round(me.x + d[0]), y = Math.round(me.y + d[1]);
    if (!isWorldWalkable(w, x, y)) { sfx.deny(); flash("NO ROOM FOR A FIRE THERE · FACE OPEN FLOOR"); return; }
    me.kneeling = true;
    sfx.click(); flash("YOU KNEEL AND STRIKE A MATCH…");
    window.setTimeout(() => sfx.click(), 900);
    window.setTimeout(() => {
      const w2 = worldRef.current, m2 = w2?.entities.get(PLAYER_ID);
      if (m2) m2.kneeling = false;
      if (!w2 || !isWorldWalkable(w2, x, y)) return;
      const id = `campfire-${Date.now()}`;
      w2.props.set(id, { id, kind: "fire", sprite: "campfire", x, y, solid: true });
      sfx.rest(); flash("THE KINDLING CATCHES · A FIRE · STAY CLOSE TO WARM UP");
      window.setTimeout(() => { if (worldRef.current?.props.delete(id)) flash("YOUR FIRE BURNS DOWN TO ASH"); }, 10 * 60_000);
      const guard = [...w2.entities.values()].find((e) => e.npcRole === "security" && Math.hypot(e.x - x, e.y - y) <= 20);
      if (guard) window.setTimeout(() => { if (worldRef.current?.props.delete(id)) { sfx.deny(); flash("SECURITY PUT YOUR FIRE OUT · NO OPEN FIRES IN THE TOWER"); } }, 15_000);
    }, 3000);
  };
  // riding (user, Dec 18, the @ansenjeo clip: a mount glides, leans into turns and carries its momentum): on a scooter
  // you move at a bit over twice your walking speed; the scene draws the scooter under you, banked into each turn
  const [riding, setRiding] = useState<{ item: string; use: string; look: string } | null>(null);
  const ridingRef = useRef(riding); ridingRef.current = riding;
  // passengers (user, Dec 19: "people can ride up to 4"; the ACE: 3 in the back, 2 kids on the sides of the front):
  // while riding, T (or a tap) on someone offers them a lift; they hop on and get off where you stop, with a small tip
  const [riders, setRiders] = useState<Array<Passenger & { e: Entity; at: number }>>([]);
  const ridersRef = useRef(riders); ridersRef.current = riders;
  const withRiders = (look?: string) => {
    if (!look) return look;
    const sc = ridingRef.current ? scootersRef.current[ridingRef.current.item] : undefined;
    const bare = !!sc && isApe(sc) && !(sc.cargo ?? []).length;
    if (!ridersRef.current.length && !bare) return look;
    const [a, b, m = ""] = look.split("|");
    return `${a}|${b}|${[...m.split(",").filter(Boolean), ...riderMods(ridersRef.current), ...(bare ? ["empty"] : [])].join(",")}`;
  };
  // the ride you can load right now: the one you are on, or yours parked within three tiles
  const rideHere = (): { item: string; sc: Scooter } | null => {
    const r = ridingRef.current;
    if (r) return { item: r.item, sc: scooterFor(scootersRef.current, r.item, r.use) };
    const pk = parkedRef.current, me = worldRef.current?.entities.get(PLAYER_ID);
    if (pk && me && pk.floor === floorIdRef.current && Math.hypot(me.x - pk.x, me.y - pk.y) <= 3) return { item: pk.item, sc: scooterFor(scootersRef.current, pk.item, pk.use) };
    return null;
  };
  offerLiftRef.current = (t) => offerLift(t);
  rideHereRef.current = () => rideHere();
  const [, setCargoTick] = useState(0);
  const offerLift = (t: Entity) => {
    const r = ridingRef.current, w = worldRef.current;
    if (!r || !w) return;
    const sc = scootersRef.current[r.item];
    if (!sc) return;
    const shopKeeper = floorNpcs.some((n) => n.id === t.id);
    const name = (t.displayName ?? "SOMEONE").toUpperCase();
    if (shopKeeper || t.npcRole === "security" || t.hostileTo || t.id === BODYGUARD_ID || t.id === DOORGUARD_ID || t.id === SUITE_GUARD_ID || t.lifeSig?.startsWith("staff:")) { flash(`${name} CAN'T LEAVE THEIR POST`); return; }
    const hh = householdOf(t.id.slice(5));
    const kid = !!hh?.children.some((c) => lifeId(c.id) === t.id);
    if (!hasSeat(sc, ridersRef.current, kid)) { sfx.deny(); const st = seatsOf(sc); flash(`NO ROOM · ${ridersRef.current.length} ABOARD · SEATS ${st.adults}${st.kids ? ` + ${st.kids} KIDS` : ""}`); return; }
    const pid = t.id.startsWith("life:") ? t.id.slice(5) : t.id;
    const yes = rapportOf(pid).disp > -15 && (t.id.length * 7 + new Date().getHours()) % 4 !== 0;
    if (!yes) { sayOver(t.id, ["I'll walk, thanks.", "Not today.", "I'm good."][t.id.length % 3], 2500); return; }
    w.entities.delete(t.id); ABOARD.add(t.id);
    setRiders((rs) => [...rs, { id: t.id, name, kid, e: t, at: Date.now() }]);
    setRiding({ ...r }); sfx.click();
    flash(`${name} HOPS ON · ${ridersRef.current.length + 1} ABOARD`);
  };
  // getting off (any way): everyone aboard steps down beside you; grown-ups who rode a while leave a ƒ5 tip
  useEffect(() => {
    if (riding || !ridersRef.current.length) return;
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
    let tips = 0;
    const list = ridersRef.current;
    list.forEach((rd, k) => {
      ABOARD.delete(rd.id);
      if (!w || !me) return;
      let spot: { x: number; y: number } | null = null;
      for (let d = 1; d <= 4 && !spot; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, -d], [d, -d], [-d, d]]) { const x = Math.round(me.x) + dx, y = Math.round(me.y) + dy; if (isWorldWalkable(w, x, y) && ![...w.entities.values()].some((e) => e.x === x && e.y === y)) { spot = { x, y }; break; } }
      const e = rd.e; e.x = spot?.x ?? me.x; e.y = spot?.y ?? me.y; e.npcPath = []; e.npcWaypointIndex = 0;
      w.entities.set(e.id, e);
      if (!rd.kid && Date.now() - rd.at > 20_000) tips += Math.round(atMarket(5));
      if (k === 0) sayOver(e.id, ["Thanks for the lift.", "Much faster. Thanks.", "Appreciate it."][e.id.length % 3], 2500);
    });
    setRiders([]);
    if (tips) { setCashFiat((c) => c + tips); tagFiat("earned", tips); }
    flash(`${list.length} HOPPED OFF${tips ? ` · +ƒ${tips} IN TIPS` : ""}`);
  }, [riding]);
  const loadOnRide = (where: "hand" | "case", index: number) => {
    const rh = rideHere();
    if (!rh) return;
    let name: string | null = null;
    if (where === "hand") {
      if (index < 2) { const key = index === 0 ? "primary" : "secondary"; name = pocketRef.current[key]; if (name) setPocketItems({ ...pocketRef.current, [key]: null }); }
      else { name = extraRef.current[index - 2] ?? null; if (name) setExtra((e) => e.map((v, i) => (i === index - 2 ? null : v))); }
    } else { name = bagRef.current[index] ?? null; if (name) setBag((b) => b.filter((_, i) => i !== index)); }
    if (!name) return;
    const cargo = rh.sc.cargo ?? [];
    rh.sc.cargo = [...cargo, name]; scootersRef.current[rh.item] = rh.sc; saveScooters(scootersRef.current);
    setCargoTick((n) => n + 1); sfx.click();
    flash(`${name} LOADED · ${loadOf(rh.sc.cargo)}/${capacityOf(rh.sc)} UNITS`);
  };
  const unloadFromRide = (index: number) => {
    const rh = rideHere();
    const name = rh?.sc.cargo?.[index];
    if (!rh || !name) return;
    rh.sc.cargo = rh.sc.cargo!.filter((_, i) => i !== index); scootersRef.current[rh.item] = rh.sc; saveScooters(scootersRef.current);
    const pk = pocketRef.current;
    if (!pk.primary || !pk.secondary) setPocketItems(!pk.primary ? { ...pk, primary: name } : { ...pk, secondary: name });
    else setBag((b) => [...b, name]);
    setCargoTick((n) => n + 1); sfx.click();
  };
  // SECONDHAND (user, Dec 19): the city's second-hand marketplace for rides and anything else you carry
  const [marketOpen, setMarketOpen] = useState(false);
  const [listings, setListings] = useState<Listing[] | null>([]);
  const refreshMarket = useCallback(() => { void loadMarket().then(setListings); }, []);
  const refreshMarketRef = useRef(refreshMarket); refreshMarketRef.current = refreshMarket;
  useEffect(() => { refreshMarket(); const t = window.setInterval(refreshMarket, 120_000); return () => window.clearInterval(t); }, [refreshMarket]);
  const takeFrom = (where: "hand" | "case", index: number): string | null => {
    let name: string | null = null;
    if (where === "hand") {
      if (index < 2) { const key = index === 0 ? "primary" : "secondary"; name = pocketRef.current[key]; if (name) setPocketItems({ ...pocketRef.current, [key]: null }); }
      else { name = extraRef.current[index - 2] ?? null; if (name) setExtra((e) => e.map((v, i) => (i === index - 2 ? null : v))); }
    } else { name = bagRef.current[index] ?? null; if (name) setBag((b) => b.filter((_, i) => i !== index)); }
    return name;
  };
  const giveItem = (name: string) => {
    const pk = pocketRef.current;
    if (!pk.primary || !pk.secondary) setPocketItems(!pk.primary ? { ...pk, primary: name } : { ...pk, secondary: name });
    else setBag((b) => [...b, name]);
  };
  const heldNames = () => [pocketRef.current.primary, pocketRef.current.secondary, ...extraRef.current, ...bagRef.current, ...Object.keys(scootersRef.current)].filter((x): x is string => !!x);
  // an item coming to you from the board (bought, or taken back): a ride brings its whole record with it
  const receiveListing = (l: Listing) => {
    const name = freeName(l.item, heldNames());
    if (l.kind === "ride" && l.data) {
      try {
        const d = JSON.parse(l.data) as Scooter;
        if (d && typeof d.paint === "string" && (d.engine === "gas" || d.engine === "electric")) {
          scootersRef.current[name] = { paint: d.paint, engine: d.engine, cond: Math.max(0, Math.min(100, Number(d.cond) || 0)), mods: Array.isArray(d.mods) ? d.mods.filter((m) => typeof m === "string") : [], charge: Math.max(0, Math.min(100, Number(d.charge ?? 100))), ...(d.body === "cart" || d.body === "ape" ? { body: d.body } : {}), ...(d.parts ? { parts: d.parts } : {}) };
          saveScooters(scootersRef.current);
        }
      } catch { /* keys without a record ride like new */ }
    }
    giveItem(name);
    return name;
  };
  const sellable = (): Sellable[] => {
    const out: Sellable[] = [];
    const ridden = ridingRef.current?.item;
    const det = (n: string) => { const sc = scootersRef.current[n]; return sc ? `CONDITION ${Math.round(sc.cond)}%` : `WEIGHT ${weightOf(n)}`; };
    [pocketItems.primary, pocketItems.secondary, ...extra].forEach((n, i) => { if (n && n !== ridden && !crateBrand(n)) out.push({ where: "hand", index: i, name: n, detail: det(n) }); });
    bag.forEach((n, i) => { if (n !== ridden && !crateBrand(n)) out.push({ where: "case", index: i, name: n, detail: det(n) }); });
    return out;
  };
  const listOnMarket = (sel: Sellable, price: number, note: string) => {
    if (ridingRef.current?.item === sel.name) { sfx.deny(); flash("GET OFF IT FIRST"); return; }
    const sc = scootersRef.current[sel.name];
    const ride = isRideName(sel.name) || !!sc;
    if (sc?.cargo?.length) { sfx.deny(); flash("UNLOAD ITS CARGO FIRST"); return; }
    const name = takeFrom(sel.where, sel.index);
    if (!name) return;
    const data = ride ? JSON.stringify({ ...(sc ?? scooterFor(scootersRef.current, name, tradeItem(name)?.use ?? "ride:mint")), cargo: [] }) : undefined;
    void listItem(name.replace(/ #\d+$/, ""), price, note, data).then((r) => {
      if (!r.ok) { giveItem(name); sfx.deny(); flash((r.error ?? "COULD NOT LIST IT").toUpperCase()); return; }
      if (ride) {
        delete scootersRef.current[name]; saveScooters(scootersRef.current);
        if (parkedRef.current?.item === name) { parkedRef.current = null; saveParked(); worldRef.current?.props.delete(PARK_ID); }
      }
      sfx.coin(); flash(`LISTED ON SECONDHAND · ${name} · ƒ${price.toLocaleString()}`); refreshMarket();
    });
  };
  const buyOnMarket = (l: Listing) => {
    const m = moneyRef.current;
    if (m.cash + m.bank < l.price) { sfx.deny(); flash("NOT ENOUGH"); return; }
    void marketStep(l.id, "buy").then((r) => {
      if (!r.ok) { sfx.deny(); flash((r.error ?? "ALREADY SOLD").toUpperCase()); refreshMarket(); return; }
      if (!spend(l.price)) return;
      const name = receiveListing(l);
      sfx.coin(); flash(`BOUGHT FROM ${l.seller} · ${name}${l.kind === "ride" ? " · USE THE KEYS TO RIDE" : ""}`); refreshMarket();
    });
  };
  const withdrawListing = (l: Listing) => {
    void marketStep(l.id, "withdraw").then((r) => {
      if (!r.ok) { sfx.deny(); flash((r.error ?? "ALREADY SOLD").toUpperCase()); refreshMarket(); return; }
      receiveListing(l); sfx.click(); flash(`${l.item} · BACK IN YOUR HANDS`); refreshMarket();
    });
  };
  const collectSale = (l: Listing) => {
    void marketStep(l.id, "collect").then((r) => {
      if (!r.ok || !r.pay) { refreshMarket(); return; }
      setBankFiat((b) => b + r.pay!); sfx.coin(); flash(`SOLD · ${l.item} · +ƒ${r.pay.toLocaleString()} INTO YOUR BANCO OMBRA ACCOUNT`); refreshMarket();
    });
  };
  // each scooter's condition, paint and add-ons, and your DRIVING skill (tiles ridden), kept on the device (data/vehicles.ts)
  const scootersRef = useRef<Record<string, Scooter>>(loadScooters());
  const drivingRef = useRef(loadDriving());
  const toggleRideRef = useRef<((item: string, use: string) => void) | null>(null);
  // parking (scooter follow-up): getting off leaves the scooter standing where you are, on that floor, for everyone to
  // see; the keys stay in your hand, and you ride again from beside it (F on it, or use the keys within two tiles)
  const parkedRef = useRef<{ item: string; use: string; look: string; floor: string; x: number; y: number; at?: number } | null>((() => { try { return JSON.parse(localStorage.getItem("salaryman.sim.parked") ?? "null"); } catch { return null; } })());
  const saveParked = () => { try { localStorage.setItem("salaryman.sim.parked", JSON.stringify(parkedRef.current)); } catch { /* ignore */ } };
  // a ride stolen while parked (user, Dec 18): the keys stop working and the parking spot clears
  markStolenRef.current = () => {
    const pk = parkedRef.current;
    if (!pk) return;
    // the ride is gone: its record and its keys go too (so a new one bought later starts fresh)
    delete scootersRef.current[pk.item]; saveScooters(scootersRef.current);
    const pkt = pocketRef.current;
    if (pkt.primary === pk.item) setPocketItems({ ...pkt, primary: null });
    else if (pkt.secondary === pk.item) setPocketItems({ ...pkt, secondary: null });
    else setBag((b) => { const i = b.indexOf(pk.item); return i < 0 ? b : [...b.slice(0, i), ...b.slice(i + 1)]; });
    parkedRef.current = null; saveParked(); worldRef.current?.props.delete(PARK_ID);
    sfx.deny(); flash(`YOUR ${pk.item} WAS STOLEN FROM WHERE YOU PARKED IT`);
  };
  const parkAt = (item: string, use: string, look: string) => {
    const me = worldRef.current?.entities.get(PLAYER_ID);
    if (!me) return;
    parkedRef.current = { item, use, look, floor: floorIdRef.current, x: Math.round(me.x), y: Math.round(me.y), at: Date.now() };
    saveParked();
    worldRef.current?.props.set(PARK_ID, { id: PARK_ID, kind: "decor", sprite: `scooter-${look.replace(/\|/g, "_")}`, x: parkedRef.current.x, y: parkedRef.current.y, solid: false, interaction: "ride", plate: `${item} · PARKED` });
  };
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current, pk = parkedRef.current;
      if (!w) return;
      const has = w.props.has(PARK_ID);
      if (pk && pk.floor === floorIdRef.current && !ridingRef.current) { if (!has) w.props.set(PARK_ID, { id: PARK_ID, kind: "decor", sprite: `scooter-${pk.look.replace(/\|/g, "_")}`, x: pk.x, y: pk.y, solid: false, interaction: "ride", plate: `${pk.item} · PARKED` }); }
      else if (has) w.props.delete(PARK_ID);
    }, 1000);
    return () => window.clearInterval(t);
  }, []);
  toggleRideRef.current = (item, use) => {
    const me = worldRef.current?.entities.get(PLAYER_ID);
    if (!me) return;
    if (ridingRef.current) { const r = ridingRef.current; setRiding(null); me.pace = 1; engineStop(); sfx.click(); parkAt(r.item, r.use, r.look); flash("PARKED · RIDE AGAIN FROM BESIDE IT"); return; }
    if (me.sneaking || me.kneeling || (me.fightTicks ?? 0) > 0) { sfx.deny(); flash("NOT NOW"); return; }
    const pk = parkedRef.current;
    if (pk && pk.item === item) {
      if (pk.floor !== floorIdRef.current) { sfx.deny(); flash(`YOUR SCOOTER IS PARKED ON FLOOR ${pk.floor}`); return; }
      if (Math.hypot(me.x - pk.x, me.y - pk.y) > 2.5) { sfx.deny(); flash("WALK BACK TO YOUR SCOOTER · IT'S ON THE RADAR"); return; }
      const was = scooterFor(scootersRef.current, item, use);
      if (pk.at) { was.charge = parkedCharge(was, Date.now() - pk.at); scootersRef.current[item] = was; }
      parkedRef.current = null; saveParked(); worldRef.current?.props.delete(PARK_ID);
    }
    const sc = scooterFor(scootersRef.current, item, use);
    scootersRef.current[item] = sc; saveScooters(scootersRef.current);
    if (broken(sc)) { sfx.deny(); flash(`${item} · WON'T START · ${partName(sc, weakestPart(sc))} GONE · TAKE IT TO ORIGINAL PAINT`); return; }
    if (chargeOf(sc) <= 0) { sfx.deny(); flash(sc.engine === "gas" ? `${item} · TANK EMPTY · ORIGINAL PAINT FILLS IT UP` : `${item} · BATTERY FLAT · PARK IT A WHILE TO CHARGE`); return; }
    const lvl = drivingLevel(drivingRef.current);
    setRiding({ item, use, look: rideLook(sc) }); me.pace = ridePace(sc, lvl); engineStart(sc.engine);
    flash(`${item} · ON · CONDITION ${Math.round(sc.cond)}% · ${chargeLabel(sc)} · DRIVING ${lvl}${partsOf(sc)[weakestPart(sc)] < 30 ? ` · ${partName(sc, weakestPart(sc))} NEEDS WORK` : ""}`);
  };
  // off the scooter if its keys leave your hands, or you sit, sneak, kneel or fight; riding wears it and trains DRIVING
  useEffect(() => {
    if (!riding) return;
    let last: { x: number; y: number } | null = null;
    let since = 0;
    const t = window.setInterval(() => {
      const me = worldRef.current?.entities.get(PLAYER_ID);
      const pk = pocketRef.current;
      const held = pk.primary === riding.item || pk.secondary === riding.item;
      if (!me || !held || me.sneaking || me.kneeling || me.pose === "sit" || (me.fightTicks ?? 0) > 0) { if (me) me.pace = 1; engineStop(); setRiding(null); parkAt(riding.item, riding.use, riding.look); flash("OFF THE SCOOTER · PARKED HERE"); return; }
      const sc = scootersRef.current[riding.item] ?? scooterFor(scootersRef.current, riding.item, riding.use);
      const moved = last ? Math.min(4, Math.hypot(me.x - last.x, me.y - last.y)) : 0;
      last = { x: me.x, y: me.y };
      const before = drivingLevel(drivingRef.current);
      drivingRef.current += moved;
      const lvl = drivingLevel(drivingRef.current);
      if (lvl > before) { sfx.rest(); flash(`DRIVING ${lvl} · FASTER, STEADIER, LESS WEAR`); }
      wearParts(sc, moved * wearPerTile(sc, lvl));
      const before2 = chargeOf(sc);
      sc.charge = Math.max(0, before2 - moved * drainPerTile(sc));
      if (before2 > 15 && sc.charge <= 15) flash(`${riding.item} · ${chargeLabel(sc)} · RUNNING LOW`);
      scootersRef.current[riding.item] = sc;
      if (sc.charge <= 0) { me.pace = 1; engineStop(); setRiding(null); parkAt(riding.item, riding.use, riding.look); saveScooters(scootersRef.current); sfx.deny(); flash(sc.engine === "gas" ? `${riding.item} · OUT OF FUEL · PARKED · ORIGINAL PAINT FILLS IT UP` : `${riding.item} · OUT OF CHARGE · PARKED · IT CHARGES WHILE IT SITS`); return; }
      engineSpeed(moved / (0.5 / (ridePace(sc, lvl) * 0.29)));
      // running people over (user, Dec 21: "players and vehicles can run over NPCs with consequences"): ride into
      // someone at speed and they go down, hurt; a heavy ride (a gas 150 or a cargo truck) can kill. It counts as an
      // assault: their people turn on you, the citizens turn, word spreads, and security fines and holds you if they see it
      const w = worldRef.current;
      if (w && moved >= 0.6) {
        const now = Date.now();
        const hit = [...w.entities.values()].find((e) => e.kind === "npc" && !e.dead && (e.downTicks ?? 0) === 0 && e.pose !== "sit" && !ridersRef.current.some((r) => r.e.id === e.id) && Math.hypot(e.x - me.x, e.y - me.y) <= 0.9 && (runOverAtRef.current.get(e.id) ?? 0) < now - 8000);
        if (hit) {
          runOverAtRef.current.set(hit.id, now);
          const heavy = sc.engine === "gas" || isApe(sc);
          const killed = heavy && Math.random() < 0.06;
          hit.downTicks = killed ? Number.MAX_SAFE_INTEGER : 60 * 10; hit.hurtTicks = 18;
          if (killed) hit.dead = true;
          sfx.hit(); setHitAt(now);
          wearParts(sc, 2);
          const victimId = isLifeId(hit.id) ? hit.id.slice(5) : undefined;
          const victimName = victimId ? ROSTER.find((n) => n.id === victimId)?.name : hit.displayName;
          const witnesses = [...w.entities.values()].filter((e) => e.kind === "npc" && e.id !== hit.id && !e.dead && Math.max(Math.abs(e.x - me.x), Math.abs(e.y - me.y)) <= 10);
          if (killed) { if (victimId) markDead(victimId); addDeed({ id: `killed-${victimId ?? hit.id}-${now}`, kind: "killed", victim: victimId, victimName, at: now, seen: witnesses.length > 0 }); moveStanding(KILL_STANDING); flash(`YOU RAN DOWN ${(hit.displayName ?? "SOMEONE").toUpperCase()} · THEY ARE DEAD`); }
          else { if (victimId) addDeed({ id: `assault-${victimId}-${dayOf(now)}`, kind: "assault", victim: victimId, victimName, at: now, seen: witnesses.length > 0 }); flash(`YOU RAN DOWN ${(hit.displayName ?? "SOMEONE").toUpperCase()}`); }
          if (!assaultedRef.current.has(hit.id)) { assaultedRef.current.add(hit.id); moveStanding(ASSAULT_STANDING); }
          if (victimId) {
            const bodies = [...w.entities.values()].filter((e) => isLifeId(e.id)).map((e) => ({ id: e.id.slice(5), x: e.x, y: e.y, down: (e.downTicks ?? 0) > 0, dead: e.dead }));
            defenders(victimId, bodies, me.x, me.y).forEach((id, i) => {
              const d = w.entities.get(`life:${id}`); if (!d) return;
              d.hostileTo = PLAYER_ID; d.standoffDone = true; d.npcPath = undefined;
              window.setTimeout(() => sayOver(d.id, i === 0 ? "You ran them down!" : DEFEND_LINES[(i + id.length) % DEFEND_LINES.length], 2600), 300 + i * 700);
            });
          }
          const guard = [...w.entities.values()].find((e) => e.npcRole === "security" && (e.downTicks ?? 0) === 0 && !e.dead && Math.max(Math.abs(e.x - me.x), Math.abs(e.y - me.y)) <= 25);
          if (guard) {
            offensesRef.current += 1;
            const fine = assaultFine(offensesRef.current) + (killed ? 5000 : 0);
            const m = moneyRef.current; const bill = splitCharge(fine, m.cash, m.bank);
            setCashFiat(m.cash - bill.fromCash); setBankFiat(m.bank - bill.fromBank); setDebtFiat(m.debt + bill.toDebt);
            guard.hostileTo = PLAYER_ID; guard.standoffDone = true; detainRef.current = guard.id;
            window.setTimeout(() => { flash(`SECURITY SAW THAT · RECKLESS DRIVING · FINED ƒ${fine.toLocaleString()} · ON YOUR RECORD`); sayOver(guard.id, "Off the scooter! Now!", 3000); }, 900);
          }
        }
      }
      if (broken(sc)) { me.pace = 1; engineStop(); setRiding(null); saveScooters(scootersRef.current); sfx.deny(); flash(`${riding.item} · BROKE DOWN · ${partName(sc, weakestPart(sc))} · ORIGINAL PAINT CAN FIX IT`); return; }
      const pace = ridePace(sc, lvl);
      if (me.pace !== pace) me.pace = pace;
      if ((since += 500) >= 10_000) { since = 0; saveScooters(scootersRef.current); saveDriving(drivingRef.current); }
    }, 500);
    return () => { window.clearInterval(t); saveScooters(scootersRef.current); saveDriving(drivingRef.current); };
  }, [riding, flash]);
  useEffect(() => () => engineStop(), []);
  // real enterprises (ORIGINAL PAINT, the owner's own company): claimed in game, NPC-run, real-sale inquiries to the owner
  const [enterprises, setEnterprises] = useState<Enterprises | null>(null);
  const refreshEnterprises = useCallback(() => { void loadEnterprises().then((e) => { if (e) setEnterprises(e); }); }, []);
  useEffect(() => { refreshEnterprises(); const t = window.setInterval(refreshEnterprises, 5 * 60_000); return () => window.clearInterval(t); }, [refreshEnterprises]);
  const shopExtra = (shop: string) => {
    const brand = ENTERPRISE_SHOP[shop];
    if (!brand || !enterprises) return null;
    const ent = enterprises.enterprises.find((e) => e.brand === brand) ?? null;
    const models = tradeFor(shop).stock.filter((s) => s.use?.startsWith("ride:")).map((s) => s.name);
    return (
      <EnterpriseBox key={`${brand}-${ent?.siteUrl ?? ""}`} brand={brand} ent={ent} canClaim={enterprises.canClaim} models={models}
        onClaim={() => { void claimEnterprise(brand).then((r) => { if (r.ok) { sfx.pay(); flash(`${brand} · YOURS · NPCs KEEP RUNNING IT`); refreshEnterprises(); } else { sfx.deny(); flash(r.error.toUpperCase()); } }); }}
        onInquire={(model, note) => { void sendInquiry(brand, model, note).then((r) => { if (r.ok) { sfx.click(); flash(`INQUIRY SENT · THE OWNER OF ${brand} ANSWERS REAL SALES BY DIRECT MESSAGE`); } else { sfx.deny(); flash(r.error.toUpperCase()); } }); }}
        onSite={(url, on) => { void setEnterpriseSite(brand, url, on).then((r) => { if (r.ok) { sfx.click(); flash(on && url ? "REAL STORE LINK SHOWN IN THE SHOP" : "REAL STORE LINK HIDDEN"); refreshEnterprises(); } else { sfx.deny(); flash(r.error.toUpperCase()); } }); }} />
    );
  };
  /** The scooter in your hand (name and shop spec), for the ORIGINAL PAINT repair and customizing counter. */
  const heldScooter = () => {
    const pk = pocketRef.current;
    for (const n of [pk.primary, pk.secondary]) {
      const it = n ? tradeItem(n) : undefined;
      if (n && it?.use?.startsWith("ride:")) return { item: n, sc: scooterFor(scootersRef.current, n, it.use) };
    }
    return null;
  };
  /** When you last bought at each shop: a customer drinks from that shop's cooler for free (data/water.ts). */
  const customerRef = useRef<Record<string, number>>({});
  /** Anything bought in a tower shop, used from a hand or the SUITCASE. Returns false if it is not a shop item with a use. */
  const useShopItem = useCallback((name: string): boolean => {
    const it = tradeItem(name);
    if (!it?.use || it.use === "carry") return false;
    const [kind, arg] = it.use.split(":");
    if (kind === "regen") {
      const r = CONSUMABLE_REGEN[arg];
      if (r) startRegen(r);
      if (DRINK_KEYS.has(arg)) bodyRef.current.lastDrinkAt = Date.now(); else bodyRef.current.lastMealAt = Date.now();
      applyRush(arg);
      sfx.rest();
      flash(`${name} · ${it.note}`);
      // dirty and irradiated water quench thirst but can poison you (data/water.ts)
      const g = (Object.values(WATER) as Array<(typeof WATER)[WaterGrade]>).find((w) => w.regen === arg);
      if (g && g.poison > 0 && Math.random() < g.poisonChance) { poisonBody(bodyRef.current, g.poison); window.setTimeout(() => flash(`YOUR STOMACH TURNS · ${g.label} · POISONED`), 2500); }
    } else if (kind === "xp") { setXp((x) => x + Number(arg)); sfx.coin(); flash(`${name} · +${arg} XP`); }
    else if (kind === "focus") { buffRef.current.focus = Math.max(Date.now(), buffRef.current.focus ?? 0) + Number(arg) * 60_000; flash(`${name} · FOCUS`); }
    else if (kind === "fire") { makeFireRef.current?.(); }
    else if (kind === "drug") {
      // a short lift, then the crash; every dose builds the habit (data/drugs.ts)
      const d = drugByName(arg);
      if (!d) return false;
      const now = Date.now(), until = now + d.minutes * 60_000;
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (d.effect.pace && me) { me.pace = d.effect.pace; rushUntil.current = until; window.setTimeout(() => { if (Date.now() >= rushUntil.current - 50) { const m2 = worldRef.current?.entities.get(PLAYER_ID); if (m2) m2.pace = 1; } }, d.minutes * 60_000); }
      if (d.effect.focus) buffRef.current.focus = Math.max(now, buffRef.current.focus ?? 0) + d.minutes * 60_000;
      if (d.effect.iron) buffRef.current.iron = Math.max(now, buffRef.current.iron ?? 0) + d.minutes * 60_000;
      if (d.effect.steady) buffRef.current.steady = Math.max(now, buffRef.current.steady ?? 0) + d.minutes * 60_000;
      const h = dose(loadHabit(), now); saveHabit(h);
      window.setTimeout(() => { staminaRef.current = Math.max(1, staminaRef.current - d.crashQuarters); setStamina(staminaRef.current); flash(`${d.name} WEARS OFF · THE CRASH`); }, d.minutes * 60_000);
      sfx.rest();
      flash(`${d.name} · ${d.note}${hooked(h, now) ? " · YOU'RE HOOKED" : ""}`);
    }
    else return false;
    return true;
  }, [flash, startRegen, applyRush]);
  // a NET order is walked to you by a B1 courier (user, Dec 19: shop sites on the terminals' quick links): from the
  // service elevator on the lobby, otherwise from down the hall; it is yours when they reach you, or within 90 seconds
  const dispatchCourier = useCallback((item: string, give: () => void) => {
    const world = worldRef.current; const me = world?.entities.get(PLAYER_ID);
    const id = `netcourier:${Date.now()}`;
    if (world && me) {
      const src = lifeSpotsRef.current?.service ?? nearestWalkable(world, Math.round(me.x) + 12, Math.round(me.y), 6) ?? { x: me.x, y: me.y };
      const c = createNpc(id, "Courier", "visitor", src.x, src.y, [{ x: Math.round(me.x), y: Math.round(me.y) }]);
      c.lifeSig = "net-courier"; c.yields = true;
      world.entities.set(c.id, c);
    }
    deliveriesRef.current.push({ id, give, at: Date.now() });
    flash(`ORDER PLACED · A COURIER IS BRINGING YOUR ${item}`);
  }, [flash]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const world = worldRef.current; const me = world?.entities.get(PLAYER_ID);
      deliveriesRef.current = deliveriesRef.current.filter((d) => {
        const c = world?.entities.get(d.id);
        const near = !!c && !!me && Math.hypot(c.x - me.x, c.y - me.y) <= 2;
        if (c && me && !near && Date.now() - d.at < 90_000) {
          // keep walking toward where you stand now
          const goal = c.npcWaypoints?.[0];
          if (!goal || Math.hypot(goal.x - me.x, goal.y - me.y) > 3) { c.npcWaypoints = [{ x: Math.round(me.x), y: Math.round(me.y) }]; c.npcWaypointIndex = 0; c.npcPath = undefined; }
          return true;
        }
        if (c) world!.entities.delete(d.id);
        sfx.click(); d.give();
        return false;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, []);
  const buyShopItem = useCallback((shopName: string, itemName: string) => {
    if (shopName === "Black Market") {
      // the family's dealers: cash only, never on a shelf, and security noticing costs you (data/drugs.ts)
      const it = tradeFor(shopName).stock.find((s) => s.name === itemName);
      if (!it) return;
      if (it.price <= 0) { sfx.deny(); flash(`${it.name} · NOT IN STOCK · ASK AGAIN SOME OTHER TIME`); return; }
      if (moneyRef.current.cash < it.price) { sfx.deny(); flash(`CASH ONLY · ƒ${it.price} · NO CARDS, NO BANK`); return; }
      setCashFiat((v) => v - it.price);
      const me = worldRef.current?.entities.get(PLAYER_ID);
      const seen = !!me && [...(worldRef.current?.entities.values() ?? [])].some((e) => e.npcRole === "security" && Math.hypot(e.x - me.x, e.y - me.y) <= 25);
      if (seen) { moveStanding({ citizens: -5, suits: -3 }); window.setTimeout(() => flash("SECURITY SAW THAT · CITIZENS AND SUITS TRUST YOU LESS"), 1800); }
      moveStanding({ yakuza: 1 });
      sfx.coin();
      const pk = pocketRef.current;
      if (!pk.primary || !pk.secondary) { setPocketItems(!pk.primary ? { ...pk, primary: it.name } : { ...pk, secondary: it.name }); flash(`${it.name} · IN HAND`); }
      else { setBag((b) => [...b, it.name]); flash(`${it.name} · IN YOUR SUITCASE (I)`); }
      return;
    }
    // at war with the citizens, the shops will not serve you
    if (atWar(standingRef.current.citizens)) { sfx.deny(); flash("WE DO NOT SERVE YOU HERE · VIOLENT COMPETITORS"); return; }
    const it = tradeFor(shopName).stock.find((s) => s.name === itemName);
    if (!it) return;
    if (!onSale(it)) { sfx.deny(); flash(`${it.name} · NO LONGER MADE · LOOK ON SECONDHAND`); return; }
    // goods come off the shelf (services never run out)
    const soldOut = (mins?: number) => { sfx.deny(); if (FINITE.test(it.name)) { flash(`SOLD OUT · NO MORE ${it.name} COME TO THIS CITY · LOOK ON SECONDHAND (TERMINAL LINK)`); return; } const onFloor = [...(worldRef.current?.entities.values() ?? [])].some((e) => e.lifeSig?.startsWith("courier")); flash(onFloor ? "SOLD OUT · A B1 COURIER IS ON THE FLOOR WITH STOCK" : `SOLD OUT · NEXT DELIVERY FROM THE B1 DOCK IN ${mins ?? minutesToDelivery(shelvesRef.current, Date.now())} MIN`); };
    const shelfKey = `${shopName}::${it.name}`;
    if (!it.service) {
      // the city's shelf first: the last one goes to one player only (offline, the device shelf decides)
      if (!takeOne(shelvesRef.current, shopName, it.name, it.price, isConsumable(it))) { soldOut(); return; }
      // you can always pay: what free ƒ and the card can't cover goes on Banco Ombra debt (earned ƒ stays protected)
      const online = onlineShopRef.current === shopName;
      const cost = Math.max(1, Math.round(shopPrice(it.price, standingRef.current.citizens) * haggle(shopName) * (online ? 1 + DELIVERY_FEE : 1)));
      void buyFromShelf(shopName, it.name, capFor(it.price, isConsumable(it), it.name)).then((r) => {
        if (r && !r.ok) { setShelves((sh) => ({ ...sh, counts: { ...sh.counts, [shelfKey]: 0 } })); soldOut(r.next ? Math.max(1, Math.ceil((r.next - Date.now()) / 60_000)) : undefined); return; }
        if (!spend(cost)) return;
        setShelves((sh) => (r ? { ...sh, counts: { ...sh.counts, [shelfKey]: r.left } } : (takeOne(sh, shopName, it.name, it.price, isConsumable(it)) ?? sh)));
        sfx.coin();
        if (online && !it.use?.startsWith("ship:")) dispatchCourier(it.name, handOver);
        else handOver();
      });
      return;
    }
    // the Corner Store runs the second-hand market (user, Dec 19: "the general store, whoever sells most general stuff,
    // let them deal with the marketplace; each sale gets taxed by the marketplace company owner")
    if (it.use === "market") { closePanel(); refreshMarketRef.current(); setMarketOpen(true); return; }
    if (it.use === "vjob") {
      const h = new Date().getHours();
      if (h < 7 || h >= 21) { sfx.deny(); flash("THE GARAGE IS CLOSED · BAYS OPEN 7 AM TO 9 PM"); return; }
      if (onGarageShift()) { flash(`ALREADY ON SHIFT · ${Math.ceil((garageShiftUntil() - Date.now()) / 60_000)} MIN LEFT · WORK THE BAYS BEHIND THE COUNTER`); return; }
      try { localStorage.setItem(GARAGE_SHIFT_KEY, String(Date.now() + GARAGE_SHIFT_MS)); } catch { /* ignore */ }
      const me = worldRef.current?.entities.get(PLAYER_ID);
      if (me) me.keys = [...(me.keys ?? []), `card:staff:${VEHICLES_ID}`];
      sfx.click(); flash("ON SHIFT IN THE GARAGE · 4 HOURS · THE STAFF DOOR OPENS FOR YOU · WORK ANY SCOOTER ON A HOIST (F)");
      return;
    }
    // ORIGINAL PAINT works on the scooter in your hand: repair (priced by the damage), repaint, add-ons
    if (it.use && /^v(fix|paint|mod|fuel|part|check)/.test(it.use)) {
      const h = heldScooter();
      if (!h) { sfx.deny(); flash("BRING THE SCOOTER IN · HOLD ITS KEYS"); return; }
      const [kind, arg] = it.use.split(":");
      if (kind === "vcheck") { const r = partsOf(h.sc); sfx.click(); flash(`${h.item} · ${PART_IDS.map((q) => `${partName(h.sc, q)} ${Math.round(r[q])}%`).join(" · ")}`); return; }
      if (kind === "vfix" && h.sc.cond >= 99.5) { flash(`${h.item} · ALREADY RUNS LIKE NEW`); return; }
      if (kind === "vpart" && partsOf(h.sc)[arg as PartId] >= 99.5) { flash(`${h.item} · ${partName(h.sc, arg as PartId)} IS FINE`); return; }
      if (kind === "vfuel" && h.sc.engine !== "gas") { flash(`${h.item} · ELECTRIC · IT CHARGES WHILE PARKED`); return; }
      if (kind === "vfuel" && chargeOf(h.sc) >= 99.5) { flash(`${h.item} · TANK ALREADY FULL`); return; }
      if (kind === "vpaint" && h.sc.paint === arg) { flash(`${h.item} · ALREADY ${PAINTS[arg]?.name ?? arg}`); return; }
      if (kind === "vmod" && h.sc.mods.includes(arg)) { flash(`${h.item} · ALREADY HAS A ${MODS[arg]}`); return; }
      const price = kind === "vfix" ? repairCost(h.sc) : kind === "vpart" ? partCost(h.sc, arg as PartId) : kind === "vfuel" ? fuelCost(h.sc) : it.price;
      if (!spend(Math.max(1, Math.round(shopPrice(price, standingRef.current.citizens) * haggle(shopName))))) return;
      sfx.coin(); customerRef.current[shopName] = Date.now();
      if (kind === "vfix") setPart(h.sc, "all");
      else if (kind === "vpart") setPart(h.sc, arg as PartId);
      else if (kind === "vfuel") h.sc.charge = 100;
      else if (kind === "vpaint") h.sc.paint = arg;
      else h.sc.mods = [...h.sc.mods, arg];
      scootersRef.current[h.item] = h.sc; saveScooters(scootersRef.current);
      if (ridingRef.current?.item === h.item) setRiding({ ...ridingRef.current, look: rideLook(h.sc) });
      flash(kind === "vfix" ? `${h.item} · FULL SERVICE · 100%` : kind === "vpart" ? `${h.item} · ${partName(h.sc, arg as PartId)} FIXED · CONDITION ${Math.round(h.sc.cond)}%` : kind === "vfuel" ? `${h.item} · TANK FULL` : kind === "vpaint" ? `${h.item} · REPAINTED ${PAINTS[arg]?.name ?? arg}` : `${h.item} · ${MODS[arg]} FITTED`);
      return;
    }
    // PIGMENT designs logos for suites (user, Dec 17: "a shop ... should be able to make logos for fiat"): no suite, no sale
    if (!spend(Math.max(1, Math.round(shopPrice(it.price, standingRef.current.citizens) * haggle(shopName))))) return;
    sfx.coin();
    customerRef.current[shopName] = Date.now();
    if (it.service) {
      // done on the spot: a night's bunk, a haircut, a class, a desk hour
      const [kind, arg] = (it.use ?? "").split(":");
      if (kind === "night") { voucherRef.current = (voucherRef.current ?? 0) + Number(arg); setVoucherDays(voucherRef.current); flash(`${it.name} · ${voucherRef.current} NIGHTS · SLEEP IN ANY FREE BUNK`); }
      else if (kind === "xp") { setXp((x) => x + Number(arg)); flash(`${it.name} · +${arg} XP`); }
      else if (kind === "focus") { buffRef.current.focus = Math.max(Date.now(), buffRef.current.focus ?? 0) + Number(arg) * 60_000; flash(`${it.name} · FOCUS`); }
      else flash(`${it.name} · ${it.note}`);
      return;
    }
    function handOver() {
      if (!it) return;
      customerRef.current[shopName] = Date.now();
      if (it.use?.startsWith("ship:")) { setWarehouse((w) => shipIn(w, it.use!.slice(5) as PieceType)); flash(`${it.name} · SHIPPED TO THE B1 WAREHOUSE · PLACE IT FROM SUITE SETTINGS › YOUR GEAR`); return; }
      const pk = pocketRef.current;
      if (!pk.primary || !pk.secondary) { setPocketItems(!pk.primary ? { ...pk, primary: it.name } : { ...pk, secondary: it.name }); flash(`${it.name} · IN HAND · TAP IT TO USE`); return; }
      setBag((b) => [...b, it.name]);
      flash(`${it.name} · IN YOUR SUITCASE (I)`);
    }
  }, [flash]);
  // Lumen Care medicine: hearts back, a timed buff, or a bandage for bleeding
  const takeMedicine = useCallback((name: string) => {
    const m = medicineByName(name);
    if (!m) return;
    const r = CONSUMABLE_REGEN[m.name];
    if (r) startRegen(r);
    else if (m.quarters) { staminaRef.current = Math.min(maxRef.current, staminaRef.current + m.quarters); setStamina(staminaRef.current); }
    if (m.id === "electrolytes") bodyRef.current.lastDrinkAt = Date.now();
    if (m.buff) buffRef.current[m.buff.kind] = Math.max(Date.now(), buffRef.current[m.buff.kind] ?? 0) + m.buff.minutes * 60_000;
    if (m.stopsBleeding) bodyRef.current.bleed = 0;
    if (m.mendsLegs) { const b = bodyRef.current.parts; for (const k of ["leftLeg", "rightLeg", "leftFoot", "rightFoot"] as const) b[k] = Math.min(100, b[k] + 40); sfx.rest(); flash("SPLINT · YOU CAN WALK PROPERLY AGAIN"); return; }
    if (m.detox) { saveHabit({ doses: [], lastDose: 0 }); sfx.rest(); flash("DETOX · THE SHAKING STOPS · YOU'RE CLEAN"); return; }
    sfx.rest();
    flash(r ? `${m.name} · +${r.pointsPerSec} PTS/S · ${r.seconds}S` : `${m.name} · ${m.note}`);
  }, [flash, startRegen]);
  const buyMedicine = useCallback((id: string) => {
    const m = MEDICINE.find((x) => x.id === id);
    if (!m) return;
    if (!spend(atCost(m.price))) return;
    sfx.coin();
    customerRef.current["Lumen Care Clinic"] = Date.now();
    const pk = pocketRef.current;
    if (!pk.primary || !pk.secondary) { setPocketItems(!pk.primary ? { ...pk, primary: m.name } : { ...pk, secondary: m.name }); flash(`${m.name} · IN HAND · TAP IT TO USE`); return; }
    setBag((b) => [...b, m.name]);
    flash(`${m.name} · IN YOUR SUITCASE (I)`);
  }, [flash]);
  // the IV drip: a doctor walks you to a ward bed and puts you on fluids; full hearts when the bag runs out
  const startIv = useCallback(() => {
    if (!spend(atCost(IV_FIAT))) return;
    const me = worldRef.current?.entities.get(PLAYER_ID);
    if (me && floorIdRef.current === CLINIC_FLOOR_ID) { me.x = CLINIC_SPAWN.x; me.y = CLINIC_SPAWN.y; }
    setPanel(null);
    breakRef.current = { startedAt: Date.now(), until: Date.now() + IV_SECONDS * 1000, kind: "iv" };
    setBreakTime(breakRef.current);
    sfx.rest();
  }, [flash]);
  // use what is held: water restores half a heart and leaves an empty bottle
  const useHeldItem = useCallback((slot: number) => {
    const key = slot === 0 ? "primary" : "secondary";
    const item = pocketRef.current[key];
    // a scooter in hand (its keys): get on, or get off (user, Dec 18: electric classics to get around faster)
    const rideUse = item ? tradeItem(item)?.use : undefined;
    if (item && rideUse?.startsWith("ride:")) { toggleRideRef.current?.(item, rideUse); return; }
    if (item && medicineByName(item)) { takeMedicine(item); setPocketItems({ ...pocketRef.current, [key]: null }); return; }
    // a music player in hand, or a tape or CD: open the tuner (it plays from your hand)
    if (item && (CARRIED_DEVICE[item] || mediaOf(item))) { sfx.click(); setRadioOn(true); setPanel({ type: "radio", title: CARRIED_DEVICE[item] ? DEVICES[CARRIED_DEVICE[item]].name : "YOUR MUSIC" }); return; }
    if (item && item !== "WATER BOTTLE" && item !== "TEA" && useShopItem(item)) { setPocketItems({ ...pocketRef.current, [key]: null }); return; }
    if (item === "TEA" || item === "WATER BOTTLE") bodyRef.current.lastDrinkAt = Date.now();
    if (item === "SNACK") bodyRef.current.lastMealAt = Date.now();
    if (item === "TEA" || item === "SNACK") {
      // tea and snacks regenerate over time (see data/effects.ts)
      const r = CONSUMABLE_REGEN[item];
      startRegen(r);
      setPocketItems({ ...pocketRef.current, [key]: null });
      sfx.rest();
      flash(`${r.label} · +${r.pointsPerSec} PTS/S · ${r.seconds}S`);
      return;
    }
    if (item === "WATER BOTTLE") {
      // water: 12 points a second for 30 seconds
      const r = CONSUMABLE_REGEN["WATER BOTTLE"];
      startRegen(r);
      setPocketItems({ ...pocketRef.current, [key]: "EMPTY BOTTLE" });
      sfx.rest();
      flash(`YOU DRINK THE WATER · +${r.pointsPerSec} PTS/S · ${r.seconds}S`);
    } else if (item === "EMPTY BOTTLE") { sfx.deny(); flash("EMPTY · REFILL AT A COOLER"); }
    else if (item === "BRIEFCASE" || item === "PURSE" || item === "BACKPACK" || item === "SUITCASE") { sfx.click(); flash(`${item} · ${item === "SUITCASE" ? "+72" : "+35"} SPACES TO CARRY · OPEN WITH I`); }
    else if (item) { sfx.click(); flash(`${item} · RIGHT CLICK OR G TO SWING IT`); }
    else { sfx.deny(); flash("EMPTY HAND · OPEN THE SUITCASE (I)"); }
  }, [flash]);
  /** The collector's numbers: his street deal (20% off the bank's rate) and the haggled one (half). */
  const collectorVars = useCallback(() => {
    const d = moneyRef.current.debt, apr = aprNow(creditRef.current);
    const line = (t: number, cut: number) => { const q = quotePlan(d, Math.round(apr * cut), t); return `${t} × ƒ${q.installment} · TOTAL ƒ${q.total.toFixed(2)}`; };
    return { portrait: "Collector", debt: d.toFixed(2), d4: line(4, 0.8), d8: line(8, 0.8), d12: line(12, 0.8), h4: line(4, 0.5), h8: line(8, 0.5), h12: line(12, 0.5) };
  }, []);
  /** A swing with whatever is in hand (fists if nothing). Starting a fight in front of security costs a fine. */
  // a blow lands on a part of the body; the body is what can kill you
  const woundRef = useRef<((quarters: number, kind: "blunt" | "sharp" | "gunshot") => void) | null>(null);
  const die = useCallback((cause: CauseOfDeath) => {
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
    const m = moneyRef.current;
    // killed: you drop a share of the cash you carry where you fell (10%, one point more per earlier death)
    const dropped = Math.floor(m.cash * deathDropShare(deathsRef.current));
    if (w && me && dropped > 0) {
      const id = `cash-drop-${Date.now()}`;
      w.props.set(id, { id, kind: "item", sprite: "cash-drop", x: Math.round(me.x), y: Math.round(me.y), solid: false, interaction: "pickup", fiat: dropped });
    }
    deathsRef.current += 1;
    const bill = splitCharge(atCost(REVIVE_FEE_FIAT), m.cash - dropped, m.bank);
    setCashFiat(m.cash - dropped - bill.fromCash);
    setBankFiat(m.bank - bill.fromBank);
    setDebtFiat(m.debt + bill.toDebt);
    sfx.collapse();
    setDeathCause(cause);
    setLockUntil(Date.now() + REVIVE_LOCK_MS);
    bodyRef.current = { ...freshBody(), lastDrinkAt: bodyRef.current.lastDrinkAt, lastMealAt: bodyRef.current.lastMealAt };
    staminaRef.current = maxRef.current; setStamina(maxRef.current);
    pathRef.current = [];
    flash(dropped > 0 ? `KILLED · ƒ${dropped} DROPPED WHERE YOU FELL` : "KILLED");
    if (floorIdRef.current === CLINIC_FLOOR_ID) { if (me) { me.x = CLINIC_SPAWN.x; me.y = CLINIC_SPAWN.y; } }
    else { wakeAtClinicRef.current = true; setFloorId(CLINIC_FLOOR_ID); }
  }, [flash]);
  woundRef.current = (quarters, kind) => {
    const wound = hitBody(bodyRef.current, quarters, kind);
    setBodyTick((t) => t + 1);
    const dead = causeOfDeath(bodyRef.current);
    if (dead) { die(dead); return; }
    if (wound && (wound.organ || wound.bleeding || bodyRef.current.parts[wound.part] < 25)) {
      const part = wound.part.replace(/([A-Z])/g, " $1").toUpperCase();
      window.setTimeout(() => flash(wound.organ ? `HIT TO THE ${part} · ${wound.organ.toUpperCase()} HURT` : wound.bleeding ? `${part} · BLEEDING` : `${part} · BADLY HURT`), 400);
    }
  };
  // time works on the body: bleeding, clotting, poison, mending; checked every five seconds
  useEffect(() => {
    const t = window.setInterval(() => {
      if ((lockRef.current ?? 0) > Date.now()) return;
      const b = bodyRef.current;
      tickBody(b, 5 / 60);
      const dead = causeOfDeath(b);
      if (dead) die(dead);
      else if (b.bleed > 0.2) { setBodyTick((n) => n + 1); if (Math.random() < 0.25) flash(b.bleed >= 3 ? "BLEEDING HEAVILY · GET TO THE CLINIC" : "YOU ARE BLEEDING"); }
    }, 5000);
    return () => window.clearInterval(t);
  }, [die, flash]);

  const playerStrike = useCallback(() => {
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
    if (!w || !me || panelRef.current || (lockRef.current ?? 0) > Date.now()) return;
    // no free-roam violence (user, Dec 17: "players would be killing everyone"): you can only strike someone in an
    // encounter with you, opened by a standoff that talk could not settle
    const inFight = (e: { hostileTo?: string; downTicks?: number }) => e.hostileTo === PLAYER_ID && (e.downTicks ?? 0) === 0;
    // outside an encounter you may still attack an ordinary person (user, Dec 19: "yes, with heavy cost"), but only if you
    // mean it: the first swing warns, a second at the same person within 3 seconds attacks
    let only: (e: Entity) => boolean = inFight;
    let assault: Entity | null = null;
    if (![...w.entities.values()].some(inFight)) {
      const pkw = weaponFor(heldSlotRef.current === 0 ? pocketRef.current.primary : pocketRef.current.secondary);
      const near = targetInReach(w, me, pkw.reach, (e) => e.kind === "npc" && !e.dead && (e.downTicks ?? 0) === 0 && e.id !== BODYGUARD_ID && e.id !== DOORGUARD_ID && e.id !== SUITE_GUARD_ID && !e.petKind);
      if (!near) { sfx.deny(); flash("NO FIGHTING IN THE TOWER · TAKE IT OUTSIDE"); return; }
      const p = assaultArmRef.current;
      if (!p || p.id !== near.id || Date.now() - p.at > ASSAULT_CONFIRM_MS) {
        assaultArmRef.current = { id: near.id, at: Date.now() };
        sfx.deny(); flash(`STRIKE AGAIN TO ATTACK ${(near.displayName ?? "THEM").toUpperCase()} · SECURITY WILL COME`);
        return;
      }
      assaultArmRef.current = null;
      assault = near;
      only = (e) => e.id === near.id;
    }
    const pk = pocketRef.current;
    const weapon = weaponFor(heldSlotRef.current === 0 ? pk.primary : pk.secondary);
    const before = new Map([...w.entities.values()].map((e) => [e.id, e.hostileTo]));
    // fighting is physical (user, Dec 17): every swing, hit or miss, costs breath; heavy weapons cost more, ENERGY makes
    // it cheaper; under a heart you are winded (softer, slower), and with nothing left you cannot swing at all
    const swingCost = weapon.swingCost * Math.max(0.6, 1 - (statsRef.current.energy ?? 0) * 0.04);
    if ((me.attackCooldown ?? 0) > 0) return;
    if (staminaRef.current < swingCost) { sfx.deny(); flash("TOO WINDED TO SWING · GUARD OR BACK OFF"); return; }
    const winded = staminaRef.current < 1;
    staminaRef.current = Math.max(0, staminaRef.current - swingCost * staminaCost(originRef.current)); setStamina(staminaRef.current);
    if (winded && Math.random() < 0.3) flash("WINDED");
    const r = strike(w, me, { ...weapon, cooldown: winded ? Math.round(weapon.cooldown * 1.5) : weapon.cooldown, damage: Math.max(1, Math.round(weapon.damage * strikeFactor(bodyRef.current) * (winded ? 0.7 : 1))) }, statsRef.current.attack ?? 0, 0, only);
    if (!r) return;
    const t = w.entities.get(r.targetId);
    if (r.dodged) { sfx.click(); flash(`${(t?.displayName ?? "THEY").toUpperCase()} SLIPPED IT`); return; }
    sfx.hit();
    const victimId = t && isLifeId(t.id) ? t.id.slice(5) : undefined;
    const victimName = victimId ? ROSTER.find((n) => n.id === victimId)?.name : t?.displayName;
    if (r.killed) {
      flash(`${(t?.displayName ?? "THEY").toUpperCase()} IS DEAD`); sfx.deny();
      if (victimId) markDead(victimId);
      addDeed({ id: `killed-${victimId ?? t?.id}-${Date.now()}`, kind: "killed", victim: victimId, victimName, at: Date.now(), seen: true });
    } else if (r.knockedDown && victimId) addDeed({ id: `assault-${victimId}-${dayOf(Date.now())}`, kind: "assault", victim: victimId, victimName, at: Date.now(), seen: true });
    if (r.killed) { /* told above */ }
    else if (r.knockedDown) flash(`${(t?.displayName ?? "THEY").toUpperCase()} IS DOWN`);
    else if (r.staggered) flash(`COMBO ×3 · ${(t?.displayName ?? "THEY").toUpperCase()} STAGGERS`);
    if (assault && t && t.id === assault.id) {
      // heavy cost: the victim's people step in, the citizens turn, security fines it as an assault and comes for you
      const witnesses = [...w.entities.values()].filter((e) => e.kind === "npc" && e.id !== t.id && !e.dead && Math.max(Math.abs(e.x - me.x), Math.abs(e.y - me.y)) <= 10);
      if (victimId) {
        const bodies = [...w.entities.values()].filter((e) => isLifeId(e.id)).map((e) => ({ id: e.id.slice(5), x: e.x, y: e.y, down: (e.downTicks ?? 0) > 0, dead: e.dead }));
        defenders(victimId, bodies, me.x, me.y).forEach((id, i) => {
          const d = w.entities.get(`life:${id}`); if (!d) return;
          d.hostileTo = PLAYER_ID; d.standoffDone = true; d.npcPath = undefined;
          window.setTimeout(() => sayOver(d.id, DEFEND_LINES[(i + id.length) % DEFEND_LINES.length], 2600), 300 + i * 700);
        });
        if (!r.killed && !r.knockedDown) addDeed({ id: `assault-${victimId}-${dayOf(Date.now())}`, kind: "assault", victim: victimId, victimName, at: Date.now(), seen: witnesses.length > 0 });
      }
      if (!assaultedRef.current.has(t.id)) { assaultedRef.current.add(t.id); moveStanding(ASSAULT_STANDING); }
      if (r.killed) moveStanding(KILL_STANDING);
      const guard = [...w.entities.values()].find((e) => e.npcRole === "security" && (e.downTicks ?? 0) === 0 && !e.dead && Math.max(Math.abs(e.x - me.x), Math.abs(e.y - me.y)) <= 25);
      if (guard) {
        offensesRef.current += 1;
        const fine = assaultFine(offensesRef.current);
        const m = moneyRef.current;
        const bill = splitCharge(fine, m.cash, m.bank);
        setCashFiat(m.cash - bill.fromCash); setBankFiat(m.bank - bill.fromBank); setDebtFiat(m.debt + bill.toDebt);
        guard.hostileTo = PLAYER_ID; guard.standoffDone = true;
        detainRef.current = guard.id;
        window.setTimeout(() => { flash(`SECURITY SAW THAT · ASSAULT · FINED ƒ${fine.toLocaleString()} · ON YOUR RECORD`); sayOver(guard.id, "Security! Stop right there!", 3000); }, 900);
      }
      return;
    }
    // you threw the first punch: if security can see it, you pay for it
    if (t && before.get(t.id) !== PLAYER_ID) {
      const guard = [...w.entities.values()].find((e) => e.npcRole === "security" && (e.downTicks ?? 0) === 0 && Math.max(Math.abs(e.x - me.x), Math.abs(e.y - me.y)) <= 25);
      if (guard) {
        offensesRef.current += 1;
        const fine = Math.min(1000, 250 * offensesRef.current);
        const m = moneyRef.current;
        const bill = splitCharge(fine, m.cash, m.bank);
        setCashFiat(m.cash - bill.fromCash); setBankFiat(m.bank - bill.fromBank); setDebtFiat(m.debt + bill.toDebt);
        window.setTimeout(() => flash(`SECURITY SAW THAT · FINED ƒ${fine}`), 900);
        sfx.deny();
      }
    }
  }, [flash, moveStanding]);

  // Banco Ombra's guards (user, Dec 23: "the bank should for sure have security"): a drawn weapon gets one warning, anyone
  // turning on you in the bank answers to them, and whoever goes down for good is replaced
  const bankWarnRef = useRef(0);
  useEffect(() => {
    const goneAt = new Map<string, number>();
    const t = window.setInterval(() => {
      const w = worldRef.current; if (!w || plateNo(w) !== "01") return;
      const me = w.entities.get(PLAYER_ID); if (!me) return;
      const now = Date.now(), inside = inBank(Math.round(me.x), Math.round(me.y));
      const run = questLogRef.current.run, heist = !!run && run.state === "on" && !!questById(run.quest)?.vault && questById(run.quest)!.stages[run.stage]?.kind === "hold";
      const up: Entity[] = [];
      for (const p of BANK_POSTS) {
        const e = w.entities.get(p.id);
        if (!e || e.dead) { const g = goneAt.get(p.id); if (!g) goneAt.set(p.id, now); else if (now - g > 120_000 && !inside) { goneAt.delete(p.id); const n = bankGuard(w, p); if (n) w.entities.set(n.id, n); } continue; }
        if ((e.downTicks ?? 0) > 0) continue;
        up.push(e);
        if (e.gunsOut && !heist && e.hostileTo !== PLAYER_ID) e.gunsOut = false;
        if (!e.hostileTo) {
          // back to the post after trouble, and eyes on the hall
          const home = nearestWalkable(w, p.at[0].x, p.at[0].y, 3);
          if (home && !p.at.some((q) => Math.abs(q.x - e.x) + Math.abs(q.y - e.y) <= 14) && !(e.npcPath?.length)) { e.npcWaypoints = p.at.map((q) => nearestWalkable(w, q.x, q.y, 3) ?? q); e.npcWaypointIndex = 0; e.pauseTicks = 0; }
          else if (e.npcWaypoints && !e.npcWaypoints.some((q) => inBank(q.x, q.y))) { e.npcWaypoints = p.at; e.npcWaypointIndex = 0; e.npcPath = []; }
        }
      }
      const free = up.filter((e) => !e.hostileTo && !e.pendingStandoff);
      const nearest = (x: number, y: number) => [...free].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      // someone after you in here: the guards step in (the bank's own agent and the crews of a job excepted)
      if (inside && !heist) for (const e of w.entities.values()) {
        if (e.kind !== "npc" || e.dead || e.hostileTo !== PLAYER_ID || (e.downTicks ?? 0) > 0 || e.npcRole === "security" || e.npcRole === "collector" || e.lifeSig === "quest" || !inBank(Math.round(e.x), Math.round(e.y))) continue;
        const g = nearest(e.x, e.y); if (!g) break;
        g.hostileTo = e.id; g.fightTicks = 240; e.hostileTo = g.id; e.pendingStandoff = false; sayOver(g.id, "Not in my bank.", 2500); break;
      }
      if (heist || !inside || (lockRef.current ?? 0) > now) { bankWarnRef.current = 0; return; }
      const rule = weaponRule(weaponFor(heldSlotRef.current === 0 ? pocketRef.current.primary : pocketRef.current.secondary).id !== "fists", bankWarnRef.current, now);
      if (rule === "calm") { bankWarnRef.current = 0; return; }
      const g = nearest(me.x, me.y); if (!g) return;
      if (rule === "warn") { bankWarnRef.current = now; g.facing = Math.abs(me.x - g.x) >= Math.abs(me.y - g.y) ? (me.x > g.x ? "e" : "w") : me.y > g.y ? "s" : "n"; sayOver(g.id, "Weapon. Put it away. Now.", 3500); sfx.deny(); flash(`BANK SECURITY · PUT IT AWAY · ${WARN_SECS} SECONDS`); }
      else if (rule === "act") { bankWarnRef.current = 0; g.gunsOut = true; g.standoffDone = false; g.hostileTo = PLAYER_ID; g.fightTicks = 60 * 20; sayOver(g.id, "Drop it! Hands!", 3000); }
    }, 500);
    return () => window.clearInterval(t);
  }, [flash]); // eslint-disable-line react-hooks/exhaustive-deps

  // [SIMPLE] turn-based fights (user, Dec 21): on phones an encounter opens a classic battle menu; the other side waits
  // its turn. Desktop stays live. The player's swing is the same playerStrike as the live fight.
  const [battle, setBattle] = useState<{ foeId: string; log: string[]; theirTurn: boolean; guarding: boolean } | null>(null);
  const battleRef = useRef(battle); battleRef.current = battle;
  const nextFoe = (): Entity | null => {
    const w = worldRef.current; if (!w) return null;
    return [...w.entities.values()].find((e) => e.hostileTo === PLAYER_ID && !e.dead && (e.downTicks ?? 0) === 0) ?? null;
  };
  const snapFoe = (foe: Entity) => {
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID); if (!w || !me) return;
    if (Math.max(Math.abs(foe.x - me.x), Math.abs(foe.y - me.y)) <= 1) return;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const x = me.x + dx, y = me.y + dy;
      if (isWorldWalkable(w, x, y, foe.id)) { foe.x = x; foe.y = y; foe.npcPath = []; break; }
    }
  };
  useEffect(() => {
    if (!SIMPLE_VIEW) return;
    if (encounter && !battleRef.current) {
      const foe = nextFoe(); if (!foe) return;
      TURN_BASED.on = true; snapFoe(foe);
      setBattle({ foeId: foe.id, log: [encounter.ambush ? `${(foe.displayName ?? "SOMEONE").toUpperCase()} JUMPS YOU` : `${(foe.displayName ?? "SOMEONE").toUpperCase()} SQUARES UP`], theirTurn: !!encounter.ambush, guarding: false });
      if (encounter.ambush) window.setTimeout(() => foeTurnRef.current(), 700);
    }
    if (!encounter && battleRef.current) { setBattle(null); TURN_BASED.on = false; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounter]);
  useEffect(() => () => { TURN_BASED.on = false; }, []);
  const battleLog = (line: string, patch: Partial<{ theirTurn: boolean; guarding: boolean; foeId: string }> = {}) =>
    setBattle((b) => (b ? { ...b, ...patch, log: [...b.log, line].slice(-6) } : b));
  const foeTurnRef = useRef<() => void>(() => {});
  foeTurnRef.current = () => {
    const w = worldRef.current, b = battleRef.current; if (!w || !b) return;
    let foe = w.entities.get(b.foeId) ?? null;
    if (!foe || foe.dead || (foe.downTicks ?? 0) > 0 || foe.hostileTo !== PLAYER_ID) {
      foe = nextFoe();
      if (!foe) { setBattle(null); TURN_BASED.on = false; return; }
      snapFoe(foe); battleLog(`${(foe.displayName ?? "SOMEONE").toUpperCase()} STEPS IN`, { foeId: foe.id, theirTurn: false, guarding: false }); return;
    }
    const name = (foe.displayName ?? "THEY").toUpperCase();
    const move = foeMove(foe, Math.random());
    if (move === "attack") {
      const dmg = foeDamage(foe, b.guarding);
      if (dmg > 0) {
        staminaRef.current = Math.max(0, staminaRef.current - (buffOn("iron") ? Math.ceil(dmg / 2) : dmg));
        setStamina(staminaRef.current); sfx.hit(); setHitAt(Date.now()); woundRef.current?.(dmg, "blunt");
        battleLog(`${name} HITS YOU${b.guarding ? " THROUGH YOUR GUARD" : ""} · −${(dmg / 4).toFixed(2).replace(/\.?0+$/, "")} ♥`);
      } else { sfx.click(); battleLog(`${name} SWINGS · YOU BLOCK IT`); }
    } else battleLog(move === "guard" ? `${name} COVERS UP` : `${name} CATCHES THEIR BREATH`);
    foe.wind = windAfter(foe, move);
    foe.guardTicks = move === "guard" ? 400 : 0;
    setBattle((x) => (x ? { ...x, theirTurn: false, guarding: false } : x));
  };
  const battleMove = (m: BattleMove) => {
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID), b = battleRef.current; if (!w || !me || !b || b.theirTurn) return;
    const foe = w.entities.get(b.foeId); if (!foe) { foeTurnRef.current(); return; }
    const name = (foe.displayName ?? "THEY").toUpperCase();
    let guarding = false;
    if (m === "fight") {
      snapFoe(foe); me.attackCooldown = 0; me.staggerTicks = 0;
      const before = hpOf(foe);
      playerStrike();
      const after = foe.dead ? 0 : hpOf(foe);
      foe.guardTicks = 0;
      battleLog(foe.dead ? `${name} IS DEAD` : (foe.downTicks ?? 0) > 0 ? `${name} GOES DOWN` : after < before ? `YOU HIT ${name} · −${before - after}` : `YOU MISS`);
    } else if (m === "guard") {
      staminaRef.current = Math.max(0, staminaRef.current - 0.2); setStamina(staminaRef.current);
      guarding = true; battleLog("YOU RAISE YOUR GUARD");
    } else if (m === "talk") {
      const chance = Math.min(0.85, talkOdds(statsRef.current.brains ?? 0, loadFile().folders[SPEAKING_FOLDER] ?? 0));
      if (Math.random() < chance) { foe.hostileTo = undefined; foe.standoffDone = true; foe.pauseTicks = 60 * 30; sfx.coin(); battleLog(`${name} BACKS OFF · TALKED DOWN`); minderRef.current?.(foe.id, true); }
      else battleLog("THE TALK GOES NOWHERE");
    } else if (m === "item") {
      useHeldItem(heldSlotRef.current); battleLog("YOU USE WHAT'S IN YOUR HAND");
    } else if (m === "run") {
      if (Math.random() < runOdds(statsRef.current.energy ?? 0, staminaRef.current / QUARTERS_PER_HEART, foe)) { foe.hostileTo = undefined; foe.standoffDone = true; foe.pauseTicks = 60 * 30; sfx.click(); battleLog("YOU GET AWAY"); minderRef.current?.(foe.id, false); }
      else battleLog("YOU CAN'T SHAKE THEM");
    }
    setBattle((x) => (x ? { ...x, theirTurn: true, guarding } : x));
    window.setTimeout(() => foeTurnRef.current(), 750);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.code === "KeyG" && !e.repeat) playerStrike();
      // V: sidestep (blows miss for a moment); costs a little breath
      if (e.code === "KeyV" && !e.repeat) {
        const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
        // out of a fight V is a dodge roll (user, Dec 18: athletics); in a fight it stays the quick sidestep
        if (w && me && staminaRef.current >= 0.08 && ((me.fightTicks ?? 0) === 0 ? roll(w, me) || dodge(w, me) : dodge(w, me))) { staminaRef.current = Math.max(0, staminaRef.current - 0.08 * staminaCost(originRef.current)); setStamina(staminaRef.current); }
      }
      if (e.code === "KeyB") guardRef.current = true;
    };
    const up = (e: KeyboardEvent) => { if (e.code === "KeyB") guardRef.current = false; };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [playerStrike]);
  // Banco Ombra sends an agent after a player in debt with no plan: they step out of an elevator and walk up to you
  useEffect(() => {
    const t = window.setInterval(() => {
      const w = worldRef.current;
      const me = w?.entities.get(PLAYER_ID);
      if (!w || !me) return;
      const owing = moneyRef.current.debt > 0 && !planRef.current && Date.now() >= collectorBackAt.current && !rideRef.current && !onDetail(loadDetail(), Date.now());
      let agent = w.entities.get(COLLECTOR_ID);
      // walking off: back to the elevators, then gone
      if (agent?.leaving) {
        const exit = carExit("E1");
        if (Math.abs(agent.x - exit.x) + Math.abs(agent.y - exit.y) <= 1) w.entities.delete(COLLECTOR_ID);
        return;
      }
      if (!owing) { if (agent) sendCollectorAway(w); return; }
      if (!agent) {
        const start = carExit("E1");
        agent = createNpc(COLLECTOR_ID, "Banco Ombra Agent", "collector", start.x, start.y, [{ x: me.x, y: me.y }]);
        w.entities.set(COLLECTOR_ID, agent);
      }
      if (Math.abs(agent.x - me.x) + Math.abs(agent.y - me.y) <= 2) {
        if (!panelRef.current && Date.now() - lastPitch.current > 60000) {
          lastPitch.current = Date.now();
          // sometimes he opens with the notepad: likelier if you brushed him off before, or your credit is poor
          const odds = Math.min(0.85, 0.12 + collectorAnger.current * 0.3 + (creditRef.current < 600 ? 0.2 : 0) + swingBonus(loadRecord().offenses));
          if (Math.random() < odds) {
            agent.fightTicks = 120; agent.punchTicks = 36; agent.pauseTicks = 150;
            agent.facing = me.x > agent.x ? "e" : me.x < agent.x ? "w" : me.y > agent.y ? "s" : "n";
            window.setTimeout(() => {
              sfx.hit();
              setHitAt(Date.now());
              staminaRef.current = Math.max(0, staminaRef.current - 1);
              setStamina(staminaRef.current);
              flash("WHACK · THE NOTEPAD · −¼ HEART");
              woundRef.current?.(1, "blunt");
            }, 300);
            window.setTimeout(() => openDialogue("collector", collectorVars(), "afterhit"), 1300);
          } else { sfx.knock(); openDialogue("collector", collectorVars()); }
        }
        return;
      }
      agent.npcWaypoints = [{ x: Math.round(me.x), y: Math.round(me.y) }];
      agent.npcWaypointIndex = 0;
      agent.npcPath = [];
    }, 1500);
    return () => window.clearInterval(t);
  }, [openDialogue]);
  useEffect(() => () => { if (travelTimer.current) window.clearTimeout(travelTimer.current); }, []);

  const deposit = useCallback((amount?: number) => {
    const c = moneyRef.current.cash;
    const n = Math.min(c, amount ?? c);
    if (n <= 0) return;
    setBankFiat((value) => value + n);
    setCashFiat((value) => value - n);
    sfx.coin();
  }, []);

  const payDebt = useCallback(() => {
    const m = moneyRef.current;
    if (m.debt <= 0) return;
    const paid = splitCharge(m.debt, m.cash, m.bank);
    setCashFiat(m.cash - paid.fromCash);
    setBankFiat(m.bank - paid.fromBank);
    setDebtFiat(paid.toDebt);
  }, []);

  /** Your own pieces that belong on this floor: only the floor of the suite you hold. */
  const pieceLabel = (type: string) => (catalogItem(type)?.label ?? type).toUpperCase();
  const placeAt = useCallback((type: string, x: number, y: number, quiet = false): boolean => {
    const l = leaseRef.current;
    const world = worldRef.current;
    const me = world?.entities.get(PLAYER_ID);
    if (!l || !world || !me) return false;
    if (!floorId || floorId !== l.slotId.slice(0, 2)) { sfx.deny(); flash("BUILD IN THE SUITE YOU HOLD"); return false; }
    const blocked = !isWorldWalkable(world, x, y) || [...world.entities.values()].some((e) => e.x === x && e.y === y);
    const m = moneyRef.current;
    const inStore = stored(warehouseRef.current, type as PieceType);
    // (user, Dec 21) in a suite that bills the company, pieces bought by hand come out of the company account
    const co = companyBillRef.current;
    const billCo = !!co?.on && (l.company === undefined || l.company === co.orgId);
    const res = placePiece(l.slotId, type, x, y, builtRef.current, blocked, billCo ? 1e12 : m.cash, billCo ? 0 : m.bank, inStore);
    if (!res.ok) { if (!quiet) { sfx.deny(); flash(res.reason === "short" ? "NOT ENOUGH ƒ" : res.reason === "outside" ? "ONLY INSIDE YOUR SUITE" : "SOMETHING IS IN THE WAY"); } return false; }
    // a construction crew builds it live (user, Dec 18: "construction crews come in and fix it live, build it live"):
    // the order is paid now, a crate of materials marks the spot, and a builder comes up the service elevator
    if (buildJobsRef.current.some((j) => j.piece.x === x && j.piece.y === y)) { if (!quiet) { sfx.deny(); flash("A CREW IS ALREADY ON THAT SPOT"); } return false; }
    const crateId = `build-${x}-${y}`;
    const cost = res.fromCash + res.fromBank;
    if (billCo && co && cost > 0) {
      void fetch(`${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/"}api/sim/world/org/${co.orgId}/account/spend`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: Math.ceil(cost), note: `${pieceLabel(type)} · ${l.slotId}` }) })
        .then(async (r) => {
          const j = (await r.json().catch(() => ({}))) as { balance?: number; error?: string };
          if (!r.ok) { sfx.deny(); flash((j.error ?? "THE COMPANY ACCOUNT SAID NO").toUpperCase()); return; }
          setCompanyBill((c) => (c ? { ...c, balance: j.balance ?? c.balance } : c));
          if (buildJobsRef.current.some((q) => q.piece.x === x && q.piece.y === y)) return;
          world.props.set(crateId, { id: crateId, kind: "decor", sprite: "crate", x, y, solid: true });
          buildJobsRef.current.push({ piece: res.piece, crateId, at: Date.now(), workFrom: 0 });
          if (!quiet) { sfx.coin(); flash(`${pieceLabel(type)} ORDERED · BILLED TO THE COMPANY · ƒ${Math.ceil(cost).toLocaleString()}`); }
        })
        .catch(() => { sfx.deny(); flash("NO CONNECTION TO BANCO OMBRA"); });
      return true;
    }
    world.props.set(crateId, { id: crateId, kind: "decor", sprite: "crate", x, y, solid: true });
    buildJobsRef.current.push({ piece: res.piece, crateId, at: Date.now(), workFrom: 0 });
    setCashFiat((v) => v - res.fromCash);
    setBankFiat((v) => v - res.fromBank);
    if (inStore > 0) setWarehouse((w) => takeOut(w, type as PieceType) ?? w);
    if (quiet) return true;
    sfx.coin();
    flash(inStore > 0 ? `${pieceLabel(type)} ON ITS WAY UP FROM THE WAREHOUSE · A CREW IS COMING` : `${pieceLabel(type)} ORDERED · A CREW IS COMING`);
    return true;
  }, [floorId, flash]);
  const facingTile = () => { const me = worldRef.current?.entities.get(PLAYER_ID); if (!me) return null; const d = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[me.facing]; return { x: me.x + d[0], y: me.y + d[1] }; };
  const placeFacing = useCallback((type: string) => { const t = facingTile(); if (t) placeAt(type, t.x, t.y); }, [placeAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const removeAt = useCallback((x: number, y: number) => {
    const world = worldRef.current;
    if (!world) return;
    const piece = builtRef.current.find((p) => p.x === x && p.y === y);
    if (!piece) { sfx.deny(); flash("NOTHING OF YOURS THERE"); return; }
    world.props.delete(piece.id);
    setBuilt((v) => v.filter((p) => p.id !== piece.id));
    setWarehouse((w) => shipIn(w, piece.type));
    sfx.click();
    flash(`${pieceLabel(piece.type)} BACK TO THE CITY WAREHOUSE · B1`);
  }, [flash]);
  const removeFacing = useCallback(() => { const t = facingTile(); if (t) removeAt(t.x, t.y); }, [removeAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // CUSTOMIZE mode (user, Dec 17: "inside the suite I should be able to customize it with walls and furniture"): pick a
  // piece, then tap or click any tile of your suite to put it there; TAKE BACK mode returns what you tap to the warehouse
  const [customize, setCustomize] = useState<{ tool: string | null } | null>(null);
  const customizeRef = useRef(customize);
  customizeRef.current = customize;
  useEffect(() => { setCustomize(null); }, [floorId]);

  errandsRef.current = errands;
  // people who work for the player (user, Dec 18): the first hire keeps the suite's front desk
  const [hires, setHires] = useState<Hire[]>(() => loadHires());
  const paRef = useRef<{ briefed: string; warned: Set<string> }>({ briefed: "", warned: new Set() });
  const calendarRef = useRef<{ at: number; today: Array<{ title: string; at: string }> | null }>({ at: 0, today: null });
  const hiresRef = useRef(hires);
  const accessRef = useRef(access); accessRef.current = access;
  const workAccRef = useRef<Record<string, number>>({});
  const trainNagRef = useRef<Record<string, string> & { at: number }>({ at: Date.now() } as Record<string, string> & { at: number });
  useEffect(() => { hiresRef.current = hires; saveHires(hires); }, [hires]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const now = Date.now(); const list = hiresRef.current; const l = leaseRef.current; const w = worldRef.current;
      if (!list.length && !l) return;
      // payroll: on-shift hours, from the bank then cash; a missed payment and they quit
      let changed = false; const keep: Hire[] = [];
      const coOwed = new Map<number, { amount: number; ids: string[] }>();
      const prime = !!accessRef.current.prime;
      for (const h0 of list) {
        const h1 = finishTraining(h0, now);
        if (h1 !== h0) { changed = true; flash(`${h1.name.toUpperCase()} IS BACK FROM NIGHT SCHOOL · ${tierOf(levelOf(h1, now))}`); }
        let h = npcTrain(h1, now);
        // experience: every quarter hour on shift (user, Dec 19: NPC levels and perks)
        if (hireOnShift(h, new Date(now).getHours()) && !inTraining(h, now)) {
          const acc = (workAccRef.current[h.rosterId] ?? 0) + 3;
          if (acc >= 900) {
            const before = staffLevel(h); h = { ...h, workedHours: (h.workedHours ?? 0) + 0.25 }; changed = true; workAccRef.current[h.rosterId] = 0;
            const after = staffLevel(h);
            if (after > before) { const perk = PERKS.find((p) => p.at === after); flash(`${h.name.toUpperCase()} REACHED LEVEL ${after}${perk ? ` · ${perk.name}: ${perk.what.toUpperCase()}` : " · WORKS 5% QUICKER"}`); }
          } else workAccRef.current[h.rosterId] = acc;
        }
        // MENTOR: a level-9 hand teaches the trainee a point an hour
        if (h.role === "TRAINEE" && list.some((x) => x.slotId === h.slotId && x.rosterId !== h.rosterId && hasPerk(x, "mentor")) && (workAccRef.current[h.rosterId] ?? 0) === 0 && (h.trained ?? 15) < 100) { h = { ...h, trained: Math.min(100, (h.trained ?? 15) + 0.25), trainedAt: now }; changed = true; }
        if (h !== h1) { changed = true; flash(`A NIGHT SCHOOL TRAINER CAME BY · ${h.name.toUpperCase()} IS ${tierOf(levelOf(h, now))}`); }
        // PABLO PRIME: the full-service desk team takes over the front desk from any receptionist taken on before
        if (prime && l && h.slotId === l.slotId && h.role === "RECEPTIONIST" && !isSecretary(h)) { changed = true; flash(`${h.name.toUpperCase()} HANDS THE DESK TO YOUR PABLO PRIME DESK TEAM`); continue; }
        const owed = hoursOwed(h, now) * hourlyWage(h);
        // staff stay with any suite you still run: the one you work from, your own kept aside, the company's (user, Dec 21)
        const coOrg = l && l.slotId === h.slotId && l.company !== undefined ? l.company : companyHeld.get(h.slotId)?.canRun ? companyHeld.get(h.slotId)?.orgId : undefined;
        if (!l || (l.slotId !== h.slotId && stashedSlot() !== h.slotId && coOrg === undefined)) { changed = true; flash(`${h.name.toUpperCase()} LEFT · YOUR SUITE IS GONE`); continue; }
        if (owed > 0 && coOrg !== undefined) {
          // a company suite's staff are paid from the company account
          const c = coOwed.get(coOrg) ?? { amount: 0, ids: [] as string[] }; c.amount += owed; c.ids.push(h.rosterId); coOwed.set(coOrg, c);
          keep.push({ ...h, paidThrough: Math.floor(now / 3_600_000) * 3_600_000 }); changed = true; continue;
        }
        if (owed > 0) {
          const m = moneyRef.current;
          if (m.bank + m.cash < owed) { changed = true; flash(`${h.name.toUpperCase()} QUIT · UNPAID`); continue; }
          const fromBank = Math.min(m.bank, owed); setBankFiat((v) => v - fromBank); setCashFiat((v) => v - (owed - fromBank));
          moneyRef.current = { ...m, bank: m.bank - fromBank, cash: m.cash - (owed - fromBank) };
          keep.push({ ...h, paidThrough: Math.floor(now / 3_600_000) * 3_600_000 }); changed = true; continue;
        }
        keep.push(h);
      }
      for (const [orgId, c] of coOwed) void payFromCompany(orgId, c.amount, c.ids);
      // an office with a desk always has its secretary (user, Dec 18: "where's the secretary?"): if your suite has a desk
      // and no receptionist (a layout built before she came with it), one joins, unless you let her go here
      let openLeg = l ? openDeskShift(keep, l.slotId) : null;
      // an emergency: a desk leg fell empty and the trainee steps in (user, Dec 19)
      const trainee = l && openLeg !== null && keep.some((h) => h.slotId === l.slotId && h.role === "RECEPTIONIST") ? keep.find((h) => h.slotId === l.slotId && h.role === "TRAINEE") : undefined;
      if (l && trainee && openLeg !== null) {
        const i = keep.indexOf(trainee); const w2 = worldRef.current; if (w2) w2.entities.delete(`hire:${trainee.rosterId}`);
        keep[i] = { ...trainee, role: "RECEPTIONIST", shift: openLeg, wage: prime ? 0 : Math.max(trainee.wage, 120) };
        changed = true; flash(`TRAINEE ${trainee.name.toUpperCase()} STEPS ONTO YOUR FRONT DESK · ${DESK_SHIFTS[openLeg].label}`);
        openLeg = openDeskShift(keep, l.slotId);
      }
      // every office with a front desk carries one trainee on a short shift
      if (l && openLeg === null && keep.length < MAX_HIRES && !keep.some((h) => h.slotId === l.slotId && h.role === "TRAINEE") && receptionSpot(l.slotId, builtRef.current)) {
        const g = deskTeam(l.slotId).gens.reduce((a, b) => a + b, 0);
        const s0 = prime ? secretaryFor(deskTeam(l.slotId).team, 0, 100 + g + keep.length) : null;
        const r0 = prime ? undefined : ROSTER.find((r) => isOutOfWork(r) && !keep.some((h) => h.rosterId === r.id));
        const id = s0?.id ?? r0?.id; const nm = s0?.name ?? r0?.name;
        if (id && nm) { keep.push({ rosterId: id, name: nm, role: "TRAINEE", wage: prime ? 0 : TRAINEE_WAGE, slotId: l.slotId, hiredAt: now, paidThrough: now }); changed = true; flash(`${nm.toUpperCase()} JOINS AS A TRAINEE · 10 AM TO 2 PM${prime ? " · PAID BY PABLO PRIME" : ` · ƒ${TRAINEE_WAGE} A DAY`}`); }
      }
      if (l && openLeg !== null && keep.length < MAX_HIRES && receptionSpot(l.slotId, builtRef.current)) {
        let letGo = ""; try { letGo = localStorage.getItem("salaryman.recep.letgo") ?? ""; } catch { /* storage blocked */ }
        if (prime) {
          // full service (user, Dec 19): their own person for this leg, a face and manner nobody else has, paid by the plan
          const s = secretaryFor(deskTeam(l.slotId).team, openLeg, deskTeam(l.slotId).gens[openLeg] ?? 0);
          keep.push({ rosterId: s.id, name: s.name, role: "RECEPTIONIST", wage: 0, slotId: l.slotId, hiredAt: now, paidThrough: now, shift: openLeg, trained: PRIME_START, trainedAt: now });
          changed = true; flash(`${s.name.toUpperCase()} JOINS YOUR FRONT DESK · ${DESK_SHIFTS[openLeg].label} · ƒ${SECRETARY_PAY} A DAY, PAID BY PABLO PRIME`);
        }
        const n = prime || letGo === l.slotId ? undefined : ROSTER.find((r) => isOutOfWork(r) && !keep.some((h) => h.rosterId === r.id)) ?? ROSTER.find((r) => /reception|lobby/i.test(r.unitId) && !keep.some((h) => h.rosterId === r.id));
        if (n) { keep.push({ rosterId: n.id, name: n.name, role: "RECEPTIONIST", wage: askingWage(n), slotId: l.slotId, hiredAt: now, paidThrough: now, shift: openLeg! }); changed = true; flash(`${n.name.toUpperCase()} JOINS YOUR FRONT DESK · ${DESK_SHIFTS[openLeg!].label}`); }
      }
      if (changed) setHires(keep);
      // a reminder once a day per person who still needs training
      const green = keep.find((h) => needsTraining(h, now) && trainNagRef.current[h.rosterId] !== new Date(now).toDateString());
      if (green && now - trainNagRef.current.at > 120_000) { trainNagRef.current[green.rosterId] = new Date(now).toDateString(); trainNagRef.current.at = now; flash(`${green.name.toUpperCase()} IS ${tierOf(levelOf(green, now))} · TALK TO THEM ABOUT TRAINING`); }
      // on shift in your suite: the receptionist stands at the front desk, the rest work further in
      if (!w || !l || floorId !== l.slotId.slice(0, 2)) return;
      const f = suiteFrame(l.slotId);
      if (!f) return;
      const side = f.aisle > f.U / 2 ? -1 : 1;
      const fd = receptionSpot(l.slotId, builtRef.current);
      keep.forEach((h, i) => {
        const id = `hire:${h.rosterId}`;
        const here = hireOnShift(h, new Date(now).getHours()) && !inTraining(h, now);
        if (!here) {
          w.entities.delete(id);
          // off shift (8 PM to 8 AM): say so once a night when you are in the office, so an empty desk isn't a mystery
          // (user, Dec 19: "still no secretary" at 2 AM)
          const me = w.entities.get(PLAYER_ID);
          const night = Math.floor(now / 3_600_000 / 12);
          if (h.role === "RECEPTIONIST" && !keep.some((x) => x.role === "RECEPTIONIST" && x.slotId === h.slotId && hireOnShift(x, new Date(now).getHours())) && me && offShiftToldRef.current !== night && me.x >= f.rect.x0 && me.x <= f.rect.x1 && me.y >= f.rect.y0 && me.y <= f.rect.y1) {
            offShiftToldRef.current = night;
            flash(`NOBODY ON YOUR FRONT DESK · ${DESK_SHIFTS[deskShiftAt(new Date(now).getHours())].label} IS UNCOVERED`);
          }
          return;
        }
        const existing = w.entities.get(id);
        // the receptionist works the front desk like a real office: seated at her terminal, facing the door
        const atDesk = h.role === "RECEPTIONIST" && !!fd;
        // assistants are managers: each takes a desk of their own, office rooms first (offices sized by title)
        const own = h.role === "RECEPTIONIST" ? null : staffSeat(l.slotId, builtRef.current, keep.slice(0, i).filter((x) => x.role !== "RECEPTIONIST").length);
        if (existing && own && existing.x === own.chair.x && existing.y === own.chair.y && !existing.npcPath?.length) { existing.pose = "sit"; existing.activity = "working"; existing.facing = own.facing; }
        if (existing) {
          // at her desk: seated at her station, facing it (the desk is where the office's comms happen)
          if (atDesk) { if (existing.x !== fd!.chair.x || existing.y !== fd!.chair.y) { existing.x = fd!.chair.x; existing.y = fd!.chair.y; existing.npcPath = []; } existing.pose = "sit"; existing.activity = "working"; existing.facing = fd!.facing; }
          return;
        }
        const spot = atDesk ? fd!.chair : own ? own.chair : h.role === "RECEPTIONIST" ? f.at(f.aisle + 2 * side, 3) : f.at(f.aisle - (2 + i) * side, Math.min(f.D - 2, 5 + i));
        const s0 = atDesk || own ? spot : nearestWalkable(w, spot.x, spot.y, 3) ?? spot;
        // staff use the office's machines (AUTOPILOT 3: furniture is where the office's comms happen): an assistant works at
        // their spot and now and then walks to the copy machine, the fax or the terminal station, stands at it a while, and
        // walks back; the nav lingers 8 to 40 seconds at each stop
        const machines = atDesk ? [] : builtRef.current.filter((b) => (b.type === "copier" || b.type === "fax" || b.type === "console") && Math.abs(b.x - s0.x) < 40 && Math.abs(b.y - s0.y) < 40)
          .map((b) => nearestWalkable(w, b.x, b.y, 2)).filter((q): q is { x: number; y: number } => !!q);
        const route = machines.length ? machines.flatMap((m) => [s0, s0, s0, m]) : [s0];
        const p = createNpc(id, h.name, h.role === "RECEPTIONIST" ? "receptionist" : "visitor", s0.x, s0.y, route);
        p.lifeSig = `staff:${h.role}`;
        if (atDesk) { p.pose = "sit"; p.activity = "working"; p.facing = fd!.facing; }
        else if (own) { p.pose = "sit"; p.activity = "working"; p.facing = own.facing; }
        w.entities.set(id, p);
      });
      // staff at a machine work it (AUTOPILOT 3): an assistant standing at the copy machine, fax or terminal station
      // turns to face it, and you hear the machine run when you are close
      const mach = builtRef.current.filter((b) => b.type === "copier" || b.type === "fax" || b.type === "console");
      const meP = w.entities.get(PLAYER_ID);
      for (const e of w.entities.values()) {
        if (e.lifeSig !== "staff:ASSISTANT" || e.npcPath?.length) continue;
        const m = mach.find((b) => Math.max(Math.abs(b.x - e.x), Math.abs(b.y - e.y)) <= 1);
        if (!m) continue;
        const dx = m.x - e.x, dy = m.y - e.y;
        if (dx || dy) e.facing = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "e" : "w") : (dy > 0 ? "s" : "n");
        e.activity = "working";
        if (meP && Math.hypot(meP.x - e.x, meP.y - e.y) < 14 && Math.random() < 0.5) ambience.oneShot("typing", 0.5);
      }
      // the front desk phone rings now and then while you are in the office, and she picks it up (keys clatter after)
      if (fd && keep.some((h) => h.role === "RECEPTIONIST" && hireOnShift(h, new Date(now).getHours()))) {
        const me = w.entities.get(PLAYER_ID);
        if (me && Math.hypot(me.x - fd.chair.x, me.y - fd.chair.y) < 22 && Math.random() < 0.04) {
          ambience.oneShot("phone", 0.9);
          // a green desk lets some calls ring out; PHONE MANNER (level 7) answers every one
          const desk = keep.find((h) => h.role === "RECEPTIONIST" && hireOnShift(h, new Date(now).getHours()));
          const missed = desk && !hasPerk(desk, "phone") && levelOf(desk, now) < 50 && Math.random() < 0.3;
          if (missed) window.setTimeout(() => flash(`${desk!.name.toUpperCase()} MISSED A CALL · TRAINING HELPS`), 3200);
          else window.setTimeout(() => ambience.oneShot("typing", 0.7), 3200);
        }
      }
      // the secretary as the owner's personal assistant (user, Dec 21): the first time each day you come near the desk she
      // gives you the day (unread messages, the next appointment), and wherever you are in the tower she warns you ten
      // minutes before each appointment on your real calendar
      {
        const desk = keep.find((h) => h.role === "RECEPTIONIST" && hireOnShift(h, new Date(now).getHours()));
        const me = w.entities.get(PLAYER_ID); const pa = paRef.current; const day = new Date(now).toDateString();
        const cal = calendarRef.current.today ?? [];
        const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        if (desk && fd && me && pa.briefed !== day && Math.hypot(me.x - fd.chair.x, me.y - fd.chair.y) < 10) {
          pa.briefed = day;
          const unread = errandsRef.current.filter((e) => !e.read).length;
          const next = cal.find((a) => new Date(a.at).getTime() > now);
          flash(`${desk.name.split(" ")[0].toUpperCase()}: ${unread ? `${unread} MESSAGE${unread === 1 ? "" : "S"}` : "NO NEW MESSAGES"} · ${next ? `NEXT ${hhmm(next.at)} ${next.title.toUpperCase()}` : "NOTHING ELSE TODAY"}`);
        }
        if (desk) for (const a of cal) {
          const t0 = new Date(a.at).getTime(), key = `${a.at}|${a.title}`;
          if (t0 - now <= 10 * 60_000 && t0 > now && !pa.warned.has(key)) { pa.warned.add(key); sfx.coin(); flash(`${desk.name.split(" ")[0].toUpperCase()}: ${a.title.toUpperCase()} AT ${hhmm(a.at)} · IN ${Math.max(1, Math.round((t0 - now) / 60_000))} MIN`); }
        }
      }
      // what's on your calendar today, for the front desk to read out (your real appointments, from the app)
      if (keep.some((h) => h.role === "RECEPTIONIST") && now - calendarRef.current.at > 300_000) {
        calendarRef.current.at = now;
        const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
        const d0 = new Date(now); d0.setHours(0, 0, 0, 0); const d1 = new Date(d0.getTime() + 86_400_000);
        void fetch(`${base}api/calendar/appointments?from=${d0.toISOString()}&to=${d1.toISOString()}`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null)).then((j: { appointments?: Array<{ title: string; startAt: string }> } | null) => { if (j?.appointments) calendarRef.current.today = j.appointments.map((a) => ({ title: a.title, at: a.startAt })); }).catch(() => {});
      }
    }, 3000);
    return () => window.clearInterval(t);
  }, [floorId, flash]);
  // the front desk's work (user, Dec 18: the secretary as PABLO AI for your office with PABLO PRIME; memos carried by hand)
  const [deskOpen, setDeskOpen] = useState(false);
  // MY OFFICE: the owner's office app; phones in the SIMPLE view open straight into it (user, Dec 21)
  const [officeOpen, setOfficeOpen] = useState(false);
  // HUSTLE: the player's AI agents, run from a terminal (user, Dec 22; data/hustle.ts). The last terminal used sets the sandboxes
  const [hustleOpen, setHustleOpen] = useState(false);
  const [hustle, setHustle] = useState<HustleAgent[]>(() => loadHustle());
  const hustleRef = useRef(hustle); hustleRef.current = hustle;
  const [hustleSlots, setHustleSlots] = useState(() => { try { return Math.max(0, Math.min(24, Number(localStorage.getItem("salaryman.sim.hustleSlots")) || 0)); } catch { return 0; } });
  const [hustleBusy, setHustleBusy] = useState<string | null>(null);
  hustleSlotsRef.current = hustleSlots; hustleBusyRef.current = hustleBusy;
  const hustleSet = useCallback((l: HustleAgent[]) => { hustleRef.current = l; setHustle(l); saveHustle(l); }, []);
  hustleSetRef.current = hustleSet;
  useEffect(() => {
    const pay = () => {
      // ideas get stolen, and stealing one can land you in court (data/ip.ts)
      const ip = ipTick(hustleRef.current, Date.now(), courtRef.current.past);
      if (ip.agents !== hustleRef.current) hustleSet(ip.agents);
      for (const e of ip.events) {
        const shop = brandOf(e.shop).name, mine = e.agent.business.toUpperCase();
        if (e.kind === "copied") { sfx.deny(); flash(`${shop} IS SELLING A COPY OF YOUR ${mine} · HUSTLE`); }
        else if (e.kind === "stopped") { sfx.pay(); flash(`${shop} PULLED ITS COPY OF YOUR ${mine}`); }
        else if (e.kind === "faded") flash(`${possessive(shop)} COPY OF YOUR ${mine} DIDN'T LAST`);
        else if (e.kind === "over") flash(`${mine} HAS SOLD ALL IT COULD OF ${possessive(shop)} IDEA`);
        else if (!courtRef.current.open) serveSuit("rival", leaseRef.current?.slotId ?? "you", COPIED_THEM);
      }
      const r = settle(hustleRef.current, Date.now(), hustleSlots, macro(Date.now()).priceIndex);
      if (r.agents === hustleRef.current) return;
      hustleSet(r.agents);
      if (r.net === 0) return;
      setBankFiat((v) => Math.max(0, v + r.net));
      if (r.net > 0) tagFiat("hustle", r.net);
      flash(`HUSTLE · ${r.net > 0 ? "+" : "-"}ƒ${Math.abs(r.net).toLocaleString()} FROM YOUR AGENTS`);
    };
    const first = window.setTimeout(pay, 8000), t = window.setInterval(pay, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(t); };
  }, [hustleSlots, hustleSet, flash, tagFiat, serveSuit]);
  const hustleRegister = (id: string) => {
    const price = atCost(REGISTER_PRICE), m = moneyRef.current;
    if (Math.max(0, m.cash) + Math.max(0, m.bank) < price || !spend(price)) { sfx.deny(); flash(`YOU NEED ƒ${price.toLocaleString()} TO REGISTER IT`); return; }
    hustleSet(hustleRef.current.map((x) => (x.id === id ? { ...x, registered: true } : x))); sfx.coin(); flash("REGISTERED BY LAWYERUP · IT'S YOURS ON PAPER");
  };
  const hustleSue = (id: string) => {
    const a = hustleRef.current.find((x) => x.id === id); if (!a?.copied) return;
    if (!courtRef.current.open) courtSet({ ...courtRef.current, claim: { by: "rival", damages: ipDamages(a), at: Date.now(), what: STOLEN_IP, ...(a.copied.proof ? { proof: true } : {}) } });
    else flash("ONE CASE AT A TIME · FINISH THIS ONE FIRST");
    sfx.click(); setHustleOpen(false); setCourtOpen(true);
  };
  const hustleCopy = (shop: string) => {
    const a = hustleRef.current.filter((x, i) => !x.paused && !x.copying && i < hustleSlotsRef.current).sort((x, y) => y.earned - x.earned)[0];
    if (hustleRef.current.some((x) => x.copying) || !a) { sfx.deny(); flash(a ? "ONE STOLEN IDEA AT A TIME" : "YOU NEED A RUNNING BUSINESS TO SELL IT"); return; }
    hustleSet(hustleRef.current.map((x) => (x.id === a.id ? { ...x, copying: { shop, until: Date.now() + COPYING_MS } } : x)));
    setStanding((sd) => ({ ...sd, citizens: Math.max(-100, sd.citizens - 3) })); sfx.coin(); flash(`${a.business.toUpperCase()} NOW SELLS ${possessive(brandOf(shop).name)} IDEA · +30% FOR TWO DAYS`);
  };
  const hustleHire = (model: string, business: string, real: boolean): boolean => {
    if (hustleRef.current.length >= hustleSlots) { sfx.deny(); return false; }
    const price = atCost(modelById(model).hire), m = moneyRef.current;
    if (Math.max(0, m.cash) + Math.max(0, m.bank) < price) { sfx.deny(); flash(`YOU NEED ƒ${price.toLocaleString()} TO START ONE`); return false; } // never on debt
    if (!spend(price)) { sfx.deny(); return false; }
    hustleSet([...hustleRef.current, newAgent(model, business, real, Date.now())]);
    sfx.coin(); flash(`${business.toUpperCase()} IS RUNNING`);
    return true;
  };
  const hustleTask = async (id: string, task: string) => {
    const a = hustleRef.current.find((x) => x.id === id);
    if (!a || hustleBusy || !access.prime) return;
    if (a.report && Date.now() - a.report.at < REAL_TASK_COOLDOWN_MS) { sfx.deny(); flash("THAT AGENT JUST REPORTED · GIVE IT TEN MINUTES"); return; }
    setHustleBusy(id); sfx.click();
    const r = await runRealTask(a, task);
    hustleSet(hustleRef.current.map((x) => (x.id === id ? { ...x, report: { at: Date.now(), task, ...r } } : x)));
    setHustleBusy(null); flash(`${a.business.toUpperCase()} · ${r.ok ? "REPORT IS IN" : "COULDN'T FINISH"}`);
  };
  // an employee's office is their company's suite (user, Dec 21: "employees, org members, can use it as well")
  const companyOffice = (): string | null => {
    const org = employment?.orgId;
    for (const [slot, c] of companyHeld) if (c.orgId === org) return slot;
    for (const [slot, c] of companyHeld) if (employments.some((e) => e.orgId === c.orgId)) return slot;
    return null;
  };
  // [SIMPLE] every property you own or control, your main office first (user, Dec 23: "zoom into the main office and can
  // alternate between all properties owned or controlled by"): your own suite, then the company's
  const [viewSlot, setViewSlot] = useState<string | null>(null);
  const properties = (): Array<{ slotId: string; name: string; own: boolean }> => {
    let own: { slotId: string; name?: string } | null = lease && !lease.company ? lease : null;
    if (!own) { try { own = (JSON.parse(localStorage.getItem("salaryman.suite.stash") ?? "null") as { lease?: Lease } | null)?.lease ?? null; } catch { own = null; } }
    const out = own ? [{ slotId: own.slotId, name: own.name ?? "MY OFFICE", own: true }] : [];
    for (const [slot, c] of [...companyHeld].sort(([a], [b]) => a.localeCompare(b))) {
      const org = employments.find((e) => e.orgId === c.orgId);
      if (org && !out.some((p) => p.slotId === slot)) out.push({ slotId: slot, name: othersHeld.get(slot)?.name ?? org.orgName, own: false });
    }
    return out;
  };
  // owner, staff or guest: how other players see you in the phone view (user, Dec 21: owner a star, staff shapes, guests special characters)
  const myRole: "owner" | "staff" | "guest" = lease || /OWNER/i.test(employment?.title ?? "") ? "owner" : employment ? "staff" : "guest";
  const myRoleRef = useRef(myRole); myRoleRef.current = myRole;
  // [SIMPLE] the HUD map is just the office (user, Dec 21): your suite (or your company's) on its floor, nothing else
  const officeMap = (): Rect | null => { if (!SIMPLE_VIEW) return null; const sid = viewSlot ?? lease?.slotId ?? companyOffice(); const sl = sid ? slotById(sid) : undefined; return sid && sl && sl.floorId === floorId ? suiteRect(sid) : null; };
  // [SIMPLE] the phone is locked to the office (user, Dec 21: "the mobile version should be locked to the office; the rest
  // of the world continues live but there is no use for the whole world to be accessible; focus on details in the office").
  // With an office (your suite or your company's) you stay inside it; a guest with none stays in the lobby.
  // [SIMPLE] the phone opens only once an office is held (user, Dec 21: "mobile should only be available once an office
  // has been bought, the plot"): until the suites are loaded we wait; with no suite of your own or your company's, a gate
  // set up = playing as a business (an org) or holding an office (user, Dec 21: "they don't have to rent or buy, but to access
  // the mobile version they need to be set up"; a new org registers in the phone the same way as on the desktop)
  // calling it a day (user, Dec 22): on the phone the front door is locked from the outside; the way out is bed,
  // the restroom or home, each of which saves and closes the widget. The terminal and SUITE SETTINGS offer it too.
  const [leaveOpen, setLeaveOpen] = useState<string | null>(null);
  const [signedOff, setSignedOff] = useState<string | null>(null);
  const lastInRef = useRef(false);
  const leaveNoteRef = useRef(0);
  const callItADay = (kind: "bed" | "restroom") => {
    sfx.click(); setLeaveOpen(null);
    const me = worldRef.current?.entities.get(PLAYER_ID);
    const bed = bedRef.current;
    if (kind === "bed") staminaRef.current = maxRef.current;
    else staminaRef.current = Math.min(maxRef.current, staminaRef.current + 4);
    setStamina(staminaRef.current);
    // the next time you open the game you wake where you went: your bed, or here after the restroom
    if (kind === "bed" && bed) wakeInBedRef.current = true;
    if (me) void sendPresence(floorIdRef.current, me.x, me.y, identity === "girl" ? "girl" : "boy", false, undefined, myRoleRef.current, true);
    saveNow();
    const home = !!bed && Number(bed.floorId) >= 11;
    setSignedOff(kind === "restroom" ? "BACK SOON" : home ? "HOME FOR THE NIGHT" : "OFF TO BED");
    void pushSave().finally(() => { window.setTimeout(() => { skipSaveRef.current = true; window.location.assign("/"); }, 1600); });
  };
  const officeSlotRef = useRef<string | null>(null);
  officeSlotRef.current = viewSlot ?? lease?.slotId ?? companyOffice();
  const lastOfficeRef = useRef<string | null>(null);
  const lockNoteRef = useRef(0);
  // the phone follows the avatar: away from the office, you arrive back in one minute (user, Dec 22)
  const commuteRef = useRef<number | null>(null);
  const commuteGraceRef = useRef(0);
  const warpUntilRef = useRef(0);
  const [commuteUntil, setCommuteUntil] = useState<number | null>(null);
  const [commuteFrom, setCommuteFrom] = useState("");
  if (SIMPLE_VIEW && commuteUntil && commuteUntil > Date.now()) waitingRef.current = true;
  useEffect(() => {
    if (!SIMPLE_VIEW) return;
    const t = window.setInterval(() => {
      if (rideRef.current || (lockUntil && lockUntil > Date.now())) return;
      const w = worldRef.current, me = w?.entities.get(PLAYER_ID); if (!w || !me) return;
      const sid = officeSlotRef.current, sl = sid ? slotById(sid) : undefined, r = sid ? suiteRect(sid) : null;
      const note = (m: string) => { if (Date.now() - lockNoteRef.current > 6000) { lockNoteRef.current = Date.now(); flash(m); } };
      if (!sid || !sl || !r) {
        if (floorIdRef.current !== "01") { setFloorId("01"); note("ON THE PHONE YOU STAY IN THE LOBBY · THE WHOLE TOWER IS ON THE DESKTOP"); }
        return;
      }
      // changed office: you are not walking out of this one, you are moving to it
      if (lastOfficeRef.current !== sid) { lastOfficeRef.current = sid; lastInRef.current = false; }
      const d = doorOf(sid);
      const clamp = (x: number, y: number) => ({ x: Math.min(r.x1, Math.max(r.x0, Math.round(x))), y: Math.min(r.y1, Math.max(r.y0, Math.round(y))) });
      const inside = (() => {
        const c = clamp(d?.x ?? (r.x0 + r.x1) / 2, d?.y ?? (r.y0 + r.y1) / 2);
        for (let k = 0; k < 6; k++) for (let dx = -k; dx <= k; dx++) for (let dy = -k; dy <= k; dy++) {
          const q = clamp(c.x + dx, c.y + dy);
          if (floorIdRef.current !== sl.floorId || isWorldWalkable(w, q.x, q.y, PLAYER_ID)) return q;
        }
        return c;
      })();
      if (commuteRef.current !== null && Date.now() >= commuteRef.current) { commuteRef.current = null; setCommuteUntil(null); setCommuteFrom(""); }
      const away = floorIdRef.current !== sl.floorId || !insideRect(r, Math.round(me.x), Math.round(me.y));
      const wasIn = lastInRef.current; lastInRef.current = !away;
      if (!away) return;
      // walked out the front door: it is locked from the outside on the phone; back inside, and the way to call it a day
      if (wasIn && floorIdRef.current === sl.floorId && commuteRef.current === null) {
        me.x = inside.x; me.y = inside.y; me.npcPath = []; pathRef.current = []; lastInRef.current = true;
        if (Date.now() - leaveNoteRef.current > 2500) { leaveNoteRef.current = Date.now(); sfx.deny(); setLeaveOpen("THE FRONT DOOR IS LOCKED FROM THE OUTSIDE"); }
        return;
      }
      // the phone is fixed to the office: you are put there at once, with a minute's "on your way" (user, Dec 22)
      if (Date.now() >= commuteGraceRef.current) {
        const from = floorIdRef.current === sl.floorId ? "DOWN THE HALL" : floorLabel(floorIdRef.current).toUpperCase();
        commuteRef.current = Date.now() + 60_000; setCommuteUntil(commuteRef.current); setCommuteFrom(from);
        commuteGraceRef.current = Date.now() + 4000;
        // anyone watching on the desktop sees you go in a portal of static, then land in the office the same way
        void sendPresence(floorIdRef.current, me.x, me.y, identity === "girl" ? "girl" : "boy", false, undefined, myRoleRef.current, true);
        warpUntilRef.current = Date.now() + 4000;
      }
      // you beam in at your terminal (user, Dec 22: "like Star Trek; should spawn at your assigned terminal"): the
      // terminal desk deepest in the office (the owner's room sits at the back), on a free tile beside it
      const land = (() => {
        const dx0 = d?.x ?? (r.x0 + r.x1) / 2, dy0 = d?.y ?? (r.y0 + r.y1) / 2;
        const terms = builtRef.current.filter((p) => insideRect(r, p.x, p.y) && catalogItem(p.type)?.interaction === "terminal")
          .sort((a, b) => Math.hypot(b.x - dx0, b.y - dy0) - Math.hypot(a.x - dx0, a.y - dy0));
        for (const t of terms) for (const [ox, oy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const q = { x: t.x + ox, y: t.y + oy };
          if (!insideRect(r, q.x, q.y)) continue;
          if (floorIdRef.current !== sl.floorId || isWorldWalkable(w, q.x, q.y, PLAYER_ID)) return q;
        }
        return inside;
      })();
      if (floorIdRef.current !== sl.floorId) { arriveRef.current = land; setFloorId(sl.floorId); return; }
      me.x = land.x; me.y = land.y; me.npcPath = []; pathRef.current = [];
    }, 500);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockUntil, doorOf]);
  const inOffice = (q: Rect | null, x: number, y: number) => !q || (x >= q.x0 - 1 && x <= q.x1 + 1 && y >= q.y0 - 1 && y <= q.y1 + 1);
  const [bellSignal, setBellSignal] = useState(0);
  const officeShown = useRef(false);
  // addresses: /salaryman?at=<suite> opens that suite's door (or MY OFFICE if it is yours)
  useEffect(() => {
    if (!identity) return;
    const q = new URLSearchParams(window.location.search);
    const shopQ = q.get("shop");
    if (shopQ) {
      const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const trade = Object.keys(BRANDS).find((k) => slug(BRANDS[k].name) === slug(shopQ) || slug(k) === slug(shopQ));
      const t = window.setTimeout(() => { if (trade) goToRef.current?.(trade); else flash("THAT SHOP IS NOT IN THE TOWER"); }, 2500);
      return () => window.clearTimeout(t);
    }
    const at = q.get("at"); if (!at) return;
    let tries = 0;
    const id = window.setInterval(() => {
      tries++;
      const h = othersHeld.get(at) ?? [...othersHeld.values()].find((x) => x.slotId === at);
      const mine = lease?.slotId === at || (h && h.mine);
      if (mine) { officeShown.current = true; window.clearInterval(id); } // your own address just opens the game in your office
      else if (h) { officeShown.current = true; setDoorSuite(h); window.clearInterval(id); }
      else if (tries > 20) { flash("THAT ADDRESS HAS NOBODY IN IT"); window.clearInterval(id); }
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity]);

  const [deskTasks, setDeskTasks] = useState<DeskTask[]>(() => loadDesk());
  const deskRef = useRef(deskTasks);
  useEffect(() => { deskRef.current = deskTasks; saveDesk(deskTasks); }, [deskTasks]);
  const deskWork = useRef<{ id: string; started: number; result: { ok: boolean; summary: string } | null; courier?: string; delivered?: boolean } | null>(null);
  // automation is where staff levels matter most (user, Dec 19): a green desk charges more for PABLO PRIME work
  // (ƒ350 at level 1) and a seasoned one less (about ƒ100 at level 10)
  const deskFee = () => { const desk = hiresRef.current.filter((h) => h.role === "RECEPTIONIST"); const lvl = desk.length ? Math.max(...desk.map(staffLevel)) : 1; return Math.round(TASK_FIAT * (1.4 - 0.1 * (lvl - 1)) / 10) * 10; };
  const addDeskTask = useCallback((kind: "task" | "memo", text: string, to?: string) => {
    const toName = to ? (othersHeld.get(to)?.name ?? `SUITE ${to}`) : undefined;
    setDeskTasks((t) => [...t, { id: `d${Date.now()}`, kind, text, to, toName: toName ?? undefined, at: Date.now(), status: "queued", cost: kind === "task" ? deskFee() : MEMO_FIAT }]);
    sfx.click(); flash(kind === "task" ? "ON HER DESK · SHE'LL GET TO IT" : "SHE'S TYPING THE MEMO · A COURIER WILL CARRY IT");
  }, [flash]);
  useEffect(() => {
    const t = window.setInterval(() => {
      const list = deskRef.current; const l = leaseRef.current; const now = Date.now();
      const hr = new Date(now).getHours();
      const receptionist = hiresRef.current.find((h) => h.role === "RECEPTIONIST" && hireOnShift(h, hr) && !inTraining(h, now)) ?? hiresRef.current.find((h) => h.role === "TRAINEE" && hireOnShift(h, hr) && !inTraining(h, now));
      if (!l || !receptionist) return;
      const w = deskWork.current;
      const update = (id: string, patch: Partial<DeskTask>) => setDeskTasks((v) => v.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      if (!w) {
        // one thing at a time, at a desk pace
        const next = list.find((x) => x.status === "queued");
        if (!next) return;
        if (next.kind === "task" && !access.prime) { update(next.id, { status: "failed", result: "That's PABLO PRIME work." }); return; }
        deskWork.current = { id: next.id, started: now, result: null };
        update(next.id, { status: "working" });
        if (next.kind === "task") void runDeskTask(next.text, l.name ?? `SUITE ${l.slotId}`).then((r) => { if (deskWork.current?.id === next.id) deskWork.current.result = r; });
        else deskWork.current.result = { ok: true, summary: "" };
        return;
      }
      const task = list.find((x) => x.id === w.id);
      if (!task) { deskWork.current = null; return; }
      if (!w.result || now - w.started < MIN_WORK_MS * workPace(receptionist, now)) return;
      if (task.kind === "memo" && task.to) {
        // the courier walks it over (on the same floor you can watch); delivered when they get there, or after two minutes
        const world = worldRef.current;
        if (!w.courier) {
          w.courier = `courier:${task.id}`;
          update(task.id, { status: "out" });
          const sameFloor = world && floorId === task.to.slice(0, 2) && floorId === l.slotId.slice(0, 2);
          const fd = receptionSpot(l.slotId, builtRef.current) ?? suiteFrontDesk(l.slotId); const tf = suiteFrame(task.to);
          if (sameFloor && fd && tf) {
            const from = nearestWalkable(world!, fd.chair.x, fd.chair.y, 3) ?? fd.chair;
            const dest = tf.at(tf.aisle, -2);
            const c = createNpc(w.courier, "Courier", "visitor", from.x, from.y, [dest]);
            c.lifeSig = "memo-courier"; c.leaveAtEnd = true; c.yields = true;
            world!.entities.set(c.id, c);
          }
          w.started = now;
          return;
        }
        const arrived = !worldRef.current?.entities.has(w.courier) || now - w.started > 120_000;
        if (!arrived || w.delivered) return;
        w.delivered = true;
        void visitSuite(task.to, "message", `MEMO from ${l.name ?? `SUITE ${l.slotId}`}: ${task.text}`).then((r) => {
          if (r.ok) { chargeOffice(MEMO_FIAT); update(task.id, { status: "done", doneAt: Date.now(), result: "Delivered by hand." }); flash(`MEMO DELIVERED · ${task.toName ?? task.to}`); }
          else update(task.id, { status: "failed", result: r.error ?? "The courier couldn't deliver it." });
          deskWork.current = null;
        });
        return;
      }
      const r = w.result;
      if (r.ok && !chargeOffice(task.cost ?? TASK_FIAT)) { update(task.id, { status: "failed", result: "The office account is short. Nothing was billed." }); deskWork.current = null; return; }
      update(task.id, { status: r.ok ? "done" : "failed", doneAt: now, result: r.summary });
      flash(r.ok ? `FRONT DESK · DONE · ${r.summary.slice(0, 70).toUpperCase()}` : `FRONT DESK · ${r.summary.toUpperCase()}`);
      deskWork.current = null;
    }, 3000);
    return () => window.clearInterval(t);
  }, [floorId, flash, access.prime]); // eslint-disable-line react-hooks/exhaustive-deps
  // bills to the office: the bank, then cash; false when it can't be covered
  const chargeOffice = (n: number) => {
    const m = moneyRef.current;
    if (m.bank + m.cash < n) return false;
    const fromBank = Math.min(m.bank, n);
    setBankFiat((v) => v - fromBank); setCashFiat((v) => v - (n - fromBank));
    moneyRef.current = { ...m, bank: m.bank - fromBank, cash: m.cash - (n - fromBank) };
    return true;
  };
  // SUITE SETTINGS (user, Dec 18): private, from inside the suite; ready-made floor plans a crew builds over hours
  const [suiteOpen, setSuiteOpen] = useState(false);
  // bill the company (user, Dec 21): offered in SUITE SETTINGS when the suite carries a company whose account you can spend
  const [companyBill, setCompanyBill] = useState<{ orgId: number; balance: number; on: boolean } | null>(null);
  const companyBillRef = useRef(companyBill);
  companyBillRef.current = companyBill;
  useEffect(() => {
    if (!suiteOpen || !leaseRef.current) return;
    const co = leaseRef.current.company;
    const org = co !== undefined ? { orgId: co } : employmentsRef.current.find((e) => e.orgName.toUpperCase() === (leaseRef.current?.name ?? "").toUpperCase());
    if (!org) { setCompanyBill(null); return; }
    let alive = true;
    void fetch(`${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/"}api/sim/world/org/${org.orgId}/account`, { credentials: "include" })
      .then(async (r) => (r.ok ? ((await r.json()) as { balance: number; canSpend: boolean }) : null)).catch(() => null)
      .then((a) => { if (!alive) return; setCompanyBill(a?.canSpend ? { orgId: org.orgId, balance: a.balance, on: (() => { try { const v = localStorage.getItem("salaryman.suite.billCompany"); return co !== undefined ? v !== "0" : v === "1"; } catch { return co !== undefined; } })() } : null); });
    return () => { alive = false; };
  }, [suiteOpen]);
  // your team, loaded when SUITE SETTINGS opens, to hand offices to (user, Dec 21)
  useEffect(() => { if (!suiteOpen || !leaseRef.current) return; let alive = true; setOfficeTeamList(null); void officeTeam(leaseRef.current.slotId).then((t) => { if (alive) setOfficeTeamList(t ?? []); }); return () => { alive = false; }; }, [suiteOpen]);
  const offShiftToldRef = useRef(-1);
  const grudgeSeenRef = useRef(new Map<string, number>());
  const detainRef = useRef<string | null>(null);
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const uiBlocking = !!panel || suitcaseOpen || menuOpen || suiteOpen || officeOpen || hustleOpen || courtOpen || contactOpen || !!battle || !!lift || safeOpen || boxOpen || arrangeOpen || !!hearing || questsOpen || !!questCode || !!questEnd || arcadeOn || !!tableGame;
  // ARRANGE (data/arrange.ts): what changed on the plan changes in the room at once
  const [arrangements, setArrangements] = useState<Arrangement[]>(() => loadArrangements());
  useEffect(() => { saveArrangements(arrangements); }, [arrangements]);
  const applyBuilt = useCallback((next: Piece[], store?: Warehouse) => {
    const w = worldRef.current, l = leaseRef.current;
    if (w && l && plateNo(w) === l.slotId.slice(0, 2)) {
      const was = new Map(builtRef.current.map((p) => [p.id, p]));
      for (const p of next) { if (was.get(p.id) !== p) { const prop = pieceToProp(p); if (prop) w.props.set(p.id, prop); } was.delete(p.id); }
      for (const id of was.keys()) w.props.delete(id);
      invalidateCollision(w);
    }
    builtRef.current = next; setBuilt(next);
    if (store) setWarehouse(store);
  }, []);
  useEffect(() => { setArrangeOpen(false); setBoxOpen(false); }, [floorId]);
  const [doorSuite, setDoorSuite] = useState<HeldSuite | null>(null);
  useEffect(() => { setDoorSuite(null); }, [floorId]);
  const [planJob, setPlanJob] = useState<PlanJob | null>(() => loadJob());
  const [planOrder, setPlanOrder] = useState<PlanOrder | null>(() => loadOrder());
  const planJobRef = useRef(planJob);
  useEffect(() => { planJobRef.current = planJob; saveJob(planJob); }, [planJob]);
  const [templates, setTemplates] = useState<SuiteTemplate[]>(() => loadTemplates());
  useEffect(() => { saveTemplates(templates); }, [templates]);
  const [nowTick, setNowTick] = useState(Date.now());
  const insideOwnSuite = () => {
    const l = leaseRef.current; const me = worldRef.current?.entities.get(PLAYER_ID);
    const sl = l ? slotById(l.slotId) : undefined;
    if (!sl || !me || sl.floorId !== floorId) return false;
    const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
    return me.x >= u.x0 - 1 && me.x <= u.x1 + 1 && me.y >= u.y0 - 1 && me.y <= u.y1 + 1;
  };
  const openSuiteSettings = useCallback(() => {
    if (!insideOwnSuite()) { sfx.deny(); flash("SUITE SETTINGS OPEN ONLY FROM INSIDE YOUR SUITE"); return; }
    setSuiteOpen(true); setCustomize(null); setPanel(null); sfx.click();
  }, [floorId, flash]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSuiteOpen(false); }, [floorId]);
  // one big panel at a time (user, Dec 18: "try not to collide containers"): opening SUITE SETTINGS, TERMINAL LINK or
  // the SUITCASE closes the fiat board, and opening the fiat board closes them
  useEffect(() => { if (suiteOpen || menuOpen || suitcaseOpen) window.dispatchEvent(new CustomEvent("sm-overlay", { detail: "panel" })); }, [suiteOpen, menuOpen, suitcaseOpen]);
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent).detail === "fiat") { setSuiteOpen(false); setSuitcaseOpen(false); toggleMenu(false); } };
    window.addEventListener("sm-overlay", on); return () => window.removeEventListener("sm-overlay", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const nextBuiltId = (list: readonly Piece[]) => list.reduce((m, p) => Math.max(m, Number(p.id.replace("built-", "")) || 0), 0) + 1;
  const startPlan = useCallback((planId: PlanId, opts: PlanOptions = {}, paidByCompany = false) => {
    const l = leaseRef.current; const world = worldRef.current;
    if (!l || !world) return;
    // piece by piece (user, Dec 20): what already stands where the new plan wants it stays; only the rest is built
    const q = upgradeQuote(l.slotId, planId, builtRef.current, warehouseRef.current, opts);
    const m = moneyRef.current;
    // (user, Dec 21) a company suite can bill the company account: the city server takes it first, then the crew starts
    const co = companyBillRef.current;
    if (!paidByCompany && co?.on && q.total > 0) {
      void fetch(`${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/"}api/sim/world/org/${co.orgId}/account/spend`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: Math.ceil(q.total), note: `LAYOUT · ${planById(planId)?.name ?? planId} · ${l.slotId}` }) })
        .then(async (r) => { const j = (await r.json().catch(() => ({}))) as { balance?: number; error?: string }; if (!r.ok) { sfx.deny(); flash((j.error ?? "THE COMPANY ACCOUNT SAID NO").toUpperCase()); return; } setCompanyBill((c) => (c ? { ...c, balance: j.balance ?? c.balance } : c)); flash(`BILLED TO THE COMPANY · ƒ${Math.ceil(q.total).toLocaleString()}`); startPlanRef.current(planId, opts, true); })
        .catch(() => { sfx.deny(); flash("NO CONNECTION TO BANCO OMBRA"); });
      return;
    }
    if (!paidByCompany && m.cash + m.bank < q.total) { sfx.deny(); flash(`NOT ENOUGH ƒ · THE CHANGES COST ƒ${q.total.toLocaleString()}`); return; }
    const old = planJobRef.current;
    if (old) for (const p of old.pieces) world.props.delete(`plan-crate-${p.x}-${p.y}`);
    for (const p of q.removed) { const id = (p as { id?: string }).id; if (id) world.props.delete(id); }
    setWarehouse(q.warehouse);
    const keptIds = new Map(q.keep.map((k) => [k.built, k.plan] as const));
    setBuilt((v) => v.filter((b) => !q.removed.includes(b)).map((b) => {
      const pl = keptIds.get(b); if (!pl) return b;
      const nb = { ...b, plate: pl.plate, priv: pl.priv, face: pl.face ?? b.face };
      const prop = pieceToProp(nb); if (prop) world.props.set(prop.id, prop);
      return nb;
    }));
    // paid from savings first (a bank transfer), then cash (user, Dec 18)
    if (!paidByCompany) { const fromBank = Math.min(m.bank, q.total); setBankFiat((v) => v - fromBank); setCashFiat((v) => v - (q.total - fromBank)); }
    const now = Date.now();
    setLease((x) => (x ? { ...x, planId } : x));
    const order: PlanOrder = { slotId: l.slotId, planId, at: Date.now(), pieces: q.add, paidGoods: q.goods, fromStore: q.fromStore };
    saveOrder(order); setPlanOrder(order);
    setPlanJob(q.add.length ? { slotId: l.slotId, planId, startedAt: now, endsAt: now + q.minutes * 60_000, pieces: q.add, done: 0 } : null);
    sfx.coin();
    flash(q.add.length ? `${planById(planId)?.name} · ${q.keep.length} PIECES STAY · ${q.add.length} NEW${q.removed.length ? ` · ${q.removed.length} TO B1` : ""} · B1 CONSTRUCTION IS ON IT · ABOUT ${q.minutes} MIN` : planId === "bare" ? "SUITE CLEARED · EVERYTHING IS IN THE B1 WAREHOUSE" : "NOTHING TO CHANGE · YOUR OFFICE ALREADY MATCHES");
    // a layout with a front desk comes with the secretary (user, Dec 18): if this suite has no receptionist yet, one of the
    // out of work (or the first free hand) joins at their asking wage, paid by the hour on shift like any hire
    if (q.keep.concat([]).length + q.add.length && [...q.add, ...q.keep.map((k) => k.plan)].some((p) => p.type === "desk") && planId !== "bare" && planId !== "lounge" && planId !== "showroom") {
      setHires((hs) => {
        const leg = openDeskShift(hs, l.slotId);
        if (leg === null || hs.length >= MAX_HIRES || accessRef.current.prime) return hs; // PRIME: the desk team fills itself
        const n = ROSTER.find((r) => isOutOfWork(r) && !hs.some((h) => h.rosterId === r.id)) ?? ROSTER.find((r) => /reception|lobby/i.test(r.unitId) && !hs.some((h) => h.rosterId === r.id));
        if (!n) return hs;
        window.setTimeout(() => flash(`${n.name.toUpperCase()} JOINS AS YOUR RECEPTIONIST · ƒ${askingWage(n)} A DAY · TALK TO THEM TO LET THEM GO`), 2600);
        return [...hs, { rosterId: n.id, name: n.name, role: "RECEPTIONIST", wage: askingWage(n), slotId: l.slotId, hiredAt: now, paidThrough: now, shift: leg }];
      });
    }
  }, [flash]);
  const startPlanRef = useRef(startPlan);
  // ── Company suites (user, Dec 21: offices belong to the company; a proxy buys them, no limit) ──
  // Your own suite is kept aside on the device while you work from one of the company's, and comes back after.
  const STASH = "salaryman.suite.stash";
  const workFromCompany = (slotId: string) => {
    const c = companyHeld.get(slotId);
    if (!c?.canRun) { sfx.deny(); flash("ONLY MANAGER AND UP RUN THE COMPANY'S SUITES"); return; }
    const cur = leaseRef.current;
    if (cur && !cur.company) { try { localStorage.setItem(STASH, JSON.stringify({ lease: cur, built: builtRef.current })); } catch { /* full */ } }
    const h = othersHeld.get(slotId);
    setBuilt(h?.layout ?? []);
    setLease({ slotId, startedAt: Date.now(), paidThrough: Date.now(), arrears: 0, owned: true, company: c.orgId, ...(h?.name ? { name: h.name } : {}) });
    sfx.coin(); flash(`YOU WORK FROM SUITE ${slotId} NOW · YOUR OWN SUITE IS KEPT`);
  };
  const backToOwn = (why?: string) => {
    let st: { lease?: Lease; built?: Piece[] } | null = null;
    try { st = JSON.parse(localStorage.getItem(STASH) ?? "null"); } catch { st = null; }
    try { localStorage.removeItem(STASH); } catch { /* none */ }
    const own = st?.lease && parseLease(st.lease) ? st.lease : null; // checked, kept whole (card, plan)
    setBuilt(own ? st?.built ?? [] : []);
    setLease(own);
    flash(why ? `${why} · BACK TO ${own ? `SUITE ${own.slotId}` : "NO SUITE"}` : own ? `BACK TO YOUR SUITE ${own.slotId}` : "YOU HAVE NO SUITE OF YOUR OWN");
  };
  const backToOwnRef = useRef(backToOwn);
  backToOwnRef.current = backToOwn;
  const buyForCompany = async (slotId: string, orgId: number) => {
    const sl = slotById(slotId);
    if (!sl) return;
    const r = await companySuite(orgId, "take", slotId, Math.ceil(sl.buyPriceFiat));
    if (!r.ok) { sfx.deny(); flash((r.error ?? "THE BANK SAID NO").toUpperCase()); return; }
    sfx.coin(); flash(`SUITE ${slotId} BELONGS TO THE COMPANY · TERMINAL LINK › COMPANY › WORK FROM HERE`);
    setPanel(null); panelRef.current = null;
    await refreshSuites(); setSuitesTick((n) => n + 1);
  };
  const giveUpCompany = async (slotId: string, orgId: number) => {
    const r = await companySuite(orgId, "give", slotId);
    if (!r.ok) { sfx.deny(); flash((r.error ?? "COULDN'T").toUpperCase()); return; }
    flash(`THE COMPANY GAVE UP SUITE ${slotId}`);
    await refreshSuites(); setSuitesTick((n) => n + 1);
  };
  startPlanRef.current = startPlan;
  // [SIMPLE] step to the next property: you land in it at once, framed on the whole office
  const goProperty = (step: 1 | -1) => {
    const all = properties(); if (all.length < 2) return;
    const i = Math.max(0, all.findIndex((p) => p.slotId === officeSlotRef.current)), to = all[(i + step + all.length) % all.length];
    commuteGraceRef.current = Date.now() + 8000; commuteRef.current = null; setCommuteUntil(null); setCommuteFrom("");
    pathRef.current = []; setZoom(0.75);
    if (to.own) { setViewSlot(null); if (lease?.slotId !== to.slotId) backToOwn(); }
    else if (companyHeld.get(to.slotId)?.canRun) { setViewSlot(null); workFromCompany(to.slotId); }
    else setViewSlot(to.slotId);
    sfx.click(); flash(`${to.name.toUpperCase()} · SUITE ${to.slotId}`);
  };
  // the office radio: where it is, opening its dial, and the two keys
  const radioIn = (slot: string): { x: number; y: number } | null => {
    const q = suiteRect(slot), ps = q ? [...(worldRef.current?.props.values() ?? [])].filter((p) => /^radio/.test(p.sprite) && p.interaction === "radio" && insideRect(q, p.x, p.y)) : [];
    const p = ps.find((x) => x.sprite === "radio") ?? ps[0];
    return p ? { x: p.x, y: p.y } : null;
  };
  openRadioRef.current = (slot, on) => { if (on && !officeMusicRef.current[slot]) setOfficeMusic(slot, true); sfx.click(); panelRef.current = { type: "radio", title: "OFFICE RADIO", slot }; setPanel(panelRef.current); };
  radioKeyRef.current = (what) => {
    const me = worldRef.current?.entities.get(PLAYER_ID); if (!me) return;
    const slot = officeAt(me.x, me.y);
    if (slot && !radioIn(slot)) { flash("NO RADIO IN THIS OFFICE"); return; }
    if (!slot && !/^\d/.test(floorId)) { flash("NO RADIO DOWN HERE"); return; }
    const on = slot ? !!officeMusicRef.current[slot] : radioOnRef.current;
    const set = (v: boolean) => { if (slot) setOfficeMusic(slot, v); else { radioOffAt.current = 0; setRadioOn(v); } };
    sfx.click();
    if (what === "power") { set(!on); flash(on ? "RADIO OFF" : `RADIO ON · ${tuningLabel(tuningRef.current)}`); return; }
    const t = dial(tuningRef.current, 1); set(true); setTuning(t); flash(`♪ ${tuningLabel(t)}`);
  };
  // an office built before Dec 23 gets its one radio in the owner's room (moved there, or put there free), once per layout
  useEffect(() => {
    if (!lease || planJob || !built.some((p) => /^desk/.test(p.type)) || (lease.company && !companyHeld.get(lease.slotId)?.canRun)) return;
    const KEY = "salaryman.office.radioSet";
    let done: string[] = []; try { done = JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]; } catch { done = []; }
    const mark = `${lease.slotId}|${planOrder?.slotId === lease.slotId ? planOrder.at : 0}`;
    if (done.includes(mark)) return;
    const r = settleRadio(lease.slotId, built, () => `built-${nextBuiltId(built)}`);
    if (r.changed) applyBuilt(r.built, r.toB1.length ? r.toB1.reduce((w, t) => shipIn(w, t), warehouseRef.current) : undefined);
    try { localStorage.setItem(KEY, JSON.stringify([...done.filter((d) => !d.startsWith(`${lease.slotId}|`)), mark])); } catch { /* private */ }
  }, [lease?.slotId, built, planJob, planOrder]); // eslint-disable-line react-hooks/exhaustive-deps
  // gear from the B1 warehouse into the plan's gear spots (user, Dec 18: "buy it at the store, it goes to the warehouse,
  // and when I come back to the office I can have it placed"); terminals go onto bare desks
  const placeGear = useCallback((chosen?: Array<{ type: string; x: number; y: number }>) => {
    const l = leaseRef.current; const world = worldRef.current;
    if (!l || !world) return;
    if (!floorId || floorId !== l.slotId.slice(0, 2)) { sfx.deny(); flash("GO TO YOUR SUITE'S FLOOR TO PLACE GEAR"); return; }
    const g0 = gearPlan(l.slotId, builtRef.current, warehouseRef.current);
    // spots the player moved by hand win, if still free inside the suite
    const g = { ...g0, place: chosen && chosen.length === g0.place.length ? chosen.map((p, i) => (freeInSuite(l.slotId, builtRef.current, p.x, p.y) && p.type === g0.place[i].type ? { ...g0.place[i], x: p.x, y: p.y } : g0.place[i])) : g0.place };
    if (g.upgrade.length) {
      let wh = warehouseRef.current;
      setBuilt((v) => v.map((p) => {
        const u = p.type === "desk" ? g.upgrade.find((q) => q.x === p.x && q.y === p.y) : undefined;
        if (!u) return p;
        wh = takeOut(wh, u.piece as PieceType) ?? wh;
        const np = { ...p, type: (modelOf(u.piece)?.desk ?? "deskterm") as PieceType };
        const prop = pieceToProp(np); if (prop) world.props.set(prop.id, prop);
        return np;
      }));
      setWarehouse(wh);
    }
    // (user, Dec 18: "still have to be able to place my items, like my water cooler"): a spot can be taken by the
    // plan's own crates, a person standing there or a crew job, and the old loop failed those silently while still
    // announcing every piece. Now each piece tries its spot, then the nearest free tile of the suite (up to 6 away).
    let placed = 0, missed = 0;
    for (const p of g.place) {
      let ok = placeAt(p.type, p.x, p.y, true);
      for (let r = 1; !ok && r <= 6; r++) {
        for (let dy = -r; dy <= r && !ok; dy++) for (let dx = -r; dx <= r && !ok; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = p.x + dx, y = p.y + dy;
          if (!freeInSuite(l.slotId, builtRef.current, x, y)) continue;
          ok = placeAt(p.type, x, y, true);
        }
      }
      if (ok) placed++; else missed++;
    }
    if (placed + g.upgrade.length === 0) { sfx.deny(); flash(g.place.length ? "NO FREE FLOOR FOR IT YET · LET THE CREW FINISH, OR CLEAR A SPOT" : "NOTHING WAITING IN THE WAREHOUSE"); return; }
    sfx.coin();
    flash(`${placed} PIECE${placed === 1 ? "" : "S"} ON ${placed === 1 ? "ITS" : "THEIR"} WAY UP FROM B1 · A CREW IS COMING${g.upgrade.length ? ` · ${g.upgrade.length} TERMINALS INSTALLED` : ""}${missed ? ` · ${missed} STILL IN B1 (NO ROOM)` : ""}`);
    setSuiteOpen(false);
  }, [placeAt, flash, floorId]);
  // back at the office with gear waiting: say so once a visit
  const gearToldRef = useRef(false);
  useEffect(() => {
    const t = window.setInterval(() => {
      const inside = insideOwnSuite();
      if (!inside) { gearToldRef.current = false; return; }
      if (gearToldRef.current) return;
      gearToldRef.current = true;
      const n = Object.values(warehouseRef.current).reduce((a: number, b) => a + (b ?? 0), 0);
      if (n > 0) flash(`${n} PIECE${n === 1 ? "" : "S"} WAITING IN THE B1 WAREHOUSE · YOUR DOOR SIGN (INSIDE) OR TERMINAL LINK > SUITE SETTINGS TO PLACE ${n === 1 ? "IT" : "THEM"}`);
    }, 2500);
    return () => window.clearInterval(t);
  }, [floorId, flash]); // eslint-disable-line react-hooks/exhaustive-deps
  // return the last layout (user, Dec 18: "layouts should have refunds for a fee"): its pieces come out, what came from
  // the warehouse goes back there, the goods are refunded to the bank less the restocking fee; the crew's hours are not
  const returnLayout = useCallback(() => {
    const o = planOrder; const world = worldRef.current; const l = leaseRef.current;
    if (!o || !l || o.slotId !== l.slotId) return;
    const mine = new Set(o.pieces.map((p) => `${p.type}@${p.x},${p.y}`));
    for (const p of o.pieces) world?.props.delete(`plan-crate-${p.x}-${p.y}`);
    setBuilt((v) => { const keep = v.filter((p) => !mine.has(`${p.type}@${p.x},${p.y}`)); for (const p of v) if (!keep.includes(p)) world?.props.delete(p.id); return keep; });
    if (planJob?.slotId === o.slotId) setPlanJob(null);
    let wh = warehouseRef.current;
    for (const [t, n] of Object.entries(o.fromStore)) wh = shipIn(wh, t as PieceType, n ?? 0);
    setWarehouse(wh);
    const back = refundOf(o);
    setBankFiat((v) => v + back);
    saveOrder(null); setPlanOrder(null);
    sfx.coin(); flash(`${planById(o.planId)?.name} RETURNED · ƒ${back.toLocaleString()} BACK TO YOUR BANK (${Math.round(RETURN_FEE * 100)}% FEE)`);
  }, [planOrder, planJob, flash]);
  // the crew's progress, on the real clock: pieces go up one by one; crates mark what is still to come
  useEffect(() => {
    const t = window.setInterval(() => {
      const now = Date.now(); setNowTick(now);
      const j = planJobRef.current; const world = worldRef.current; const l = leaseRef.current;
      if (!j) return;
      if (!l || l.slotId !== j.slotId) { setPlanJob(null); return; }
      const here = world && floorId === j.slotId.slice(0, 2);
      const due = piecesDue(j, now);
      if (due > j.done) {
        const fresh = j.pieces.slice(j.done, due);
        setBuilt((v) => {
          let id = nextBuiltId(v);
          const add = fresh.filter((p) => !v.some((b) => b.x === p.x && b.y === p.y)).map((p) => ({ id: `built-${id++}`, type: p.type, x: p.x, y: p.y, ...(p.face ? { face: p.face } : {}), ...(p.plate ? { plate: p.plate } : {}), ...(p.priv ? { priv: true } : {}) }));
          if (here) for (const p of add) { world!.props.delete(`plan-crate-${p.x}-${p.y}`); const prop = pieceToProp(p); if (prop) world!.props.set(prop.id, prop); }
          return [...v, ...add];
        });
        const next = { ...j, done: due };
        setPlanJob(due >= j.pieces.length ? null : next);
        if (due >= j.pieces.length && here && !buildJobsRef.current.length) crewDone(world!);
        if (here) { sfx.coin(); flash(due >= j.pieces.length ? `${planById(j.planId)?.name} FINISHED` : `${pieceLabel(fresh[fresh.length - 1].type)} UP · ${due}/${j.pieces.length}`); }
        if (due >= j.pieces.length) return;
      }
      if (!here) return;
      for (const p of j.pieces.slice(due)) { const id = `plan-crate-${p.x}-${p.y}`; if (!world!.props.has(id)) world!.props.set(id, { id, kind: "decor", sprite: "crate", x: p.x, y: p.y, solid: p.type !== "door" && p.type !== "doorv" }); }
      crewUp(world!, j.pieces.slice(due, due + 12));
    }, 2000);
    return () => window.clearInterval(t);
  }, [floorId, flash, crewUp, crewDone]);

  // office door locks: every built door inside the suite you hold takes your chosen lock (staff carry PIN and keycard)
  useEffect(() => {
    const apply = () => {
      const w = worldRef.current, l = leaseRef.current;
      if (!w || !l) return;
      const f = suiteFrame(l.slotId);
      if (!f) return;
      const m = officeLockRef.current;
      let changed = false;
      const gate = gateKey(l.slotId, parkCodeRef.current);
      const me = w.entities.get(PLAYER_ID);
      if (me) { const ks = [`pass:${gate}`, ...loadGuestKeys().map((k) => `pass:${k}`)]; if (!ks.every((k) => me.keys?.includes(k))) me.keys = [...(me.keys ?? []).filter((k) => !k.startsWith(`pass:garage:${l.slotId}:`)), ...ks]; }
      for (const p of w.props.values()) {
        if (!p.id.startsWith("built-") || p.interaction !== "door") continue;
        if (p.x < f.rect.x0 || p.x > f.rect.x1 || p.y < f.rect.y0 || p.y > f.rect.y1) continue;
        p.auto = true;
        if (p.plate === PARKING_PLATE) { if (p.lock?.key !== gate) { p.lock = { method: "passcode", key: gate }; changed = true; } continue; }
        const want = m === "none" ? undefined : { method: (m === "pin" ? "passcode" : m) as "passcode" | "keycard" | "fingerprint" | "face", key: m === "pin" || m === "keycard" ? `office:${l.slotId}` : PLAYER_ID };
        if (JSON.stringify(p.lock ?? null) !== JSON.stringify(want ?? null)) { p.lock = want; changed = true; }
      }
      for (const e of w.entities.values()) if (e.lifeSig?.startsWith("staff:")) { const k = [`card:office:${l.slotId}`, `pass:office:${l.slotId}`]; if (!k.every((x) => e.keys?.includes(x))) e.keys = [...(e.keys ?? []), ...k]; }
      if (changed) invalidateCollision(w);
    };
    apply();
    const t = window.setInterval(apply, 2000);
    return () => window.clearInterval(t);
  }, [officeLock, floorId, built, parkCode]);

  // a crew post (user, Dec 17): labor is finite, the crews are always hiring, and players can sign on
  const [crewPost, setCrewPost] = useState<CrewPost | null>(() => loadPost());
  const crewPostRef = useRef(crewPost);
  useEffect(() => {
    crewPostRef.current = crewPost; savePost(crewPost);
    // the service key comes with a crew post and goes back with it
    const me = worldRef.current?.entities.get(PLAYER_ID);
    if (me) me.keys = [...(me.keys ?? []).filter((k) => k !== SERVICE_KEY), ...(crewPost ? [SERVICE_KEY] : [])];
  }, [crewPost]);
  const openings = useMemo(() => crewOpenings(dayOf(Date.now())), [care]);
  const signOn = useCallback((o: CrewPost) => { setCrewPost(o); sfx.coin(); flash(`SIGNED ON · ${o.title.toUpperCase()} · ${o.unitName.toUpperCase()}`); }, [flash]);
  const leavePost = useCallback(() => { setCrewPost(null); sfx.click(); flash("YOU LEFT THE POST"); }, [flash]);
  // dev tokens: real money bought in the app's fiat menu, brought into the tower at the teller
  const [devAvail, setDevAvail] = useState<number | null>(null);
  const refreshDev = useCallback(() => { void devTokens().then((d) => setDevAvail(d ? d.available : null)); }, []);
  const bringDev = useCallback(async (amount: number) => {
    const r = await bringDevTokens(amount);
    if (!r.ok || !r.moved) { sfx.deny(); flash(r.error ?? "COULD NOT BRING THEM IN"); refreshDev(); return; }
    setBankFiat((v) => v + r.moved!);
    tagFiat("devTokens", r.moved);
    setDevAvail(r.available ?? 0);
    sfx.coin();
    flash(`DEV TOKENS · ƒ${r.moved.toLocaleString()} INTO YOUR BANCO OMBRA ACCOUNT`);
    window.setTimeout(() => saveNow(), 400);
  }, [flash, refreshDev, saveNow, tagFiat]);
  // Plan bonus (user, Dec 19): what was paid for salaryman plans lands in the bank as bonus ƒ, each month as it is
  // paid. Checked on open and every 10 minutes; in-game only (never earned, so never cashable).
  useEffect(() => {
    let off = false;
    const go = async () => {
      const r = await claimPlanBonus();
      if (off || !r || r.credited <= 0) return;
      setBankFiat((v) => v + r.credited);
      tagFiat("bonus", r.credited);
      sfx.coin();
      flash(`PLAN BONUS · ƒ${r.credited.toLocaleString()} INTO YOUR BANCO OMBRA ACCOUNT · IN-GAME ONLY`);
      window.setTimeout(() => saveNow(), 400);
    };
    const t0 = window.setTimeout(go, 6000);
    const t = window.setInterval(go, 10 * 60_000);
    return () => { off = true; window.clearTimeout(t0); window.clearInterval(t); };
  }, [flash, saveNow, tagFiat]);
  const takeJob = useCallback((id: string) => {
    if (jobRef.current || !jobById(id)) return;
    setJob({ id, startedAt: Date.now() });
    sfx.click();
    flash("JOB TAKEN");
  }, [flash]);
  const collectJob = useCallback(() => {
    const onCrew = !!crewPostRef.current;
    const tm = termNear();
    const due = Math.round(crewWage(wageDue(jobRef.current, Date.now()), onCrew) * (1 + (tm?.payBonus ?? 0)));
    if (due <= 0) { sfx.deny(); flash("NOT DONE YET"); return; }
    // on a crew, the job's time counts against the building's backlog (filling a post the crews cannot)
    const doneJob = jobRef.current ? jobById(jobRef.current.id) : undefined;
    if (onCrew && doneJob) { const day = dayOf(Date.now()); setCare(careAt(day, addHours(day, crewHours(doneJob.minutes, true)))); moveStanding(STANDING_EVENTS.crewJob); }
    if (needsChallenge(due)) {
      // the hardest jobs ask for a code at a terminal first; solving it pays a bonus
      setChallenge({ c: challengeFor(jobRef.current?.startedAt ?? 1, difficultyFor(due)), wage: due });
      return;
    }
    setCashFiat((v) => v + due);
    tagFiat("earned", due);
    const xpGain = Math.round(due * XP_PER_FIAT * (buffOn("focus") ? 1.25 : 1) * (1 + (tm?.xpBonus ?? 0)));
    setXp((x) => x + xpGain);
    setJob(null);
    sfx.coin();
    flash(`PAID ƒ${due} · +${xpGain} XP${tm && (tm.payBonus || tm.xpBonus) ? ` · AT THE ${tm.name}` : ""}`);
  }, [flash]);
  const finishChallenge = useCallback((solved: boolean) => {
    const ch = challengeRef.current;
    if (!ch) return;
    const pay = ch.wage + (solved ? challengeBonus(ch.wage) : 0);
    setCashFiat((v) => v + pay);
    tagFiat("earned", pay);
    setXp((x) => x + Math.round(pay * XP_PER_FIAT * (buffOn("focus") ? 1.25 : 1)));
    setJob(null);
    setChallenge(null);
    sfx.coin();
    flash(solved ? `PAID ƒ${pay} · BONUS` : `PAID ƒ${pay}`);
  }, [flash]);

  /** SHADOW SPACE's terms: a credit score of 600 or more and a business (an org, real or fictitious). */
  const mayLease = useCallback((slotId?: string) => {
    if (slotId && othersHeld.has(slotId)) { sfx.deny(); flash("ANOTHER PLAYER HOLDS THIS SUITE"); return false; }
    if (leaseRef.current) { sfx.deny(); flash(`YOU ALREADY HOLD SUITE ${leaseRef.current.slotId} · ONE SUITE AT A TIME FOR NOW`); return false; }
    // a home (floor 11 and up) needs no business, only the credit check
    const home = slotId ? Number(slotById(slotId)?.floorId ?? 0) >= 11 : false;
    if (creditRef.current < LEASE_CREDIT_MIN) { sfx.deny(); flash(`SHADOW SPACE NEEDS CREDIT ${LEASE_CREDIT_MIN}+ · YOURS IS ${Math.round(creditRef.current)}`); return false; }
    if (!home && !employmentRef.current?.orgName) { sfx.deny(); flash("A BUSINESS FIRST · FIND WORK AT CLASSIFIEDS OR START ONE"); return false; }
    return true;
  }, [flash]);
  const rentSuite = useCallback((slotId: string, term: "rent" | "lease" = "rent") => {
    if (!mayLease(slotId)) return;
    const m = moneyRef.current;
    const res = startLease(slotId, m.cash, m.bank, Date.now(), term);
    if (!res.ok) { sfx.deny(); flash(res.reason === "short" ? "NOT ENOUGH FOR THE FIRST MONTH" : "SUITE TAKEN"); return; }
    setCashFiat((v) => v - res.fromCash);
    setBankFiat((v) => v - res.fromBank);
    setLease(res.lease);
    { const me = worldRef.current?.entities.get(PLAYER_ID); if (me) me.keys = [...(me.keys ?? []), `card:${suiteKey(slotId)}`]; }
    sfx.coin();
    flash(`SUITE ${slotId} · RENTED · FIRST MONTH PAID · KEYCARD IN YOUR POCKET`);
    closePanel();
  }, [closePanel, mayLease]);

  const buySuiteNow = useCallback((slotId: string) => {
    if (!mayLease(slotId)) return;
    if (leaseRef.current) return;
    const m = moneyRef.current;
    const res = buySuite(slotId, m.cash, m.bank, Date.now());
    if (!res.ok) { sfx.deny(); flash(res.reason === "short" ? "NOT ENOUGH TO BUY IT" : "SUITE TAKEN"); return; }
    setCashFiat((v) => v - res.fromCash);
    setBankFiat((v) => v - res.fromBank);
    setLease(res.lease);
    { const me = worldRef.current?.entities.get(PLAYER_ID); if (me) me.keys = [...(me.keys ?? []), `card:${suiteKey(slotId)}`]; }
    sfx.coin();
    flash(`SUITE ${slotId} · YOURS · KEYCARD IN YOUR POCKET`);
    closePanel();
  }, [closePanel, mayLease]);

  // a tour survives a remount (going full screen) for its ten minutes
  const tourRef = useRef<{ slotId: string; until: number } | null>((() => { try { const t = JSON.parse(sessionStorage.getItem("salaryman.tour") ?? "null"); return t && t.until > Date.now() ? t : null; } catch { return null; } })());
  /** A free tour: a SHADOW SPACE agent meets you at the suite door and unlocks it for ten minutes. */
  const tourSuite = useCallback((slotId: string) => {
    const until = Date.now() + 10 * 60e3;
    tourRef.current = { slotId, until };
    try { sessionStorage.setItem("salaryman.tour", JSON.stringify(tourRef.current)); } catch { /* private mode */ }
    const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
    if (me) me.keys = [...(me.keys ?? []).filter((k) => !k.startsWith("card:suite:") || k === `card:${suiteKey(leaseRef.current?.slotId ?? "")}`), `card:${suiteKey(slotId)}`];
    // the agent waits outside the door if you are on that floor; otherwise they meet you there
    if (w && slotId.startsWith(`${floorIdRef.current}-`)) {
      const door = [...w.props.values()].find((p) => p.id === `slide-${slotId}-${2}`);
      if (door) {
        const x = door.x + (door.x < PLATE.width / 2 ? 2 : -2);
        w.entities.set("shadow-space-agent", createNpc("shadow-space-agent", "Shadow Space Agent", "visitor", x, door.y + 4, [{ x, y: door.y + 4 }]));
      }
    }
    sfx.coin();
    {
      const sl = slotById(slotId);
      if (sl) { const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges); setWaypoint({ floorId: sl.floorId, x: u.doorX, y: u.doorY, shop: `SUITE ${slotId}` }); }
    }
    flash(`TOUR BOOKED · SUITE ${slotId} UNLOCKED FOR 10 MIN · FOLLOW THE MARKER TO THE DOOR`);
    closePanel();
    window.setTimeout(() => {
      if (tourRef.current?.slotId !== slotId) return;
      tourRef.current = null;
      const m2 = worldRef.current?.entities.get(PLAYER_ID);
      if (m2) m2.keys = (m2.keys ?? []).filter((k) => k !== `card:${suiteKey(slotId)}` || leaseRef.current?.slotId === slotId);
      worldRef.current?.entities.delete("shadow-space-agent");
      flash("TOUR OVER · THE SUITE IS LOCKED AGAIN");
    }, 10 * 60e3);
  }, [closePanel, flash]);

  const enrollInPlan = useCallback((term: number) => {
    const m = moneyRef.current;
    const next = enrollPlan(m.debt, aprNow(creditRef.current), term, Date.now());
    if (!next) return;
    setDebtFiat(0);
    setPlan(next);
    sfx.click();
  }, []);

  const payInstallment = useCallback((all = false) => {
    const current = planRef.current;
    if (!current) return;
    const m = moneyRef.current;
    const due = all ? payoffAmount(current) : nextPayment(current);
    if (all && m.cash + m.bank < due) { sfx.deny(); return; }
    const split = splitCharge(due, m.cash, m.bank);
    const paid = split.fromCash + split.fromBank;
    if (paid <= 0) { sfx.deny(); return; }
    // paying off early clears the whole balance, the interest not yet reached included
    const result = all ? { plan: null, paid } : payPlan(current, paid);
    if (current.loan && !all && result.plan) setCreditScore((c) => Math.min(850, c + 3));
    if (current.loan && !result.plan && bankRef.current.pledged.length) {
      // the loan is paid: the bank hands back what you pledged
      const back = bankRef.current.pledged;
      setBag((b) => [...b, ...back]);
      setBank((b) => ({ ...b, pledged: [] }));
    }
    setCashFiat(m.cash - split.fromCash);
    setBankFiat(m.bank - split.fromBank);
    setPlan(result.plan);
    sfx.pay();
    if (!result.plan) { setCreditScore((c) => Math.min(850, c + 25)); flash("PLAN PAID OFF · CREDIT +25"); }
  }, [flash]);

  const withdraw = useCallback((amount?: number) => {
    // Banco Ombra charges a machine fee on every withdrawal (user, Dec 18: "banks also need to charge fees")
    const fee = atCost(ATM_FEE);
    const b = moneyRef.current.bank;
    const n = Math.min(b - fee, amount ?? b - fee);
    if (n <= 0) { sfx.deny(); flash(`NOT ENOUGH IN THE BANK · ƒ${fee} MACHINE FEE`); return; }
    setCashFiat((value) => value + n);
    setBankFiat((value) => value - n - fee);
    sfx.coin();
    flash(`WITHDREW ƒ${n.toLocaleString()} · ƒ${fee} MACHINE FEE`);
  }, [flash]);

  // what you buy goes into the SUITCASE; from there you put it in a POCKETS slot to use it
  const buyVendingItem = useCallback((itemId: string, price: number) => {
    if (!spend(price)) return;
    sfx.coin();
    const v = VEND_KING_STOCK.find((x) => x.name === itemId);
    const name = v?.name ?? itemId;
    if (v?.use?.startsWith("ship:")) { setWarehouse((w) => shipIn(w, v.use!.slice(5) as PieceType)); flash(`${name} · SHIPPED TO THE B1 WAREHOUSE · PLACE IT FROM SUITE SETTINGS › YOUR GEAR`); return; }
    // straight into an empty hand if there is one (tap it to use it), otherwise into the SUITCASE
    const pk = pocketRef.current;
    if (!pk.primary || !pk.secondary) { setPocketItems(!pk.primary ? { ...pk, primary: name } : { ...pk, secondary: name }); flash(`${name} · IN HAND · TAP IT TO USE`); return; }
    setBag((b) => [...b, name]);
    flash(`${name} · IN YOUR SUITCASE (I)`);
  }, [flash]);
  /** Eat or drink straight from the SUITCASE. */
  const useFromBag = useCallback((index: number) => {
    const item = bagRef.current[index];
    if (!item) return;
    if (medicineByName(item)) { takeMedicine(item); setBag((b) => b.filter((_, i) => i !== index)); return; }
    if (item !== "WATER BOTTLE" && item !== "TEA" && useShopItem(item)) { setBag((b) => b.filter((_, i) => i !== index)); return; }
    if (item === "TEA" || item === "WATER BOTTLE") bodyRef.current.lastDrinkAt = Date.now();
    if (item === "SNACK") bodyRef.current.lastMealAt = Date.now();
    const r = CONSUMABLE_REGEN[item];
    if (r) startRegen(r);
    setBag((b) => { const n = b.filter((_, i) => i !== index); return item === "WATER BOTTLE" ? [...n, "EMPTY BOTTLE"] : n; });
    sfx.rest();
    flash(r ? `${r.label} · +${r.pointsPerSec} PTS/S · ${r.seconds}S` : item);
  }, [flash, startRegen]);
  const [suitcaseTab, setSuitcaseTab] = useState<"case" | "body">("case");
  const hasBriefcase = bag.includes("BRIEFCASE") || pocketItems.primary === "BRIEFCASE" || pocketItems.secondary === "BRIEFCASE";
  const slotItem = (n: number) => (n === 0 ? pocketRef.current.primary : n === 1 ? pocketRef.current.secondary : extraRef.current[n - 2] ?? null);
  const setSlot = (n: number, item: string | null) => {
    if (n === 0) setPocketItems({ ...pocketRef.current, primary: item });
    else if (n === 1) setPocketItems({ ...pocketRef.current, secondary: item });
    else setExtra((e) => e.map((v, i) => (i === n - 2 ? item : v)));
  };
  const equipFromBag = useCallback((index: number, slot: number) => {
    const item = bagRef.current[index];
    if (!item) return;
    const old = slotItem(slot);
    setBag((b) => { const n = b.filter((_, i) => i !== index); return old ? [...n, old] : n; });
    setSlot(slot, item);
    sfx.click();
  }, []);
  const stowPocket = useCallback((slot: number) => {
    const item = slotItem(slot);
    if (!item) return;
    setBag((b) => [...b, item]);
    setSlot(slot, null);
    sfx.click();
  }, []);
  /** Key 3 (or the keypad): swap your third hand into slot 1 (user, Dec 22: hands hold 1-3 items). */
  const quickSlot = useCallback((n: number) => {
    if (n !== 3) { sfx.deny(); flash("THREE HANDS · KEYS 1-3"); return; }
    const item = extraRef.current[0] ?? null;
    const hand = pocketRef.current.primary;
    setExtra((e) => e.map((v, i) => (i === 0 ? hand : v)));
    setPocketItems({ ...pocketRef.current, primary: item });
    sfx.click();
    flash(item ? `${item} · IN HAND` : "HAND 3 IS EMPTY");
  }, [flash]);
  // the old briefcase slots 4-6 are gone: anything left there goes into what you carry
  useEffect(() => {
    const spill = extraRef.current.slice(1).filter((x): x is string => !!x);
    if (!spill.length) return;
    setExtra((e) => e.map((v, i) => (i === 0 ? v : null)));
    setBag((b) => [...b, ...spill]);
  }, []);

  const handleTapToWalk = useCallback((destination: LobbyPoint) => {
    const c = customizeRef.current;
    if (c?.tool) { if (c.tool === "remove") removeAt(destination.x, destination.y); else placeAt(c.tool, destination.x, destination.y); return; }
    // [SIMPLE] tap the radio on the phone, from anywhere in the office: the dial opens
    if (SIMPLE_VIEW && !panelRef.current) {
      const slot = officeAt(destination.x, destination.y);
      if (slot && slot === officeSlotRef.current && [...(worldRef.current?.props.values() ?? [])].some((q) => /^radio/.test(q.sprite) && Math.abs(q.x - destination.x) <= 1.5 && Math.abs(q.y - destination.y) <= 1.5)) { openRadioRef.current(slot, false); return; }
    }
    // tap a person (one-hand play): walk over and talk, like T
    const w = worldRef.current; const me = w?.entities.get(PLAYER_ID);
    if (w && me && !panelRef.current) {
      let best: { id: string; d: number } | null = null;
      for (const e of w.entities.values()) {
        if (e.kind !== "npc" || e.dead || (e.downTicks ?? 0) > 0 || e.hostileTo === PLAYER_ID) continue;
        const d = Math.hypot(e.x - destination.x, e.y - destination.y);
        if (d <= 1.2 && Math.hypot(e.x - me.x, e.y - me.y) <= 12 && (!best || d < best.d)) best = { id: e.id, d };
      }
      if (best) { talkToRef.current = { id: best.id, until: Date.now() + 8000 }; pathRef.current = []; return; }
    }
    tapToWalk(destination);
  }, [tapToWalk, placeAt, removeAt]);
  const player = snapshot?.player;
  // stepping into an elevator cabin: you see just the elevator, nothing around it
  const cabin = player && /^\d/.test(floorId)
    ? (CORE_BLOCKS.filter((b) => b.kind === "elevator").map((b) => ({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 })).find((r) => player.x > r.x0 + 1 && player.x < r.x1 - 1 && player.y > r.y0 && player.y < r.y1) ?? null)
    : null;
  const propFixtures = snapshot?.props ?? [];

  // the owner of Pablo Corp books the tower's net profit every hour, also for the hours spent away (up to a day back).
  // The owner is the Picasso/Pablo org's OWNER, or the account the server lets read the MONEY REPORT (user, Dec 17:
  // "I'm not making income from Pablo Corp").
  useEffect(() => {
    let owner = false;
    void moneyReport().then((r) => { owner = !!r; });
    const KEYP = "salaryman.sim.ownerPaidAt";
    const pay = () => {
      const e = employmentRef.current;
      if (!owner && !(e && /picasso|pablo/i.test(e.orgName) && /owner/i.test(e.title))) return;
      const now = Date.now();
      let last = 0; try { last = Number(localStorage.getItem(KEYP)) || 0; } catch { /* ignore */ }
      if (!last) { try { localStorage.setItem(KEYP, String(now - 3_600_000)); } catch { /* ignore */ } last = now - 3_600_000; }
      const hours = Math.min(24, Math.floor((now - last) / 3_600_000));
      if (hours < 1) return;
      const cut = Math.max(0, Math.round(pabloBooks(dayOf(now)).netProfit / 24)) * hours;
      try { localStorage.setItem(KEYP, String(last + hours * 3_600_000 > now - 86_400_000 ? last + hours * 3_600_000 : now)); } catch { /* ignore */ }
      if (cut > 0) { setBankFiat((v) => v + cut); tagFiat("house", cut); flash(`PABLO CORP PROFIT · +ƒ${cut.toLocaleString()}${hours > 1 ? ` · ${hours} HOURS` : ""}`); }
    };
    const first = window.setTimeout(pay, 6000);
    const t = window.setInterval(pay, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // an iPhone draws its clock and island over the page: when the game reaches the top of the screen it starts below them
  // (user, Dec 23: "UI is still colliding with iPhone"); inside a frame further down there is nothing to clear
  const [underNotch, setUnderNotch] = useState(false);
  useEffect(() => {
    const look = () => { const el = rootRef.current; if (!el) return; const was = el.dataset.notch; delete el.dataset.notch; const top = el.getBoundingClientRect().top; if (was) el.dataset.notch = was; setUnderNotch(top < 8); };
    look(); window.addEventListener("resize", look); window.addEventListener("orientationchange", look);
    return () => { window.removeEventListener("resize", look); window.removeEventListener("orientationchange", look); };
  }, [identity]);

  if (!identity) return <Onboarding employments={employments} onChoose={(o, e) => { setEmployment(e); setOrigin(o); setIdentity(BODIES[o.body].identity); }} />;

  return (
    <main data-notch={underNotch ? "1" : undefined} ref={rootRef} tabIndex={-1} data-testid="salaryman-sim-widget" data-ui-blocking={uiBlocking ? "1" : undefined} style={{ touchAction: "none", overscrollBehavior: "none", outline: "none", height: "100%", width: "100%" }} onContextMenu={(e) => { e.preventDefault(); playerStrike(); }} onPointerDown={(e) => { if (e.button === 2) guardRef.current = true; }} onPointerUp={(e) => { if (e.button === 2) guardRef.current = false; }} onPointerLeave={() => { guardRef.current = false; }} className="salaryman-sim select-none [-webkit-touch-callout:none] [-webkit-user-select:none] [-webkit-tap-highlight-color:transparent] fixed inset-0 z-[70] overflow-hidden bg-black font-mono text-[#ffb347] [color-scheme:dark]">
      {/* iPhone paints bare buttons white; keep every sim button dark unless a class says otherwise */}
      <style>{".salaryman-sim button:not([class*=\"bg-\"]):not([style*=\"background\"]){background-color:transparent;-webkit-appearance:none;appearance:none;color:inherit}"}</style>
      {player && (
        <SceneRenderer
          myRole={myRole}
          only={officeMap()}
          radioTag={SIMPLE_VIEW && officeSlotRef.current ? (() => { const at = radioIn(officeSlotRef.current!); return at ? { ...at, on: !!officeMusic[officeSlotRef.current!] } : null; })() : null}
          hold={!!hearing}
          cinema={SIMPLE_VIEW ? null : (() => {
            // [FULL] film camera: same point of view always; a fight or a conversation only eases in a little and centers on you both
            const w = worldRef.current, me = w?.entities.get(PLAYER_ID); if (!w || !me) return null;
            let best: Entity | null = null, bd = Infinity;
            if (encounter) { for (const e of w.entities.values()) if (e.hostileTo === PLAYER_ID && !e.dead) { const d = Math.hypot(e.x - me.x, e.y - me.y); if (d < bd) { bd = d; best = e; } } if (best && bd < 14) { cineFoeRef.current = { id: best.id, until: Date.now() + 3000 }; { const k = Math.min(1, 5 / Math.max(1, bd)); return { x: me.x + (best.x - me.x) * k, y: me.y + (best.y - me.y) * k, strength: (best.downTicks ?? 0) > 0 ? 1.5 : 1 }; } } }
            // a knockdown gets a slow push-in on the one on the floor, held a moment after the fight ends
            { const cf = cineFoeRef.current, f = cf && Date.now() < cf.until ? w.entities.get(cf.id) : null; if (f && ((f.downTicks ?? 0) > 0 || f.dead) && Math.hypot(f.x - me.x, f.y - me.y) < 14) return { x: f.x, y: f.y, strength: 1.45 }; }
            if (panel?.type === "dialogue") { for (const e of w.entities.values()) if (e.kind === "npc" && !e.dead) { const d = Math.hypot(e.x - me.x, e.y - me.y); if (d < bd) { bd = d; best = e; } } if (best && bd <= 3) return { x: best.x, y: best.y, strength: 0.45 }; }
            return null;
          })()}
          floorWidth={floor.width}
          floorHeight={floor.height}
          key={floorData.id}
          bright={floorId !== "01"}
          floorStyle={floorStyle(floorId)}
          care={floorDark(power, floorId) ? care * 0.25 : care}
          floorRows={floorData.rows}
          cameraFocus={asPoint(player)}
          zoom={cabin ? zoom * 1.5 : zoom}
          labelAt={nearLabel && nearAt ? { text: nearLabel, ...nearAt } : null}
          focusRect={cabin}
          privacyRects={privacyRects()}
          watch={watch}
          waypoint={waypoint && waypoint.floorId === floorId ? { x: waypoint.x, y: waypoint.y, label: waypoint.shop } : null}
          ownSign={ownSignAt}
          otherSigns={[...othersHeld.values()].flatMap((h) => { const d = doorOf(h.slotId); return d ? [{ ...d, key: h.slotId, name: h.name ?? "TAKEN", logo: h.logo ?? generateLogo(h.name ?? "TAKEN"), image: h.image ?? undefined }] : []; })}
          viewQuarter={viewQuarter}
          player={{ ...asPoint(player), look: worldRef.current ? lookOf(worldRef.current, player) : undefined, id: PLAYER_ID, identity, walking: player.activity === "walking", pose: player.kneeling ? "kneel" : player.pose, ride: withRiders(riding?.look), crate: !!(crateBrand(pocketItems.primary) || crateBrand(pocketItems.secondary) || ((isTrolley(pocketItems.primary) || isTrolley(pocketItems.secondary)) && loadTrolley().length)), roll: (player.rollTicks ?? 0) > 0 ? 1 - (player.rollTicks ?? 0) / 24 : 0, sneak: player.sneaking, gait: player.running ? "jog" : stamina <= Math.max(2, maxRef.current * 0.25) ? "tired" : "walk", knock: player.knockTicks, fight: player.fightTicks ?? 0, punch: player.punchTicks ?? 0, arm: armInHand(heldSlotRef.current === 0 ? pocketItems.primary : pocketItems.secondary), form: (player.dodgeTicks ?? 0) > 0 && !(player.rollTicks ?? 0) ? "duck" : guardRef.current ? "guard" : undefined, dance: player.activity === "walking" ? undefined : danceId, hop: player.jumpTicks > 0 ? 1 - player.jumpTicks / JUMP_TICKS : 0 }}
          npcs={(() => { const cab = cabinRiders(floorId); return remotes.length || cab.length ? [...(snapshot?.npcs ?? []), ...remotes.map((r) => ({ id: `remote-${r.id}`, x: r.x, y: r.y, kind: r.look, tag: party?.members.some((m) => m.id === r.id) ? `✦ ${r.name}` : r.name, ride: r.ride, role: r.role, warp: r.warp })), ...cab] : (snapshot?.npcs ?? []); })()}
          props={propFixtures}
          onZoomChange={setZoom}
          onTapToWalk={handleTapToWalk}
          className="absolute inset-0"
          ariaLabel={`Shadow Tower ${floorData.label} playable floor`}
        />
      )}

      {breakTime && <RestroomBreak b={breakTime} onEnd={(early) => {
        const b = breakRef.current; if (!b) return;
        const share = Math.min(1, (Date.now() - b.startedAt) / (b.until - b.startedAt));
        if (b.kind === "held") {
          breakRef.current = null; setBreakTime(null);
          const me = worldRef.current?.entities.get(PLAYER_ID);
          if (me && floorIdRef.current === "01") { me.x = LOBBY_LAYOUT.spawn.x; me.y = LOBBY_LAYOUT.spawn.y; }
          flash("RELEASED · THE FINE STANDS ON YOUR RECORD");
          sfx.door();
          return;
        }
        if (b.kind === "iv") {
          // the drip fills you back up: all of it if you stay on it, the share that ran in if you pull it early
          const need = maxRef.current - staminaRef.current;
          const q = Math.floor(need * share);
          breakRef.current = null; setBreakTime(null);
          staminaRef.current = Math.min(maxRef.current, staminaRef.current + q); setStamina(staminaRef.current);
          bodyRef.current.lastDrinkAt = Date.now();
          sfx.rest();
          flash(share >= 1 ? "IV DONE · HEARTS FULL" : `IV PULLED EARLY · +${(q / 4).toFixed(2).replace(/\.?0+$/, "")} HEARTS`);
          return;
        }
        const q = Math.floor(TOILET_QUARTERS * share);
        breakRef.current = null; setBreakTime(null);
        if (q > 0) { staminaRef.current = Math.min(maxRef.current, staminaRef.current + q); setStamina(staminaRef.current); sfx.rest(); }
        flash(q >= TOILET_QUARTERS ? "BREAK OVER · +1 HEART" : q > 0 ? `CUT SHORT · +${q}/4 HEART` : early ? "TOO SOON · NO REST" : "BREAK OVER");
        sfx.door();
      }} />}
      {SIMPLE_VIEW && commuteUntil && <CommuteBanner until={commuteUntil} from={commuteFrom} />}
      {officeBreak && officeBreak > Date.now() && <OfficeBreak until={officeBreak} total={PASS_OUT_LOCK_MS} onDone={() => { setOfficeBreak(null); flash("BREAK OVER · BACK TO WORK"); }}
        onMonitor={() => { sfx.click(); setOfficeOpen(true); }} onDesk={() => { sfx.click(); setDeskOpen(true); }} onComms={() => { sfx.click(); setContactOpen(true); }} />}
      {leaveOpen && !signedOff && <LeaveOffice title={leaveOpen} bed={bedRef.current ? floorLabel(bedRef.current.floorId).toUpperCase() : null} home={!!bedRef.current && Number(bedRef.current.floorId) >= 11}
        onBed={() => callItADay("bed")} onRestroom={() => callItADay("restroom")} onStay={() => { sfx.click(); setLeaveOpen(null); }} />}
      {signedOff && <SignedOff line={signedOff} />}
      {lockUntil && lockUntil > Date.now() && <PassedOut lockUntil={lockUntil} onDone={() => { setLockUntil(null); setDeathCause(null); flash("BACK ON YOUR FEET"); }} />}
      {deathCause && lockUntil && lockUntil > Date.now() && (
        <div data-testid="text-death-cause" className="pointer-events-none absolute inset-x-0 top-[18%] z-[95] text-center font-mono tracking-[0.3em]" style={{ color: "#ff3b6b" }}>
          <div className="text-lg">YOU WERE KILLED</div>
          <div className="mt-2 text-xs text-[#ffb347]">CAUSE OF DEATH · {deathCause}</div>
          <div className="mt-1 text-[10px] text-[#a8864f]">REVIVED IN THE ICU · LUMEN CARE CLINIC</div>
        </div>
      )}
      <LobbyHud
        phonePlan={access.plan}
        property={SIMPLE_VIEW ? (() => { const all = properties(); const i = all.findIndex((p) => p.slotId === officeSlotRef.current); return all.length > 1 ? { name: all[Math.max(0, i)].name, slotId: all[Math.max(0, i)].slotId, at: Math.max(0, i) + 1, of: all.length } : undefined; })() : undefined}
        onProperty={goProperty}
        onPlaceCall={placeCall}
        towerMap={towerMap}
        onToggleMap={() => setTowerMap((v) => !v)}
        radarPois={(() => {
          // the suite you hold, always on the radar on its floor (user, Dec 17: "my real estate should be waypoints regardless")
          const sl = lease ? slotById(lease.slotId) : undefined;
          // your parked scooter, pinned like your bed (V)
          const pk = parkedRef.current;
          const park = pk && pk.floor === floorId && !riding ? [{ x: pk.x, y: pk.y, kind: "scooter" as const }] : [];
          const om = officeMap();
          if (om) return [...radarPois, ...radios, ...park].filter((p) => inOffice(om, p.x, p.y));
          if (!sl || sl.floorId !== floorId) return [...radarPois, ...radios, ...park];
          const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
          return [...radarPois, ...radios, ...park, { x: u.doorX, y: u.doorY, kind: "suite" as const }];
        })()}
        radarPeople={(snapshot?.npcs ?? []).filter((n) => inOffice(officeMap(), n.x, n.y)).filter((n) => { const me = worldRef.current?.entities.get(PLAYER_ID); const inR = (q: Rect, x: number, y: number) => x >= q.x0 - 0.5 && x <= q.x1 + 0.5 && y >= q.y0 - 0.5 && y <= q.y1 + 0.5; return !privacyRects().some((q) => inR(q, n.x, n.y) && !(me && inR(q, me.x, me.y))); }).map((n) => { const e = worldRef.current?.entities.get(n.id); return { x: n.x, y: n.y, role: n.kind, hostile: e?.hostileTo === PLAYER_ID }; })}
        identity={{ creditScore, goldOz: goldOz, level: lvl.level, faction: FACTIONS[origin.faction].name, race: BODIES[origin.body].name }}
        suiteLabel={lease ? `SUITE ${lease.slotId}${lease.name ? ` · ${lease.name}` : ""} · ${lease.owned ? (plan?.mortgageSlot === lease.slotId ? "MORTGAGED" : "OWNED") : `ƒ${slotById(lease.slotId)?.rentFiatPerDay ?? 0}/DAY`}${lease.arrears > 0 ? " · BEHIND" : ""}` : undefined}
        ownSlotId={lease?.slotId}
        ownSuiteName={lease?.name}
        ownLogo={lease ? (lease.logo ?? generateLogo(lease.name ?? "SUITE")) : undefined}
        ownLogoImage={lease?.logoImage}
        onUploadLogo={(url) => { if (!okImage(url)) { sfx.deny(); flash("LOGO TOO BIG OR NOT AN IMAGE · TRY A SMALLER ONE"); return; } setLease((l) => (l ? { ...l, logoImage: url } : l)); sfx.click(); flash("LOGO UP OVER THE DOOR"); }}
        onNameSuite={(raw) => { const n = suiteName(raw); setLease((l) => (l ? { ...l, ...(n ? { name: n } : { name: undefined }), ...(!l.logoImage && brandLogo && !isHouseBusiness(n) && brandFits(brandLogo.company, n) ? { logoImage: brandLogo.image } : {}) } : l)); sfx.click(); flash(n ? `SUITE NAMED · ${n}` : "NAME CLEARED"); }}
        companies={[...new Map(employmentsRef.current.map((e) => [e.orgId, { orgId: e.orgId, orgName: e.orgName }])).values()]}
        onBuyForCompany={(sl, o) => void buyForCompany(sl, o)}
        rentable={rentableSlots(lease?.slotId ?? null, othersHeld).map((s) => ({ id: s.id, floorId: s.floorId, sizeSqM: s.sizeSqM, rentFiatPerDay: s.rentFiatPerDay, buyPriceFiat: s.buyPriceFiat }))}
        onBuySuite={buySuiteNow}
        onTourSuite={tourSuite}
        onRentSuite={rentSuite}
        people={people}
        activeJob={job}
        onTakeJob={takeJob}
        crewOpenings={openings}
        crewPost={crewPost}
        dayNow={dayOf(Date.now())}
        onSignOn={signOn}
        onLeavePost={leavePost}
        priceFactor={priceFactor(standing.citizens) * (panel?.type === "shop" ? haggle(panel.shop) * (panel.online ? 1 + DELIVERY_FEE : 1) : 1)}
        onCollectJob={collectJob}
        canBuild={Boolean(lease) && Boolean(floorId) && floorId === lease?.slotId.slice(0, 2)}
        onPlace={placeFacing}
        businesses={[...new Set(employments.map((e) => e.orgName).filter(Boolean))]}
        onRemove={removeFacing}
        radioOn={panel?.type === "radio" && panel.slot ? !!officeMusic[panel.slot] : radioOn}
        onToggleRadio={() => { const sl = panel?.type === "radio" ? panel.slot : undefined; sfx.click(); if (sl) setOfficeMusic(sl, !officeMusicRef.current[sl]); else setRadioOn((v) => !v); }}
        onFindRadio={panel?.type === "radio" && panel.slot ? () => { const at = radioIn(panel.slot!); if (!at) return; setPanel(null); panelRef.current = null; setWaypoint({ floorId, x: at.x, y: at.y, shop: "RADIO" }); flash("WAYPOINT · THE RADIO"); } : undefined}
        tuning={tuning} tuningStartedAt={tuningStartRef.current}
        ownedMedia={[...bag, pocketItems.primary ?? "", pocketItems.secondary ?? ""].map(mediaOf).filter((m): m is NonNullable<ReturnType<typeof mediaOf>> => !!m).filter((m, i, a) => a.findIndex((x) => x.album.id === m.album.id && x.format === m.format) === i)}
        onTune={(t) => { const sl = panel?.type === "radio" ? panel.slot : undefined; if (sl) setOfficeMusic(sl, true); else setRadioOn(true); setTuning(t); sfx.click(); }}
        orgName={employment?.orgName}
        jobTitle={employment?.title}
        timeLabel={clock}
        stamina={stamina}
        hearts={heartRow(lvl.level, artificial)}
        planRows={(() => { const q = officeMap(); return q ? floorData.rows.map((r, y) => [...r].map((c, x) => (inOffice(q, x, y) ? c : " ")).join("")) : floorData.rows; })()}
        cashFiat={cashFiat}
        bankFiat={bankFiat}
        netWorthFiat={cashFiat + bankFiat + safeTotal - debtFiat}
        debtFiat={debtFiat}
        onPayDebt={payDebt}
        plan={plan}
        planQuotes={PLAN_TERMS.map((t) => quotePlan(debtFiat, aprNow(creditScore), t))}
        onEnrollPlan={enrollInPlan}
        onPayInstallment={payInstallment}
        viewQuarter={viewQuarter}
        facing={player?.facing}
        playerX={player?.x ?? 20}
        playerY={player?.y ?? 23}
        radarCenter={(() => { const q = officeMap(); return q && player && !inOffice(q, player.x, player.y) ? { x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 } : null; })()}
        playerHeading={viewQuarter * 90 /* the radar turns with the camera, partial turns included (user, Dec 18) */}
        floorWidth={floor.width}
        floorHeight={floor.height}
        currentFloorId={floorId}
        detailOpen={detailsOpen}
        nearLabel={USE_3D || SIMPLE_VIEW ? "" : nearLabel}
        voucherDays={voucherDays}
        panel={panel}
        typedText={typedText}
        onSkipLine={() => skipLineRef.current()}
        onReply={replyDialogue}
        stats={playerStats}
        floors={SHADOW_TOWER.floors}
        basements={SHADOW_TOWER.basements}
        onToggleDetails={() => setDetailsOpen((open) => !open)}
        onClosePanel={closePanel}
        onSelectFloor={selectFloor}
        onDeposit={deposit}
        onWithdraw={withdraw}
        onBuyVendingItem={buyVendingItem}
        warehouse={warehouse}
        onOpenListings={() => setPanel({ type: "realestate", title: "SHADOW SPACE" })}
        onBuyMedicine={buyMedicine}
        onBuyShopItem={buyShopItem}
        shopExtra={shopExtra}
        shelfCount={(shop, item, price) => onShelf(shelves, shop, item, price, isConsumable(tradeFor(shop).stock.find((x) => x.name === item) ?? {}))}
        nextDeliveryMin={minutesToDelivery(shelves, Date.now())}
        onGoTo={(n) => { goTo(n); closePanel(); }}
        aprBps={aprNow(creditScore)}
        onMortgage={(id, term) => {
          // buy with a Banco Ombra mortgage: 20% down now, the rest monthly at your credit's APR
          if (!mayLease(id)) return;
          if (planRef.current) { sfx.deny(); flash("PAY OFF YOUR OPEN LOAN OR PLAN FIRST"); return; }
          const sl = slotById(id);
          if (!sl) return;
          const down = mortgageDown(sl);
          const m = moneyRef.current;
          if (m.cash + m.bank < down) { sfx.deny(); flash(`THE DOWN PAYMENT IS ƒ${down.toLocaleString()}`); return; }
          const p0 = enrollPlan(sl.buyPriceFiat - down, aprNow(creditRef.current), term, Date.now());
          if (!p0) return;
          const split = splitCharge(down, m.cash, m.bank);
          setCashFiat(m.cash - split.fromCash); setBankFiat(m.bank - split.fromBank);
          setPlan({ ...p0, loan: true, intervalMs: MONTH_MS, mortgageSlot: id, nextDueAt: Date.now() + MONTH_MS });
          setLease({ slotId: id, startedAt: Date.now(), paidThrough: Date.now(), arrears: 0, owned: true });
          { const me = worldRef.current?.entities.get(PLAYER_ID); if (me) me.keys = [...(me.keys ?? []), `card:${suiteKey(id)}`]; }
          sfx.coin(); closePanel();
          flash(`SUITE ${id} IS YOURS · MORTGAGE ${term} × ƒ${p0.installment.toLocaleString()} A MONTH · KEYCARD IN YOUR POCKET`);
        }}
        onShowSuite={(id) => {
          // the suite's door, marked on the map
          const sl = slotById(id);
          if (!sl) return;
          const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
          setWaypoint({ floorId: sl.floorId, x: u.doorX, y: u.doorY, shop: `SUITE ${id}` });
          closePanel();
          flash(sl.floorId === floorId ? `WAYPOINT · SUITE ${id}` : `WAYPOINT · SUITE ${id} · FLOOR ${sl.floorId} (TAKE THE ELEVATOR)`);
        }}
        onOpenListing={(id) => { panelRef.current = { type: "forrent", title: `FOR RENT · SUITE ${id}`, slotId: id }; setPanel(panelRef.current); }}
        bankPanel={<BankPanel box={box} boxFee={atCost(BOX_FEE)} onBuyBox={() => {
          const fee = atCost(BOX_FEE), m = moneyRef.current;
          if (boxRef.current.owned) return;
          if (Math.max(0, m.cash) + Math.max(0, m.bank) < fee) { sfx.deny(); flash(`A BOX IS ƒ${fee.toLocaleString()}`); return; }
          spend(fee); boxSet({ ...boxRef.current, owned: true });
          const me = worldRef.current?.entities.get(PLAYER_ID); if (me) me.keys = [...(me.keys ?? []), `card:${VAULT_LOCK}`];
          sfx.pay(); flash("THE BOX IS YOURS · THE VAULT BEHIND THE COUNTER OPENS FOR YOU NOW");
        }} credit={creditScore} aprBps={aprNow(creditScore)} cash={cashFiat} bag={bag} pledged={bank.pledged} plan={plan} card={bank.card} onLoan={takeLoan} onApplyCard={applyCard} onSecuredCard={securedCard} onPayCard={payCard} ledger={fiatLedger} devTokens={devAvail} onDevTokensOpen={refreshDev} onBringDevTokens={bringDev} onTeller={() => { panelRef.current = { type: "atm", title: "BANCO OMBRA" }; setPanel(panelRef.current); }} />}
        onStartIv={startIv}
      />
      {suitcaseOpen && <Suitcase key={suitcaseTab} initialTab={suitcaseTab} onUse={useFromBag} hearts={heartRow(lvl.level, artificial)} xp={lvl} onBuyHeart={buyArtificialHeart} heartCost={heartPrice(rapportOf("Mechanic").disp)} body={bodyRef.current} bodyTick={bodyTick} stamina={stamina} maxStamina={maxRef.current} bag={bag} pockets={pocketItems} extra={extra} briefcase={hasBriefcase} onEquip={equipFromBag} onStow={stowPocket} onDrop={dropItem} ride={(() => { const rh = rideHere(); return rh ? { name: rh.item, load: loadOf(rh.sc.cargo ?? []), cap: capacityOf(rh.sc), cargo: rh.sc.cargo ?? [] } : undefined; })()} onLoad={loadOnRide} onUnload={unloadFromRide} warehouse={Object.values(warehouse).reduce((a, b) => a + (b ?? 0), 0)} onClose={() => setSuitcaseOpen(false)} />}
      {/* no collisions (user, Dec 19: "check for collisions", "suite settings is blocked"): while a panel, a conversation,
          the SUITCASE, TERMINAL LINK or SUITE SETTINGS is open, the stick, USE, the weapon wheel and the radar step aside */}
      <div style={{ display: uiBlocking ? "none" : "contents" }}>
      <SimControls minimal={SIMPLE_VIEW} useHint={useHint} onQuickSlot={quickSlot} extraItems={extra.slice(0, 1)} hasBriefcase={true} onSuitcase={() => setSuitcaseOpen((v) => !v)} input={inputRef.current} canTurn={USE_3D} onExit={() => toggleMenu()} pocketItems={pocketItems} onUseItem={useHeldItem} onActiveSlot={(i) => { heldSlotRef.current = i; }} onStrike={() => {
          // a double tap only swings when someone has squared up to you; otherwise two quick taps to walk would throw a punch
          const w = worldRef.current, me = w?.entities.get(PLAYER_ID);
          if (!w || !me) return;
          for (const en of w.entities.values()) if (en.hostileTo === PLAYER_ID && Math.hypot(en.x - me.x, en.y - me.y) < 8) { playerStrike(); return; }
        }} onGuard={(on) => { guardRef.current = on; }} onDodge={() => { const w = worldRef.current, me = w?.entities.get(PLAYER_ID); if (w && me && staminaRef.current >= 0.08 && ((me.fightTicks ?? 0) === 0 ? roll(w, me) || dodge(w, me) : dodge(w, me))) { staminaRef.current = Math.max(0, staminaRef.current - 0.08 * staminaCost(originRef.current)); setStamina(staminaRef.current); } }} />
      </div>
      {challenge && <TerminalChallenge challenge={challenge.c} bonus={challengeBonus(challenge.wage)} onDone={finishChallenge} />}
      {danceScene && (
        <div className="pointer-events-none absolute inset-0 z-30" data-testid="dance-scene">
          <div className="absolute inset-x-0 top-0 h-[9vh] bg-black" style={{ borderBottom: "1px solid #ff2bd655", animation: "sm-bars 0.6s ease-out" }} />
          <div className="absolute inset-x-0 bottom-0 h-[9vh] bg-black" style={{ borderTop: "1px solid #ff2bd655", animation: "sm-bars 0.6s ease-out" }} />
          <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 180px 30px #3a0a3a88" }} />
          {Date.now() - danceScene < 3000 && (
            <div className="absolute inset-x-0 top-[14%] text-center font-mono" style={{ animation: "sm-card 3s ease-out forwards" }}>
              <div className="text-[11px] tracking-[0.6em] text-[#ff7ad9]">DANCING WITH</div>
              <div className="mt-2 text-2xl tracking-[0.25em] text-[#ffe2f4] sm:text-3xl">TORU UTSUMI</div>
              <div className="mt-2 text-[10px] tracking-[0.3em] text-[#c9a0c0]">STAND STILL AND FEEL IT · HE COPIES YOU</div>
            </div>
          )}
          <style>{"@keyframes sm-bars{from{transform:scaleY(0)}to{transform:scaleY(1)}}@keyframes sm-card{0%{opacity:0;letter-spacing:0.6em}15%{opacity:1}80%{opacity:1}100%{opacity:0}}"}</style>
        </div>
      )}
      {encounter && (
        // an encounter plays like a scene: cinema bars close in, a title card, then the fight (user, Dec 17: "more dramatic")
        <div className="pointer-events-none absolute inset-0 z-30" data-testid="encounter">
          <div className="absolute inset-x-0 top-0 h-[11vh] bg-black" style={{ borderBottom: "1px solid #ff3b3b55", animation: "sm-bars 0.45s ease-out" }} />
          <div className="absolute inset-x-0 bottom-0 h-[11vh] bg-black" style={{ borderTop: "1px solid #ff3b3b55", animation: "sm-bars 0.45s ease-out" }} />
          <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 160px 20px #1a000066" }} />
          {Date.now() - encounter.at < 2200 && (
            <div className="absolute inset-x-0 top-[38%] text-center font-mono" style={{ animation: "sm-card 2.2s ease-out forwards" }}>
              <div className="text-[11px] tracking-[0.6em] text-[#ff6a6a]">{encounter.ambush ? "AMBUSH" : "ENCOUNTER"}</div>
              <div className="mt-2 text-2xl tracking-[0.25em] text-[#ffe2b8] sm:text-3xl">{encounter.foe.toUpperCase()}</div>
              <div className="mx-auto mt-2 h-px w-48" style={{ background: "linear-gradient(90deg,transparent,#ff3b3b,transparent)" }} />
            </div>
          )}
          <style>{"@keyframes sm-bars{from{transform:scaleY(0)}to{transform:scaleY(1)}}@keyframes sm-card{0%{opacity:0;letter-spacing:0.6em}15%{opacity:1}80%{opacity:1}100%{opacity:0}}"}</style>
        </div>
      )}
      {(() => {
        const sl = lease ? slotById(lease.slotId) : undefined;
        if (!sl || sl.floorId !== floorId || !player) return null;
        const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
        const inside = player.x >= u.x0 - 1 && player.x <= u.x1 + 1 && player.y >= u.y0 - 1 && player.y <= u.y1 + 1;
        if (!inside && !customize) return null;
        // never over an open panel, conversation or menu (user, Dec 18: "collision")
        if (!customize && (panel || suiteOpen || doorSuite || menuOpen)) return null;
        // no floating button (user, Dec 18: "tucked in somewhere more"): settings open from the door sign inside, or TERMINAL LINK
        if (!customize) return null;
        return <CustomizeBar open={!!customize} tool={customize?.tool ?? null} warehouse={warehouse} onOpen={() => { setCustomize({ tool: null }); sfx.click(); }} onTool={(t) => setCustomize({ tool: t })} onClose={() => setCustomize(null)} />;
      })()}
      {officeOpen && <OfficeApp
        title={(lease?.name || employment?.orgName || "GUEST OF THE TOWER").toUpperCase()}
        where={(() => { const sid = lease?.slotId ?? companyOffice(); const sl = sid ? slotById(sid) : undefined; return sl ? `FLOOR ${sl.floorId} · SUITE ${sl.unitNumber}` : null; })()}
        orgId={lease?.company ?? employment?.orgId ?? null}
        hires={hires} slotId={lease?.slotId ?? null}
        agents={hustle} agentSlots={hustleSlots} agentBusy={hustleBusy} priceIndex={macro(Date.now()).priceIndex} onHustle={() => { setOfficeOpen(false); setHustleOpen(true); }}
        unread={errands.filter((e) => !e.read).length}
        onDesk={() => { setOfficeOpen(false); setDeskOpen(true); }}
        onMessages={() => { setOfficeOpen(false); setBellSignal(Date.now()); }}
        onShop={(site) => { setOfficeOpen(false); sfx.click(); if (site.kind === "secondhand") { refreshMarket(); setMarketOpen(true); } else if (site.kind === "realestate") setPanel({ type: "realestate", title: "SHADOW SPACE" }); else if (site.shop) setPanel({ type: "shop", title: `${site.address} · DELIVERED`, shop: site.shop, online: true }); }}
        address={(() => { const sid = lease?.slotId ?? companyOffice(); return sid ? `${window.location.origin}/salaryman?at=${encodeURIComponent(sid)}` : null; })()}
        onContact={() => { setOfficeOpen(false); setContactOpen(true); }}
        onMachine={(kind) => {
          const w = worldRef.current; const me = w?.entities.get(PLAYER_ID); if (!w || !me) return;
          const label = kind === "atm" ? "CASH MACHINE" : kind === "vending" ? "VEND KING" : "TERMINAL";
          let best: SimProp | null = null; let bd = Infinity;
          for (const pr of w.props.values()) { if (pr.interaction !== kind) continue; const d = Math.hypot(pr.x - me.x, pr.y - me.y); if (d < bd) { bd = d; best = pr; } }
          if (!best) { sfx.deny(); flash(`NO ${label} ON THIS FLOOR`); return; }
          setOfficeOpen(false);
          if (bd <= 2.5) {
            if (kind === "atm") setPanel({ type: "atm", title: "BANCO OMBRA" });
            else if (kind === "vending") setPanel({ type: "vending", title: "VEND KING" });
            else { const m = modelBySprite(best.sprite); if (m) { sfx.click(); setTerm(m); } }
          } else { setWaypoint({ floorId: floorIdRef.current, x: best.x, y: best.y, shop: label }); flash(`${label} · MARKED · ${Math.round(bd)} TILES`); }
        }}
        onGoToOffice={(lease || companyOffice()) ? () => { const slot = lease?.slotId ?? companyOffice()!; const sl = slotById(slot); const d = doorOf(slot) ?? (sl ? (() => { const u = unitGeom(sl.unitNumber - 1, sl.floorId === "01" ? PLATE.lobbyEdges : PLATE.upperEdges); return { x: u.doorX, y: u.doorY }; })() : null); if (d && sl) { setWaypoint({ floorId: sl.floorId, x: d.x, y: d.y, shop: "MY OFFICE" }); flash(sl.floorId === floorIdRef.current ? "MY OFFICE · MARKED" : `MY OFFICE · FLOOR ${sl.floorId} · TAKE THE ELEVATOR`); } setOfficeOpen(false); } : null}
        visits={[...othersHeld.values()].filter((h) => !h.mine).map((h) => ({ slotId: h.slotId, name: (h.name ?? "A BUSINESS").toUpperCase() }))}
        onVisit={(slotId) => { const h = othersHeld.get(slotId) ?? [...othersHeld.values()].find((x) => x.slotId === slotId); if (h) { setOfficeOpen(false); setDoorSuite(h); sfx.click(); } }}
        onClose={() => setOfficeOpen(false)} />}
      {deskOpen && <SecretaryDesk who={((hires.find((h) => h.role === "RECEPTIONIST" && hireOnShift(h, new Date().getHours())) ?? hires.find((h) => h.role === "RECEPTIONIST"))?.name ?? "YOUR SECRETARY").toUpperCase()} prime={!!access.prime} tasks={deskTasks} suites={[...othersHeld.values()].map((h) => ({ slotId: h.slotId, name: (h.name ?? "A BUSINESS").toUpperCase() }))} onAdd={addDeskTask} onClose={() => setDeskOpen(false)} />}
      {doorSuite && <SuiteDoor suite={doorSuite} onIn={(line) => { const slot = doorSuite.slotId; setDoorSuite(null); sfx.door(); flash(line); const me = worldRef.current?.entities.get(PLAYER_ID); const k = `card:${suiteKey(slot)}`; if (me && !me.keys?.includes(k)) { me.keys = [...(me.keys ?? []), k]; window.setTimeout(() => { const m = worldRef.current?.entities.get(PLAYER_ID); if (m) m.keys = (m.keys ?? []).filter((x) => x !== k); }, 10 * 60_000); } }} onClose={() => setDoorSuite(null)} onDone={(m, ok) => { if (ok) { sfx.coin(); setDoorSuite(null); } else sfx.deny(); flash(m); }} />}
      {/* build progress on the HUD (user, Dec 18: "progress bar outside of suite settings necessary") */}
      {!suiteOpen && ((planJob && lease && planJob.slotId === lease.slotId) || buildJobsRef.current.length > 0) && (() => {
        const total = planJob ? planJob.pieces.length : 0;
        const done = planJob ? Math.min(total, piecesDue(planJob, nowTick)) : 0;
        const extra = buildJobsRef.current.length;
        const pct = total ? done / total : 0;
        const left = planJob ? Math.max(0, Math.ceil((jobEnds(planJob) - nowTick) / 60000)) : 0;
        return (
          <div className="pointer-events-none absolute left-1/2 top-[58px] z-30 w-[min(320px,70vw)] -translate-x-1/2 rounded border border-[#d9a441]/70 px-2 py-1 font-mono text-[10px] tracking-widest text-[#f2c46b]" style={{ background: "#000000e0" }}>
            <div className="flex justify-between"><span>{planJob ? `${(planById(planJob.planId)?.name ?? "LAYOUT").toUpperCase()} · ${done}/${total}` : "CREW AT WORK"}</span><span>{planJob ? `${left} MIN` : ""}{extra ? `${planJob ? " · " : ""}+${extra} ORDER${extra === 1 ? "" : "S"}` : ""}</span></div>
            {planJob && <div className="mt-1 h-[5px] w-full overflow-hidden rounded-sm" style={{ background: "#2a1d08" }}><div className="h-full" style={{ width: `${Math.round(pct * 100)}%`, background: "linear-gradient(90deg,#d9a441,#ffd27a)", transition: "width 1.5s linear" }} /></div>}
          </div>
        );
      })()}
      {arrangeOpen && lease && <ArrangePanel slotId={lease.slotId} built={built} warehouse={warehouse} busy={planJob?.slotId === lease.slotId || buildJobsRef.current.length > 0} saved={arrangements}
        onChange={applyBuilt} say={(ok, text) => { if (ok) sfx.click(); else sfx.deny(); if (text) flash(text); }} onClose={() => { sfx.click(); setArrangeOpen(false); }}
        onSave={() => { setArrangements((v) => { const n = v.filter((a) => a.slotId === lease.slotId).length; return n >= ARRANGE_MAX ? v : [...v, { id: `arr-${Date.now().toString(36)}`, name: `ARRANGEMENT ${n + 1}`, slotId: lease.slotId, pieces: builtRef.current }]; }); sfx.coin(); flash("ARRANGEMENT SAVED"); }}
        onRename={(id, name) => setArrangements((v) => v.map((a) => (a.id === id ? { ...a, name } : a)))} onDelete={(id) => { sfx.click(); setArrangements((v) => v.filter((a) => a.id !== id)); }}
        onUse={(a) => { const r = switchTo(a.pieces, builtRef.current, warehouseRef.current); applyBuilt(r.built, r.warehouse); sfx.coin(); flash(`${a.name} IS UP${r.missing.length ? ` · ${r.missing.length} PIECE${r.missing.length === 1 ? "" : "S"} YOU NO LONGER OWN LEFT OUT` : ""}`); }} />}
      {boxOpen && <BoxPanel box={box} cash={cashFiat} carrying={heldNames().filter((i) => boxTakes(i, Object.keys(scootersRef.current)))} onClose={() => { sfx.click(); setBoxOpen(false); }}
        onCash={(into, n) => { const b = boxRef.current, v = into ? canStore(n, moneyRef.current.cash, b.fiat, BOX_CAP) : canTake(n, b.fiat); if (v <= 0) { sfx.deny(); return; } setCashFiat((c) => c + (into ? -v : v)); boxSet({ ...b, fiat: b.fiat + (into ? v : -v) }); sfx.coin(); }}
        onItem={(into, name) => {
          const b = boxRef.current;
          if (!into) { const i = b.items.indexOf(name); if (i < 0) return; boxSet({ ...b, items: b.items.filter((_, k) => k !== i) }); giveItem(name); sfx.click(); return; }
          if (b.items.length >= BOX_ITEMS) { sfx.deny(); return; }
          const held = [pocketRef.current.primary, pocketRef.current.secondary, ...extraRef.current], h = held.indexOf(name), c = bagRef.current.indexOf(name);
          const got = c >= 0 ? takeFrom("case", c) : h >= 0 ? takeFrom("hand", h) : null;
          if (got) { boxSet({ ...b, items: [...b.items, got] }); sfx.click(); }
        }} />}
      {suiteOpen && lease && <SuiteSettings onArrange={() => { sfx.click(); setSuiteOpen(false); setCustomize(null); setArrangeOpen(true); }} onLeave={() => { sfx.click(); setSuiteOpen(false); setLeaveOpen("LEAVING THE OFFICE"); }} companyBill={companyBill} onCompanyBill={(on) => { try { localStorage.setItem("salaryman.suite.billCompany", on ? "1" : "0"); } catch { /* full */ } setCompanyBill((c) => (c ? { ...c, on } : c)); sfx.click(); }} team={officeTeamList} onAssign={(door, pick) => { sfx.click(); void assignOffice(lease.slotId, door, pick).then((r) => { if (!r.ok) flash((r.error ?? "COULDN'T ASSIGN THE OFFICE").toUpperCase()); else { flash(pick ? `OFFICE GIVEN · ${(officeTeamList ?? []).find((t) => t.pick === pick)?.name ?? ""}` : "OFFICE IS NOBODY'S NOW"); void refreshSuites().then(() => setSuitesTick((n) => n + 1)); } }); }} parkCode={parkCode} onNewParkCode={() => { const c = newParkCode(); saveParkCode(c); setParkCode(c); sfx.click(); flash(`NEW GUEST CODE · ${c} · OLD GUEST PASSES STOP WORKING`); }} onPrivacy={(id, on) => { localFogAt.current = Date.now(); setBuilt((v) => v.map((p) => (p.id === id ? (on ? { ...p, priv: true } : (({ priv: _p, ...rest }) => rest)(p)) : p))); sfx.click(); flash(on ? "ROOM FROSTED · NOBODY SEES IN" : "ROOM CLEAR"); }} officeLock={officeLock} onOfficeLock={(v) => { setOfficeLock(v); sfx.click(); flash(v === "none" ? "OFFICE DOORS · OPEN" : `OFFICE DOORS · ${({ pin: "PIN CODE", keycard: "KEYCARD", fingerprint: "FINGERPRINT", face: "FACE SCAN" } as const)[v]}`); }} slotId={lease.slotId} suiteLabel={`${lease.slotId}${lease.name ? ` · ${lease.name}` : ""}`} warehouse={warehouse} job={planJob} now={nowTick} businesses={[...new Set(employments.map((e) => e.orgName).filter(Boolean))] as string[]} business={lease.name} logoImage={lease.logoImage}
        card={lease.card} onCard={(c) => setLease((l) => (l ? { ...l, card: c } : l))} templates={templates} built={built} onPlaceGear={placeGear} order={planOrder?.slotId === lease.slotId ? planOrder : null} onReturn={returnLayout} onBuild={startPlan}
        onPullTeam={async () => {
          // the team as the app's org records have it (user, Dec 18: "pulling records from the org settings in the app")
          const e = employments.find((x) => x.orgName.toUpperCase() === (lease.name ?? "").toUpperCase()) ?? employments[0];
          if (!e) return null;
          try {
            const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
            const r = await fetch(`${base}api/orgs/${e.orgId}/members`, { credentials: "include" });
            if (!r.ok) return null;
            const j = (await r.json()) as { members?: Array<{ status?: string | null }> };
            const count = (j.members ?? []).filter((m) => !m.status || /active|accepted|joined/i.test(m.status)).length;
            return { count, org: e.orgName };
          } catch { return null; }
        }} onCancelBuild={() => { const w = worldRef.current; if (w && planJob) for (const p of planJob.pieces) w.props.delete(`plan-crate-${p.x}-${p.y}`); setPlanJob(null); flash("CREW STOPPED · WHAT IS UP STAYS"); }}
        onName={(raw) => { const n = suiteName(raw); setLease((l) => (l ? { ...l, ...(n ? { name: n } : { name: undefined }), ...(!l.logoImage && brandLogo && !isHouseBusiness(n) && brandFits(brandLogo.company, n) ? { logoImage: brandLogo.image } : {}) } : l)); sfx.click(); flash(n ? `OVER THE DOOR · ${n}` : "NAME CLEARED"); }}
        onLogo={(url) => { if (!okImage(url)) { sfx.deny(); flash("LOGO TOO BIG OR NOT AN IMAGE · TRY A SMALLER ONE"); return; } setLease((l) => (l ? { ...l, logoImage: url } : l)); sfx.click(); flash("LOGO UP OVER THE DOOR"); }}
        onSaveTemplate={() => { const last = planJob?.slotId === lease.slotId ? planJob.planId : (lease.planId as PlanId | undefined) ?? "bare"; setTemplates((t) => [...t, { id: `tpl-${Date.now()}`, name: `TEMPLATE ${t.length + 1}`, planId: last, business: lease.name, logoImage: lease.logoImage, ...(access.prime ? { deskTeam: deskTeam(lease.slotId).team } : {}) }]); sfx.click(); flash("TEMPLATE SAVED · APPLY IT IN ANY SUITE YOU HOLD"); }}
        onApplyTemplate={(t) => {
          // the template's desk team comes with it (user, Dec 19: "they can also receive a set of secretaries too")
          if (t.deskTeam && access.prime && deskTeam(lease.slotId).team !== t.deskTeam) { setDeskTeam(lease.slotId, t.deskTeam); setHires((hs) => hs.filter((h) => !(h.slotId === lease.slotId && isSecretary(h)))); window.setTimeout(() => flash(`${t.name} · DESK TEAM COPIED`), 1800); }
          setLease((l) => (l ? { ...l, ...(t.business ? { name: t.business } : {}), ...(t.logoImage ? { logoImage: t.logoImage } : {}) } : l));
          // the same layout already going up or standing here is never torn down and restarted (user, Dec 18)
          const current = planJob?.slotId === lease.slotId ? planJob.planId : (lease.planId as PlanId | undefined);
          if (current === t.planId) { sfx.click(); flash(`${t.name} APPLIED · ${planById(t.planId)?.name ?? "LAYOUT"} ALREADY ${planJob?.slotId === lease.slotId ? "GOING UP" : "IN PLACE"}`); return; }
          startPlan(t.planId);
        }}
        onRenameTemplate={(id, name) => { setTemplates((ts) => ts.map((x) => (x.id === id ? { ...x, name } : x))); flash(`TEMPLATE · ${name}`); }}
        onDeleteTemplate={(id) => setTemplates((t) => t.filter((x) => x.id !== id))}
        onHand={() => { setSuiteOpen(false); setCustomize({ tool: null }); }} onClose={() => setSuiteOpen(false)} />}
      <ChatBox open={chatOpen} log={chatLog} onClose={() => setChatOpen(false)} onSend={(t) => {
        sayOver("me", t);
        setChatLog((l) => [...l.slice(-30), { name: "YOU", text: t }]);
        void sendSay(floorId, t).then((ok) => { if (!ok) flash("NO LINE TO THE CITY · ONLY YOU HEARD THAT"); });
      }} />
      {/* 💬 and 🎙 moved into TERMINAL LINK (user, Dec 18: too many buttons on the play screen); keys / and P still work */}
      {/* the mic is passive now: its chip shows only while someone nearby can hear you */}
      {voiceState && !/\b0 NEARBY/.test(voiceState) && (
        <div data-testid="text-voice-state" className="pointer-events-none absolute z-30" style={{ left: "50%", transform: "translateX(-50%)", bottom: SIMPLE_VIEW ? "calc(env(safe-area-inset-bottom, 0px) + 210px)" : "calc(env(safe-area-inset-bottom, 0px) + 18px)", background: "rgba(0,0,0,.85)", border: "1px solid #ff4d4d", color: "#ffb3b3", font: "600 11px ui-monospace, monospace", padding: "3px 8px", letterSpacing: ".1em" }}>{voiceState}</div>
      )}
      {simSettings.fps && <FpsMeter />}
      <SimBell openSignal={bellSignal} errands={errands} onRead={(id) => setErrands((list) => list.map((e) => (e.id === id ? { ...e, read: true } : e)))} onWatch={errandWatch} onWaypoint={errandWaypoint} />
      {ringAt && (
        <div data-testid="panel-ring" className="absolute left-1/2 top-24 z-50 -translate-x-1/2 px-4 py-3 font-mono text-[12px]" style={{ background: "#05060a", color: "#f2b84b", border: "1px solid #f2b84b", minWidth: 240 }}>
          <div className="tracking-[0.2em]">{ringAt.door === "front" ? "FRONT DESK · YOUR DOOR" : "DING · OFFICE DOOR"}</div>
          <div className="mt-1 text-[#e8d6b0]">{ringAt.name} WANTS TO COME IN</div>
          {ringAt.note && <div data-testid="text-ring-note" style={{ marginTop: 4, color: "#a8864f", maxWidth: 320 }}>{ringAt.note}</div>}
          <div className="mt-2 grid grid-cols-2 gap-2">
            {[true, false].map((ok) => (
              <button key={String(ok)} type="button" data-testid={ok ? "button-let-in" : "button-not-now"} className="px-2 py-1.5 tracking-[0.12em]" style={{ background: ok ? "#2a1d08" : "#05060a", color: "#f2b84b", border: "1px solid #6b5433" }}
                onClick={() => answerRing(ok)}>{ok ? "LET IN" : "NOT NOW"}</button>
            ))}
          </div>
        </div>
      )}
      {gatePad && (
        <div className="absolute left-1/2 top-1/3 z-40 w-64 -translate-x-1/2 space-y-2 bg-black p-3 font-mono text-[12px] text-[#ffb347]" style={{ border: "1px solid #ffb347" }} data-testid="panel-gate-pad">
          <div className="tracking-[0.2em]">PARKING · GUEST CODE</div>
          <input autoFocus inputMode="numeric" maxLength={4} value={gatePad.code} onChange={(e) => setGatePad((g) => (g ? { ...g, code: e.target.value.replace(/\D/g, "").slice(0, 4) } : g))}
            onKeyDown={(e) => { if (e.key === "Escape") setGatePad(null); if (e.key === "Enter") (e.currentTarget.nextElementSibling?.firstElementChild as HTMLButtonElement | null)?.click(); }}
            className="w-full bg-[#05060a] px-2 py-1.5 text-center text-[18px] tracking-[0.5em] text-[#e8cfa0] outline-none" style={{ border: "1px solid #6b5433" }} data-testid="input-gate-code" />
          <div className="flex gap-2">
            <button type="button" className="flex-1 px-2 py-1.5" style={{ background: "#05060a", color: "#ffb347", border: "1px solid #ffb347" }} data-testid="button-gate-enter" onClick={() => {
              const g = gatePad; if (!g) return;
              if (codeOpens(g.gate, g.code)) {
                addGuestKey(g.gate);
                const me = worldRef.current?.entities.get(PLAYER_ID); if (me) me.keys = [...(me.keys ?? []), `pass:${g.gate}`];
                sfx.click(); flash("CODE ACCEPTED · THE GARAGE IS OPEN TO YOU"); setGatePad(null);
              } else { sfx.deny(); flash("WRONG CODE"); setGatePad({ ...g, code: "" }); }
            }}>ENTER</button>
            <button type="button" className="px-2 py-1.5" style={{ background: "#05060a", color: "#ffb347", border: "1px solid #6b5433" }} onClick={() => setGatePad(null)}>CLOSE</button>
          </div>
        </div>
      )}
      {safeOpen && lease && <SafePanel big={bestSafe(built)?.type ? SAFE_SIZES[bestSafe(built)!.type].label : "SAFE"} cap={safeCap(built)} slotId={lease.slotId} held={safes[lease.slotId] ?? 0} cash={cashFiat} onClose={() => setSafeOpen(false)}
        onStore={(n) => { const held = safesRef.current[lease.slotId] ?? 0, v = canStore(n, moneyRef.current.cash, held, safeCap(builtRef.current)); if (v <= 0) { sfx.deny(); return; } setCashFiat((c) => c - v); safeSet(lease.slotId, held + v); sfx.coin(); }}
        onTake={(n) => { const held = safesRef.current[lease.slotId] ?? 0, v = canTake(n, held); if (v <= 0) { sfx.deny(); return; } safeSet(lease.slotId, held - v); setCashFiat((c) => c + v); sfx.coin(); }} />}
      {tableGame === "pool" && <PoolGame onClose={() => setTableGame(null)} onDone={(won) => { const xp = won ? 20 : 5; setXp((x) => x + xp); flash(`${won ? "YOU TOOK THE TABLE" : "GOOD GAME"} · +${xp} XP`); }} />}
      {tableGame === "chess" && <ChessGame onClose={() => setTableGame(null)} onDone={(won, draw) => { const xp = won ? 40 : draw ? 15 : 5; setXp((x) => x + xp); flash(`${won ? "CHECKMATE" : "GOOD GAME"} · +${xp} XP`); }} />}
      {arcadeOn && <ArcadeGame onClose={() => setArcadeOn(false)} onScore={(sc) => { const xp = Math.min(30, Math.round(sc / 10)); if (xp > 0) { setXp((x) => x + xp); flash(`COIN RUSH · ${sc} · +${xp} XP`); } }} />}
      {term && <TerminalScreen model={term}
        info={{ cash: cashFiat, bank: bankFiat, debt: debtFiat, hearts: `${Math.floor(stamina / 4)} / ${Math.floor(capacityQuarters(lvl.level) / 4)}`, time: clock, floor: floorId ?? "", org: employment?.orgName ?? null, job: employment?.title ?? null, level: lvl.level, credit: creditScore, btcFiat: macro(Date.now()).btcFiat, priceIndex: macro(Date.now()).priceIndex }}
        messages={errands.map((e) => ({ title: e.title, shop: e.shop, read: e.read }))} calendar={termCal} onAsk={askPablo}
        onClose={() => setTerm(null)}
        onLink={(site) => {
          setTerm(null); sfx.click();
          if (site.kind === "secondhand") { refreshMarket(); setMarketOpen(true); }
          else if (site.kind === "realestate") setPanel({ type: "realestate", title: "SHADOW SPACE" });
          else if (site.shop) setPanel({ type: "shop", title: `${site.address} · DELIVERED`, shop: site.shop, online: true });
        }}
        onOpen={(a: TermApp) => {
          if (a === "hustle") { const n = sandboxesFor(term.price); setHustleSlots(n); try { localStorage.setItem("salaryman.sim.hustleSlots", String(n)); } catch { /* private mode */ } setHustleOpen(true); }
          setTerm(null);
          if (a === "case" || a === "body") { setSuitcaseTab(a); setSuitcaseOpen(true); }
          else if (a === "court") setCourtOpen(true);
          else if (a === "quests") setQuestsOpen(true);
          else if (a === "map") setTowerMap(true);
          else if (a === "jobs") setPanel({ type: "jobs", title: "CLASSIFIEDS" });
          else if (a === "prime") setDeskOpen(true);
          else if (a === "office") setOfficeOpen(true); // the phone's office app, on any terminal (user, Dec 21)
          else if (a === "comms") setContactOpen(true);
          else if (a === "leave") { setTerm(null); setLeaveOpen("LEAVING THE OFFICE"); }
          else if (a === "standing" || a === "deals" || a === "money" || a === "skills") { setMenuView(a); toggleMenu(true); }
        }} />}
      {companyOpen && <CompanyPanel orgs={[...new Map(employments.map((e) => [e.orgId, { orgId: e.orgId, orgName: e.orgName }])).values()]} onClose={() => setCompanyOpen(false)} onNote={flash} bank={bankFiat} takeFromBank={(n) => { const m = moneyRef.current; if (m.bank < n) return false; setBankFiat(m.bank - n); return true; }} giveToBank={(n) => setBankFiat(moneyRef.current.bank + n)} suites={[...companyHeld].map(([slotId, c]) => ({ slotId, ...c }))} activeSlot={lease?.company ? lease.slotId : undefined} onWorkFrom={(sl) => { setCompanyOpen(false); workFromCompany(sl); }} onGiveUp={(sl, o) => void giveUpCompany(sl, o)} onBackToOwn={() => { setCompanyOpen(false); backToOwn(); }} />}
      {called && court.open?.id === called && !hearing && !uiBlocking && (
        <div data-testid="court-called" className="absolute left-1/2 z-30 w-[min(340px,calc(100vw-24px))] -translate-x-1/2 bg-black p-3 font-mono text-[12px] text-[#ffb347]" style={{ top: 150, border: "1px solid #ffb347" }}>
          <div className="tracking-[0.2em]">SHADOW COURT CALLS YOU</div>
          <div className="mt-1 text-[#e8d6b0]">{caseLine(court.open)}</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" data-testid="button-join-court" className="px-2" style={{ minHeight: 40, background: "#2a1d08", color: "#ffb347", border: "1px solid #ffb347" }} onClick={joinCourt}>JOIN</button>
            <button type="button" data-testid="button-skip-court" className="px-2" style={{ minHeight: 40, background: "#05060a", color: "#ffb347", border: "1px solid #6b5433" }} onClick={() => { setCalled(null); hearCase(); }}>GO WITHOUT ME</button>
          </div>
        </div>
      )}
      {questLog.run?.state === "on" && !uiBlocking && (() => { const narrow = typeof window !== "undefined" && window.innerWidth < 640; return <div className="pointer-events-none absolute z-20" style={narrow ? { left: 12, top: 112 } : { left: 24, top: 130 }}><QuestTracker run={questLog.run!} party={party} clock={questClock} compact={narrow} /></div>; })()}
      {asks.length > 0 && !uiBlocking && !called && <PartyAsk ask={asks[0]} onAnswer={(ok) => { sfx.click(); const a = asks[0]; setAsks((v) => v.filter((x) => x.party !== a.party)); void answerInvite(a.party, ok).then((r) => { if (!r.ok) { sfx.deny(); flash(r.error ?? "COULDN'T JOIN"); return; } if (ok) { takeParty(r.party ?? null); flash(`YOU'RE WITH ${a.from} NOW · TERMINAL LINK › QUESTS`); } }); }} />}
      {questsOpen && <QuestPanel log={questLog} run={questLog.run} party={party} nearby={remotes.map((r) => ({ id: r.id, name: r.name }))} locked={SIMPLE_VIEW} onStart={questStart} onClose={() => { sfx.click(); setQuestsOpen(false); }}
        onQuit={() => { const r = questLogRef.current.run; if (!r) return; setQuestsOpen(false); if (r.names && !partyRef.current?.lead) { void leaveParty().then(() => refreshPartyRef.current()); questSet({ ...questLogRef.current, run: { ...r, state: "failed", why: "YOU WALKED AWAY" } }); } else questDo({ kind: "fail", stage: r.stage, why: "YOU WALKED AWAY" }); }}
        onAsk={(id) => { void inviteTo({ to: id }).then((r) => { if (!r.ok) { sfx.deny(); flash(r.error ?? "COULDN'T ASK"); return; } sfx.click(); takeParty(r.party ?? null); flash("ASKED"); }); }}
        onAskName={(name) => { void inviteTo({ name }).then((r) => { if (!r.ok) { sfx.deny(); flash(r.error ?? "COULDN'T ASK"); return; } sfx.click(); takeParty(r.party ?? null); flash(`${name.toUpperCase()} ASKED`); }); }}
        onLeave={() => { void leaveParty().then((r) => { if (!r.ok) { sfx.deny(); flash(r.error ?? "COULDN'T LEAVE"); return; } sfx.click(); const run = questLogRef.current.run; if (run?.names) questSet({ ...questLogRef.current, run: { ...run, state: "failed", why: "YOU LEFT THE PARTY" } }); partyRef.current = null; setParty(null); flash("YOU LEFT THE PARTY"); }); }} />}
      {questCode && questLog.run?.stage === questCode.stage && <TerminalChallenge challenge={questCode.c} onDone={(ok) => { const c = questCode; setQuestCode(null); if (ok) questDo({ kind: "use", stage: c.stage, key: "0" }); else { sfx.deny(); flash("LOCKED OUT · 30 SECONDS LOST"); questDo({ kind: "penalty", stage: c.stage, secs: 30 }); } }} />}
      {questEnd && <QuestResult {...questEnd} onClose={() => setQuestEnd(null)} />}
      {hearing && <HearingScene theCase={hearing.c} bench={hearing.bench} me={{ portrait: origin?.body === "replicant" ? "Player-replicant" : identity === "girl" ? "Player-woman" : "Player-man", name: "YOU" }}
        onSay={(said) => { const o = courtRef.current.open; if (o?.id === hearing.c.id) courtSet({ ...courtRef.current, open: { ...o, said } }); }}
        onRule={() => { if (courtRef.current.open?.id === hearing.c.id) hearCase(hearing.bench); }}
        onLeave={() => { if (courtRef.current.open?.id === hearing.c.id) hearCase(hearing.bench); setHearing(null); }} onDone={() => setHearing(null)}
        speak={(text, portrait, mood) => {
          const eleven = access.prime ? elevenVoiceFor(portrait) : null, v = voiceFor(`portrait:${portrait}`), m = moodFor(mood);
          if (!eleven) return murmur(text, v, m);
          void speakVoiced(text, eleven, settingsRef.current.muted).then((n) => { if (n < 0) murmur(text, v, m); });
          return text.length * 0.06;
        }} hush={() => { hush(); stopVoiced(); }} />}
      {courtOpen && <CourtPanel court={court} bench={courtBench()} price={atCost} available={Math.max(0, cashFiat) + Math.max(0, bankFiat)} onMove={courtMove} onClose={() => setCourtOpen(false)} />}
      {hustleOpen && <HustlePanel agents={hustle} slots={hustleSlots} orgs={[...new Set(employments.map((e) => e.orgName).filter((n): n is string => !!n))]} prime={!!access.prime} priceIndex={macro(Date.now()).priceIndex} busy={hustleBusy} onHire={hustleHire} onPause={(id) => { sfx.click(); hustleSet(hustleRef.current.map((x) => (x.id === id ? { ...x, paused: !x.paused || undefined } : x))); }} onLetGo={(id) => { sfx.click(); hustleSet(hustleRef.current.filter((x) => x.id !== id)); }} onRegister={hustleRegister} onSue={hustleSue} onCopy={hustleCopy} onTask={(id, t) => { void hustleTask(id, t); }} onClose={() => setHustleOpen(false)} />}
      {marketOpen && <MarketPanel listings={listings} sellable={sellable()} available={Math.max(0, cashFiat) + Math.max(0, bankFiat)} onBuy={buyOnMarket} onList={listOnMarket} onWithdraw={withdrawListing} onCollect={collectSale} onClose={() => setMarketOpen(false)} />}
      {contactOpen && <ContactPanel bills={bills} mySuite={lease?.slotId} price={atCost} onBill={onBill} ringing={ringAt} rings={ringLog} onAnswer={answerRing} errands={errands} onRead={(id) => setErrands((es) => es.map((x) => (x.id === id ? { ...x, read: true } : x)))} onOpenBell={() => { setContactOpen(false); setBellSignal((n) => n + 1); }} deals={deals} onDeals={() => { setContactOpen(false); setMenuView("deals"); toggleMenu(true); }} talk={chatLog} onReply={() => { setContactOpen(false); setChatOpen(true); }} onClose={() => setContactOpen(false)} />}
      {lift && (() => { const w = worldRef.current, me = w?.entities.get(PLAYER_ID); const st = statsRef.current; const clean = 1 - Math.max(0.05, noticeOdds(st.stealth ?? 0, st.hands ?? 0) - (lift.distracted ? 0.2 : 0)); const wit = w && me ? [...w.entities.values()].filter((e) => e.id !== lift.id && e.id !== PLAYER_ID && (e.downTicks ?? 0) === 0 && Math.hypot(e.x - me.x, e.y - me.y) <= WITNESS_SIGHT).length : 0; return <LiftPanel name={lift.name} cleanPct={Math.round(clean * 100)} witnesses={wit} distracted={lift.distracted} log={lift.log} onMove={liftMove} />; })()}
      {battle && (() => { const w = worldRef.current, foe = w?.entities.get(battle.foeId); const item = heldSlotRef.current === 0 ? pocketRef.current.primary : pocketRef.current.secondary; return foe ? <TurnBattle foe={foe.displayName ?? "SOMEONE"} foeHp={foe.dead ? 0 : hpOf(foe)} foeMax={HP_BY_ROLE[foe.npcRole ?? "visitor"] ?? 10} foeWind={foe.wind ?? 0} you={stamina / QUARTERS_PER_HEART} youMax={maxRef.current / QUARTERS_PER_HEART} log={battle.log} theirTurn={battle.theirTurn} talkPct={Math.round(Math.min(0.85, talkOdds(statsRef.current.brains ?? 0, loadFile().folders[SPEAKING_FOLDER] ?? 0)) * 100)} runPct={Math.round(runOdds(statsRef.current.energy ?? 0, stamina / QUARTERS_PER_HEART, foe) * 100)} item={item ?? null} onMove={battleMove} /> : null; })()}
      {menuOpen && <SimMenu key={menuView ?? "main"} onRadio={officeSlotRef.current && officeSlotRef.current.slice(0, 2) === floorId && radioIn(officeSlotRef.current) ? () => { toggleMenu(false); openRadioRef.current(officeSlotRef.current!, false); } : undefined} radioNote={officeSlotRef.current && officeMusic[officeSlotRef.current] ? "ON" : "OFF"} onQuests={() => { toggleMenu(false); setQuestsOpen(true); }} questNote={questLog.run ? "ON ONE" : party && party.members.length > 1 ? `PARTY OF ${party.members.length}` : undefined} onCourt={() => { toggleMenu(false); setCourtOpen(true); }} courtNote={court.open ? "CASE OPEN" : court.claim ? "YOU CAN SUE" : undefined} initialView={menuView} onContact={() => { toggleMenu(false); setContactOpen(true); }} contactNote={ringAt || deals.some((d) => !d.mine && d.status === "offered") ? "SOMEONE IS WAITING" : bills.length ? `${bills.length} BILL${bills.length > 1 ? "S" : ""}` : undefined} onCompany={employments.length ? () => { toggleMenu(false); setCompanyOpen(true); } : undefined} onFog={officeHere() ? toggleFog : undefined} fogOn={!!officeHere()?.door.priv} onMarket={() => { toggleMenu(false); refreshMarket(); setMarketOpen(true); }} marketNote={(listings ?? []).some((l) => l.mine && l.status === "sold") ? "SOLD · COLLECT" : undefined} onChat={() => { setMenuOpen(false); setChatOpen(true); }} onMic={() => talkToggle()} micOn={voiceState.startsWith("MIC ON")} skills={{ points: pointsAvailable(lvl.level, skillFile), folders: skillFile.folders }} onSpendStat={(k) => { const n = spendStat(skillFile, k, startStats(origin), lvl.level); if (n) { setSkillFile(n); sfx.coin(); } else sfx.deny(); }} onSpendFolder={(g) => { const n = spendFolder(skillFile, g, lvl.level); if (n) { setSkillFile(n); sfx.coin(); } else sfx.deny(); }} moneyExtra={<PayoutPanel spendEarned={spendEarned} onSpendEarned={(on) => { setSpendEarned(on); saveSpendEarned(on); sfx.click(); flash(on ? "EARNED ƒ · SPEND IN THE TOWER" : "EARNED ƒ · PROTECTED"); }} held={Math.max(0, cashFiat + bankFiat)} earned={earnedByOrg} mine={payouts.mine} toPay={payouts.toPay}
        onRequest={(orgId, amount, earned) => { void requestPayout(orgId, amount, earned).then((r) => { if (r.ok) { sfx.click(); flash(`PAYOUT REQUESTED · ƒ${amount.toLocaleString()} · THEIR PAYROLL PAYS YOU`); void refreshPayouts(); } else { sfx.deny(); flash((r.error ?? "COULD NOT ASK").toUpperCase()); } }); }}
        onDecide={(id, step) => { void decidePayout(id, step).then((ok) => { if (ok) { sfx.click(); flash(step === "paid" ? "MARKED PAID" : "DECLINED"); void refreshPayouts(); } else { sfx.deny(); flash("ALREADY DECIDED"); } }); }} />} influence={(() => { const rs = Object.values(allRapport()); return influenceOf({ netWorth: cashFiat + bankFiat + safeTotal - debtFiat, credit: creditScore, level: lvl.level, holdsSuite: !!lease, ownsSuite: !!lease?.owned, title: employment?.title, stakes: Object.values(stakes ?? {}).reduce((a, v) => a + v, 0), standing: standing ?? {}, warm: rs.filter((r) => r.disp >= 20 && r.disp < 55).length, close: rs.filter((r) => r.disp >= 55).length, record: loadRecord().offenses }); })()} deals={deals} dealPeople={remotes.map((p) => ({ id: p.id, name: p.name }))} dealOffers={OFFERS.map((o) => o.label)} onOffer={(to, i) => { void makeOffer(to, i); }} onDeal={(id, step) => { const d = deals.find((x) => x.id === id); if (d) void stepDeal(d, step); }} standing={standing} stakes={stakes} report={report} onReport={() => { void moneyReport().then(setReport); }} level={lvl} stats={statsRef.current} onInventory={() => { setSuitcaseTab("case"); setSuitcaseOpen(true); toggleMenu(false); }} onBody={() => { setSuitcaseTab("body"); setSuitcaseOpen(true); toggleMenu(false); }} status={{ ledger: fiatLedger, stamina, cash: cashFiat, bank: bankFiat, debt: debtFiat, netWorth: cashFiat + bankFiat + safeTotal - debtFiat, time: clock, floor: floorId, org: employment?.orgName ?? null, job: employment?.title ?? null, voucherDays, creditScore, goldOz, level: lvl.level, faction: FACTIONS[origin.faction].name, race: BODIES[origin.body].name }} settings={simSettings} onChange={changeSettings} onResume={() => toggleMenu(false)} onMap={() => setTowerMap((v) => !v)} onSuite={() => { toggleMenu(false); openSuiteSettings(); }} mapOpen={towerMap} places={places} here={`FLOOR ${floorId}`}
        onSavePlace={(name) => { const me = worldRef.current?.entities.get(PLAYER_ID); if (!me) return; setPlaces((ps) => [{ id: `p${Date.now()}`, name, floorId, x: Math.round(me.x), y: Math.round(me.y) }, ...ps]); sfx.coin(); flash(`SAVED · ${name.toUpperCase()}`); }}
        onGoPlace={(p) => { setWaypoint({ floorId: p.floorId, x: p.x, y: p.y, shop: p.name.toUpperCase() }); toggleMenu(false); flash(p.floorId === floorId ? `WAYPOINT · ${p.name.toUpperCase()}` : `WAYPOINT · ${p.name.toUpperCase()} · FLOOR ${p.floorId} (TAKE THE ELEVATOR)`); }}
        onDeletePlace={(id) => setPlaces((ps) => ps.filter((p) => p.id !== id))}
        onUnstick={() => {
          // a way out of anywhere: back to the lobby by the street doors
          toggleMenu(false);
          if (floorIdRef.current !== "01") { setFloorId("01"); flash("BACK IN THE LOBBY"); return; }
          const me = worldRef.current?.entities.get(PLAYER_ID);
          if (me) { me.x = LOBBY_LAYOUT.spawn.x; me.y = LOBBY_LAYOUT.spawn.y; }
          flash("BACK IN THE LOBBY");
        }} property={(() => { const sl = lease ? slotById(lease.slotId) : undefined; return sl ? { label: `FLOOR ${sl.floorId} · SUITE ${sl.unitNumber}`, rentPerDay: sl.rentFiatPerDay } : null; })()} />}
      {hitAt > 0 && Date.now() - hitAt < 600 && <HitFlash key={hitAt} />}
      {ride && <TransitOverlay ride={ride} from={floorId} />}
      {notice && (
        // every notice sits on a dark gold-edged plate so it reads over any floor
        <div data-testid="status-floor-construction" className={`pointer-events-none absolute left-1/2 ${suiteOpen || menuOpen || suitcaseOpen ? "bottom-6" : SIMPLE_VIEW && commuteUntil ? "top-44" : "top-24"} z-40 -translate-x-1/2 px-4 py-2 text-center font-mono text-xs leading-5 tracking-[0.18em] text-[#ffb347]`} style={{ background: "#05060a", border: "2px solid #ffb347", borderRadius: 10, maxWidth: "min(560px, calc(100vw - 32px))", boxShadow: "0 0 18px rgba(0,0,0,.8)" }}>
          {notice}
        </div>
      )}
    </main>
  );
}


/** A dark car or stairwell screen with the floor counting over while you travel. */
/** People a public elevator carries. Nobody else rides yet, so it is never full; it will be once the building is populated. */
const ELEVATOR_CAPACITY = 12;
/** The open cabin seen from above: you (@) and everyone riding with you (☺). */
function cabinArt(others: number): string {
  const slots = ["@", ...Array.from({ length: others }, () => "☺")];
  const rows: string[] = [];
  for (let r = 0; r < 5; r += 1) {
    const cells = slots.slice(r * 3, r * 3 + 3);
    rows.push(`║  ${cells.map((c) => ` ${c}  `).join("").padEnd(12, " ")}  ║`);
  }
  return `╔════════════════╗\n${rows.join("\n")}\n╚════════════════╝`;
}
/** The Banco Ombra agent who finds a player in debt with no payment plan. */
const COLLECTOR_ID = "collector-agent";
/** The agent doesn't vanish: he turns around and walks back to the elevators. */
const YAKUZA_ID = "yakuza-enforcer";
function sendCollectorAway(w: World | null) {
  const a = w?.entities.get(COLLECTOR_ID);
  if (!a) return;
  const exit = carExit("E1");
  a.leaving = true;
  a.hostileTo = undefined;
  a.npcWaypoints = [exit]; a.npcWaypointIndex = 0; a.npcPath = []; a.pauseTicks = 30;
}
/** Floors that draw power today: the lobby and the open floors. */
const POWER_FLOORS = ["01", "02", "03", "04", "05", "06", "07"];
/** What someone says when asked where they are going: their job, and the place they are walking to. */
function headingLine(role: string, place: string): string {
  const to = place && place !== "nowhere" ? ` Right now, the ${place}.` : "";
  switch (role) {
    case "builder": return `Elevator banks. Shaft cables, door bolts, the lot. We work the cars one at a time.${to}`;
    case "engineer": return `Following the network: the terminals, the payphones and the riser behind the elevators.${to}`;
    case "bank": return "Right here. Banco Ombra pays MUSCLE to stand between that vault and everybody else.";
    case "security": return `Patrol. Street doors, reception, back again. Same loop all shift.${to}`;
    case "receptionist": return "Nowhere. The front desk until my shift ends.";
    case "dancer": return `Wherever the music is. The lobby, then up to Pablo Corp, then home to 52.${to}`;
    case "collector": return "Wherever you are. That is the job.";
    default: return `Up to the Mezzanine, to the clinic and the shops.${to}`;
  }
}
/** A sip at a cooler helps once every ten minutes. */
let lastSipAt = 0;

/** A blow lands: the screen jolts and the edges flush red for a moment. */
/** The stall: a black screen, the minutes counting down, and the choice to cut it short. */
const DETAIN_MS = 60_000;
/** a minute on the first offense on file, a minute more for each after, five at most */
const detainMs = (offenses: number) => DETAIN_MS * Math.min(5, Math.max(1, offenses));
function RestroomBreak({ b, onEnd }: { b: { startedAt: number; until: number; kind?: "toilet" | "iv" | "held" }; onEnd: (early: boolean) => void }) {
  const iv = b.kind === "iv", held = b.kind === "held";
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, []);
  useEffect(() => { if (now >= b.until) onEnd(false); }, [now, b.until, onEnd]);
  const left = Math.max(0, b.until - now);
  const pct = 1 - left / (b.until - b.startedAt);
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
  return (
    <div data-testid="overlay-restroom" className="absolute inset-0 z-40 flex flex-col items-center justify-center font-mono" style={{ background: "#000", color: "#ffb347" }}>
      <pre aria-hidden="true" className="text-center text-[13px] leading-[14px]" style={{ background: "#000", color: "#6a7a8a" }}>{iv ? "   ┌────┐\n   │░░░░│\n   │▓▓▓▓│\n   └─┬──┘\n     │\n     ·\n     ·\n  ═══╧═══" : "┌──────────────┐\n│      ▄▄      │\n│     ████     │\n│     ▀██▀     │\n│      ██      │\n└──────────────┘"}</pre>
      <div className="mt-4 text-xs tracking-[0.3em] opacity-80">{held ? "DETAINED · SECURITY DESK" : iv ? "ON AN IV DRIP · LUMEN CARE" : "ON A BREAK"}</div>
      <div className="mt-2 text-5xl tracking-widest">{mm}:{String(ss).padStart(2, "0")}</div>
      <div className="mt-3 h-1 w-48" style={{ background: "#222" }}><div className="h-full" style={{ width: `${pct * 100}%`, background: "#35ff6a" }} /></div>
      <div className="mt-2 text-[11px] tracking-[0.2em] opacity-70">{held ? "SECURITY IS TAKING YOUR STATEMENT" : iv ? `${Math.floor(pct * 100)}% OF THE BAG IN` : `+${Math.floor(4 * pct)}/4 HEART SO FAR`}</div>
      {!held && <button type="button" data-testid="button-restroom-leave" onClick={() => onEnd(true)} className="mt-6 border px-5 py-2 text-xs tracking-[0.3em]" style={{ background: "#05060a", borderColor: "#6b5433", color: "#ffb347" }}>LEAVE</button>}
    </div>
  );
}

/** How long the court waits for you once your hearing is called. */
const JOIN_MS = 10 * 60_000;
/** The floor number a suite id starts with ("01"): a world's own floor id reads "floor-01". */
const plateNo = (w: { floor: { id: string } } | null | undefined): string => (w?.floor.id ?? "").replace(/^floor-/, "");
/** A free tile just outside a suite's door (the door itself is shut, so nobody can walk to it). */
const safeSum = (): number => Object.values(loadSafes()).reduce((a, v) => a + v, 0) + loadBox().fiat;
function outsideDoor(w: World, u: { doorX: number; doorY: number; face: "e" | "w" | "n" | "s" }): { x: number; y: number } {
  const out = u.face === "n" ? [0, -1] : u.face === "s" ? [0, 1] : u.face === "e" ? [1, 0] : [-1, 0];
  return nearestWalkable(w, u.doorX + out[0] * 2, u.doorY + out[1] * 2, 2) ?? { x: u.doorX, y: u.doorY };
}
const LIVE_VIEW_KEY = "salaryman.liveView";
type LiveView = { floorId: string; x: number; y: number; zoom: number; quarter: number; at: number };
function readLiveView(): LiveView | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(LIVE_VIEW_KEY) ?? "null") as LiveView | null;
    return v && Date.now() - v.at < 30 * 60 * 1000 && typeof v.x === "number" ? v : null;
  } catch { return null; }
}

function HitFlash() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[35]" style={{ animation: "sm-hit 0.55s ease-out forwards", boxShadow: "inset 0 0 160px 40px rgba(255,30,60,0.75)" }}>
      <style>{"@keyframes sm-hit{0%{opacity:1;transform:translate(9px,-6px)}15%{transform:translate(-8px,5px)}30%{transform:translate(6px,3px)}45%{transform:translate(-4px,-2px)}100%{opacity:0;transform:none}}"}</style>
    </div>
  );
}

function TransitOverlay({ ride, from }: { ride: { label: string; to: string; stairs: boolean; startedAt: number; endAt: number; riders: Rider[]; car?: CarId; from?: string }; from: string }) {
  // the ride as a sequence (user, Dec 19: "animations for elevator sequences"): the doors slide shut, the car moves up the
  // shaft past the floors (a counterweight going the other way, a brass 80s dial sweeping over the numbers), a ding,
  // and the doors slide open on the new floor. The stairs get flights of steps rolling past instead.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let raf = 0;
    const tick = () => { setNow(Date.now()); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const total = Math.max(1, ride.endAt - ride.startedAt);
  const t = Math.min(1, Math.max(0, (now - ride.startedAt) / total));
  const start = ride.from ?? from;
  const a = SERVED_FLOORS.indexOf(start);
  const b = SERVED_FLOORS.indexOf(ride.to);
  const CLOSE = 0.12, OPEN = 0.88;
  // live (user, Dec 19): the city's own car, where it is, its doors and who is in it, stopping on the way for others;
  // the clock sweep below is only the fallback when the city server can't be reached
  const live = ride.car && !ride.stairs ? liveCar(ride.car, liveNow()) : null;
  const liveDoors = useRef(0);
  liveDoors.current += ((live ? (live.doorsOpen ? 0 : 1) : 0) - liveDoors.current) * 0.12;
  const lastOpen = useRef<string | null>(start);
  useEffect(() => {
    if (!live) return;
    const key = live.doorsOpen ? live.floorId : null;
    if (key && key !== lastOpen.current) sfx.lift();
    lastOpen.current = key ?? (lastOpen.current === start ? start : null);
  }, [live?.doorsOpen, live?.floorId]);
  const others = ride.car ? aboard(ride.car).filter((r) => r.id !== myRiderId()) : [];
  const stopHere = live?.doorsOpen && ride.car && live.floorId !== ride.to && live.floorId !== start ? stopsBetween(ride.car, liveNow() - 8000, liveNow() + 1).find((x) => x.floor === live.floorId) : undefined;
  const travel = live ? Math.min(1, Math.max(0, Math.abs(live.pos - 1 - a) / Math.max(1, Math.abs(b - a)))) : Math.min(1, Math.max(0, (t - CLOSE) / (OPEN - CLOSE)));
  // ease in and out of the run, like a real car
  const eased = travel < 0.5 ? 2 * travel * travel : 1 - Math.pow(-2 * travel + 2, 2) / 2;
  const pos = live ? live.pos - 1 : a + (b - a) * eased;
  const shown = live ? live.floorId : (SERVED_FLOORS[Math.round(pos)] ?? ride.to);
  const left = Math.max(0, Math.ceil((ride.endAt - now) / 1000));
  const last = useRef(shown);
  const dinged = useRef(false);
  useEffect(() => { if (shown !== last.current) { last.current = shown; if (!ride.stairs) sfx.click(); } }, [shown, ride.stairs]);
  useEffect(() => { if (!live && !ride.stairs && t >= OPEN && !dinged.current) { dinged.current = true; sfx.lift(); } }, [t, ride.stairs]);
  const up = live ? live.direction === "up" : b >= a;
  // doors: shut by CLOSE, open again after OPEN (0 = open, 1 = shut)
  const shut = live ? liveDoors.current : t < CLOSE ? t / CLOSE : t > OPEN ? 1 - (t - OPEN) / (1 - OPEN) : 1;
  const moving = live ? live.moving : t > CLOSE && t < OPEN;
  const speed = moving ? Math.sin(Math.PI * travel) : 0; // fastest mid-run
  const shake = moving ? Math.sin(now / 37) * 0.8 * speed : 0;
  const scroll = (pos * 60) % 60; // floor lines passing the gap
  const lo = Math.min(a, b), hi = Math.max(a, b), span = Math.max(1, hi - lo);
  const carY = 150 - ((pos - lo) / span) * 120; // shaft: higher floor, higher on screen
  const dial = -70 + (span ? ((pos - lo) / span) * 140 : 0) * (up ? 1 : -1) + (up ? 0 : 140);
  const amber = "#ffb347", brass = "#b8862f";
  if (ride.stairs) {
    const step = (now / 180) % 1;
    return (
      <div data-testid="overlay-transit" className="absolute inset-0 z-40 flex flex-col items-center justify-center font-mono" style={{ background: "#000", color: amber }}>
        <div className="text-xs tracking-[0.3em] opacity-80">{ride.label}</div>
        <svg width="220" height="150" viewBox="0 0 220 150" aria-hidden="true" className="my-3">
          {Array.from({ length: 9 }, (_, i) => { const k = i - step; const x = 10 + k * 24, y = 140 - k * 16; return <g key={i} opacity={Math.max(0, 1 - Math.abs(k - 4) / 5)}><line x1={x} y1={y} x2={x + 24} y2={y} stroke={amber} strokeWidth="2" /><line x1={x + 24} y1={y} x2={x + 24} y2={y - 16} stroke={brass} strokeWidth="2" /></g>; })}
          <circle cx="110" cy={68 + Math.abs(Math.sin(now / 180 * Math.PI)) * -4} r="6" fill={amber} />
          <rect x="106" y={75} width="8" height="18" fill={amber} />
        </svg>
        <div className="text-7xl tracking-widest" data-testid="text-transit-floor">{shown}<span className="ml-3 text-4xl">{shown === ride.to ? "◆" : up ? "▲" : "▼"}</span></div>
        <div className="mt-4 text-xs tracking-[0.2em] opacity-70">CLIMBING · {left}S</div>
      </div>
    );
  }
  return (
    <div data-testid="overlay-transit" className="absolute inset-0 z-40 flex flex-col items-center justify-center font-mono" style={{ background: "#000", color: amber }}>
      <div className="text-xs tracking-[0.3em] opacity-80">{ride.label}</div>
      {/* the brass floor dial over the doors */}
      <svg width="200" height="70" viewBox="0 0 200 70" aria-hidden="true" className="mt-2" data-testid="transit-dial">
        <path d="M20 62 A80 80 0 0 1 180 62" fill="none" stroke={brass} strokeWidth="3" />
        {Array.from({ length: 9 }, (_, i) => { const ang = (-70 + i * 17.5) * Math.PI / 180; return <line key={i} x1={100 + Math.sin(ang) * 72} y1={66 - Math.cos(ang) * 72} x2={100 + Math.sin(ang) * 80} y2={66 - Math.cos(ang) * 80} stroke={brass} strokeWidth="2" />; })}
        <line x1="100" y1="66" x2={100 + Math.sin(dial * Math.PI / 180) * 66} y2={66 - Math.cos(dial * Math.PI / 180) * 66} stroke={amber} strokeWidth="3" strokeLinecap="round" />
        <circle cx="100" cy="66" r="5" fill={brass} />
        <circle cx="100" cy="10" r="4" fill={t >= OPEN ? "#7dffb0" : "#3a2a10"} />
      </svg>
      <div className="flex items-center gap-6">
        {/* the shaft: your car climbing or dropping past the floors, the counterweight going the other way */}
        <svg width="54" height="170" viewBox="0 0 54 170" aria-hidden="true" data-testid="transit-shaft">
          <rect x="4" y="10" width="46" height="155" fill="none" stroke="#3a2c18" strokeWidth="2" />
          {Array.from({ length: Math.min(span + 1, 12) }, (_, i) => { const y = 150 - (i / Math.max(1, Math.min(span, 11))) * 120 + 8; return <line key={i} x1="4" y1={y} x2="12" y2={y} stroke="#6b5433" strokeWidth="1.5" />; })}
          <line x1="22" y1="10" x2="22" y2={carY - 8} stroke="#6b5433" strokeWidth="1" />
          <line x1="42" y1="10" x2="42" y2={300 - carY - 140} stroke="#6b5433" strokeWidth="1" />
          <rect x="14" y={carY - 8} width="18" height="20" fill={amber} />
          <rect x="37" y={300 - carY - 140} width="10" height="12" fill="#6b5433" />
        </svg>
        {/* the doors over the cabin: two panels slide shut, the car hums, they slide open */}
        <div className="relative overflow-hidden" style={{ width: 200, height: 170, border: `2px solid ${brass}`, background: "#0a0806" }}>
          <div className="absolute inset-0" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 58px, #2a1d0c 58px 60px)", backgroundPositionY: `${up ? scroll : -scroll}px`, opacity: moving ? 0.9 : 0 }} />
          <pre aria-hidden="true" className="absolute inset-0 m-0 flex items-center justify-center text-[12px] leading-[13px]" style={{ color: "#8a6a35", transform: `translateY(${shake}px)` }}>{cabinArt(ride.riders.length)}</pre>
          <div className="absolute inset-y-0 left-0" style={{ width: `${50 * shut}%`, background: "linear-gradient(90deg,#4a3a22,#8a6c3e 70%,#3a2c18)", borderRight: shut > 0.02 ? `1px solid ${brass}` : "none" }} />
          <div className="absolute inset-y-0 right-0" style={{ width: `${50 * shut}%`, background: "linear-gradient(270deg,#4a3a22,#8a6c3e 70%,#3a2c18)", borderLeft: shut > 0.02 ? `1px solid ${brass}` : "none" }} />
        </div>
      </div>
      <div className="mt-3 text-7xl tracking-widest" data-testid="text-transit-floor">{shown}<span className="ml-3 text-4xl">{shown === ride.to ? "◆" : up ? "▲" : "▼"}</span></div>
      <div className="mt-2 text-[11px] tracking-[0.2em] opacity-70" data-testid="text-transit-load">{live ? (stopHere ? `STOPPING AT ${stopHere.floor}${stopHere.on.length ? ` · ${stopHere.on.map((r) => r.name).join(", ")} GETS ON` : ""}${stopHere.off.length ? ` · ${stopHere.off.map((r) => r.name).join(", ")} GETS OFF` : ""}` : live.doorsOpen ? (live.floorId === ride.to ? "DOORS OPENING" : "DOORS OPEN") : moving ? (up ? "GOING UP" : "GOING DOWN") : "DOORS CLOSING") : t < CLOSE ? "DOORS CLOSING" : t > OPEN ? "DOORS OPENING" : up ? "GOING UP" : "GOING DOWN"} · RIDERS {ride.riders.length + others.length + 1} / {ELEVATOR_CAPACITY}</div>
      {others.length > 0 && <div className="mt-1 text-[10px] tracking-[0.15em]" style={{ color: "#7ad6ff" }} data-testid="list-transit-players">{others.map((r) => r.name).join(" · ")} · IN THE CAR WITH YOU</div>}
      {ride.riders.length > 0 && (
        <div className="mt-2 flex flex-col items-center gap-0.5 text-[10px] tracking-[0.15em]" style={{ color: "#c9a060" }} data-testid="list-transit-riders">
          {ride.riders.slice(0, 5).map((r) => <div key={r.id}>{r.name.toUpperCase()} · {r.doing}</div>)}
          {ride.riders.length > 5 && <div className="opacity-60">+{ride.riders.length - 5} MORE</div>}
        </div>
      )}
      <div className="mt-3 text-xs tracking-[0.2em] opacity-70">RIDING · {left}S</div>
    </div>
  );
}
