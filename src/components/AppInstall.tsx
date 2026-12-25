"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { previewMode, testMode } from "@/config/site";
import { LogoMark } from "./Logo";

/** Chrome's install event (not in the DOM types yet). */
type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window {
    __snagzoInstall?: InstallEvent;
  }
}

export const INSTALL_KEY = "snagzo:install:v1";
const VIEWS_KEY = "snagzo:views:v1";
export const QUIET_DAYS = 30;
/** pages with their own bar at the bottom, or where the shopper is busy paying */
const HIDE_ON = [/^\/p\//, /^\/checkout/, /^\/order/, /^\/bag/, /^\/offline/];

/**
 * Catches Chrome's install event before React starts, so the card can offer it later. Inline in the layout
 * (the CSP allows inline scripts). preventDefault swaps Chrome's own pop-up bar for our quieter card.
 */
export const INSTALL_CATCHER = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__snagzoInstall=e});`;

/**
 * iPhone and iPad have no install event: the shopper adds the site from the Share menu. That works in Safari and,
 * since iOS 16.4, in Chrome, Edge and Firefox. In-app browsers (Instagram, Facebook, Snapchat, Google app) have no
 * Share menu with that option, so no hint there.
 */
export function showsIosHint(ua: string, maxTouchPoints = 0): boolean {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  if (!ios) return false;
  if (/Instagram|FBAN|FBAV|FB_IAB|Snapchat|Line\/|GSA\/|LinkedInApp|Twitter/i.test(ua)) return false;
  return /Version\/[\d.]+.*Safari|CriOS|EdgiOS|FxiOS/.test(ua);
}

/** true while the shopper said "Not now" in the last 30 days, or already installed */
export function isQuiet(stored: string | null, now = Date.now()): boolean {
  if (!stored) return false;
  if (stored === "installed") return true;
  const at = Number(stored);
  return Number.isFinite(at) && now - at < QUIET_DAYS * 86_400_000;
}

const read = (store: Storage, key: string) => {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
};
const write = (store: Storage, key: string, value: string) => {
  try {
    store.setItem(key, value);
  } catch {
    /* storage blocked: the card just shows again next time */
  }
};

/**
 * Registers the service worker and offers "Add to home screen" once the shopper has looked at a second page.
 * Never on product, bag, checkout or order pages, never inside the installed app, and quiet for 30 days after
 * "Not now".
 */
export function AppInstall() {
  const path = usePathname();
  const [mode, setMode] = useState<"prompt" | "ios" | null>(null);
  const [views, setViews] = useState(0);

  // the service worker: offline page, faster repeat visits (not in test or static preview builds)
  useEffect(() => {
    if (testMode || previewMode || !("serviceWorker" in navigator) || !window.isSecureContext) return;
    const go = () => void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
  }, []);

  // which kind of install this browser has, if any
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    if (standalone || isQuiet(read(localStorage, INSTALL_KEY))) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      window.__snagzoInstall = e as InstallEvent;
      setMode("prompt");
    };
    const onInstalled = () => {
      write(localStorage, INSTALL_KEY, "installed");
      window.__snagzoInstall = undefined;
      setMode(null);
    };
    if (window.__snagzoInstall) setMode("prompt");
    else if (showsIosHint(navigator.userAgent, navigator.maxTouchPoints)) setMode("ios");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // count pages seen this visit: the card waits for the second one
  useEffect(() => {
    const n = Number(read(sessionStorage, VIEWS_KEY) ?? 0) + 1;
    write(sessionStorage, VIEWS_KEY, String(n));
    setViews(n);
  }, [path]);

  if (!mode || views < 2 || HIDE_ON.some((r) => r.test(path))) return null;

  const notNow = () => {
    write(localStorage, INSTALL_KEY, String(Date.now()));
    setMode(null);
  };
  const install = async () => {
    const e = window.__snagzoInstall;
    if (!e) return setMode(null);
    window.__snagzoInstall = undefined; // Chrome lets each event prompt once
    await e.prompt();
    const { outcome } = await e.userChoice;
    write(localStorage, INSTALL_KEY, outcome === "accepted" ? "installed" : String(Date.now()));
    setMode(null);
  };

  return (
    <section className="install-card" aria-labelledby="install-title">
      <LogoMark size={40} />
      <div className="install-text">
        <h2 id="install-title">Add Snagzo to your home screen</h2>
        {mode === "prompt" ? (
          <p>Opens straight to new drops, like an app. No app store needed.</p>
        ) : (
          <p>
            Tap Share{" "}
            <svg className="install-share" viewBox="0 0 24 24" width="18" height="18" role="img" aria-label="(the square with an arrow)" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12M8 7l4-4 4 4M6 11H5v9h14v-9h-1" />
            </svg>{" "}
            in your browser bar, then Add to Home Screen.
          </p>
        )}
        <div className="install-actions">
          {mode === "prompt" ? (
            <>
              <button type="button" className="btn" onClick={install}>Add to home screen</button>
              <button type="button" className="btn btn-ghost" onClick={notNow}>Not now</button>
            </>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={notNow}>Got it</button>
          )}
        </div>
      </div>
    </section>
  );
}
