/**
 * User rules, contract sizing and the PASS/BLOCK check.
 *   - sizeContracts: trader-budget size.py logic (floor of the smallest of max-loss, position-cap and
 *     cash limits; zero is a plain refusal), adapted from shares to option contracts.
 *   - bracket: trader-exit style entry / stop / target, in option premium per share.
 *   - checkRules: trader-risk check.py style verdict: every rule reports PASS or BLOCK with a reason.
 */

export interface UserRules {
  accountSize: number;
  /** Max loss per trade as a fraction of the account (0.02 = 2%). */
  maxRiskPct: number;
  /** Minimum probability of profit (0..1). */
  minPop: number;
  /** Minimum expected value in dollars. */
  minEv: number;
  /** trader-risk min_reward_risk. */
  minRewardRisk: number;
  /** Max premium at risk as a fraction of the account (trader-budget max_position_pct). */
  maxPositionPct: number;
  /** Cash kept aside, never invested (trader-budget cash_buffer_pct). */
  cashBufferPct: number;
}

export const DEFAULT_RULES: UserRules = {
  accountSize: 10_000,
  maxRiskPct: 0.02,
  minPop: 0.5,
  minEv: 0,
  minRewardRisk: 1,
  maxPositionPct: 0.1,
  cashBufferPct: 0.1,
};

export interface SizingInput {
  rules: UserRules;
  /** Dollars at risk per contract if held to expiry (max loss per contract). */
  maxLossPerContract: number;
  /** Dollars lost per contract if the stop fills. */
  stopLossPerContract: number;
  /** Cash needed per contract (debit, or margin for a credit spread = max loss). */
  capitalPerContract: number;
}

export interface SizingResult {
  contracts: number;
  limits: { name: string; contracts: number }[];
  binding: string;
  refusal: string | null;
}

export function sizeContracts({ rules, maxLossPerContract, stopLossPerContract, capitalPerContract }: SizingInput): SizingResult {
  const maxLoss = rules.accountSize * rules.maxRiskPct;
  const cash = rules.accountSize * (1 - rules.cashBufferPct);
  const lossBasis = Math.max(stopLossPerContract, 0) || maxLossPerContract;
  const limits = [
    { name: "max loss per trade", contracts: lossBasis > 0 ? Math.floor(maxLoss / lossBasis) : Infinity },
    { name: "position cap", contracts: capitalPerContract > 0 ? Math.floor((rules.accountSize * rules.maxPositionPct) / capitalPerContract) : Infinity },
    { name: "cash after buffer", contracts: capitalPerContract > 0 ? Math.floor(cash / capitalPerContract) : Infinity },
  ];
  const binding = limits.reduce((a, b) => (b.contracts < a.contracts ? b : a));
  const contracts = Number.isFinite(binding.contracts) ? Math.max(0, binding.contracts) : 0;
  return {
    contracts, limits, binding: binding.name,
    refusal: contracts === 0 ? `Zero contracts: one contract already exceeds your ${binding.name} limit.` : null,
  };
}

export interface Bracket {
  entry: number;
  stop: number;
  target: number;
}

/** Entry / stop / target in premium per share for a debit position (trader-exit shape). */
export function optionBracket(netDebit: number, stopPnlPerShare: number, targetPnlPerShare: number): Bracket {
  return {
    entry: netDebit,
    stop: Math.max(0, netDebit + stopPnlPerShare),
    target: netDebit + targetPnlPerShare,
  };
}

export interface RuleCheck {
  id: string;
  label: string;
  pass: boolean;
  value: string;
  threshold: string;
  /** 0..1, how comfortably the rule is met (1 = clearly met). Feeds the 0-100 score. */
  score: number;
  reason: string;
}

export interface RuleInputs {
  pop: number;
  ev: number;
  maxLoss: number | null;
  rewardRisk: number | null;
  capital: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const usd = (x: number) => `${x < 0 ? "-" : ""}$${Math.abs(x).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export function checkRules(rules: UserRules, x: RuleInputs): RuleCheck[] {
  const limit = rules.accountSize * rules.maxRiskPct;
  const cap = rules.accountSize * rules.maxPositionPct;
  const lossOk = x.maxLoss !== null && x.maxLoss <= limit;
  return [
    {
      id: "pop", label: "Probability of profit", pass: x.pop >= rules.minPop,
      value: `${(x.pop * 100).toFixed(1)}%`, threshold: `≥ ${(rules.minPop * 100).toFixed(0)}%`,
      score: clamp01(rules.minPop > 0 ? x.pop / rules.minPop : 1),
      reason: x.pop >= rules.minPop ? "At or above your minimum." : "Below your minimum probability of profit.",
    },
    {
      id: "ev", label: "Expected value", pass: x.ev >= rules.minEv,
      value: usd(x.ev), threshold: `≥ ${usd(rules.minEv)}`,
      score: x.ev >= rules.minEv ? 1 : clamp01(1 + (x.ev - rules.minEv) / Math.max(1, x.maxLoss ?? limit)),
      reason: x.ev >= rules.minEv ? "Model average outcome meets your minimum." : "Model average outcome is below your minimum.",
    },
    {
      id: "loss", label: "Max loss vs account", pass: lossOk,
      value: x.maxLoss === null ? "unlimited" : `${usd(x.maxLoss)} (${((x.maxLoss / rules.accountSize) * 100).toFixed(2)}%)`,
      threshold: `≤ ${usd(limit)} (${(rules.maxRiskPct * 100).toFixed(1)}%)`,
      score: x.maxLoss === null ? 0 : clamp01(x.maxLoss > 0 ? limit / x.maxLoss : 1),
      reason: x.maxLoss === null ? "Undefined risk is never within a limit." : lossOk ? "Within your max risk per trade." : "Exceeds your max risk per trade.",
    },
    {
      id: "rr", label: "Reward to risk", pass: x.rewardRisk === null || x.rewardRisk >= rules.minRewardRisk,
      value: x.rewardRisk === null ? "unbounded" : `${x.rewardRisk.toFixed(2)} : 1`, threshold: `≥ ${rules.minRewardRisk.toFixed(2)} : 1`,
      score: x.rewardRisk === null ? 1 : clamp01(x.rewardRisk / rules.minRewardRisk),
      reason: x.rewardRisk === null || x.rewardRisk >= rules.minRewardRisk ? "Reward covers the risk by your ratio." : "Reward is small next to the risk.",
    },
    {
      id: "size", label: "Capital at risk vs position cap", pass: x.capital <= cap,
      value: usd(x.capital), threshold: `≤ ${usd(cap)} (${(rules.maxPositionPct * 100).toFixed(0)}%)`,
      score: clamp01(x.capital > 0 ? cap / x.capital : 1),
      reason: x.capital <= cap ? "Fits inside your position cap." : "Larger than your position cap.",
    },
  ];
}

/** 0-100: a passed rule counts fully; a missed rule counts at most half, scaled by how close it came. */
export function verdictScore(checks: RuleCheck[]): number {
  if (!checks.length) return 0;
  const total = checks.reduce((a, c) => a + (c.pass ? 1 : 0.5 * c.score), 0);
  return Math.round((100 * total) / checks.length);
}
