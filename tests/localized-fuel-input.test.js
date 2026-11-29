"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {parseNumber, amount, calculate} = require("../calculations");

test("Persian, Arabic and English digits share a safe numeric interpretation",()=>{
  for(const input of ["۱۰۰۰","١٠٠٠","1000","۱٬۰۰۰","1,000","۱ ۰۰۰","۱۰۰۰ لیتر","1000 liter","۱٬۰۰۰ تومان"]){
    assert.equal(parseNumber(input),1000, input);
    assert.equal(amount(input),1000,input);
  }
  assert.equal(parseNumber("۲۴٫۵"),24.5);
  assert.equal(parseNumber("٢٤.٥"),24.5);
  assert.equal(parseNumber("2,5"),2.5);
  assert.equal(parseNumber("۱۲۳٬۴۵۶٫۷۵"),123456.75);
  for(const bad of ["1,2,3","12,34,567","۸۵۳xyz","۱۰-۲۰","−۱","۱۰۰۰ دلار اضافه","1e10","NaN","Infinity"]){
    assert.equal(Number.isNaN(parseNumber(bad)),true,bad);
  }
});
test("fuel calculation with mixed language entry has correct 853 consumed and quota deficit",()=>{
  const metrics=calculate({
    initialFuel:"۱٬۰۰۰ لیتر", companyQuota:"٦٠٠",fuelSellPriceTry:"۴۰",
    outboundKm:"۱٬۲۰۰",outboundRate:"۳۴",returnKm:"١١٠٠",returnRate:"۳۵",
    emptyKm:"۲۰۰",emptyRate:"۲۵",idleFuel:"۱۰",
    rates:{TRY:6000}
  });
  assert.equal(metrics.outboundFuel,408);
  assert.equal(metrics.returnFuel,385);
  assert.equal(metrics.emptyFuel,50);
  assert.equal(metrics.totalConsumed,853);
  assert.equal(metrics.remainingFuel,147);
  assert.equal(metrics.companySurplus,-253);
  assert.equal(metrics.sellableCompanyLiters,0);
  assert.equal(metrics.effectivePersonalLiters,147);
});
test("border purchases and fines stay separate from driver expenses and settlement",()=>{
  const metrics=calculate({
    initialFuel:1000,companyQuota:600,fuelSellPriceTry:40,
    outboundKm:1200,outboundRate:34,returnKm:1100,returnRate:35,
    emptyKm:200,emptyRate:25,idleFuel:10,
    rates:{TRY:6000,USD:200000,EUR:220000,AZN:120000},
    borderFuelItems:[
      {type:"FINE",zone:"FOREIGN",currency:"TRY",amount:"۱۰۰"},
      {type:"PURCHASE",zone:"IRAN",currency:"EUR",amount:"۱۰"}
    ],
    tripExpenses:[
      {scope:"OUTSIDE_IRAN",currency:"TRY",amount:"۲۵"},
      {scope:"INSIDE_IRAN",currency:"IRT",amount:"۴۰٬۰۰۰"}
    ]
  });
  assert.equal(metrics.borderCostsToman,2_800_000);
  assert.equal(metrics.totalExpensesToman,190_000);
  assert.equal(metrics.personalValueToman,35_280_000);
  assert.equal(metrics.netPayoutToman,35_090_000);
  assert.equal(metrics.companyValueToman,0);
});
test("numeric entry UI accepts localized input but warns instead of silently converting invalid text",()=>{
  const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
  const html=fs.readFileSync(path.join(__dirname,"../index.html"),"utf8");
  assert.match(app,/function validateNumericEntryFields/);
  assert.match(app,/if \(!readFormIntoState\(\)\) return/);
  assert.match(app,/کسری مصرف نسبت به سهمیه شرکت/);
  assert.match(app,/parseNumber\(event\.target\.value\)/);
  assert.match(html,/id="numericEntryWarning"/);
  const nav=fs.readFileSync(path.join(__dirname,"../unified-dashboard.js"),"utf8");
  assert.match(nav,/show\(sectionCards\[3\]\); \/\/ Border fuel purchases and fines/);
  assert.match(nav,/show\(sectionCards\[4\]\); \/\/ Domestic and foreign trip expenses/);
  for(const id of ["initialFuel","companyQuota","outboundKm","returnKm","bfAmount","bfLiters","expAmount","rateTRY"]){
    assert.match(html,new RegExp('id="'+id+'" type="text" inputmode="decimal"'));
  }
});
