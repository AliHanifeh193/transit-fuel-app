"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
test("prelaunch website is standalone, truthful, and has privacy policy",()=>{
  const home=fs.readFileSync(path.join(root,"public-site/index.html"),"utf8");
  const privacy=fs.readFileSync(path.join(root,"public-site/privacy.html"),"utf8");
  assert.match(home,/lang="fa"/);
  assert.match(home,/در مرحله آماده‌سازی و آزمون/);
  assert.match(home,/privacy\.html/);
  assert.match(privacy,/حریم خصوصی/);
  assert.doesNotMatch(home,/<form\b|api[_-]?key|password/i);
  assert.doesNotMatch(home,/<script\b|<iframe\b/i);
});

test("independent public review pages provide linked about, services, contact and rules",()=>{
  const pages=["index.html","about.html","services.html","contact.html","terms.html","privacy.html"];
  const contents=Object.fromEntries(pages.map(name=>[name,fs.readFileSync(path.join(root,"public-site",name),"utf8")]));
  for(const [name,content] of Object.entries(contents)){
    assert.match(content,/lang="fa"/,name);
    assert.doesNotMatch(content,/<form\b|api[_-]?key|<iframe\b/i,name);
  }
  for(const target of ["about.html","services.html","contact.html","terms.html","privacy.html"]){
    assert.ok(contents["index.html"].includes('href="'+target+'"'),target);
  }
  assert.match(contents["about.html"],/https:\/\/heavydriver\.ir\//);
  assert.match(contents["index.html"],/https:\/\/heavydriver\.ir\//);
  assert.match(contents["terms.html"],/قوانین و شرایط استفاده/);
  assert.match(contents["contact.html"],/اطلاعات تماس و پشتیبانی/);
  assert.match(contents["contact.html"],/href="tel:\+989216950377"/);
  assert.match(contents["contact.html"],/۰۹۲۱۶۹۵۰۳۷۷/);
});
