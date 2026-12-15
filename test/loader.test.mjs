import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  DEFAULT_SCRIPT_ORIGIN,
  SCRIPT_PATH,
  VyGateError,
  _resetLoaderForTests,
  loadVyGate,
} from "../dist/esm/index.js";

const VALID_PK = "pk_0123456789abcdefABCDEF0123456789";

function installMockDOM() {
  const appended = [];
  const head = {
    appendChild(el) {
      el.parentNode = head;
      appended.push(el);
      return el;
    },
    removeChild(el) {
      const idx = appended.indexOf(el);
      if (idx >= 0) appended.splice(idx, 1);
      el.parentNode = null;
      return el;
    },
  };

  function createElement(tag) {
    const listeners = new Map();
    return {
      tagName: tag.toUpperCase(),
      src: "",
      async: false,
      parentNode: null,
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatch(type) {
        for (const fn of [...(listeners.get(type) ?? [])]) fn();
      },
    };
  }

  const mockWindow = {};
  const mockDocument = {
    head,
    createElement,
    querySelectorAll() {
      return appended;
    },
  };

  globalThis.window = mockWindow;
  globalThis.document = mockDocument;
  return { mockWindow, mockDocument, appended };
}

function uninstallMockDOM() {
  delete globalThis.window;
  delete globalThis.document;
  _resetLoaderForTests();
}

describe("loadVyGate", () => {
  afterEach(() => {
    uninstallMockDOM();
  });

  it("returns null safely in SSR environments without window", async () => {
    const client = await loadVyGate(VALID_PK);
    assert.equal(client, null);
  });

  it("rejects malformed publishable keys", async () => {
    installMockDOM();
    await assert.rejects(
      () => loadVyGate("sk_live_not_publishable"),
      (err) => err instanceof VyGateError && err.code === "invalid_publishable_key",
    );
  });

  it("rejects non-HTTPS or path-bearing scriptOrigin values", async () => {
    installMockDOM();
    for (const bad of [
      "http://pay.vygate.com",
      "javascript:alert(1)",
      "https://pay.vygate.com/custom/path",
      "https://pay.vygate.com?x=1",
      "https://user:pass@pay.vygate.com",
    ]) {
      await assert.rejects(
        () => loadVyGate(VALID_PK, { scriptOrigin: bad }),
        (err) => err instanceof VyGateError && err.code === "invalid_script_origin",
      );
    }
  });

  it("injects classic async script once for concurrent calls and passes options", async () => {
    const { mockWindow, appended } = installMockDOM();
    const loadCalls = [];
    const fakeClient = { checkout: () => {}, fields: () => {} };

    const p1 = loadVyGate(VALID_PK, { locale: "ru" });
    const p2 = loadVyGate(VALID_PK, { locale: "en" });

    assert.equal(appended.length, 1);
    assert.equal(appended[0].src, `${DEFAULT_SCRIPT_ORIGIN}${SCRIPT_PATH}`);
    assert.equal(appended[0].async, true);

    mockWindow.VyGate = {
      version: "1.0.0",
      async load(pk, opts) {
        loadCalls.push({ pk, opts });
        return fakeClient;
      },
    };
    appended[0].dispatch("load");

    const [c1, c2] = await Promise.all([p1, p2]);
    assert.equal(c1, fakeClient);
    assert.equal(c2, fakeClient);
    assert.deepEqual(loadCalls, [
      { pk: VALID_PK, opts: { locale: "ru" } },
      { pk: VALID_PK, opts: { locale: "en" } },
    ]);
  });

  it("supports white-label partner scriptOrigin", async () => {
    const { mockWindow, appended } = installMockDOM();
    const pending = loadVyGate(VALID_PK, { scriptOrigin: "https://pay.partner.example" });

    assert.equal(appended.length, 1);
    assert.equal(appended[0].src, `https://pay.partner.example${SCRIPT_PATH}`);

    const fakeClient = { checkout: () => {}, fields: () => {} };
    mockWindow.VyGate = { version: "1.0.0", async load() { return fakeClient; } };
    appended[0].dispatch("load");

    assert.equal(await pending, fakeClient);
  });

  it("cleans up failed script element and allows retry", async () => {
    const { mockWindow, appended } = installMockDOM();
    const first = loadVyGate(VALID_PK);
    assert.equal(appended.length, 1);

    appended[0].dispatch("error");
    await assert.rejects(
      () => first,
      (err) => err instanceof VyGateError && err.code === "script_load_failed",
    );
    assert.equal(appended.length, 0);

    const second = loadVyGate(VALID_PK);
    assert.equal(appended.length, 1);
    const fakeClient = { checkout: () => {}, fields: () => {} };
    mockWindow.VyGate = { version: "1.0.0", async load() { return fakeClient; } };
    appended[0].dispatch("load");
    assert.equal(await second, fakeClient);
  });
});
