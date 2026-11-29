"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {validateAdjustments,calculateSettlement}=require("../server/settlement");
const adjustments={commissionToman:5000,bonusToman:1000,advanceToman:2000,deductionsToman:500};
test("Final driver payout needs explicit financial adjustments and independent approval",()=>{
 const result=calculateSettlement(39500,adjustments);
 assert.equal(result.preliminaryToman,39500);
 assert.equal(result.finalToman,43000);
 assert.deepEqual(validateAdjustments(adjustments),adjustments);
 for(const invalid of [null,{...adjustments,commissionToman:-1},{...adjustments,advanceToman:NaN},
  {...adjustments,bonusToman:"1000"},{...adjustments,deductionsToman:0.25}]){
  assert.throws(()=>validateAdjustments(invalid),/invalid_settlement_adjustments/);
 }
});
test("Manager approves; accounting reviews and records payment; driver sees final only after settlement",()=>{
 const server=fs.readFileSync(path.join(__dirname,"../server/app.js"),"utf8");
 const ui=fs.readFileSync(path.join(__dirname,"../company.js"),"utf8");
 assert.match(server,/approve: \["reviewed","approved","admin"\]/);
 assert.match(server,/settle: \["approved","settled","accounting"\]/);
 assert.match(server,/review: \["submitted","reviewed","accounting"\]/);
 assert.match(server,/if \(viewerRole === "driver"\) delete exposedTotals\.netPayoutToman/);
 assert.match(ui,/در انتظار بازبینی، کارمزد و تأیید مدیر/);
 assert.match(ui,/خالص دریافتی نهایی راننده:/);
 assert.match(ui,/کارمزد راننده \(تومان\)/);
});
