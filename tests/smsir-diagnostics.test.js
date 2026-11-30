"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {sendViaSmsIr} = require("../server/sms-providers");

const env = {
  TRANSIT_SMSIR_API_KEY:"fake-test-key",
  TRANSIT_SMSIR_TEMPLATE_ID:"488043",
  TRANSIT_SMSIR_PARAMETER:"CODE",
  TRANSIT_SMS_ENV:"production"
};
const samplePhone = "+989121234567";
const sampleOtp = "123456";

test("SMS.ir acceptance diagnostics do not expose phone, code or API key", async () => {
  const original = console.info;
  const logs=[];
  console.info = (...items) => logs.push(items.join(" "));
  try {
    await sendViaSmsIr(samplePhone,sampleOtp,{env,fetchFn:async (url, options) => {
      assert.equal(url,"https://api.sms.ir/v1/send/verify");
      const body=JSON.parse(options.body);
      assert.equal(body.templateId,488043);
      assert.equal(body.parameters[0].name,"CODE");
      return {ok:true,status:200,json:async()=>({status:1,data:{messageId:123456789}})};
    }});
  } finally {
    console.info = original;
  }
  assert.match(logs.join("\n"),/TRANSIT_SMSIR_ACCEPTED/);
  assert.match(logs.join("\n"),/deliveryConfirmed":false/);
  for (const secret of [samplePhone,sampleOtp,env.TRANSIT_SMSIR_API_KEY]) {
    assert.equal(logs.join("\n").includes(secret),false);
  }
});

test("SMS.ir rejected requests log only nonsecret status", async () => {
  const original=console.warn;
  const logs=[];
  console.warn=(...items)=>logs.push(items.join(" "));
  try {
    await assert.rejects(sendViaSmsIr(samplePhone,sampleOtp,{
      env,fetchFn:async()=>({ok:true,status:200,json:async()=>({status:0,message:"private-data",data:null})})
    }),/smsir_delivery_not_accepted/);
  } finally {
    console.warn=original;
  }
  assert.match(logs.join("\n"),/TRANSIT_SMSIR_REJECTED/);
  assert.equal(logs.join("\n").includes("private-data"),false);
});

test("SMS.ir HTTP failure emits HTTP status, not credentials", async () => {
  const original=console.warn;
  const logs=[];
  console.warn=(...items)=>logs.push(items.join(" "));
  try {
    await assert.rejects(sendViaSmsIr(samplePhone,sampleOtp,{
      env,fetchFn:async()=>({ok:false,status:403})
    }),/smsir_http_error/);
  } finally {
    console.warn=original;
  }
  assert.match(logs.join("\n"),/TRANSIT_SMSIR_HTTP_ERROR/);
  assert.match(logs.join("\n"),/403/);
  assert.equal(logs.join("\n").includes(env.TRANSIT_SMSIR_API_KEY),false);
});
