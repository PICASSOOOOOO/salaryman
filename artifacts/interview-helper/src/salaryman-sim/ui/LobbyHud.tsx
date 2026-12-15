import { isOpenTowerFloor } from "../data/tower-floors";
import type { ReactNode } from "react";
import type { TowerBasement, TowerFloor } from "../engine/types";

export type LobbyPanel =
  | { type: "dialogue"; title: string; script: string; portrait: string }
  | { type: "lift"; title: string }
  | { type: "atm"; title: string }
  | { type: "vending"; title: string }
  | { type: "payphone"; title: string };

const VENDING_ITEMS = [
  { id: "water", label: "Water", price: 2 },
  { id: "tea", label: "Tea", price: 3 },
  { id: "snack", label: "Snack", price: 4 },
] as const;

type LobbyHudProps = {
  timeLabel: string;
  stamina: number;
  cashFiat: number;
  bankFiat: number;
  netWorthFiat: number;
  playerX: number;
  playerY: number;
  floorWidth: number;
  floorHeight: number;
  currentFloorId: string;
  detailOpen: boolean;
  nearLabel: string;
  voucherDays: number | null;
  panel: LobbyPanel | null;
  typedText: string;
  floors: readonly TowerFloor[];
  basements: readonly TowerBasement[];
  onToggleDetails: () => void;
  onClosePanel: () => void;
  onSelectFloor: (floorId: string) => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  onBuyVendingItem: (itemId: string, price: number) => void;
};

function InlineAction({ children, onClick, disabled, testId }: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  testId: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className="block w-full text-left text-sm text-[#ffb347] transition-colors hover:text-[#fff0c6] disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  );
}

export function LobbyHud({
  timeLabel,
  stamina,
  cashFiat,
  bankFiat,
  netWorthFiat,
  playerX,
  playerY,
  floorWidth,
  floorHeight,
  detailOpen,
  nearLabel,
  voucherDays,
  panel,
  typedText,
  floors,
  currentFloorId,
  basements,
  onToggleDetails,
  onClosePanel,
  onSelectFloor,
  onDeposit,
  onWithdraw,
  onBuyVendingItem,
}: LobbyHudProps) {
  return (
    <>
      <div
        data-testid="label-nearby"
        className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 text-[13px] font-semibold tracking-[0.22em] text-[#ffb347] transition-opacity duration-500 sm:text-base"
        style={{ opacity: nearLabel ? 1 : 0 }}
      >
        {nearLabel}
      </div>

      <div className="absolute left-4 top-3 max-w-[70vw] text-[#ffb347] sm:left-8 sm:top-4">
        <button
          type="button"
          data-testid="button-stamina-details"
          onClick={onToggleDetails}
          className="block text-left font-mono text-lg tracking-[0.16em] text-[#ffb347] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ffb347]"
          aria-expanded={detailOpen}
          aria-label="Show character details"
        >
          {Array.from({ length: 5 }, (_, index) => (
            <span key={index} aria-hidden="true" className={index < stamina ? "text-[#ffb347]" : "text-[#59452d]"}>
              ♥
            </span>
          ))}
        </button>
        {detailOpen && (
          <div data-testid="panel-character-details" className="mt-2 space-y-1 bg-black/75 py-1 pr-4 font-mono text-xs text-[#ffb347]">
            <div>NET WORTH ƒ{netWorthFiat.toLocaleString()}</div>
            <div>CREDIT —</div>
            <div>ORG —</div>
            <div>JOB TITLE —</div>
            <div>HOSTEL VOUCHER {voucherDays === null ? "—" : `${voucherDays} DAYS`}</div>
          </div>
        )}
        <div data-testid="text-lobby-time" className="mt-1 font-mono text-sm tracking-widest">{timeLabel}</div>
        <div className="mt-1 flex items-center gap-2 font-mono text-sm">
          <span data-testid="text-player-cash">ƒ{cashFiat.toLocaleString()}</span>
          <span className="h-[2px] w-20 bg-[#59452d]" aria-hidden="true">
            <span
              className="block h-full bg-[#ffb347] transition-[width]"
              style={{ width: `${Math.max(0, Math.min(100, cashFiat))}%` }}
            />
          </span>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-5 left-5 flex items-end gap-2 sm:bottom-8 sm:left-8 [@media(pointer:coarse)]:bottom-6">
        <div className="flex flex-col items-start font-mono text-[9px] leading-3 text-[#ffb347]">
          {basements.slice().reverse().map((floor) => <span key={floor.id}>{floor.id}</span>)}
          {floors.map((floor) => <span key={floor.id} className={floor.id === currentFloorId ? "text-[#fff0c6]" : ""}>{floor.id}</span>)}
          <span>↑</span>
        </div>
        <svg
          data-testid="minimap-lobby"
          viewBox="0 0 120 84"
          width="120"
          height="84"
          role="img"
          aria-label="Lobby minimap with player location"
          className="overflow-visible opacity-80"
        >
          <path d="M8 10h104v64H8z M8 42h104 M60 10v64" fill="none" stroke="rgba(93,210,117,.42)" strokeWidth="1" />
          <path
            d="M0 -7l6 10h-12z"
            transform={`translate(${8 + (playerX / Math.max(1, floorWidth - 1)) * 104} ${10 + (playerY / Math.max(1, floorHeight - 1)) * 64})`}
            fill="#ffb347"
          />
          <path d="M52 49l8 12 8-12z" fill="rgba(93,210,117,.55)" />
        </svg>
      </div>

      {panel && (
        <section
          data-testid={`panel-${panel.type}`}
          aria-label={`${panel.type} interaction`}
          className="absolute bottom-24 left-1/2 max-h-[48vh] w-[min(360px,calc(100vw-32px))] -translate-x-1/2 overflow-y-auto border border-[#6b5433] bg-black/95 p-4 font-mono text-[#ffb347] shadow-[0_0_24px_rgba(255,179,71,.12)]"
        >
          <div className="mb-3 flex items-start justify-between gap-4">
            <h2 className="text-sm tracking-[0.16em]">{panel.title ?? panel.type.toUpperCase()}</h2>
            <button
              type="button"
              data-testid="button-close-interaction"
              onClick={onClosePanel}
              className="text-lg leading-none text-[#ffb347] hover:text-white"
              aria-label="Close interaction"
            >
              ×
            </button>
          </div>
          {panel.type === "dialogue" && (
            <div className="flex gap-3">
              <div
                data-testid="portrait-placeholder"
                aria-label={`${panel.portrait} portrait placeholder`}
                className="flex h-16 w-14 shrink-0 items-center justify-center bg-[#102015] text-2xl text-[#82db93]"
              >
                <span aria-hidden="true">╱◉╲</span>
              </div>
              <p data-testid="text-dialogue" className="min-h-16 text-xs leading-5 text-[#c9d9c5]">
                {typedText}
                <span className="animate-pulse text-[#ffb347]">▌</span>
              </p>
            </div>
          )}
          {panel.type === "lift" && (
            <div className="space-y-2">
              {floors.map((floor) => (
                <InlineAction key={floor.id} testId={`button-floor-${floor.id}`} onClick={() => onSelectFloor(floor.id)}>
                  {floor.id} · {floor.label}{floor.id === currentFloorId ? " · CURRENT" : floor.id === "01" || isOpenTowerFloor(floor.id) ? " · OPEN" : " · UNDER CONSTRUCTION"}
                </InlineAction>
              ))}
              {basements.map((floor) => (
                <InlineAction key={floor.id} testId={`button-floor-${floor.id}`} onClick={() => onSelectFloor(floor.id)}>
                  {floor.id} · UNDER CONSTRUCTION
                </InlineAction>
              ))}
            </div>
          )}
          {panel.type === "atm" && (
            <div className="space-y-2 text-xs">
              <div data-testid="text-atm-balance">CASH ƒ{cashFiat} · BANK ƒ{bankFiat}</div>
              <InlineAction testId="button-atm-deposit" onClick={onDeposit} disabled={cashFiat <= 0}>
                DEPOSIT ALL CASH
              </InlineAction>
              <InlineAction testId="button-atm-withdraw" onClick={onWithdraw} disabled={bankFiat <= 0}>
                WITHDRAW ALL
              </InlineAction>
            </div>
          )}
          {panel.type === "vending" && (
            <div className="space-y-2 text-xs">
              <div>AVAILABLE ƒ{cashFiat}</div>
              {VENDING_ITEMS.map((item) => (
                <InlineAction
                  key={item.id}
                  testId={`button-vend-${item.id}`}
                  onClick={() => onBuyVendingItem(item.id, item.price)}
                  disabled={cashFiat < item.price}
                >
                  {item.label.toUpperCase()} · ƒ{item.price}
                </InlineAction>
              ))}
            </div>
          )}
          {panel.type === "payphone" && (
            <div className="space-y-2 text-xs leading-5">
              <div data-testid="text-payphone-balance">AVAILABLE ƒ{cashFiat}</div>
              <div>CALLL HOME plan required for calls.</div>
              <div>CALLL HOME and PABLO PRIME are available at reception or terminals.</div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
