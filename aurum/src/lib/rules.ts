// Ports of the day-trader-skill rule tools to option positions:
//   trader-exit   -> exitBracket: stop and target on the position P/L, set before entry
//   trader-budget -> sizeContracts: the smallest of four limits decides the contract count
//   trader-risk   -> riskChecks: PASS / BLOCK rules from the user's settings
// plus the 0-100 model score and the one-line summary used by the probability panel.
// Every output is a model estimate for education. None of it is advice.

import { costBasis, extremes, MULTIPLIER, netPremium, type Position } from "@/lib/options/strategy";

export interface RiskSettings {
  accountSize: number;
  maxRiskPct: number; // max loss per position as % of the account
  minPop: number; // %
  minEv: number; // $
  minRewardRisk: number;
  cashBufferPct: number;
  maxPositionPct: number;
  maxOrderUsd: number;
  targetPct: number; // trader-exit target as % of the premium (debit) or credit
  stopPct: number; // trader-exit stop as % of the premium (debit) or credit
}

export const DEFAULT_SETTINGS: RiskSettings = {
  accountSize: 10_000,
  maxRiskPct: 2,
  minPop: 50,
  minEv: 0,
  minRewardRisk: 1,
  cashBufferPct: 10,
  maxPositionPct: 25,
  maxOrderUsd: 4_000,
  targetPct: 100,
  stopPct: 50,
};

export interface Bracket {
  targetPnl: number;
  stopPnl: number;
  r: number;
  notes: string[];
}

/** trader-exit: the stop and target are written down before entry, on the whole position's P/L. */
export function exitBracket(pos: Position, s: Pick<RiskSettings, "targetPct" | "stopPct">): Bracket {
  const basis = Math.abs(costBasis(pos));
  const credit = netPremium(pos) < 0;
  const { maxProfit, maxLoss } = extremes(pos);
  const notes: string[] = [];
  let stopPnl = -(s.stopPct / 100) * basis;
  let targetPnl = (s.targetPct / 100) * basis;
  if (maxLoss !== null && -stopPnl > maxLoss) {
    stopPnl = -maxLoss;
    notes.push("The stop sits at the max loss: the position cannot lose more than that at expiry.");
  }
  if (maxProfit !== null && targetPnl >= maxProfit) {
    targetPnl = 0.9 * maxProfit;
    notes.push(`The target was beyond the max profit, so it is set to 90% of it ($${maxProfit.toFixed(0)}).`);
  }
  if (credit) notes.push("For a credit position the stop and target are measured against the credit received.");
  const r = Math.abs(stopPnl) > 0 ? targetPnl / Math.abs(stopPnl) : 0;
  return { targetPnl, stopPnl, r, notes };
}

export interface SizeLimit {
  name: string;
  contracts: number;
  math: string;
}

export interface Sizing {
  contracts: number;
  decidedBy: string | null;
  limits: SizeLimit[];
  perContractCost: number;
  perContractMaxLoss: number | null;
  refusal: string | null;
}

/** trader-budget: whole contracts that fit inside four limits; the smallest decides. */
export function sizeContracts(legsPos: Position, s: RiskSettings): Sizing {
  const one: Position = { ...legsPos, contracts: 1 };
  const { maxLoss } = extremes(one);
  const debit = netPremium(one) * MULTIPLIER;
  // capital tied up per contract: the debit, or the max loss for a defined-risk credit position
  const perContractCost = debit > 0 ? debit : maxLoss ?? 0;
  if (maxLoss === null) {
    return {
      contracts: 0,
      decidedBy: null,
      limits: [],
      perContractCost,
      perContractMaxLoss: null,
      refusal: "The loss is unlimited (an uncovered short call), so no size fits a max loss per trade.",
    };
  }
  const riskBudget = (s.accountSize * s.maxRiskPct) / 100;
  const f = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.floor(x + 1e-9)) : 0);
  const limits: SizeLimit[] = [
    { name: "max loss", contracts: f(riskBudget / maxLoss), math: `$${riskBudget.toFixed(0)} / $${maxLoss.toFixed(0)} max loss a contract` },
    {
      name: "position cap",
      contracts: f((s.accountSize * s.maxPositionPct) / 100 / perContractCost),
      math: `${s.maxPositionPct}% of $${s.accountSize.toLocaleString()} / $${perContractCost.toFixed(0)}`,
    },
    { name: "max order", contracts: f(s.maxOrderUsd / perContractCost), math: `$${s.maxOrderUsd.toLocaleString()} / $${perContractCost.toFixed(0)}` },
    {
      name: "cash",
      contracts: f((s.accountSize * (1 - s.cashBufferPct / 100)) / perContractCost),
      math: `$${(s.accountSize * (1 - s.cashBufferPct / 100)).toFixed(0)} after a ${s.cashBufferPct}% buffer / $${perContractCost.toFixed(0)}`,
    },
  ];
  const min = limits.reduce((a, b) => (b.contracts < a.contracts ? b : a));
  return {
    contracts: min.contracts,
    decidedBy: min.name,
    limits,
    perContractCost,
    perContractMaxLoss: maxLoss,
    refusal: min.contracts === 0 ? `Zero contracts fit: the ${min.name} limit (${min.math}) is smaller than one contract.` : null,
  };
}

export interface RuleCheck {
  id: string;
  label: string;
  status: "pass" | "fail" | "unknown";
  detail: string;
}

export interface RiskInputs {
  pos: Position;
  pop: number | null; // 0..1
  ev: number | null; // $
  earningsDate: string | null;
  expiration: string;
  today: string;
}

/** trader-risk adapted to options: every evaluated rule must pass, else BLOCK. */
export function riskChecks(inp: RiskInputs, s: RiskSettings): { checks: RuleCheck[]; verdict: "PASS" | "BLOCK"; passed: number; total: number } {
  const { maxProfit, maxLoss } = extremes(inp.pos);
  const budget = (s.accountSize * s.maxRiskPct) / 100;
  const checks: RuleCheck[] = [];
  checks.push(
    maxLoss === null
      ? { id: "loss", label: "Max loss fits your limit", status: "fail", detail: "Unlimited loss." }
      : {
          id: "loss",
          label: "Max loss fits your limit",
          status: maxLoss <= budget ? "pass" : "fail",
          detail: `$${maxLoss.toFixed(0)} vs ${s.maxRiskPct}% of account = $${budget.toFixed(0)}`,
        },
  );
  checks.push(
    inp.pop === null
      ? { id: "pop", label: "Probability of profit", status: "unknown", detail: "Run the time machine first." }
      : { id: "pop", label: "Probability of profit", status: inp.pop * 100 >= s.minPop ? "pass" : "fail", detail: `${(inp.pop * 100).toFixed(0)}% vs your minimum ${s.minPop}%` },
  );
  checks.push(
    inp.ev === null
      ? { id: "ev", label: "Expected value", status: "unknown", detail: "Run the time machine first." }
      : { id: "ev", label: "Expected value", status: inp.ev >= s.minEv ? "pass" : "fail", detail: `${inp.ev >= 0 ? "+" : "-"}$${Math.abs(inp.ev).toFixed(0)} vs your minimum $${s.minEv}` },
  );
  const rr = maxProfit === null ? Infinity : maxLoss ? maxProfit / maxLoss : 0;
  checks.push({
    id: "rr",
    label: "Reward to risk",
    status: rr >= s.minRewardRisk ? "pass" : "fail",
    detail: `${Number.isFinite(rr) ? rr.toFixed(2) : "unlimited"} vs your minimum ${s.minRewardRisk}`,
  });
  if (!inp.earningsDate) {
    checks.push({ id: "earnings", label: "No earnings before expiry", status: "unknown", detail: "Next report date unknown (add FINNHUB_API_KEY)." });
  } else {
    const inside = inp.earningsDate >= inp.today && inp.earningsDate <= inp.expiration;
    checks.push({
      id: "earnings",
      label: "No earnings before expiry",
      status: inside ? "fail" : "pass",
      detail: inside ? `Reports ${inp.earningsDate}, inside the holding period: the price can gap past any stop.` : `Next report ${inp.earningsDate}, after expiry.`,
    });
  }
  const evaluated = checks.filter((c) => c.status !== "unknown");
  const passed = evaluated.filter((c) => c.status === "pass").length;
  return { checks, verdict: evaluated.every((c) => c.status === "pass") ? "PASS" : "BLOCK", passed, total: checks.length };
}

/** 0-100 model score. Weights are fixed and shown in the UI. */
export function modelScore(x: { pop: number; ev: number; maxLoss: number | null; winRate: number | null; passed: number; total: number; rr: number }): number {
  const popPart = 30 * Math.min(1, Math.max(0, x.pop));
  const evNorm = x.maxLoss && x.maxLoss > 0 ? x.ev / x.maxLoss : x.ev > 0 ? 1 : -1;
  const evPart = 25 * (1 / (1 + Math.exp(-4 * evNorm)));
  const winPart = 15 * (x.winRate ?? x.pop);
  const rulePart = 20 * (x.total ? x.passed / x.total : 0);
  const rrPart = 10 * Math.min(1, Number.isFinite(x.rr) ? x.rr / 2 : 1);
  return Math.round(popPart + evPart + winPart + rulePart + rrPart);
}

export function summaryLine(pop: number, ev: number, passed: number, total: number): string {
  const evText = `${ev >= 0 ? "+" : "-"}$${Math.abs(ev).toFixed(0)}`;
  return `${Math.round(pop * 100)}% probability of profit, expected value ${evText}, passes ${passed} of ${total} of your rules.`;
}
