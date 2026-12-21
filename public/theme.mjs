export const THEME_KEY = "interview:theme";
export const THEME_CHOICES = ["system", "light", "dark"];

const LIGHT_COLOR = "#f3efe4";
const DARK_COLOR = "#111713";

export function parseTheme(value) {
  return value === "light" || value === "dark" ? value : "system";
}

export function readTheme(storage) {
  try {
    return parseTheme(storage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

export function writeTheme(storage, choice) {
  try {
    if (choice === "system") storage.removeItem(THEME_KEY);
    else storage.setItem(THEME_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

export function applyTheme(root, choice) {
  if (choice === "light" || choice === "dark") root.setAttribute("data-theme", choice);
  else root.removeAttribute("data-theme");
}

export function themeColorFor(choice) {
  if (choice === "light") return LIGHT_COLOR;
  if (choice === "dark") return DARK_COLOR;
  return null;
}

export function initThemeSwitch(doc = document) {
  const root = doc.documentElement;
  const options = [...doc.querySelectorAll(".theme-option")];
  if (options.length === 0) return;
  const storage = (() => {
    try { return doc.defaultView?.localStorage ?? null; } catch { return null; }
  })();
  const lightMeta = doc.querySelector("#theme-color-light");
  const darkMeta = doc.querySelector("#theme-color-dark");

  function sync(choice, moveFocus) {
    applyTheme(root, choice);
    const color = themeColorFor(choice);
    if (lightMeta) lightMeta.setAttribute("content", color ?? LIGHT_COLOR);
    if (darkMeta) darkMeta.setAttribute("content", color ?? DARK_COLOR);
    for (const option of options) {
      const checked = option.dataset.themeChoice === choice;
      option.setAttribute("aria-checked", String(checked));
      option.tabIndex = checked ? 0 : -1;
      if (checked && moveFocus) option.focus();
    }
  }

  function choose(choice) {
    if (storage) writeTheme(storage, choice);
    sync(choice, true);
  }

  sync(storage ? readTheme(storage) : "system", false);

  for (const option of options) {
    option.addEventListener("click", () => choose(parseTheme(option.dataset.themeChoice)));
    option.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      let next;
      if (event.key === "Home") next = options[0];
      else if (event.key === "End") next = options[options.length - 1];
      else {
        const delta = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1;
        next = options[(options.indexOf(option) + delta + options.length) % options.length];
      }
      next.click();
    });
  }

  doc.defaultView?.addEventListener("storage", (event) => {
    if (event.key !== THEME_KEY && event.key !== null) return;
    sync(storage ? readTheme(storage) : "system", false);
  });
}
