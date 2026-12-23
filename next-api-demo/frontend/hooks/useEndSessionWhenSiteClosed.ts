"use client";

import { useEffect, useRef, useState } from "react";

const TAB_KEY = "markethub-tab-id";
const LOCK_PREFIX = "markethub-open-tab-";

// Every open tab holds a lock for as long as it lives. The browser lets go of it by itself when the tab
// is closed, even if the browser crashes, so this works when a "page is closing" message never arrives.
function holdLockWhileOpen(tabId: string) {
  void navigator.locks.request(`${LOCK_PREFIX}${tabId}`, { mode: "shared" }, () => new Promise<never>(() => undefined));
}

async function wasSiteClosedBeforeThisTab() {
  // Without Web Locks (very old browsers) the sign-in just lasts as long as its cookie.
  if (!("locks" in navigator)) return false;
  // The id lives in this tab's sessionStorage, so a reload keeps it and a new tab gets a new one.
  let tabId = sessionStorage.getItem(TAB_KEY);
  const isNewTab = !tabId;
  if (!tabId) {
    tabId = crypto.randomUUID();
    sessionStorage.setItem(TAB_KEY, tabId);
  }
  // Look for other tabs first, then take this tab's own lock.
  const { held = [] } = await navigator.locks.query();
  holdLockWhileOpen(tabId);
  return isNewTab && !held.some((lock) => lock.name?.startsWith(LOCK_PREFIX));
}

// Closing the last MarketHub tab ends the sign-in, so opening the site again asks for the password.
// A second tab opened while one is still open stays signed in, and so does a reload.
// It calls endSession once if the site was closed before this tab opened.
export function useEndSessionWhenSiteClosed(status: "loading" | "authenticated" | "unauthenticated", endSession: () => void) {
  // null until we have looked; then whether the site had been closed before this tab opened.
  const [siteWasClosed, setSiteWasClosed] = useState<boolean | null>(null);
  const started = useRef(false);
  const done = useRef(false);

  useEffect(() => {
    // Development runs effects twice; the second run must not look again.
    if (started.current) return;
    started.current = true;
    void wasSiteClosedBeforeThisTab().then(setSiteWasClosed);
  }, []);

  // Wait until both the session and the answer are known. After this, a later sign-in in this tab is never undone.
  useEffect(() => {
    if (status === "loading" || siteWasClosed === null || done.current) return;
    done.current = true;
    if (siteWasClosed && status === "authenticated") endSession();
  }, [status, siteWasClosed, endSession]);
}
