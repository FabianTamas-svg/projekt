const themeToggleButtons = document.querySelectorAll("[data-theme-toggle]");
const storedTheme = localStorage.getItem("stridelab-theme");
const initialTheme = storedTheme === "dark" ? "dark" : "light";
let themeTransitionTimer = null;

function setTheme(theme, animate = false) {
  if (animate) {
    document.documentElement.classList.add("theme-transitioning");
    clearTimeout(themeTransitionTimer);
    themeTransitionTimer = setTimeout(() => {
      document.documentElement.classList.remove("theme-transitioning");
    }, 460);
  }

  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";

  themeToggleButtons.forEach((button) => {
    button.textContent = isDark ? "Nappali mód" : "Éjszakai mód";
    button.setAttribute("aria-pressed", String(isDark));
  });
}

setTheme(initialTheme, false);

themeToggleButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    localStorage.setItem("stridelab-theme", nextTheme);
    setTheme(nextTheme, true);
  });
});
