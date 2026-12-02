// Headline tags ported from trader-news/news.py. The tone tag is a keyword match for
// orientation only: it says what words a headline uses, not what a stock will do.

const TAG_RULES: [string, RegExp][] = [
  ["earnings", /\bearnings\b|\bresults\b|\bEPS\b|\bguidance\b|\bforecast\b/i],
  ["analyst", /\bupgrade[sd]?\b|\bdowngrade[sd]?\b|price target|\boutperform\b|\bunderperform\b/i],
  ["legal", /\blawsuit\b|\bsued\b|\bprobe\b|\binvestigation\b|\bSEC charges\b|\bantitrust\b|\bjudge\b|\bcourt\b/i],
  ["deal", /\bacqui(?:re|res|red|sition)\b|\bmerger\b|\bbuyout\b|\btakeover\b|\bdeal\b/i],
  ["capital", /\bdividend\b|\bbuyback\b|\brepurchase\b|\bstock split\b|\boffering\b/i],
  ["people", /\bCEO\b|\bCFO\b|\bresign|\bsteps down\b|\bappoint/i],
  ["risk", /\brecall\b|\bbankrupt|\bdefault\b|\bdelist|\bhack|\bbreach\b|\boutage\b/i],
  ["halt", /\bhalt(?:s|ed)?\b|\btrading (?:pause|suspen)/i],
  ["regulatory", /\bFDA\b|\bapproval\b|\bapproves\b|\bclinical\b|\bFTC\b|\bDOJ\b/i],
  ["macro", /\bFed\b|\bFOMC\b|\bCPI\b|\binflation\b|\bjobs report\b|\bpayrolls\b|\btariffs?\b|\bfutures\b/i],
];

export function tagHeadline(text: string): string[] {
  return TAG_RULES.filter(([, re]) => re.test(text)).map(([t]) => t);
}

const POS = /\b(beats?|surges?|soars?|jumps?|rall(?:y|ies)|record high|tops estimates|raises guidance|upgrade[sd]?|gains?|climbs?|rebounds?)\b/i;
const NEG = /\b(miss(?:es)?|plunges?|tumbles?|slumps?|falls?|drops?|sinks?|cuts guidance|downgrade[sd]?|lawsuit|recall|probe|loss(?:es)?|layoffs?|bankrupt\w*)\b/i;

export function toneOf(text: string): "positive" | "negative" | "neutral" {
  const p = POS.test(text);
  const n = NEG.test(text);
  if (p && !n) return "positive";
  if (n && !p) return "negative";
  return "neutral";
}
