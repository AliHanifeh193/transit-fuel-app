"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {normalizeFxRows,deriveTomanSuggestions,ENDPOINT} = require("../server/fx-suggestions");
const rows = [
  {date:"2026-11-27",base:"USD",quote:"TRY",rate:40},
  {date:"2026-11-27",base:"USD",quote:"EUR",rate:0.8},
  {date:"2026-11-27",base:"USD",quote:"AZN",rate:1.7}
];
const now = new Date("2026-11-29T12:00:00Z");
test("read-only reference quotes require complete, fresh and positive USD pairs",()=>{
 const result=normalizeFxRows(rows,now);
 assert.equal(result.rates.TRY,40);
 assert.equal(result.dates.AZN,"2026-11-27");
 assert.match(ENDPOINT,/^https:\/\//);
 assert.throws(()=>normalizeFxRows(rows.slice(1),now),/incomplete_fx_feed/);
 assert.throws(()=>normalizeFxRows(rows.map(r=>({...r,date:"2026-10-01"})),now),/stale_fx_feed/);
 assert.throws(()=>normalizeFxRows(rows.map(r=>({...r,rate:-1})),now),/invalid_fx_feed/);
});
test("suggestions depend on user-entered USD toman anchor and do not mutate the feed",()=>{
 const fx=normalizeFxRows(rows,now);
 const copy=structuredClone(fx);
 const result=deriveTomanSuggestions(200000,fx);
 assert.deepEqual(result,{TRY:5000,EUR:250000,AZN:117647});
 assert.deepEqual(fx,copy);
 assert.throws(()=>deriveTomanSuggestions(0,fx),/invalid_usd_anchor/);
});
test("UI requires explicit confirmation before applying online proposals",()=>{
 const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
 const page=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
 const server=fs.readFileSync(path.join(__dirname,"../server/app.js"),"utf8");
 assert.match(page,/id="fxFetchButton"/);
 assert.match(page,/id="fxApplyButton" disabled/);
 assert.match(app,/window\.confirm\("نرخ‌های پیشنهادی/);
 assert.match(app,/state\.fxRateInfo =/);
 assert.match(app,/pendingFxSuggestion = null/);
 assert.match(server,/route === "\/api\/fx-reference"/);
 assert.match(server,/clean\.fxRateInfo =/);
});
