"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {mkdtempSync,rmSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {createServer,openDatabase,insertUser}=require("../server/app");

test("browser administrator setup is unavailable on ordinary deployments",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"transit-browser-setup-")), filename=join(dir,"test.sqlite");
  const db=openDatabase(filename);
  insertUser(db,{username:"transit-admin",name:"Admin",role:"admin",password:"old-admin-password-123"});
  db.close();
  const origin="http://localhost:8112";
  const server=createServer({filename,origin,secure:false,authMode:"password"});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true});});
  const base="http://127.0.0.1:"+server.address().port;
  const page=await fetch(base+"/manager-setup.html");
  assert.equal(page.status,404,"one-time setup page must not be publicly available");
  const js=await fetch(base+"/manager-setup.js");
  assert.equal(js.status,404,"one-time setup JavaScript must not be publicly available");
  const post=await fetch(base+"/api/local-admin-setup",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({token:"0".repeat(64),password:"new-admin-password-123",confirm:"new-admin-password-123"})});
  assert.equal(post.status,404,"setup API must not be accessible outside isolated opt-in sandbox");
  const login=await fetch(base+"/api/login",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({username:"transit-admin",password:"old-admin-password-123"})});
  assert.equal(login.status,200,"existing password remains unchanged");
});
