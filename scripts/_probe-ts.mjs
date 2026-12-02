const UA = "Mozilla/5.0";
async function auth() {
  const fc = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
  const cookie = (fc.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie } });
  return { cookie, crumb: (await res.text()).trim() };
}
const a = await auth();
const p1 = Math.floor(Date.now()/1000) - 10*365*86400;
const p2 = Math.floor(Date.now()/1000);
const types = "quarterlyDilutedEPS,trailingDilutedEPS";
const url = `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/AAPL?type=${types}&period1=${p1}&period2=${p2}&crumb=${encodeURIComponent(a.crumb)}`;
const r = await fetch(url, { headers: { "User-Agent": UA, Cookie: a.cookie, Accept: "application/json" } });
const j = await r.json();
console.log("status", r.status);
const series = j?.timeseries?.result || [];
console.log("series count", series.length);
for (const s of series.slice(0,4)) {
  const meta = s.meta;
  const vals = s[meta?.type?.[0] || Object.keys(s).find(k=>k!=="meta")] || s.quarterlyDilutedEPS || [];
  const key = Object.keys(s).find(k => k !== "meta");
  const arr = key ? s[key] : [];
  console.log(key, Array.isArray(arr) ? arr.length : typeof arr, Array.isArray(arr) ? JSON.stringify(arr.slice(0,2)) : "");
}
