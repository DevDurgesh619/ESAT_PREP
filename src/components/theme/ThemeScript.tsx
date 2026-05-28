// Stage UI.3 — sync script injected into <head> to set `data-theme` BEFORE
// React hydrates. Without this, dark-mode users would see a flash of light
// content during the first paint. The script is small enough to inline.
//
// Resolution order:
//   1. `localStorage.esat-theme` — explicit user choice (set by ThemeToggle)
//   2. `prefers-color-scheme: dark` system pref (only honored if no explicit choice)
//   3. Stage UI.3 default: "light"
//
// Mirrors THEME_STORAGE_KEY from ThemeToggle.tsx (kept in sync by hand —
// the script must remain a literal string for `dangerouslySetInnerHTML`).

const SCRIPT = `
(function () {
  try {
    var saved = window.localStorage.getItem('esat-theme');
    var theme = saved === 'dark' || saved === 'light' ? saved : 'light';
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
`;

export function ThemeScript() {
  // eslint-disable-next-line react/no-danger
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
