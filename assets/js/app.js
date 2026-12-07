
(() => {
  "use strict";
  function normalize(value) {
    return String(value ?? "").toLocaleLowerCase("fa").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/\u200c/g," ").replace(/\s+/g," ").trim();
  }
  function setupLoginValidation() {
    document.querySelectorAll(".login-form").forEach((panel) => {
      const username = panel.querySelector('input[type="text"]');
      const password = panel.querySelector('input[type="password"]');
      const link = panel.querySelector(".submit-link");
      if (!username || !password || !link) return;
      link.addEventListener("click", (event) => {
        const missing = !username.value.trim() ? username : !password.value.trim() ? password : null;
        if (!missing) return;
        event.preventDefault();
        window.alert("لطفاً نام کاربری و رمز عبور را وارد کنید.");
        missing.focus();
      });
    });
  }
  function setupSearch() {
    const input = document.querySelector('.search-box input[type="search"], [data-school-search]');
    if (!input) return;
    input.addEventListener("input", () => {
      const query = normalize(input.value);
      document.querySelectorAll("table tbody tr").forEach((row) => {
        row.hidden = query !== "" && !normalize(row.textContent).includes(query);
      });
    });
  }
  function setupActiveNavigation() {
    const links = Array.from(document.querySelectorAll(".nav-link[href^='#']"));
    if (!links.length || !("IntersectionObserver" in window)) return;
    const sections = links.map((link) => document.querySelector(link.getAttribute("href"))).filter(Boolean);
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) => {
          const active = link.getAttribute("href") === "#" + entry.target.id;
          link.classList.toggle("active", active);
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-18% 0px -70% 0px", threshold: 0 });
    sections.forEach((section) => observer.observe(section));
  }
  document.addEventListener("DOMContentLoaded", () => {
    setupLoginValidation();
    setupSearch();
    setupActiveNavigation();
  });
})();
