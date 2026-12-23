import { Profiler } from "react";
import { createRoot } from "react-dom/client";
import Sim from "../src/salaryman-sim/SalarymanSimWidget";
type Tally = { commits: number; ms: number; worst: number };
const w = window as unknown as { __react: Tally };
w.__react = { commits: 0, ms: 0, worst: 0 };
createRoot(document.getElementById("root")!).render(
  <Profiler id="sim" onRender={(_id, _phase, ms) => { const r = w.__react; r.commits++; r.ms += ms; r.worst = Math.max(r.worst, ms); }}><Sim /></Profiler>,
);
