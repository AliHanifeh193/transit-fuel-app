"use strict";
(()=>{
  const form=document.getElementById("setup"),status=document.getElementById("status");
  const password=document.getElementById("password"),confirm=document.getElementById("confirm"),show=document.getElementById("show");
  const token=new URLSearchParams(location.hash.slice(1)).get("token");
  history.replaceState(null,"",location.pathname);
  const authorized=typeof token==="string"&&/^[a-f0-9]{64}$/.test(token);
  if(!authorized){status.textContent="پیوند خصوصی تنظیم رمز معتبر نیست. باید پیوند جدید را از پنجره موتور کپی کنید.";form.hidden=true;return;}
  show.addEventListener("change",()=>{password.type=confirm.type=show.checked?"text":"password";});
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(password.value!==confirm.value){status.textContent="تکرار رمز با رمز جدید یکسان نیست.";return;}
    if(!/^[\x21-\x7e]{12,128}$/.test(password.value)){status.textContent="رمز باید ۱۲ تا ۱۲۸ نویسه انگلیسی قابل چاپ و بدون فاصله باشد.";return;}
    const button=form.querySelector("button[type=submit]");
    button.disabled=true;status.textContent="در حال ساخت نسخه پشتیبان و ثبت رمز...";
    try{
      const res=await fetch("/api/local-admin-setup",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",cache:"no-store",body:JSON.stringify({token,password:password.value,confirm:confirm.value})});
      const data=await res.json();
      if(!res.ok||!data.ok)throw Error(data.error||"unknown");
      password.value=confirm.value="";
      form.hidden=true;
      status.textContent="رمز مدیر ثبت شد و نسخه پشتیبان تهیه شد. اکنون صفحه ورود مدیریت را باز کنید.";
    }catch(err){status.textContent="ثبت انجام نشد ("+err.message+"). اگر پیوند منقضی شده، موتور را پس از فعال‌سازی مجدد تنظیم مرورگری راه‌اندازی کنید.";}
    finally{button.disabled=false;}
  });
})();