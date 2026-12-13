/**
 * Fixed-timestep loop: the sim always advances in STEP-sized ticks no matter
 * the display refresh rate; rendering happens once per animation frame.
 * Time sources are injectable so tests can drive it deterministically.
 */
export type LoopOptions = {
  stepMs: number;
  update: () => void;
  render: () => void;
  /** Longest frame gap we catch up on; beyond this, time is dropped (tab was hidden). */
  maxFrameMs?: number;
  now?: () => number;
  requestFrame?: (callback: () => void) => number;
  cancelFrame?: (handle: number) => void;
};

export type Loop = { stop: () => void; frame: () => void };

export function createLoop(options: LoopOptions): Loop {
  const now = options.now ?? (() => performance.now());
  const requestFrame = options.requestFrame ?? ((cb: () => void) => requestAnimationFrame(cb));
  const cancelFrame = options.cancelFrame ?? ((handle: number) => cancelAnimationFrame(handle));
  const maxFrameMs = options.maxFrameMs ?? 250;
  let last = now();
  let accumulator = 0;
  let handle = 0;
  let running = true;

  const frame = () => {
    if (!running) return;
    const current = now();
    accumulator += Math.min(maxFrameMs, Math.max(0, current - last));
    last = current;
    while (accumulator >= options.stepMs) {
      options.update();
      accumulator -= options.stepMs;
    }
    options.render();
    handle = requestFrame(frame);
  };

  handle = requestFrame(frame);
  return {
    frame,
    stop: () => {
      running = false;
      cancelFrame(handle);
    },
  };
}
