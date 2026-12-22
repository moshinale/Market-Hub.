"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { THEME_STORAGE_KEY } from "@/frontend/utils/theme";

type Theme = "basic" | "dark";
const THEME_CHANGE_EVENT = "markethub-theme-change";
let inMemoryTheme: Theme = "basic";

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

function subscribeToTheme(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

function getThemeSnapshot(): Theme {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (storedTheme === "basic" || storedTheme === "dark") {
      inMemoryTheme = storedTheme;
      return storedTheme;
    }
  } catch {
    // Use the in-memory setting if browser storage is unavailable.
  }
  return inMemoryTheme;
}

function getServerThemeSnapshot(): Theme {
  return "basic";
}

export default function ThemeSwitcher() {
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getServerThemeSnapshot);

  // Read the saved choice again: on the first render "theme" is still the server's default.
  useLayoutEffect(() => {
    applyTheme(getThemeSnapshot());
  }, [theme]);

  function chooseTheme(nextTheme: Theme) {
    inMemoryTheme = nextTheme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // The selection still applies for this page if browser storage is unavailable.
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  return (
    <div className="themeSwitcher" role="group" aria-label="Choose website appearance">
      <span className="themeSwitcherLabel">Appearance</span>
      <button
        type="button"
        className={theme === "basic" ? "selected" : ""}
        aria-pressed={theme === "basic"}
        onClick={() => chooseTheme("basic")}
      >
        Basic
      </button>
      <button
        type="button"
        className={theme === "dark" ? "selected" : ""}
        aria-pressed={theme === "dark"}
        onClick={() => chooseTheme("dark")}
      >
        Dark
      </button>
    </div>
  );
}
