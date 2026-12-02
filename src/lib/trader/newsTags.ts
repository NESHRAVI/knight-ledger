/**
 * Headline topic tags in the spirit of day-trader-skill trader-news
 * (earnings, analyst, deal, halt, regulatory, macro…). Informational only.
 */

export type NewsTopic =
  | "earnings"
  | "analyst"
  | "deal"
  | "legal"
  | "people"
  | "halt"
  | "regulatory"
  | "macro"
  | "capital"
  | "risk";

const RULES: { topic: NewsTopic; words: string[] }[] = [
  { topic: "earnings", words: ["earnings", "eps", "revenue", "guidance", "beat", "miss", "quarter", "q1", "q2", "q3", "q4", "results"] },
  { topic: "analyst", words: ["upgrade", "downgrade", "initiates", "price target", "overweight", "underweight", "outperform", "analyst"] },
  { topic: "deal", words: ["acquire", "acquisition", "merger", "buyout", "takeover", "deal", "bids", "spin-off"] },
  { topic: "legal", words: ["lawsuit", "sues", "sued", "settlement", "probe", "investigation", "fraud", "antitrust"] },
  { topic: "people", words: ["ceo", "cfo", "resigns", "appointed", "hire", "layoffs", "workforce"] },
  { topic: "halt", words: ["halt", "halted", "resume trading", "circuit breaker"] },
  { topic: "regulatory", words: ["sec", "fda", "ftc", "doj", "approved", "approval", "ban", "regulation"] },
  { topic: "macro", words: ["fed", "cpi", "inflation", "jobs", "treasury", "rate cut", "fomc", "gdp"] },
  { topic: "capital", words: ["offering", "buyback", "dividend", "ipo", "debt", "raise", "financing"] },
  { topic: "risk", words: ["bankruptcy", "default", "impairment", "recall", "cyber", "breach", "delist"] },
];

export function tagTopics(title: string): NewsTopic[] {
  const t = title.toLowerCase();
  const found: NewsTopic[] = [];
  for (const r of RULES) {
    if (r.words.some((w) => t.includes(w))) found.push(r.topic);
  }
  return found.slice(0, 3);
}

export const TOPIC_LABEL: Record<NewsTopic, string> = {
  earnings: "Earnings",
  analyst: "Analyst",
  deal: "Deal",
  legal: "Legal",
  people: "People",
  halt: "Halt",
  regulatory: "Regulatory",
  macro: "Macro",
  capital: "Capital",
  risk: "Risk",
};
