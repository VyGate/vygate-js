import {
  type LoadOptions,
  type VyGateClient,
  VyGateError,
  type VyGateStatic,
} from "./types.js";

export * from "./types.js";

export const DEFAULT_SCRIPT_ORIGIN = "https://pay.vygate.com";
export const SCRIPT_PATH = "/v1/vygate.js";

const PUBLISHABLE_KEY_RE = /^pk_[A-Za-z0-9]{32}$/;

const scriptPromises = new Map<string, Promise<VyGateStatic>>();

function normalizeScriptOrigin(raw?: string): string {
  const value = (raw ?? DEFAULT_SCRIPT_ORIGIN).trim();
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new VyGateError("invalid_script_origin", `Invalid VyGate scriptOrigin: ${value}`);
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.pathname !== "/" ||
    parsed.search !== "" ||
    parsed.hash !== ""
  ) {
    throw new VyGateError(
      "invalid_script_origin",
      "VyGate scriptOrigin must be a bare https:// origin with no path, query, or fragment.",
    );
  }
  return parsed.origin;
}

function findExistingScript(scriptUrl: string): HTMLScriptElement | null {
  const scripts = document.querySelectorAll<HTMLScriptElement>("script[src]");
  for (let i = 0; i < scripts.length; i += 1) {
    const el = scripts[i];
    if (el && el.src === scriptUrl) return el;
  }
  return null;
}

function loadScript(scriptUrl: string): Promise<VyGateStatic> {
  if (window.VyGate) {
    return Promise.resolve(window.VyGate);
  }

  const pending = scriptPromises.get(scriptUrl);
  if (pending) return pending;

  const promise = new Promise<VyGateStatic>((resolve, reject) => {
    const existing = findExistingScript(scriptUrl);
    const script = existing ?? document.createElement("script");

    const onLoad = () => {
      cleanup();
      if (window.VyGate) {
        resolve(window.VyGate);
      } else {
        scriptPromises.delete(scriptUrl);
        reject(
          new VyGateError(
            "sdk_global_missing",
            `VyGate script loaded from ${scriptUrl}, but window.VyGate was not initialized.`,
          ),
        );
      }
    };

    const onError = () => {
      cleanup();
      scriptPromises.delete(scriptUrl);
      if (!existing && script.parentNode) {
        script.parentNode.removeChild(script);
      }
      reject(new VyGateError("script_load_failed", `Failed to load VyGate script from ${scriptUrl}.`));
    };

    const cleanup = () => {
      script.removeEventListener("load", onLoad);
      script.removeEventListener("error", onError);
    };

    script.addEventListener("load", onLoad);
    script.addEventListener("error", onError);

    if (!existing) {
      // Classic script (not type="module") so document.currentScript.src binds the iframe origin.
      script.src = scriptUrl;
      script.async = true;
      (document.head ?? document.body ?? document.documentElement).appendChild(script);
    }
  });

  scriptPromises.set(scriptUrl, promise);
  return promise;
}

/**
 * Load the hosted VyGate JS SDK from https://pay.vygate.com (or a white-label partner origin)
 * and initialize a client for Embedded Checkout or Checkout Kit Card Fields.
 *
 * Returns `null` when invoked during server-side rendering (SSR) where `window` is unavailable.
 */
export async function loadVyGate(
  publishableKey: string,
  options?: LoadOptions,
): Promise<VyGateClient | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  if (typeof publishableKey !== "string" || !PUBLISHABLE_KEY_RE.test(publishableKey)) {
    throw new VyGateError("invalid_publishable_key");
  }

  const origin = normalizeScriptOrigin(options?.scriptOrigin);
  const scriptUrl = `${origin}${SCRIPT_PATH}`;
  const sdk = await loadScript(scriptUrl);

  return sdk.load(publishableKey, options?.locale ? { locale: options.locale } : undefined);
}

/** @internal Exposed for unit tests to reset loader state between runs. */
export function _resetLoaderForTests(): void {
  scriptPromises.clear();
}
