"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const root=join(__dirname,"..");
test("each company role has its own focused dashboard sections",()=>{
 const client=readFileSync(join(root,"company.js"),"utf8");
 const html=readFileSync(join(root,"index.html"),"utf8");
 assert.match(client,/role === "admin"\s*\? \[\["users","👥 کاربران و ناوگان"/);
 assert.match(client,/role === "accounting"\s*\? \[\["trips","💳 بررسی و تسویه"/);
 assert.match(client,/: \[\["send","🚛 ارسال سفر"/);
 assert.match(client,/body\.classList\.toggle\("company-focused"/);
 assert.match(client,/companyPanel\.nextElementSibling !== tankPanel/);
 assert.match(client,/panel\.hidden = name !== key/);
 assert.match(html,/body\.company-focused \.container > :not\(\.top-header\):not\(#companyPanel\)/);
 assert.match(html,/\.company-role-panel\[hidden\]/);
 assert.match(client,/button\("خروج از پنل", logoutFromPanel\)/);
});

test("guest entry is compact and preserves the optional same-window calculator",()=>{
 const client=readFileSync(join(root,"company.js"),"utf8");
 const html=readFileSync(join(root,"index.html"),"utf8");
 assert.match(client,/classList\.toggle\("company-guest", !role\)/);
 assert.match(client,/classList\.toggle\("company-guest-calculator"\)/);
 assert.match(client,/guestActions\.hidden = Boolean\(role\)/);
 assert.match(html,/id="companyGuestCalculator"/);
 assert.match(html,/body\.company-guest:not\(\.company-guest-calculator\)/);
 assert.match(html,/id="companyGuestActions"/);
});

test("initial HTML defaults to compact guest entry before JavaScript storage initialization",()=>{
 const html=readFileSync(join(root,"index.html"),"utf8");
 assert.match(html,/<body class="company-guest ud-shell">/);
 assert.match(html,/body\.company-guest:not\(\.company-guest-calculator\) \.container/);
});

test("legacy page sections outside container stay hidden in guest and staff dashboards",()=>{
 const html=readFileSync(join(root,"index.html"),"utf8");
 assert.ok(html.includes("body.company-guest:not(.company-guest-calculator) > [data-app-section]"));
 assert.ok(html.includes("body.company-focused > [data-app-section]"));
 assert.ok(html.includes("body.company-guest:not(.company-guest-calculator) > .bottom-bar"));
});

test("approved dashboard cards use existing application sections and access controls",()=>{
 const html=readFileSync(join(root,"index.html"),"utf8");
 const nav=readFileSync(join(root,"unified-dashboard.js"),"utf8");
 const company=readFileSync(join(root,"company.js"),"utf8");
 for(const section of ["dashboard","drivers","trips","accounting","fleet","reports","company","settings"])
   assert.ok(html.includes('data-ud-card="'+section+'"'));
 assert.match(html,/unified-dashboard\.js/);
 assert.match(nav,/show\(companyPanel\)/);
 assert.match(nav,/show\(sectionCards\[0\]\)/);
 assert.match(nav,/show\(bottom\)/);
 assert.match(company,/transit-select-company-tab/);
 assert.match(company,/allowed\.includes\(event\.detail\?\.tab\)/);
});
