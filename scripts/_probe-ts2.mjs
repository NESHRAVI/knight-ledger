const UA = "Mozilla/5.0";
async function auth() {
  const fc = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
  const cookie = (fc.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie } });
  return { cookie, crumb: (await res.text()).trim() };
}
const a = await auth();
const p1 = Math.floor(Date.now()/1000) - 15*365*86400;
const p2 = Math.floor(Date.now()/1000);
const url = `https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/AAPL?symbol=AAPL&type=quarterlyDilutedEPS&period1=${p1}&period2=${p2}&crumb=${encodeURIComponent(a.crumb)}`;
const r = await fetch(url, { headers: { "User-Agent": UA, Cookie: a.cookie, Accept: "application/json" } });
const j = await r.json();
const s = j?.timeseries?.result?.[0];
console.log(JSON.stringify(s, null, 2).slice(0, 2500));
