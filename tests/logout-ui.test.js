"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const root=join(__dirname,"..");
test("workspace exposes explicit logout and revokes server session before navigating",()=>{
  const client=readFileSync(join(root,"company.js"),"utf8");
  assert.match(client,/button\("خروج از پنل"/);
  assert.match(client,/await api\("logout", "POST"\)/);
  assert.match(client,/window\.location\.replace\("\.\/manager-login\.html"\)/);
  const server=readFileSync(join(root,"server","app.js"),"utf8");
  assert.match(server,/route === "\/api\/logout"/);
  assert.match(server,/DELETE FROM sessions WHERE token=\?/);
  const html=readFileSync(join(root,"index.html"),"utf8");
  assert.match(html,/\.company-logout-button/);
});
