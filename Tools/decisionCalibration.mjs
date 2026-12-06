#!/usr/bin/env node
/**
 * decisionCalibration.mjs — Plan 03 W4 (audit 4D).
 *
 * Reads the decision log (JSONL written by Core/Calibration/DecisionLogger) and
 * reports empirical outcome rates per Tier 1 confidence band. This is the input
 * for setting the ConfidencePolicy thresholds from data instead of the current
 * TODO-measure constants. It is a read-only analysis tool: it changes nothing
 * and is intentionally NOT part of `npm test`.
 *
 * Usage:
 *   node Tools/decisionCalibration.mjs [path-to-decision_log.jsonl]
 * Default path: ./decision_log.jsonl
 *
 * Zero dependencies (built-in fs only).
 */

import { readFileSync, existsSync } from "node:fs";

const path = process.argv[2] ?? "./decision_log.jsonl";

if (!existsSync(path)) {
    console.error(`No decision log at: ${path}`);
    console.error("Usage: node Tools/decisionCalibration.mjs [path-to-decision_log.jsonl]");
    process.exit(1);
}

const BANDS = [
    [0.0, 0.2],
    [0.2, 0.4],
    [0.4, 0.6],
    [0.6, 0.8],
    [0.8, 1.0001], // upper inclusive of 1.0
];

const stat = () => ({ n: 0, success: 0, failure: 0, clarify: 0, unknown: 0 });
const bandStats = BANDS.map(stat);

let total = 0;
let parsed = 0;
let skipped = 0;
let decisionTurns = 0;

for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    total++;
    let rec;
    try {
        rec = JSON.parse(trimmed);
    } catch {
        skipped++;
        continue;
    }
    parsed++;
    if (rec.path !== "decision" || typeof rec.confidence !== "number") continue;
    decisionTurns++;

    const c = rec.confidence;
    const idx = BANDS.findIndex(([lo, hi]) => c >= lo && c < hi);
    const b = bandStats[idx >= 0 ? idx : 0];
    b.n++;
    if (rec.outcome === "success") b.success++;
    else if (rec.outcome === "failure") b.failure++;
    else if (rec.outcome === "clarify") b.clarify++;
    else b.unknown++;
}

const pct = (num, den) => (den === 0 ? "   n/a" : `${((100 * num) / den).toFixed(1).padStart(5)}%`);

console.log(`Decision calibration report`);
console.log(`Source: ${path}`);
console.log(`Lines: ${total} total, ${parsed} parsed, ${skipped} unparseable, ${decisionTurns} decision-path turns\n`);
console.log(`band          n   success   failure   clarify   exec-acc`);
console.log(`----------------------------------------------------------`);
for (let i = 0; i < BANDS.length; i++) {
    const [lo, hi] = BANDS[i];
    const b = bandStats[i];
    const ran = b.success + b.failure; // turns where a tool actually ran
    const label = `${lo.toFixed(1)}-${Math.min(hi, 1).toFixed(1)}`.padEnd(9);
    console.log(
        `${label} ${String(b.n).padStart(5)}   ${pct(b.success, b.n)}   ${pct(b.failure, b.n)}   ${pct(b.clarify, b.n)}   ${pct(b.success, ran)}`
    );
}
console.log(`\nexec-acc = success / (success + failure), i.e. accuracy when the layer actually ran a tool.`);
console.log(`Use rising exec-acc across bands to choose EXECUTE_MIN_CONFIDENCE; thresholds stay conservative until the data supports lowering them.`);
