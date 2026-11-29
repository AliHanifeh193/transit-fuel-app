"use strict";
(() => {
  const fields = "initialFuel companyQuota extraOutboundFuel extraReturnFuel fuelSellPriceTry outboundKm outboundWeight outboundRate returnKm returnWeight returnRate emptyKm emptyRate idleFuel".split(" ");
  const currencies = ["IRT", "TRY", "USD", "EUR", "AZN"];
  // Numeric input accepts Western, Persian, and Arabic-Indic digits,
  // decimal separators, grouping marks, and optional recognised unit suffixes.
  // Invalid or ambiguous input is never silently treated as a financial amount.
  function parseNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) && value >= 0 && value <= 1e12 ? value : NaN;
    if (typeof value !== "string") return NaN;
    let raw = value.trim().replace(/[۰-۹٠-٩]/g, digit => {
      const point = digit.charCodeAt(0);
      return String(point >= 0x06F0 ? point - 0x06F0 : point - 0x0660);
    }).replace(/[−–]/g, "-").replace(/٫/g, ".").replace(/٬/g, ",");
    if (!raw) return 0;
    raw = raw.replace(/\s*(?:لیتر|تومان|ریال|لیر|دلار|یورو|مانات|کیلومتر|کیلو متر|تن|km|ltr|liter|litre|try|usd|eur|azn|irt)\s*$/iu, "").trim();
    // Commas separate thousands unless exactly one comma is between 1-2
    // decimal digits with no dot; then treat it as the decimal mark.
    const compact = raw.replace(/[\u00a0\u202f\s]/g, "");
    let normalized = compact;
    if (compact.includes(",")) {
      if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(compact)) normalized = compact.replace(/,/g, "");
      else if (/^\d+,\d{1,2}$/.test(compact)) normalized = compact.replace(",", ".");
      else return NaN;
    }
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return NaN;
    const number = Number(normalized);
    return Number.isFinite(number) && number >= 0 && number <= 1e12 ? number : NaN;
  }
  function amount(value) {
    const number = parseNumber(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  }
  function rate(state, currency) {
    if (currency === "IRT") return 1;
    return currencies.includes(currency) ? amount(state.rates?.[currency]) : 0;
  }
  function convert(state, value, currency) {
    return amount(value) * rate(state, currency);
  }
  function total(state, entries = []) {
    return entries.reduce((sum, entry) => sum + convert(state, entry.amount, entry.currency), 0);
  }
    function calculate(state) {
      state = {...state};
      for (const field of fields) state[field] = amount(state[field]);
      const outboundFuel = (state.outboundKm * state.outboundRate) / 100;
      const returnFuel = (state.returnKm * state.returnRate) / 100;
      const emptyFuel = (state.emptyKm * state.emptyRate) / 100;
      const idleFuel = state.idleFuel;
      const totalConsumed = outboundFuel + returnFuel + emptyFuel + idleFuel;

      const rawCompanyQuota = Number(state.companyQuota) || 0;
      const extraOutboundFuel = Math.max(0, Number(state.extraOutboundFuel) || 0);
      const extraReturnFuel = Math.max(0, Number(state.extraReturnFuel) || 0);
      const extraRouteFuel = extraOutboundFuel + extraReturnFuel;
      const effectiveCompanyQuota = Math.max(0, rawCompanyQuota - extraRouteFuel);

      const remainingFuel = state.initialFuel - totalConsumed;
      const personalQuota = Math.max(0, state.initialFuel - effectiveCompanyQuota);
      const companySurplus = effectiveCompanyQuota - totalConsumed;

      const sellableCompanyLiters = Math.max(0, Math.min(companySurplus, remainingFuel));
      const companyValueTry = sellableCompanyLiters * state.fuelSellPriceTry;
      const companyValueToman = convert(state, companyValueTry, "TRY");

      const effectivePersonalLiters = Math.max(0, remainingFuel - sellableCompanyLiters);
      const personalValueTry = effectivePersonalLiters * state.fuelSellPriceTry;
      const personalValueToman = convert(state, personalValueTry, "TRY");

      const totalRemainingValueToman = convert(state, Math.max(0, remainingFuel) * state.fuelSellPriceTry, "TRY");

      const totalExpensesToman = total(state, state.tripExpenses);
      const borderCostsToman = total(state, state.borderFuelItems);
      return {
        totalExpensesToman, borderCostsToman,
        netPayoutToman: personalValueToman - totalExpensesToman,
        outboundFuel,
        returnFuel,
        emptyFuel,
        idleFuel,
        totalConsumed,
        extraOutboundFuel,
        extraReturnFuel,
        extraRouteFuel,
        effectiveCompanyQuota,
        remainingFuel,
        personalQuota,
        companySurplus,
        sellableCompanyLiters,
        companyValueTry,
        companyValueToman,
        effectivePersonalLiters,
        personalValueTry,
        personalValueToman,
        totalRemainingValueToman
      };
    }


  const engine = { fields, currencies, parseNumber, amount, rate, convert, calculate };
  if (typeof module !== "undefined") module.exports = engine;
  else globalThis.TransitCalc = engine;
})();
