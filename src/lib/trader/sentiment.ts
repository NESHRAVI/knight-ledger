/**
 * Educational headline tone tag (informational only). A small keyword lexicon, in the spirit of the
 * trader-news tagger; it reads words, not markets, and is wrong often.
 */
import type { Sentiment } from "@/types/market";

const POSITIVE = ["beat", "beats", "surge", "surges", "soar", "soars", "jump", "jumps", "rally", "rallies", "record", "upgrade", "upgraded", "raises", "raised", "tops", "gain", "gains", "strong", "growth", "outperform", "bullish", "approval", "approved", "wins", "profit"];
const NEGATIVE = ["miss", "misses", "plunge", "plunges", "fall", "falls", "drop", "drops", "slump", "downgrade", "downgraded", "cuts", "cut", "lawsuit", "probe", "recall", "weak", "loss", "losses", "bearish", "warns", "warning", "layoffs", "decline", "declines", "fraud", "sinks", "tumbles"];

export function tagSentiment(title: string): Sentiment {
  const words = title.toLowerCase().match(/[a-z]+/g) ?? [];
  let score = 0;
  for (const w of words) {
    if (POSITIVE.includes(w)) score++;
    if (NEGATIVE.includes(w)) score--;
  }
  return score > 0 ? "positive" : score < 0 ? "negative" : "neutral";
}
