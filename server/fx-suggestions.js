"use strict";

const CURRENCIES = Object.freeze(["TRY", "EUR", "AZN"]);
const SOURCE = "Frankfurter reference rates (api.frankfurter.dev/v2)";
const ENDPOINT = "https://api.frankfurter.dev/v2/rates?base=usd&quotes=try,eur,azn";

function normalizeFxRows(rows, today = new Date()) {
  if (!Array.isArray(rows)) throw Error("invalid_fx_feed");
  const rates = {}, dates = {};
  for (const row of rows) {
    if (!row || row.base !== "USD" || !CURRENCIES.includes(row.quote)) continue;
    if (!(typeof row.rate === "number" && Number.isFinite(row.rate) && row.rate > 0 && row.rate < 1e7)
        || !/^\d{4}-\d{2}-\d{2}$/.test(row.date || "")
        || !Number.isFinite(Date.parse(row.date + "T00:00:00Z"))) throw Error("invalid_fx_feed");
    const age = today.getTime() - Date.parse(row.date + "T00:00:00Z");
    if (age < -2 * 86400000 || age > 7 * 86400000) throw Error("stale_fx_feed");
    if (Object.hasOwn(rates, row.quote)) throw Error("invalid_fx_feed");
    rates[row.quote] = row.rate;
    dates[row.quote] = row.date;
  }
  if (CURRENCIES.some(key => !rates[key])) throw Error("incomplete_fx_feed");
  return {base:"USD", rates, dates, source:SOURCE};
}

function deriveTomanSuggestions(usdToman, quotes) {
  if (!(typeof usdToman === "number" && Number.isFinite(usdToman) && usdToman > 0 && usdToman <= 1e12))
    throw Error("invalid_usd_anchor");
  const data = quotes.rates;
  if (!data || CURRENCIES.some(key => !(Number.isFinite(data[key]) && data[key] > 0))) throw Error("invalid_fx_feed");
  // 1 USD = q units of quote currency; 1 quote unit = USD anchor / q tomans.
  return Object.fromEntries(CURRENCIES.map(key => [key, Math.round(usdToman / data[key])]));
}
module.exports = {ENDPOINT, SOURCE, CURRENCIES, normalizeFxRows, deriveTomanSuggestions};
