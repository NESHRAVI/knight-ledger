const UA = "Mozilla/5.0";
async function auth() {
  const fc = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
  const cookie = (fc.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie } });
  const crumb = (await res.text()).trim();
  return { cookie, crumb };
}
const a = await auth();
const mods = "earningsHistory,incomeStatementHistoryQuarterly,earnings";
const url = "https://query2.finance.yahoo.com/v10/finance/quoteSummary/AAPL?modules=" + mods + "&crumb=" + encodeURIComponent(a.crumb);
const r = await fetch(url, { headers: { "User-Agent": UA, Cookie: a.cookie, Accept: "application/json" } });
const j = await r.json();
const res = j.quoteSummary?.result?.[0];
console.log("keys", Object.keys(res || {}));
console.log("earnHist", (res?.earningsHistory?.history || []).length);
const q = res?.incomeStatementHistoryQuarterly?.incomeStatementHistory || [];
console.log("incomeQ", q.length);
if (q[0]) console.log("sample", JSON.stringify({ endDate: q[0].endDate, dilutedEPS: q[0].dilutedEPS }));
const e = res?.earnings;
if (e?.earningsChart) console.log("chartQ", e.earningsChart.quarterly?.length, JSON.stringify(e.earningsChart.quarterly?.slice(0, 2)));
