export type SupportedLocale = "en" | "ru" | "kz" | "hi";

export type HostedField = "number" | "expiry" | "cvc";

export type FieldErrorCode =
  | "number_required"
  | "number_incomplete"
  | "number_invalid"
  | "expiry_required"
  | "expiry_invalid"
  | "cvc_incomplete"
  | "holder_invalid";

export type CardholderStatus =
  | "pending"
  | "processing"
  | "requires_action"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "review";

export type FailureType = "payment_error" | "card_error" | "integration_error";

export interface FieldAppearance {
  /** Hex color (#rrggbb) for input text. */
  color?: string;
  /** Hex color (#rrggbb) for placeholder text. */
  placeholderColor?: string;
  /** Hex color (#rrggbb) for focused state accents. */
  focusColor?: string;
  /** Hex color (#rrggbb) for validation error state. */
  errorColor?: string;
  /** CSS font family list (letters, digits, spaces, commas, quotes, hyphens; max 100 chars). */
  fontFamily?: string;
  /** Font size in pixels (12 to 40). */
  fontSize?: number;
  /** Numeric font weight (100 to 900). */
  fontWeight?: number;
  /** Letter spacing in pixels (0 to 8). */
  letterSpacing?: number;
  /** Inner input padding in pixels (0 to 24). */
  padding?: number;
  /** Hosted field iframe height in pixels (24 to 120). */
  height?: number;
  /** Custom placeholder text (max 64 chars). */
  placeholder?: string;
}

export interface LoadOptions {
  /** Default checkout UI language. Can be overridden per checkout or fields instance. */
  locale?: SupportedLocale;
  /**
   * Custom HTTPS origin hosting the VyGate checkout script (for white-label partner domains).
   * Must be a bare https:// origin with no path, query, or hash.
   * Defaults to "https://pay.vygate.com".
   */
  scriptOrigin?: string;
}

export interface CheckoutOptions {
  /** Payment client_secret returned by POST /api/v1/payments on your backend. */
  clientSecret: string;
  /** Optional UI locale override for this checkout session. */
  locale?: SupportedLocale;
}

export interface CheckoutEventMap {
  ready: { protocolVersion: number };
  status: { status: CardholderStatus };
  success: { status: "succeeded" | "processing" };
  failure: { type: FailureType; code: string; declineCode?: string };
  expired: Record<string, never>;
}

export type CheckoutEvent = keyof CheckoutEventMap;

export interface EmbeddedCheckout {
  /** Mount the full VyGate checkout iframe inside the target selector or DOM element. */
  mount(target: string | HTMLElement): void;
  /** Subscribe to checkout lifecycle events. Returns an unsubscribe callback. */
  on<E extends CheckoutEvent>(event: E, callback: (payload: CheckoutEventMap[E]) => void): () => void;
  /** Unmount the iframe and release message listeners. */
  unmount(): void;
}

export type FieldsTargets = Record<HostedField | "action", string | HTMLElement>;

export interface FieldsOptions extends CheckoutOptions {
  /** Shared visual tokens applied across all hosted card field iframes. */
  appearance?: FieldAppearance;
  /** Per-field appearance overrides for number, expiry, and cvc inputs. */
  fieldAppearance?: Partial<Record<HostedField, FieldAppearance>>;
}

export interface FieldsConfirm {
  email: string;
  cardholderName: string;
}

export interface FieldChange {
  field: HostedField;
  complete: boolean;
  error?: FieldErrorCode;
}

export type CardFieldsEventMap = CheckoutEventMap & {
  fieldChange: FieldChange;
};

export interface CardFields {
  /** Mount hosted card inputs (number, expiry, cvc) and 3-D Secure challenge container (action). */
  mount(targets: FieldsTargets): void;
  /** Submit the payment using the tokenized card data inside the hosted iframes. */
  confirm(details: FieldsConfirm): void;
  /** Subscribe to field validation and payment lifecycle events. Returns an unsubscribe callback. */
  on<E extends keyof CardFieldsEventMap>(
    event: E,
    callback: (payload: CardFieldsEventMap[E]) => void,
  ): () => void;
  /** Unmount all hosted field iframes and release listeners. */
  unmount(): void;
}

export interface VyGateClient {
  /** Create an Embedded Checkout instance (full payment form in an iframe). */
  checkout(options: CheckoutOptions): EmbeddedCheckout;
  /** Create a Checkout Kit instance (individual hosted Card Fields + 3DS container). */
  fields(options: FieldsOptions): CardFields;
}

export interface VyGateStatic {
  load(publishableKey: string, options?: Pick<LoadOptions, "locale">): Promise<VyGateClient>;
  readonly version: string;
}

export class VyGateError extends Error {
  readonly type = "integration_error" as const;
  readonly code: string;

  constructor(code: string, message?: string) {
    super(message ?? `VyGate integration error: ${code}`);
    this.name = "VyGateError";
    this.code = code;
  }
}

declare global {
  interface Window {
    VyGate?: VyGateStatic;
  }
}
