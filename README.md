# VyGate JS SDK (`@vygate/js`)

Official TypeScript and JavaScript loader for **VyGate Embedded Checkout** and **VyGate Checkout Kit** (hosted Card Fields).

To keep merchant storefronts within a PCI DSS **SAQ A** friendly scope, `@vygate/js` never bundles checkout or card-collection code into your application. Instead, it dynamically loads the VyGate runtime script from `https://pay.vygate.com/v1/vygate.js` (or your white-label partner domain) and provides strict TypeScript types for both checkout surfaces.

## Two Checkout Modes, One Loader

- **Embedded Checkout (`client.checkout`)**: Mount the complete VyGate payment form inside an iframe on your checkout page. Supports cards (including 3-D Secure), local bank methods, and crypto with automatic height resizing.
- **Checkout Kit (`client.fields`)**: Mount individual hosted card inputs (`number`, `expiry`, `cvc`) and a 3-D Secure challenge container (`action`) directly inside your own form layout with customizable `appearance` tokens.

Supported UI locales: `en`, `ru`, `kz`, `hi`. Zero runtime dependencies. SSR-safe (`loadVyGate` resolves to `null` when `window` is undefined).

## Installation

```bash
npm install @vygate/js
```

## Quickstart: Embedded Checkout

First, create a payment session on your backend (`POST /api/v1/payments`) and pass the returned `client_secret` to the browser. Never expose your secret API key to the client.

```ts
import { loadVyGate } from "@vygate/js";

const vygate = await loadVyGate("pk_YOUR_PUBLISHABLE_KEY", { locale: "en" });
if (!vygate) {
  throw new Error("VyGate must be initialized in a browser environment.");
}

const checkout = vygate.checkout({
  clientSecret: "cs_from_your_backend",
});

checkout.on("ready", () => {
  // Iframe loaded and ready for input
});

checkout.on("success", ({ status }) => {
  // UX signal only ("succeeded" | "processing"). Always fulfill orders from signed webhooks.
});

checkout.on("failure", ({ type, code, declineCode }) => {
  console.error("Payment failed:", type, code, declineCode);
});

checkout.on("expired", () => {
  // Session expired; request a new clientSecret from your backend
});

checkout.mount("#vygate-checkout");
```

Call `checkout.unmount()` when leaving the checkout route (for example inside a React `useEffect` cleanup).

## Quickstart: Checkout Kit (Hosted Card Fields)

Keep full control over your checkout layout while isolating card number, expiry, and CVC inputs inside VyGate-hosted iframes:

```html
<form id="payment-form">
  <div id="card-number"></div>
  <div id="card-expiry"></div>
  <div id="card-cvc"></div>
  <div id="card-action"></div>
  <button type="submit">Pay</button>
</form>
```

```ts
import { loadVyGate } from "@vygate/js";

const vygate = await loadVyGate("pk_YOUR_PUBLISHABLE_KEY", { locale: "en" });
if (!vygate) throw new Error("Browser environment required.");

const fields = vygate.fields({
  clientSecret: "cs_from_your_backend",
  appearance: {
    color: "#0d1f17",
    placeholderColor: "#5e6e64",
    focusColor: "#0a5e3e",
    errorColor: "#b91c1c",
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 14,
    height: 44,
    padding: 12,
  },
});

fields.on("fieldChange", ({ field, complete, error }) => {
  // Update per-field validation UI
});

fields.on("success", ({ status }) => {
  // Wait for webhook confirmation before fulfilling the order
});

fields.on("failure", ({ type, code, declineCode }) => {
  // Display decline or validation error
});

fields.mount({
  number: "#card-number",
  expiry: "#card-expiry",
  cvc: "#card-cvc",
  action: "#card-action",
});

document.getElementById("payment-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  fields.confirm({
    email: "buyer@example.com",
    cardholderName: "Jane Doe",
  });
});
```

## White-Label Partner Domains

When integrating through a white-label PSP partner operating on a custom domain, pass `scriptOrigin` pointing to the partner's HTTPS checkout host:

```ts
const vygate = await loadVyGate("pk_YOUR_PUBLISHABLE_KEY", {
  scriptOrigin: "https://pay.partner.example",
  locale: "en",
});
```

`scriptOrigin` must be a bare `https://` origin without a path, query string, or fragment.

## Telegram Mini Apps

The same `@vygate/js` SDK works inside Telegram Mini Apps. Enable the Telegram Mini App flag on your storefront settings so `frame-ancestors` permits Telegram Web hosts, and pass your Mini App deep link (`https://t.me/<bot>/<app>?startapp=...`) as `return_url`. The hosted runtime automatically detects `window.Telegram.WebApp` and handles external bank redirects via `openLink`.

## Security and PCI DSS Notes

- Always load the checkout script from VyGate (or your partner's configured HTTPS domain). Do not copy or self-host `/v1/vygate.js`.
- Treat browser `success` and `failure` events as UI hints only. Rely on signed server-to-server webhooks or `GET /api/v1/payments/{id}` as the source of truth for order fulfillment.
- To report a security issue, follow our [Security Policy](https://github.com/VyGate/.github/blob/main/SECURITY.md).

## License

MIT. See [LICENSE](./LICENSE).
