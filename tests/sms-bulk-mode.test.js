"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {sendViaSmsIrBulk,assertBulkSmsSettings,providerSms}=require("../server/sms-providers");
const env={
 TRANSIT_SMSIR_API_KEY:"test-key-only",
 TRANSIT_SMSIR_SEND_MODE:"bulk",
 TRANSIT_SMSIR_LINE_NUMBER:"30001234",
 TRANSIT_PUBLIC_SITE_URL:"https://transit.example.com",
 TRANSIT_COUNTRY_SCOPE:"iran"
};
test("SMS.ir bulk OTP uses same API key with authorized line, not template",async()=>{
 const calls=[];
 const fetchFn=async(url,options)=>{
  calls.push({url,options});
  return {ok:true,json:async()=>({status:1,data:{packId:"cbd498eb-3997-4f9e-85c8-a8135a5fdc3a",messageIds:[34567]}})};
 };
 await providerSms("+989121234567","123456",{env,fetchFn});
 assert.equal(calls.length,1);
 assert.equal(calls[0].url,"https://api.sms.ir/v1/send/bulk");
 assert.equal(calls[0].options.headers["X-API-KEY"],"test-key-only");
 const body=JSON.parse(calls[0].options.body);
 assert.equal(body.lineNumber,30001234);
 assert.deepEqual(body.mobiles,["09121234567"]);
 assert.match(body.messageText,/123456/);
 assert.match(body.messageText,/https:\/\/transit\.example\.com/);
 assert.ok(!Object.hasOwn(body,"templateId"));
});
test("bulk mode fails closed without sender line and public HTTPS link",()=>{
 assert.throws(()=>assertBulkSmsSettings({...env, TRANSIT_SMSIR_LINE_NUMBER:""}),/smsir_bulk_not_configured/);
 assert.throws(()=>assertBulkSmsSettings({...env,TRANSIT_PUBLIC_SITE_URL:"http://127.0.0.1:8112"}),/smsir_bulk_not_configured/);
});
test("bulk sending rejects provider response without accepted pack ID",async()=>{
 await assert.rejects(()=>sendViaSmsIrBulk("+989121234567","123456",{
  env,fetchFn:async()=>({ok:true,json:async()=>({status:1,data:{}})})
 }),/smsir_delivery_not_accepted/);
});
test("Turkey remains separate and no SMS.ir fallback sends to Turkish numbers",async()=>{
 await assert.rejects(()=>providerSms("+905321234567","123456",{env}),/turkey_deferred/);
});
