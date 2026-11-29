"use strict";

// Settlement adjustments are proposed by accounting and require a separate
// administrator approval. No adjustment is part of the driver's trip payload.
const keys = Object.freeze(["commissionToman","bonusToman","advanceToman","deductionsToman"]);
function finiteMoney(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e12
    && Number.isInteger(value);
}
function validateAdjustments(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || keys.some(key => !finiteMoney(value[key]))) throw Error("invalid_settlement_adjustments");
  return Object.fromEntries(keys.map(key => [key,value[key]]));
}
function calculateSettlement(preliminaryToman, adjustments) {
  if (!Number.isFinite(preliminaryToman)) throw Error("invalid_preliminary_amount");
  const input = validateAdjustments(adjustments);
  const finalToman = Math.round(preliminaryToman + input.commissionToman +
    input.bonusToman - input.advanceToman - input.deductionsToman);
  if (!Number.isSafeInteger(finalToman) || Math.abs(finalToman) > 1e15) throw Error("invalid_final_amount");
  return {...input,preliminaryToman:Math.round(preliminaryToman),finalToman};
}
module.exports = {validateAdjustments,calculateSettlement,keys};
