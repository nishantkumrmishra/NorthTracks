(() => {
  const root = document.documentElement;
  const themeBtn = document.getElementById("theme-toggle");
  const themeLabel = document.getElementById("theme-label");

  function applyTheme(theme) {
    if (theme === "dark") {
      root.setAttribute("data-theme", "dark");
      if (themeLabel) themeLabel.textContent = "Light Mode";
    } else {
      root.removeAttribute("data-theme");
      if (themeLabel) themeLabel.textContent = "Dark Mode";
    }
    try {
      localStorage.setItem("northtracks-docs-theme", theme);
    } catch {}
  }

  let initialTheme = "light";
  try {
    const saved = localStorage.getItem("northtracks-docs-theme");
    if (saved === "dark" || saved === "light") {
      initialTheme = saved;
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      initialTheme = "dark";
    }
  } catch {}
  applyTheme(initialTheme);

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }

  const tabs = document.querySelectorAll("[data-shot-src]");
  const previewImg = document.getElementById("showcase-img");
  const previewCaption = document.getElementById("showcase-caption");

  tabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      const src = btn.getAttribute("data-shot-src");
      const alt = btn.getAttribute("data-shot-alt") || "NorthTracks preview";
      const caption = btn.getAttribute("data-shot-caption") || "";

      tabs.forEach((t) => {
        t.classList.remove("is-active");
        t.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");

      if (previewImg && src) {
        previewImg.setAttribute("src", src);
        previewImg.setAttribute("alt", alt);
      }
      if (previewCaption) {
        previewCaption.textContent = caption;
      }
    });
  });
})();
