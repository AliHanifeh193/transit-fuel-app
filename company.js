"use strict";

(() => {
  const login = document.getElementById("companyLogin");
  const workspace = document.getElementById("companyWorkspace");
  const headerLogout = document.getElementById("companyHeaderLogout");
  const guestActions = document.getElementById("companyGuestActions");
  const guestCalculator = document.getElementById("companyGuestCalculator");
  const driverForm = document.getElementById("driverPhoneLogin");
  const otpForm = document.getElementById("companyOtp");
  const otpHint = document.getElementById("otpHint");
  const cancelOtp = document.getElementById("cancelOtp");
  const status = document.getElementById("companyStatus");
  let activeUser;
  let selectedWorkspaceTab = null;
  let authMode = "password";
  let pendingChallenge = null;
  let local = {};
  let ready = false;
  let syncing = false;
  let addingSubmission = false;
  const roles = {driver: "راننده", admin: "مدیر شرکت", accounting: "حسابداری"};
  const states = {submitted: "ارسال‌شده", reviewed: "بازبینی‌شده", rejected: "ردشده", approved: "تأییدشده", settled: "تسویه‌شده"};
  const errors = {
    invalid_credentials: "نام کاربری یا رمز عبور نادرست است",
    forbidden: "دسترسی مجاز نیست",
    trip_conflict: "نسخه سفر تغییر کرده است. وضعیت سرور را بررسی کنید. نسخه محلی حفظ شده است.",
    invalid_rate: "نرخ تمام ارزها باید مثبت باشد",
    sync_in_progress: "ارسال دیگری در حال انجام است. چند لحظه بعد دوباره تلاش کنید.",
    invalid_amount: "مقادیر سفر باید عدد معتبر و نامنفی باشند",
    invalid_password: "رمز عبور باید ۱۲ تا ۱۲۸ نویسه داشته باشد",
    invalid_vehicle: "وسیله نقلیه فعال نیست",
    try_later: "تلاش‌های ورود زیاد است. بعداً دوباره امتحان کنید.",
    invalid_phone: "شماره موبایل ایران یا ترکیه معتبر نیست.",
    invalid_otp: "کد نامعتبر یا منقضی شده است.",
    invalid_challenge: "درخواست تأیید نامعتبر است. دوباره کد بخواهید.",
    phone_required: "شماره موبایل این حساب ثبت نشده است. با مدیر سامانه تماس بگیرید.",
    sms_unavailable: "ارسال پیامک در حال حاضر در دسترس نیست.",
    driver_otp_only: "رانندگان باید از ورود پیامکی استفاده کنند."
  };

  function translate(text) { return window.TransitI18n?.t(text) || text; }
  function confirmLocalized(message) { return window.confirm(translate(message)); }
  for (const entries of [roles,states,errors]) {
    for (const key of Object.keys(entries)) entries[key] = translate(entries[key]);
  }

  function element(tag, value) {
    const node = document.createElement(tag);
    node.textContent = translate(value);
    return node;
  }

  async function api(route, method = "GET", data = {}) {
    const options = {method, cache: "no-store"};
    if (method !== "GET") {
      options.headers = {"Content-Type": "application/json"};
      options.body = JSON.stringify(data);
    }
    const response = await fetch("./api/" + route, options);
    const result = await response.json();
    if (!response.ok) throw Object.assign(Error(result.error), {status: response.status});
    return result;
  }

  function report(error) {
    status.textContent = errors[error.message] ||
      (error.status ? "عملیات انجام نشد (" + (error.message || error.status) + ")" :
        "ارتباط برقرار نشد. درخواست‌های ذخیره‌شده پس از اتصال دوباره ارسال می‌شوند.");
  }

  function button(label, action) {
    const node = element("button", label);
    node.className = "btn btn-ghost";
    node.type = "button";
    node.addEventListener("click", async () => {
      node.disabled = true;
      try { await action(); } catch (error) { report(error); }
      finally { node.disabled = false; }
    });
    return node;
  }

  function field(label, input) {
    const wrapper = element("label", translate(label) + " ");
    wrapper.append(input);
    return wrapper;
  }

  function input(type = "text", maxLength = 250) {
    const node = document.createElement("input");
    node.type = type;
    node.maxLength = maxLength;
    return node;
  }

  function select(options) {
    const node = document.createElement("select");
    for (const [value, label] of options) node.add(new Option(label, value));
    return node;
  }

  async function storeLocal(next) {
    if (!ready) throw Error("storage_unavailable");
    await TransitStorage.save({company: next});
    local = next;
  }

  async function synchronize() {
    if (syncing || addingSubmission || !activeUser || activeUser.role !== "driver") return;
    syncing = true;
    try {
      const pending = (local.pending || []).filter(entry => entry.userId === activeUser.id);
      for (const entry of pending) {
        try {
          await api("trips/" + entry.id, "PUT", entry.payload);
          await storeLocal({...local, pending: local.pending.filter(item => item.id !== entry.id)});
          status.textContent = "سفر در سامانه شرکت ثبت شد";
        } catch (error) {
          report(error);
          if (!error.status || error.status === 401 || error.status >= 500) break;
        }
      }
    } finally {
      syncing = false;
    }
  }

  async function submit(vehicle, existing) {
    if (!confirmLocalized("اطلاعات مالی، سوخت اضافی و تصاویر اسناد این سفر برای حسابداری شرکت ارسال شوند؟")) return;
    if (!readFormIntoState()) throw Error("invalid_amount");
    if ([...document.querySelectorAll('[data-numeric="true"][data-input="draft"]')].some(control => !Number.isFinite(TransitCalc.parseNumber(control.value)))) {
      throw Error("invalid_amount");
    }
    if (!vehicle) throw Error("invalid_vehicle");
    const id = existing?.id || crypto.randomUUID();
    const pending = local.pending || [];
    if (pending.some(entry => entry.id === id)) throw Error("trip_conflict");
    if (addingSubmission || syncing) throw Error("sync_in_progress");
    const data = structuredClone(state);
    addingSubmission = true;
    try {
      await storeLocal({...local, pending: [...pending, {id, userId: activeUser.id, payload: {
        vehicleId: vehicle, revision: existing?.revision || 0, data, requestedAt: new Date().toISOString()
      }}]});
    } finally { addingSubmission = false; }
    status.textContent = "سفر برای ارسال ذخیره شد";
    await refresh();
  }

  function financeBalanceNode(value, provisional = false) {
    const amount = Math.round(Number(value));
    const debt = amount < 0;
    const line = element("p", (debt ? "بدهی راننده: " : "خالص قابل پرداخت به راننده: ") +
      (debt ? "−" : "") + formatToman(Math.abs(amount)) +
      (provisional ? " (پیشنهادی، در انتظار تأیید و ثبت نهایی)" : ""));
    line.className = debt ? "company-balance-debt" : "company-balance-credit";
    line.style.color = debt ? "#f87171" : "#34d399";
    line.style.fontWeight = "800";
    line.setAttribute("data-balance-type", debt ? "debt" : "credit");
    return line;
  }

  function describeTrip(view, trip) {
    const settled = trip.status === "settled" && trip.settlement;
    const finance = trip.settlement;
    view.replaceChildren(
      element("h3", trip.data.tripTitle),
      element("p", "وضعیت پرونده: " + states[trip.status]),
      element("p", "تسویه نهایی: " + (settled ? "ثبت‌شده" : "در انتظار بررسی حسابداری، تأیید مدیر و ثبت تسویه")),
      element("p", "مصرف کل: " + formatNum(trip.totals.totalConsumed) + " لیتر"),
      element("p", "جمع خرید و جریمه مرزی: " + formatToman(trip.totals.borderCostsToman)),
      element("p", "جمع هزینه سفر: " + formatToman(trip.totals.totalExpensesToman))
    );
    if (settled) view.append(financeBalanceNode(finance.finalToman));
    else if (finance && activeUser.role !== "driver") view.append(financeBalanceNode(finance.finalToman, true));
    if (finance && (settled || activeUser.role !== "driver")) {
      const labels = [
        ["مانده محاسباتی اولیه",finance.preliminaryToman],
        ["کارمزد راننده (افزوده)",finance.commissionToman],
        ["پاداش و اضافه پرداختی",finance.bonusToman],
        ["علی‌الحساب پرداخت‌شده",finance.advanceToman],
        ["سایر کسورات",finance.deductionsToman]
      ];
      for (const [label,value] of labels)
        view.append(element("p",label+": "+formatToman(value)));

    } else if (activeUser.role !== "driver" && Number.isFinite(trip.totals.netPayoutToman)) {
      view.append(element("p","مانده محاسباتی اولیه (غیرقطعی): "+(trip.totals.netPayoutToman < 0 ? "−" : "")+formatToman(Math.abs(trip.totals.netPayoutToman))));
    }
    for (const [label,value] of [
      ["تاریخ شروع سفر",formatTripDate(trip.data.tripDate)],
      ["زمان ایجاد سفر",formatTimestamp(trip.createdAt)],
      ["زمان درخواست ارسال از دستگاه",formatTimestamp(trip.submissionRequestedAt)],
      ["زمان دریافت ارسال",formatTimestamp(trip.submittedAt)],
      ["زمان تأیید مدیر",formatTimestamp(trip.approvedAt)],
      ["زمان ثبت تسویه",formatTimestamp(trip.settledAt)]
    ]) if (value) view.append(element("p",label+" • "+value));
    for (const item of [...trip.data.borderFuelItems,...trip.data.tripExpenses]) {
      const row=element("p",(item.title || item.borderName)+" | "+item.amount+" "+item.currency);
      if (item.receiptImage) row.append(button("تصویر سند",()=>openImageModal(item.title,item.receiptImage)));
      view.append(row);
    }
    if (trip.note) view.append(element("p",trip.note));
    const role=activeUser.role;
    if (role === "accounting" && trip.status === "submitted") {
      const adjustments = {};
      const fields = [
        ["commissionToman","کارمزد راننده (تومان)"],
        ["bonusToman","پاداش یا افزایش دریافتی (تومان)"],
        ["advanceToman","علی‌الحساب پرداخت‌شده (تومان)"],
        ["deductionsToman","سایر کسورات (تومان)"]
      ];
      view.append(element("h4","تنظیم صورتحساب پیشنهادی حسابداری"));
      for (const [key,label] of fields) {
        const control=input("text",40);
        control.inputMode="decimal";
        control.value="0";
        adjustments[key]=control;
        view.append(field(label,control));
      }
      const note=input("text",1000);
      view.append(field("یادداشت بررسی حسابداری",note));
      view.append(button("ثبت بررسی و ارسال برای تأیید مدیر",async()=>{
        const values={};
        for (const [key,control] of Object.entries(adjustments)) {
          const value=TransitCalc.parseNumber(control.value);
          if(!Number.isSafeInteger(value) || value<0 || value>1e12) throw Error("invalid_amount");
          values[key]=value;
        }
        if(!confirmLocalized("صورتحساب پیشنهادی برای بررسی مدیر ثبت شود؟"))return;
        await api("trips/"+trip.id,"PATCH",{action:"review",revision:trip.revision,adjustments:values,note:note.value});
        await refresh();
      }));
    }
    if ((role === "admin" || role === "accounting") && trip.status === "reviewed") {
      const note=input("text",1000);
      view.append(field(role === "admin" ? "یادداشت مدیر" : "علت رد حسابداری",note));
      if(role === "admin")view.append(button("تأیید نهایی مدیر",async()=>{
        if(!confirmLocalized("صورتحساب بررسی‌شده را تأیید می‌کنید؟"))return;
        await api("trips/"+trip.id,"PATCH",{action:"approve",revision:trip.revision,note:note.value});
        await refresh();
      }));
      view.append(button("رد و بازگشت برای اصلاح",async()=>{
        if(!note.value.trim())throw Error("invalid_text");
        if(!confirmLocalized("پرونده برای اصلاح به راننده بازگردد؟"))return;
        await api("trips/"+trip.id,"PATCH",{action:"reject",revision:trip.revision,note:note.value});
        await refresh();
      }));
    }
    if(role === "accounting" && trip.status === "approved") {
      const note=input("text",1000);
      view.append(field("شماره پیگیری یا سند پرداخت",note));
      const debt = finance?.finalToman < 0;
      view.append(button(debt ? "ثبت بدهی نهایی راننده" : "ثبت پرداخت و نهایی کردن تسویه",async()=>{
        if(!note.value.trim())throw Error("invalid_text");
        if(!confirmLocalized(debt
          ? "مانده منفی به عنوان بدهی راننده ثبت و پرونده نهایی شود؟ این کار به معنی دریافت وجه نیست."
          : "پرداخت انجام شده و پرونده تسویه نهایی شود؟"))return;
        await api("trips/"+trip.id,"PATCH",{action:"settle",revision:trip.revision,note:note.value});
        await refresh();
      }));
    }
    if(role === "driver" && trip.status === "rejected") {
      view.append(button("بارگذاری برای اصلاح",()=>{
        if(!confirmLocalized("فرم محلی با نسخه ارسالی جایگزین شود؟"))return;
        state=normalizeDraft(trip.data);
        state.plateNo="";
        for(const entry of [...state.borderFuelItems,...state.tripExpenses])entry.id=crypto.randomUUID();
        editedArchiveId=null;
        populateFormFromState();persistCurrentState();renderAll();
      }),button("ارسال فرم اصلاح‌شده",()=>submit(trip.vehicle_id,trip)));
    }
  }

  async function administration(vehicles) {
    const section = element("section", "");
    section.className = "company-admin-panel";
    const controls = element("div", "");
    controls.className = "company-admin-controls";
    const username = input("text", 64), name = input("text", 120), password = input("password", 128);
    const role = select(Object.entries(roles)), phone = input("tel", 20);
    phone.placeholder = "+989121234567 / +905321234567";
    const plate = input("text", 100);
    const fleetControls = element("div", "");
    fleetControls.className = "company-fleet-controls";
    section.append(element("h3", "مدیریت کاربران و ناوگان"), element("h4", "ایجاد کاربر"));
    controls.append(
      field("نام کاربری", username), field("نام", name), field("رمز اولیه مدیر/حسابدار", password),
      field("نقش", role), field("شماره موبایل ثبت‌شده", phone),
      button("ایجاد کاربر", async () => {
        await api("users", "POST", {
           username: username.value, name: name.value, role: role.value, phone: phone.value,
           password: authMode === "sms" && role.value === "driver" ? crypto.randomUUID() : password.value
         });
        password.value = "";
        await refresh();
      }));
    fleetControls.append(field("پلاک", plate), button("ثبت خودرو", async () => {
      await api("vehicles", "POST", {plate: plate.value});
      await refresh();
    }));
    section.append(controls, element("h4", "ثبت خودرو"), fleetControls, element("h4", "کاربران و خودروهای ثبت‌شده"));
    const roster = element("div", "");
    roster.className = "company-admin-roster";
    for (const [resource, entries] of [["users", await api("users")], ["vehicles", vehicles]]) {
      for (const entry of entries) {
        const line = element("div", entry.plate || entry.name + " (" + roles[entry.role] + ")" +
           (entry.phone ? " | " + entry.phone : ""));
        line.className = "company-admin-roster-row";
        if (resource === "users" && entry.id !== activeUser.id) {
          const newPhone = input("tel", 20);
          newPhone.placeholder = "+989121234567 / +905321234567";
          line.append(field("اصلاح شماره", newPhone), button("ثبت شماره جدید", async () => {
            if (!confirmLocalized("شماره تلفن تغییر کند؟ تمام نشست‌های فعلی این کاربر خارج خواهند شد.")) return;
            await api("users/" + entry.id + "/phone", "PATCH", {phone: newPhone.value});
            await refresh();
          }));
        }
        if (entry.id !== activeUser.id) line.append(button(entry.active ? "غیرفعال" : "فعال", async () => {
          if (!confirmLocalized("وضعیت تغییر کند؟")) return;
          await api(resource + "/" + entry.id, "PATCH", {active: !entry.active});
          await refresh();
        }));
        roster.append(line);
      }
    }
    section.append(roster);
    const feedback = element("div", "");
    const feedbackActions = element("div", "");
    feedbackActions.className = "company-action-row";
    feedbackActions.append(button("صندوق بازخورد", async () => {
      feedback.replaceChildren(...(await api("feedback")).map(entry => element("p", entry.at + " | " + entry.message)));
    }));
    section.append(feedbackActions, feedback);
    return section;
  }

  async function logoutFromPanel() {
    if (!activeUser || !confirmLocalized("از حساب کاربری خارج شوید؟")) return;
    await api("logout", "POST");
    const previousRole = activeUser.role;
    activeUser = undefined;
    pendingChallenge = null;
    headerLogout.hidden = true;
    status.textContent = "";
    await refresh();
    if (previousRole === "admin" || previousRole === "accounting") {
      window.location.replace("./manager-login.html");
    }
  }
  headerLogout.addEventListener("click", async () => {
    headerLogout.disabled = true;
    try { await logoutFromPanel(); } catch (error) { report(error); }
    finally { headerLogout.disabled = false; }
  });

  guestCalculator.addEventListener("click", () => {
    if (document.body.classList.contains("ud-shell")) {
      window.dispatchEvent(new CustomEvent("transit-dashboard-select", {detail:{key:"trips"}}));
      return;
    }
    const expanded = document.body.classList.toggle("company-guest-calculator");
    guestCalculator.textContent = expanded ? "بستن محاسبه‌گر" : "نمایش محاسبه‌گر بدون ورود";
    guestCalculator.setAttribute("aria-expanded", String(expanded));
    if (expanded) document.getElementById("sectionNavBar")?.scrollIntoView({block:"start",behavior:"smooth"});
    else document.getElementById("companyPanel")?.scrollIntoView({block:"start",behavior:"smooth"});
  });

  function applyRoleLayout() {
    const role = activeUser?.role || "";
    document.body.classList.toggle("company-focused", role === "admin" || role === "accounting");
    document.body.classList.toggle("company-driver", role === "driver");
    document.body.classList.toggle("company-guest", !role);
    document.body.dataset.companyRole = role;
    window.dispatchEvent(new CustomEvent("transit-company-role", {detail:{role}}));
    guestActions.hidden = Boolean(role);
    if (role) document.body.classList.remove("company-guest-calculator");
    const companyPanel = document.getElementById("companyPanel");
    const tankPanel = document.querySelector(".container > .tank-panel");
    if (companyPanel && tankPanel && companyPanel.nextElementSibling !== tankPanel) {
      tankPanel.parentNode.insertBefore(companyPanel, tankPanel);
    }
  }

  async function refresh() {
    applyRoleLayout();
    headerLogout.hidden = !activeUser;
    workspace.hidden = !activeUser;
    login.hidden = Boolean(activeUser) || Boolean(pendingChallenge);
    driverForm.hidden = Boolean(activeUser) || authMode !== "sms" || Boolean(pendingChallenge);
    otpForm.hidden = Boolean(activeUser) || !pendingChallenge;
    if (!activeUser) { workspace.replaceChildren(); selectedWorkspaceTab=null; return; }
    await synchronize();
    let vehicles, trips;
    try {
      [vehicles, trips] = await Promise.all([api("vehicles"), api("trips")]);
      if (activeUser.role === "driver" && ready) {
        await storeLocal({...local, vehicles, owner: activeUser.id});
      }
    } catch (error) {
      report(error);
      if (error.status === 401) {
        activeUser = undefined;
        return refresh();
      }
      vehicles = local.owner === activeUser.id ? local.vehicles || [] : [];
      trips = [];
    }
    const role = activeUser.role;
    const heading = element("h3", activeUser.name + " | " + roles[role]);
    const toolbar = element("div", "");
    toolbar.className = "company-workspace-toolbar";
    const logoutButton = button("خروج از پنل", logoutFromPanel);
    logoutButton.classList.add("company-logout-button");
    toolbar.append(heading, button("به‌روزرسانی", refresh), logoutButton);
    workspace.replaceChildren(toolbar);

    const tabDefinitions = role === "admin"
      ? [["users","👥 کاربران و ناوگان"],["trips","🚛 سفرها"],["audit","📋 رویدادها"],["settings","⚙️ حساب و پیام"]]
      : role === "accounting"
        ? [["trips","💳 بررسی و تسویه"],["audit","📋 رویدادها"],["settings","⚙️ حساب و پیام"]]
        : [["send","🚛 ارسال سفر"],["trips","📂 سفرهای من"],["settings","⚙️ حساب و پیام"]];
    if (!tabDefinitions.some(([key]) => key === selectedWorkspaceTab)) selectedWorkspaceTab=tabDefinitions[0][0];

    const tabBar=element("nav","");
    tabBar.className="company-role-tabs";
    tabBar.setAttribute("aria-label","بخش‌های پنل "+roles[role]);
    const panels = new Map();
    const tabButtons = new Map();
    function selectTab(key) {
      selectedWorkspaceTab=key;
      for(const [name,panel] of panels) panel.hidden = name !== key;
      for(const [name,tab] of tabButtons) {
        const isCurrent=name===key;
        tab.setAttribute("aria-pressed",String(isCurrent));
        tab.classList.toggle("active",isCurrent);
      }
    }
    for(const [key,label] of tabDefinitions){
      const tab=button(label,()=>selectTab(key));
      tab.classList.add("company-role-tab");
      tabButtons.set(key,tab);tabBar.append(tab);
      const panel=element("section","");
      panel.className="company-role-panel";
      panel.dataset.roleTab=key;
      panel.hidden=key!==selectedWorkspaceTab;
      panels.set(key,panel);
    }
    workspace.append(tabBar,...panels.values());
    selectTab(selectedWorkspaceTab);

    const settings=panels.get("settings");
    const credentials=element("details","");
    credentials.className="company-password-details";
    const current=input("password",128),next=input("password",128);
    current.autocomplete="current-password";
    next.autocomplete="new-password";
    credentials.append(element("summary","تغییر رمز عبور"),field("رمز فعلی",current),field("رمز جدید",next),
      button("ذخیره رمز",async()=>{
        try{await api("password","POST",{current:current.value,next:next.value});}
        finally{current.value="";next.value="";}
        activeUser=undefined;
        status.textContent="رمز عبور تغییر کرد. دوباره وارد شوید.";
        await refresh();
      }));
    // Driver accounts normally use phone OTP. Preserve existing password tool for staff only.
    if (role !== "driver") settings.append(credentials);

    if(role==="driver"){
      const send=panels.get("send");
      send.append(element("h3","ارسال سفر جدید"));
      send.append(element("p","فرم محاسبات سفر در بخش‌های پایین صفحه قرار دارد. پس از تکمیل، از همین بخش سفر را ارسال کنید."));
      send.append(button("رفتن به فرم سفر",()=>{
        document.getElementById("sectionNavBar")?.scrollIntoView({behavior:"smooth",block:"start"});
      }));
      const vehicle=select(vehicles.filter(entry=>entry.active).map(row=>[row.id,row.plate]));
      send.append(field("خودرو",vehicle),button("ارسال سفر فعلی",()=>submit(vehicle.value)));
      for(const entry of (local.pending||[]).filter(item=>item.userId===activeUser.id)){
        const row=element("p","در صف ارسال: "+entry.payload.data.tripTitle);
        row.append(button("حذف از صف",async()=>{
          if(syncing||!confirmLocalized("درخواست از صف ارسال حذف شود؟"))return;
          await storeLocal({...local,pending:local.pending.filter(item=>item.id!==entry.id)});
          await refresh();
        }));
        send.append(row);
      }
    }
    if(role==="admin") panels.get("users").append(await administration(vehicles));

    const tripPanel=panels.get("trips");
    tripPanel.append(element("h3",role==="accounting"?"سفرهای در انتظار بررسی و تسویه":"فهرست سفرها"));
    const details=element("section","");
    for(const trip of trips){
      const label=[trip.plate,trip.driver,states[trip.status],formatTimestamp(trip.updated)].join(" | ");
      if(role==="admin") tripPanel.append(element("p",label));
      else tripPanel.append(button(label,async()=>describeTrip(details,await api("trips/"+trip.id))));
    }
    if(!trips.length)tripPanel.append(element("p","هنوز سفری برای نمایش وجود ندارد."));
    tripPanel.append(details);

    if(role!=="driver"){
      const auditPanel=panels.get("audit"), log=element("div","");
      let after=0;
      auditPanel.append(element("h3","رویدادهای حسابرسی"),
        button("نمایش رویدادهای حسابرسی",async()=>{
          for(const entry of await api("audit?after="+after)){
            log.append(element("p",[formatTimestamp(entry.at),entry.action,entry.entity,entry.note].join(" | ")));
            after=entry.id;
          }
        }),log);
    }
    const message=document.createElement("textarea");
    message.maxLength=4000;
    const messageBox=element("div","");
    messageBox.className="company-feedback-compose";
    messageBox.append(field("پیام برای شرکت",message),button("ارسال بازخورد",async()=>{
      await api("feedback","POST",{message:message.value});
      message.value="";
      status.textContent="بازخورد به شرکت ارسال شد";
    }));
    settings.append(messageBox);
  }

  document.addEventListener("transit-select-company-tab", event => {
    if (!activeUser) return;
    const allowed = activeUser.role === "admin"
      ? ["users", "trips", "audit", "settings"]
      : activeUser.role === "accounting"
        ? ["trips", "audit", "settings"]
        : ["send", "trips", "settings"];
    if (!allowed.includes(event.detail?.tab) || selectedWorkspaceTab === event.detail.tab) return;
    selectedWorkspaceTab = event.detail.tab;
    refresh().catch(report);
  });

  // Switch to the OTP step immediately after a successful first factor.
  // This must not rely on background storage synchronization or workspace refresh.
  function revealOtpStep(challenge, phoneMasked) {
    pendingChallenge = challenge;
    activeUser = undefined;
    login.hidden = true;
    driverForm.hidden = true;
    workspace.hidden = true;
    otpForm.hidden = false;
    otpForm.removeAttribute("hidden");
    otpForm.style.removeProperty("display");
    otpHint.textContent = "کد تأیید به " + phoneMasked + " ارسال شد؛ اعتبار: ۳ دقیقه";
    status.textContent = translate("برای تکمیل ورود مدیر یا حسابدار، کد پیامکی را وارد کنید.");
    requestAnimationFrame(() => {
      otpForm.scrollIntoView({block:"center",behavior:"smooth"});
      otpForm.elements.code?.focus({preventScroll:true});
    });
  }

  login.addEventListener("submit", async event => {
    event.preventDefault();
    const values = new FormData(login);
    login.querySelector("button").disabled = true;
    try {
      const result = await api("login", "POST", Object.fromEntries(values));
      login.reset();
      if (result.mfaRequired) {
        revealOtpStep(result.challengeId, result.phoneMasked);
      } else {
        activeUser = result;
        status.textContent = "";
        await refresh();
      }
    } catch (error) {
      login.elements.password.value = "";
      report(error);
    } finally {
      login.querySelector("button").disabled = false;
    }
  });
  driverForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = driverForm.querySelector("button");
    button.disabled = true;
    try {
      const result = await api("auth/request", "POST", Object.fromEntries(new FormData(driverForm)));
      if (result.challengeId) {
        revealOtpStep(result.challengeId, result.phoneMasked);
        status.textContent = "";
      } else {
        status.textContent = "اگر شماره در سامانه ثبت شده باشد، پیامک ورود ارسال می‌شود.";
      }
    } catch (error) { report(error); }
    finally { button.disabled = false; }
  });
  otpForm.addEventListener("submit", async event => {
    event.preventDefault();
    const button = otpForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      activeUser = await api("auth/verify", "POST", {
        challengeId: pendingChallenge,
        code: otpForm.elements.code.value
      });
      pendingChallenge = null;
      otpForm.reset();
      status.textContent = "";
      await refresh();
    } catch (error) { otpForm.elements.code.value = ""; report(error); }
    finally { button.disabled = false; }
  });
  cancelOtp.addEventListener("click", async () => {
    pendingChallenge = null;
    otpForm.reset();
    status.textContent = "";
    await refresh();
  });
  document.addEventListener("transit-storage-ready", async event => {
    local = event.detail;
    ready = true;
    try {
      authMode = (await api("health")).authMode === "sms" ? "sms" : "password";
      activeUser = await api("session");
      await refresh();
    } catch (error) {
      report(error);
    }
  });
  window.addEventListener("online", async () => {
    try {
      if (!activeUser) activeUser = await api("session");
      await refresh();
    } catch (error) { report(error); }
  });
})();
