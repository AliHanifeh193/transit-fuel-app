"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {normalizeFxRows,ENDPOINT}=require("../server/fx-suggestions");
const now=new Date("2026-11-29T13:00:00Z");
const items=["usd","try","eur","azn"].map((id,i)=>({
 id,family:"currency",unit:"IRT",price:[300000,5900,330000,176000][i],
 updated_utc:"2026-11-29T12:30:00",stale:false
}));
const payload={api:"nerkhara/v1",items};
test("Iranian free-market response must contain fresh toman prices for all four currencies",()=>{
 const data=normalizeFxRows(payload,now);
 assert.deepEqual(data.rates,{USD:300000,TRY:5900,EUR:330000,AZN:176000});
 assert.equal(data.unit,"IRT");
 assert.match(ENDPOINT,/^https:\/\/nerkhara\.com\/api\/v1\/latest\.json$/);
 assert.throws(()=>normalizeFxRows({api:"nerkhara/v1",items:items.slice(1)},now),/incomplete_fx_feed/);
 assert.throws(()=>normalizeFxRows({api:"nerkhara/v1",items:items.map(i=>({...i,stale:true}))},now),/invalid_fx_feed/);
 assert.throws(()=>normalizeFxRows({api:"nerkhara/v1",items:items.map(i=>({...i,unit:"IRR"}))},now),/invalid_fx_feed/);
 assert.throws(()=>normalizeFxRows(payload,new Date("2026-11-30T13:00:00Z")),/stale_fx_feed/);
});
test("users explicitly approve market prices before local draft changes",()=>{
 const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
 const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
 const server=fs.readFileSync(path.join(__dirname,"../server/app.js"),"utf8");
 assert.match(html,/id="fxFetchButton"/);
 assert.match(html,/id="fxApplyButton" disabled/);
 assert.match(app,/window\.confirm\("چهار نرخ پیشنهادی بازار آزاد/);
 assert.match(app,/pendingFxSuggestion=null/);
 assert.match(app,/state\.fxRateInfo=/);
 assert.match(server,/route === "\/api\/fx-reference"/);
 assert.match(server,/clean\.fxRateInfo=/);
});
