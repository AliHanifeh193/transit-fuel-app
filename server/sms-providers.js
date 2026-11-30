"use strict";

/**
 * Production SMS dispatch: Iranian phone numbers use SMS.ir verification templates;
 * Turkish phones use a separately configured HTTPS gateway.
 * Never embed vendor credentials or OTPs in browser-visible code/logs.
 */

function assertSmsSettings(env = process.env) {
  const apiKey = env.TRANSIT_SMSIR_API_KEY;
  const templateId = Number(env.TRANSIT_SMSIR_TEMPLATE_ID);
  const param = env.TRANSIT_SMSIR_PARAMETER || "Code";
  if (typeof apiKey !== "string" || !apiKey.trim()
      || !Number.isSafeInteger(templateId) || templateId <= 0
      || !/^[A-Za-z][A-Za-z0-9_]{0,49}$/.test(param)) {
    throw Error("smsir_not_configured");
  }
  // Sandbox template 123456 must only run with an explicitly declared test environment.
  // Rejecting it by default prevents accidental activation on a real installation.
  if (templateId === 123456 && env.TRANSIT_SMS_ENV !== "sandbox") {
    throw Error("smsir_sandbox_requires_explicit_mode");
  }
  if (env.TRANSIT_SMS_ENV === "sandbox" && templateId !== 123456) {
    throw Error("smsir_sandbox_template_mismatch");
  }
  // Turkey is intentionally independent. Never silently send Turkish OTPs to SMS.ir.
  return {apiKey, templateId, param};
}

async function withTimeout(fetchFn, url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    return await fetchFn(url, {...options, signal:controller.signal, redirect:"error"});
  } finally { clearTimeout(timeout); }
}

async function sendViaSmsIr(phone, code, {env=process.env, fetchFn=fetch} = {}) {
  if (!/^\+989\d{9}$/.test(phone) || !/^\d{6}$/.test(code)) throw Error("smsir_invalid_recipient");
  const {apiKey, templateId, param} = assertSmsSettings(env);
  const response = await withTimeout(fetchFn, "https://api.sms.ir/v1/send/verify", {
    method:"POST",
    headers:{"Content-Type":"application/json","Accept":"application/json","X-API-KEY":apiKey},
    body:JSON.stringify({
      mobile:phone.slice(3), // SMS.ir verify API expects 9xxxxxxxxx (without +98).
      templateId,
      parameters:[{name:param,value:code}]
    })
  });
  // Operational diagnostics: never log the phone number, OTP, API key or response body.
  // HTTP acceptance and provider acceptance do NOT guarantee handset delivery.
  if (!response.ok) {
    console.warn("TRANSIT_SMSIR_HTTP_ERROR", JSON.stringify({httpStatus:response.status}));
    throw Error("smsir_http_error");
  }
  const result = await response.json();
  if (Number(result?.status) !== 1 || !result?.data?.messageId) {
    const providerStatus = Number(result?.status);
    console.warn("TRANSIT_SMSIR_REJECTED", JSON.stringify({
      providerStatus:Number.isSafeInteger(providerStatus)?providerStatus:null
    }));
    throw Error("smsir_delivery_not_accepted");
  }
  console.info("TRANSIT_SMSIR_ACCEPTED", JSON.stringify({
    messageId:String(result.data.messageId).slice(0,64),
    deliveryConfirmed:false
  }));
}

function assertBulkSmsSettings(env = process.env) {
  const apiKey = env.TRANSIT_SMSIR_API_KEY;
  const line = env.TRANSIT_SMSIR_LINE_NUMBER;
  const siteUrl = env.TRANSIT_PUBLIC_SITE_URL;
  if (typeof apiKey !== "string" || !apiKey.trim()
      || typeof line !== "string" || !/^[0-9]{4,20}$/.test(line)
      || typeof siteUrl !== "string" || !/^https:\/\/[A-Za-z0-9.-]+(?::443)?(?:\/[A-Za-z0-9._~/-]*)?$/.test(siteUrl)
      || siteUrl.length > 180) throw Error("smsir_bulk_not_configured");
  return {apiKey, line, siteUrl};
}

async function sendViaSmsIrBulk(phone, code, {env=process.env, fetchFn=fetch} = {}) {
  if (!/^\+989\d{9}$/.test(phone) || !/^\d{6}$/.test(code)) throw Error("smsir_invalid_recipient");
  const {apiKey, line, siteUrl} = assertBulkSmsSettings(env);
  const text = "Transit Fuel\nکد ورود: " + code + "\nاعتبار: ۳ دقیقه\n" + siteUrl;
  const response = await withTimeout(fetchFn, "https://api.sms.ir/v1/send/bulk", {
    method: "POST",
    headers: {"Content-Type":"application/json","Accept":"application/json","X-API-KEY":apiKey},
    body: JSON.stringify({lineNumber:Number(line), messageText:text, mobiles:["0" + phone.slice(3)]})
  });
  if (!response.ok) throw Error("smsir_http_error");
  const result = await response.json();
  if (Number(result?.status) !== 1 || !result?.data?.packId
    || !Array.isArray(result.data.messageIds) || !Number.isSafeInteger(result.data.messageIds[0])
    || result.data.messageIds[0] <= 0) throw Error("smsir_delivery_not_accepted");
}

async function sendViaTurkeyGateway(phone, code, {env=process.env, fetchFn=fetch} = {}) {
  if (!/^\+905\d{9}$/.test(phone) || !/^\d{6}$/.test(code)) throw Error("turkey_invalid_recipient");
  const url = env.TRANSIT_TURKEY_SMS_WEBHOOK_URL;
  const secret = env.TRANSIT_TURKEY_SMS_WEBHOOK_TOKEN;
  if (!url || !secret || !/^https:\/\//i.test(url)) throw Error("turkey_sms_not_configured");
  const response = await withTimeout(fetchFn, url, {
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+secret},
    body:JSON.stringify({to:phone,template:"transit-login",code,ttlSeconds:180})
  });
  if (!response.ok) throw Error("turkey_sms_unavailable");
}

async function providerSms(phone, code, options) {
  if (phone.startsWith("+98")) {
    const env=options?.env || process.env;
    return env.TRANSIT_SMSIR_SEND_MODE === "bulk"
      ? sendViaSmsIrBulk(phone,code,options)
      : sendViaSmsIr(phone,code,options);
  }
  // Iran-only rollout: defer Turkish delivery until a separately approved gateway exists.
  if (phone.startsWith("+90") && (options?.env || process.env).TRANSIT_COUNTRY_SCOPE !== "iran-and-turkey") {
    throw Error("turkey_deferred");
  }
  if (phone.startsWith("+90")) return sendViaTurkeyGateway(phone,code,options);
  throw Error("sms_country_not_supported");
}

module.exports = {assertSmsSettings,assertBulkSmsSettings,sendViaSmsIr,sendViaSmsIrBulk,sendViaTurkeyGateway,providerSms};
