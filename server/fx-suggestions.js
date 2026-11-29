"use strict";

const CURRENCIES = Object.freeze(["USD","TRY","EUR","AZN"]);
const SOURCE = "NerkhAra Tehran free market";
const ENDPOINT = "https://nerkhara.com/api/v1/latest.json";

function normalizeFxRows(payload, now = new Date()) {
  if (!payload || payload.api !== "nerkhara/v1" || !Array.isArray(payload.items)) throw Error("invalid_fx_feed");
  const rates = {},dates = {},updated = {};
  const mapping = {usd:"USD",try:"TRY",eur:"EUR",azn:"AZN"};
  for (const item of payload.items) {
    const key = mapping[item?.id];
    if (!key) continue;
    if (Object.hasOwn(rates,key)) throw Error("invalid_fx_feed");
    if (item.family !== "currency" || item.unit !== "IRT" || item.stale !== false
      || typeof item.price !== "number" || !Number.isFinite(item.price) || item.price <= 0 || item.price > 1e12
      || typeof item.updated_utc !== "string") throw Error("invalid_fx_feed");
    const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z)?$/.test(item.updated_utc)
      ? item.updated_utc.replace(/Z?$/, "Z") : "";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) throw Error("invalid_fx_feed");
    const age = now.getTime() - ms;
    if (age < -300000 || age > 3*60*60*1000) throw Error("stale_fx_feed");
    rates[key]=Math.round(item.price);
    dates[key]=iso.slice(0,10);
    updated[key]=iso;
  }
  if(CURRENCIES.some(key=>!rates[key])) throw Error("incomplete_fx_feed");
  return {base:"IRT",rates,dates,updated,source:SOURCE, unit:"IRT",priceType:"indicative_free_market"};
}
module.exports={ENDPOINT,SOURCE,CURRENCIES,normalizeFxRows};
