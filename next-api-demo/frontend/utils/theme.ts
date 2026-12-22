export const THEME_STORAGE_KEY = "markethub-theme";

// Runs in <head> before anything is drawn, so a page opened in dark mode does not flash white first.
export const themeScript = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;
