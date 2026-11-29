"use strict";
(() => {
  const nav = document.getElementById("unifiedDashboardNav");
  if (!nav) return;

  const cards = [...nav.querySelectorAll("[data-ud-card]")];
  const heading = document.getElementById("udSectionTitle");
  const hint = document.getElementById("udSectionHint");
  const container = document.querySelector(".container");
  const companyPanel = document.getElementById("companyPanel");
  const tank = container.querySelector(".tank-panel");
  const sectionCards = [...container.querySelectorAll(":scope > .section-card")];
  const bottom = document.querySelector("body > .bottom-bar");
  const extras = document.getElementById("bottomFeedbackAndApprovalSection");
  const dataCard = document.querySelector('.card[aria-label="مدیریت داده"]');
  // These two sections are nested in the legacy footer, not in the main container.
  // Moving the existing nodes (rather than cloning them) preserves all event handlers.
  if (tank && companyPanel && companyPanel.parentElement !== container) {
    container.insertBefore(companyPanel, tank);
  }
  if (dataCard && dataCard.parentElement !== container) {
    container.insertBefore(dataCard, companyPanel || tank);
  }
  const labels = {
    dashboard: ["داشبورد", "نتایج زنده محاسبات سوختِ سفر فعلی روی این دستگاه؛ آمار کلی شرکت نیست."],
    drivers: ["رانندگان", "ورود راننده و مشاهده امکانات مختص حساب راننده پس از احراز هویت."],
    trips: ["سفرها", "ثبت مسیر، سهمیه و جزئیات سفر بدون باز کردن پنجره جدید."],
    accounting: ["حسابداری و تسویه", "رسیدگی به سفرها و تسویه از طریق حساب مجاز حسابداری."],
    fleet: ["ناوگان", "مدیریت خودروها و رانندگان برای مدیر شرکت."],
    reports: ["گزارش‌ها و خروجی", "گزارش و خروجی اطلاعات سفر فعلی و آرشیو محلی."],
    company: ["سامانه شرکت", "ورود امن و مدیریت کاربران، سفرها و دسترسی‌ها."],
    settings: ["تنظیمات", "نرخ ارزها و ابزارهای پشتیبان‌گیری از اطلاعات محلی."]
  };
  let selected = "company";
  let role = "";

  const show = node => { if (node) node.classList.add("ud-visible"); };
  function resetViews() {
    for (const node of document.querySelectorAll(".ud-visible")) node.classList.remove("ud-visible");
  }
  function selectWorkspace(tab) {
    document.dispatchEvent(new CustomEvent("transit-select-company-tab", {detail: {tab}}));
  }
  function render(key, options = {}) {
    if (!labels[key]) return;
    selected = key;
    document.body.dataset.udView = key;
    resetViews();
    heading.textContent = labels[key][0];
    hint.textContent = labels[key][1];
    cards.forEach(card => {
      const active = card.dataset.udCard === key;
      card.classList.toggle("active", active);
      card.setAttribute("aria-pressed", String(active));
    });

    // Existing markup and event handlers stay in place: only visibility changes.
    if (key === "company" || key === "drivers" || key === "accounting" || key === "fleet") {
      show(companyPanel);
      if (role && !options.silent) {
        if (key === "fleet" && role === "admin") selectWorkspace("users");
        else if (key === "accounting" && (role === "accounting" || role === "admin")) selectWorkspace("trips");
        else if (key === "drivers" && role === "driver") selectWorkspace("send");
        else if (key === "company") selectWorkspace(role === "admin" ? "users" : role === "accounting" ? "trips" : "send");
      }
      if (key === "fleet" && role && role !== "admin") hint.textContent = "مدیریت ناوگان فقط برای مدیر شرکت مجاز است.";
      if (key === "accounting" && role && role !== "accounting" && role !== "admin") hint.textContent = "رسیدگی و تسویه فقط برای حسابداری مجاز است.";
    } else if (key === "dashboard") {
      show(tank);
      show(sectionCards[2]); // Live calculated fuel summary
      show(sectionCards[5]); // Existing travel-cost summary
    } else if (key === "trips") {
      if (role === "driver") {
        show(companyPanel);
        selectWorkspace("send");
      } else {
        show(sectionCards[0]);
        show(sectionCards[1]);
        show(sectionCards[2]);
        show(sectionCards[3]); // Border fuel purchases and fines
        show(sectionCards[4]); // Domestic and foreign trip expenses
      }
    } else if (key === "reports") {
      show(sectionCards[5]);
      show(bottom);
      show(dataCard);
    } else if (key === "settings") {
      show(sectionCards[1]);
      show(dataCard);
    }
    // The old secondary section selector is intentionally hidden: the new cards replace it.
    // Approval / feedback remain part of the existing program; they are not deleted.
    // Legacy approval/feedback are available only within the accounting workspace.
    // Local legacy approval controls remain hidden: only the authenticated company workflow may approve settlement.

    // Keep the initial guest screen compact even without JS storage initialization.
    document.body.classList.add("ud-shell");
    if (!options.silent) nav.scrollIntoView({behavior: "smooth", block: "start"});
  }

  window.addEventListener("transit-dashboard-select", event => {
    if (labels[event.detail?.key]) render(event.detail.key);
  });
  nav.addEventListener("click", event => {
    const card = event.target.closest("[data-ud-card]");
    if (!card || !nav.contains(card)) return;
    render(card.dataset.udCard);
  });
  window.addEventListener("transit-company-role", event => {
    role = event.detail?.role || "";
    // Maintain current navigation on refresh/login and rely on server role checks.
    render(selected, {silent: true});
  });
  render(selected, {silent: true});
})();
