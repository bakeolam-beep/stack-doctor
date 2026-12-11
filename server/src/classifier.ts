import type { ModuleName, ModuleStatus, Verdict } from './types/events.js';

export type ClassifierInput = {
  module: ModuleName;
  status: ModuleStatus;
  hypotheses: string[];
};

export type ClassifierResult = {
  verdict: Verdict;
  confidence: number;
  evidence: string[];
  hypotheses: string[];
};

// Weight tables per docs/diagnostics-design.md § "The Verdict Engine —
// Hypothesis Graph". Each hypothesis contributes its weight to one side
// of the config-vs-upstream axis. Ambiguous hypotheses (flagged in the
// design doc) tilt toward one side with low weight; their presence
// increases total_weight, thereby lowering confidence — which is the
// correct behavior for an uncertain signal.

const CONFIG_WEIGHTS: Record<string, number> = {
  H_DNS_NXDOMAIN: 0.9,
  H_DNS_DISAGREE: 0.5,
  H_HTTP_4XX_AUTH: 0.9,
  H_HTTP_4XX_NOTFOUND: 0.4, // ambiguous — tilted config for Sprint 1
  H_HTTP_REDIRECT_LOOP: 0.9,
  H_TLS_EXPIRED: 1.0,
  H_TLS_HOSTNAME_MISMATCH: 1.0,
  H_TLS_CHAIN_BROKEN: 0.9,
  H_TLS_DEPRECATED: 0.9,
  H_TLS_SELF_SIGNED: 0.9,
  H_TLS_HANDSHAKE_FAIL_TLS_VERSION: 0.5, // ambiguous
  H_WS_UPGRADE_4XX: 0.9,
  H_WS_HANDSHAKE_MALFORMED: 0.9,
};

const UPSTREAM_WEIGHTS: Record<string, number> = {
  H_DNS_ALL_FAIL: 0.9,
  H_HTTP_5XX: 1.0,
  H_HTTP_TTFB_HIGH: 0.3,
  H_HTTP_RETRY_AFTER: 0.6,
  H_WS_UPGRADE_5XX: 1.0,
  H_WS_NO_RESPONSE: 0.5, // ambiguous per doc
};

// Minimum number of modules that must have completed successfully for
// the classifier to claim a healthy verdict. Below this, we lack
// sufficient signal and default to unknown.
const MIN_MODULES_FOR_HEALTHY = 3;

export function classify(input: ClassifierInput[]): ClassifierResult {
  const configHypotheses: Array<{ id: string; weight: number; module: ModuleName }> = [];
  const upstreamHypotheses: Array<{ id: string; weight: number; module: ModuleName }> = [];
  const unknownHypotheses: Array<{ id: string; module: ModuleName }> = [];

  let completedModules = 0;

  for (const result of input) {
    // A module counts as "completed" if its status is pass or warn —
    // fail is also a completed probe (it ran, produced evidence). The
    // only non-completed case is a module_error, which the orchestrator
    // handles separately (not passed to the classifier).
    if (result.status === 'pass' || result.status === 'warn' || result.status === 'fail') {
      completedModules++;
    }

    for (const hypothesis of result.hypotheses) {
      const configWeight = CONFIG_WEIGHTS[hypothesis];
      const upstreamWeight = UPSTREAM_WEIGHTS[hypothesis];

      if (configWeight !== undefined && upstreamWeight !== undefined) {
        // Hypothesis appears in both tables — treat as ambiguous, add to
        // both sides to lower confidence without tilting the verdict.
        configHypotheses.push({ id: hypothesis, weight: configWeight, module: result.module });
        upstreamHypotheses.push({ id: hypothesis, weight: upstreamWeight, module: result.module });
      } else if (configWeight !== undefined) {
        configHypotheses.push({ id: hypothesis, weight: configWeight, module: result.module });
      } else if (upstreamWeight !== undefined) {
        upstreamHypotheses.push({ id: hypothesis, weight: upstreamWeight, module: result.module });
      } else {
        // Unknown hypothesis — should not happen with the current probes
        // but is tolerated: appears in evidence, contributes no weight.
        unknownHypotheses.push({ id: hypothesis, module: result.module });
      }
    }
  }

  const configWeightTotal = configHypotheses.reduce((s, h) => s + h.weight, 0);
  const upstreamWeightTotal = upstreamHypotheses.reduce((s, h) => s + h.weight, 0);
  const totalWeight = configWeightTotal + upstreamWeightTotal;

  const evidence: string[] = [];
  for (const h of configHypotheses) {
    evidence.push(`${h.id} fired by ${h.module} module (config weight ${h.weight})`);
  }
  for (const h of upstreamHypotheses) {
    evidence.push(`${h.id} fired by ${h.module} module (upstream weight ${h.weight})`);
  }
  for (const h of unknownHypotheses) {
    evidence.push(`${h.id} fired by ${h.module} module (no weight table entry)`);
  }

  // Unique hypothesis IDs, sorted for determinism.
  const allHypothesisIds = Array.from(
    new Set([
      ...configHypotheses.map((h) => h.id),
      ...upstreamHypotheses.map((h) => h.id),
      ...unknownHypotheses.map((h) => h.id),
    ])
  ).sort();

  // Decision rules per the design doc.
  if (totalWeight === 0) {
    if (completedModules >= MIN_MODULES_FOR_HEALTHY) {
      evidence.push(
        `No hypotheses fired across ${completedModules} completed modules — service appears healthy`
      );
      return {
        verdict: 'healthy',
        confidence: 1.0,
        evidence,
        hypotheses: [],
      };
    }
    evidence.push(
      `No hypotheses fired, but only ${completedModules} module(s) completed — insufficient signal`
    );
    return {
      verdict: 'unknown',
      confidence: 0.0,
      evidence,
      hypotheses: [],
    };
  }

  if (configWeightTotal > upstreamWeightTotal) {
    evidence.push(
      `Config-side weight ${configWeightTotal.toFixed(2)} exceeds upstream-side weight ${upstreamWeightTotal.toFixed(2)}`
    );
    // Scale confidence by total evidence weight. A single weak hypothesis
    // (e.g., H_DNS_DISAGREE at 0.5) should not yield 100% confidence.
    // If totalWeight is 0.5, max confidence is 50%. If totalWeight >= 1.0,
    // confidence can reach 100%.
    const confidenceScale = Math.min(1.0, totalWeight);
    return {
      verdict: 'config_issue',
      confidence: (configWeightTotal / totalWeight) * confidenceScale,
      evidence,
      hypotheses: allHypothesisIds,
    };
  }

  if (upstreamWeightTotal > configWeightTotal) {
    evidence.push(
      `Upstream-side weight ${upstreamWeightTotal.toFixed(2)} exceeds config-side weight ${configWeightTotal.toFixed(2)}`
    );
    const confidenceScale = Math.min(1.0, totalWeight);
    return {
      verdict: 'upstream_outage',
      confidence: (upstreamWeightTotal / totalWeight) * confidenceScale,
      evidence,
      hypotheses: allHypothesisIds,
    };
  }

  // Equal weights — contradictory signals.
  evidence.push(
    `Config-side and upstream-side weights are equal (${configWeightTotal.toFixed(2)} each) — contradictory signals`
  );
  return {
    verdict: 'unknown',
    confidence: 0.0,
    evidence,
    hypotheses: allHypothesisIds,
  };
}