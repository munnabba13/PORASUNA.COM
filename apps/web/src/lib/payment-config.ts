import { resolveCoverImageUrl } from "@/lib/utils";

export type ManualAccountType = "personal" | "merchant" | "agent";
export type PaymentMethodChoice = "bkash" | "nagad" | "manual";
export type ManualProviderChoice =
  | "manual_bkash"
  | "merchant_bkash"
  | "manual_nagad"
  | "merchant_nagad";

export const OFFICIAL_SUPPORT_CONTACT = "01570263959";
export const OFFICIAL_SUPPORT_TEL = "tel:01570263959";

export interface PaymentsGatewayConfig {
  bkash_enabled: boolean;
  bkash_online_live_configured?: boolean;
  nagad_enabled: boolean;
  nagad_online_live_configured?: boolean;
  manual_enabled: boolean;
  manual_bkash_enabled: boolean;
  merchant_bkash_enabled: boolean;
  manual_nagad_enabled: boolean;
  merchant_nagad_enabled: boolean;
  manual_account_number: string;
  bkash_account_number: string;
  bkash_account_id?: string | null;
  bkash_account_type: ManualAccountType;
  merchant_bkash_account_number: string;
  merchant_bkash_account_id?: string | null;
  nagad_account_number: string;
  nagad_account_id?: string | null;
  nagad_account_type: ManualAccountType;
  merchant_nagad_account_number: string;
  merchant_nagad_account_id?: string | null;
  manual_bkash_qr_enabled?: boolean;
  manual_bkash_qr_url?: string | null;
  manual_bkash_qr_title?: string;
  manual_bkash_qr_width?: number;
  manual_bkash_qr_height?: number;
  merchant_bkash_qr_enabled?: boolean;
  merchant_bkash_qr_url?: string | null;
  merchant_bkash_qr_title?: string;
  merchant_bkash_qr_width?: number;
  merchant_bkash_qr_height?: number;
  manual_nagad_qr_enabled?: boolean;
  manual_nagad_qr_url?: string | null;
  manual_nagad_qr_title?: string;
  manual_nagad_qr_width?: number;
  manual_nagad_qr_height?: number;
  merchant_nagad_qr_enabled?: boolean;
  merchant_nagad_qr_url?: string | null;
  merchant_nagad_qr_title?: string;
  merchant_nagad_qr_width?: number;
  merchant_nagad_qr_height?: number;
  default_method: PaymentMethodChoice;
  manual_instructions: string;
  support_contact_number: string;
  helpline_number: string;
}

export const DEFAULT_PAYMENTS_CONFIG: PaymentsGatewayConfig = {
  bkash_enabled: true,
  bkash_online_live_configured: false,
  nagad_enabled: false,
  nagad_online_live_configured: false,
  manual_enabled: false,
  manual_bkash_enabled: false,
  merchant_bkash_enabled: false,
  manual_nagad_enabled: false,
  merchant_nagad_enabled: false,
  manual_account_number: "",
  bkash_account_number: "",
  bkash_account_id: null,
  bkash_account_type: "personal",
  merchant_bkash_account_number: "",
  merchant_bkash_account_id: null,
  nagad_account_number: "",
  nagad_account_id: null,
  nagad_account_type: "personal",
  merchant_nagad_account_number: "",
  merchant_nagad_account_id: null,
  default_method: "bkash",
  manual_instructions: "",
  support_contact_number: OFFICIAL_SUPPORT_CONTACT,
  helpline_number: OFFICIAL_SUPPORT_CONTACT,
};

export interface ManualProviderMeta {
  key: ManualProviderChoice;
  method: "BKASH" | "NAGAD";
  accountType: "personal" | "merchant";
  labelBn: string;
  labelEn: string;
  shortTitleBn: string;
  instructionHeadingBn: string;
  stepMethodLabel: string;
  actionBn: string;
  actionEn: string;
  accentColor: string;
}

export const MANUAL_PROVIDER_META: Record<ManualProviderChoice, ManualProviderMeta> = {
  manual_bkash: {
    key: "manual_bkash",
    method: "BKASH",
    accountType: "personal",
    labelBn: "পার্সোনাল বিকাশ",
    labelEn: "Personal bKash",
    shortTitleBn: "বিকাশ (পার্সোনাল)",
    instructionHeadingBn: "বিকাশ (পার্সোনাল)",
    stepMethodLabel: "Personal bKash",
    actionBn: "Send Money",
    actionEn: "Send Money",
    accentColor: "#E2136E",
  },
  merchant_bkash: {
    key: "merchant_bkash",
    method: "BKASH",
    accountType: "merchant",
    labelBn: "বিকাশ মার্চেন্ট",
    labelEn: "bKash Merchant",
    shortTitleBn: "বিকাশ (মার্চেন্ট)",
    instructionHeadingBn: "বিকাশ (মার্চেন্ট — Make Payment)",
    stepMethodLabel: "bKash Merchant",
    actionBn: "Make Payment",
    actionEn: "Make Payment",
    accentColor: "#E2136E",
  },
  manual_nagad: {
    key: "manual_nagad",
    method: "NAGAD",
    accountType: "personal",
    labelBn: "পার্সোনাল নগদ",
    labelEn: "Personal Nagad",
    shortTitleBn: "নগদ (পার্সোনাল)",
    instructionHeadingBn: "নগদ (পার্সোনাল)",
    stepMethodLabel: "Personal Nagad",
    actionBn: "Send Money",
    actionEn: "Send Money",
    accentColor: "#ED1C24",
  },
  merchant_nagad: {
    key: "merchant_nagad",
    method: "NAGAD",
    accountType: "merchant",
    labelBn: "নগদ মার্চেন্ট",
    labelEn: "Nagad Merchant",
    shortTitleBn: "নগদ (মার্চেন্ট)",
    instructionHeadingBn: "নগদ (মার্চেন্ট — Make Payment)",
    stepMethodLabel: "Nagad Merchant",
    actionBn: "Make Payment",
    actionEn: "Make Payment",
    accentColor: "#ED1C24",
  },
};

export const MANUAL_PROVIDER_ORDER: ManualProviderChoice[] = [
  "manual_bkash",
  "merchant_bkash",
  "manual_nagad",
  "merchant_nagad",
];

export const ACCOUNT_TYPE_META: Record<
  ManualAccountType,
  { bn: string; en: string; actionBn: string; actionEn: string }
> = {
  personal: {
    bn: "পার্সোনাল",
    en: "Personal",
    actionBn: "Send Money",
    actionEn: "Send Money",
  },
  merchant: {
    bn: "মার্চেন্ট",
    en: "Merchant",
    actionBn: "Make Payment",
    actionEn: "Make Payment",
  },
  agent: {
    bn: "এজেন্ট",
    en: "Agent",
    actionBn: "Cash Out",
    actionEn: "Cash Out",
  },
};

function cleanReceivingNumber(raw: any): string {
  const num = String(raw || "").trim();
  if (!num || num === OFFICIAL_SUPPORT_CONTACT) {
    return "";
  }
  return num;
}

export function normalizePaymentsConfig(
  raw: any,
  def: PaymentsGatewayConfig = DEFAULT_PAYMENTS_CONFIG
): PaymentsGatewayConfig {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  let bkashAcc = cleanReceivingNumber(src.bkash_account_number);
  let merchantBkashAcc = cleanReceivingNumber(src.merchant_bkash_account_number);
  let nagadAcc = cleanReceivingNumber(src.nagad_account_number);
  let merchantNagadAcc = cleanReceivingNumber(src.merchant_nagad_account_number);

  let bkashType = (["personal", "merchant", "agent"].includes(String(src.bkash_account_type))
    ? src.bkash_account_type
    : def.bkash_account_type) as ManualAccountType;
  let nagadType = (["personal", "merchant", "agent"].includes(String(src.nagad_account_type))
    ? src.nagad_account_type
    : def.nagad_account_type) as ManualAccountType;

  if (bkashType === "merchant" && bkashAcc && !merchantBkashAcc) {
    merchantBkashAcc = bkashAcc;
    bkashAcc = "";
    bkashType = "personal";
  }
  if (nagadType === "merchant" && nagadAcc && !merchantNagadAcc) {
    merchantNagadAcc = nagadAcc;
    nagadAcc = "";
    nagadType = "personal";
  }

  const manualBkashEnabled =
    (src.manual_bkash_enabled !== undefined ? Boolean(src.manual_bkash_enabled) : def.manual_bkash_enabled) &&
    Boolean(bkashAcc);
  const merchantBkashEnabled =
    (src.merchant_bkash_enabled !== undefined ? Boolean(src.merchant_bkash_enabled) : def.merchant_bkash_enabled) &&
    Boolean(merchantBkashAcc);
  const manualNagadEnabled =
    (src.manual_nagad_enabled !== undefined ? Boolean(src.manual_nagad_enabled) : def.manual_nagad_enabled) &&
    Boolean(nagadAcc);
  const merchantNagadEnabled =
    (src.merchant_nagad_enabled !== undefined ? Boolean(src.merchant_nagad_enabled) : def.merchant_nagad_enabled) &&
    Boolean(merchantNagadAcc);

  const manualEnabled =
    (src.manual_enabled !== undefined ? Boolean(src.manual_enabled) : def.manual_enabled) &&
    (manualBkashEnabled || merchantBkashEnabled || manualNagadEnabled || merchantNagadEnabled);

  return {
    ...def,
    ...src,
    bkash_enabled: src.bkash_enabled !== undefined ? Boolean(src.bkash_enabled) : def.bkash_enabled,
    bkash_online_live_configured: Boolean(src.bkash_online_live_configured),
    nagad_enabled: src.nagad_enabled !== undefined ? Boolean(src.nagad_enabled) : def.nagad_enabled,
    manual_enabled: manualEnabled,
    manual_bkash_enabled: manualBkashEnabled,
    merchant_bkash_enabled: merchantBkashEnabled,
    manual_nagad_enabled: manualNagadEnabled,
    merchant_nagad_enabled: merchantNagadEnabled,
    bkash_account_number: bkashAcc,
    bkash_account_id: src.bkash_account_id ? String(src.bkash_account_id) : null,
    bkash_account_type: bkashType,
    merchant_bkash_account_number: merchantBkashAcc,
    merchant_bkash_account_id: src.merchant_bkash_account_id ? String(src.merchant_bkash_account_id) : null,
    nagad_account_number: nagadAcc,
    nagad_account_id: src.nagad_account_id ? String(src.nagad_account_id) : null,
    nagad_account_type: nagadType,
    merchant_nagad_account_number: merchantNagadAcc,
    merchant_nagad_account_id: src.merchant_nagad_account_id ? String(src.merchant_nagad_account_id) : null,
    manual_account_number: bkashAcc || merchantBkashAcc || nagadAcc || merchantNagadAcc,
    support_contact_number: OFFICIAL_SUPPORT_CONTACT,
    helpline_number: OFFICIAL_SUPPORT_CONTACT,
    default_method: (["bkash", "nagad", "manual"].includes(String(src.default_method))
      ? src.default_method
      : def.default_method) as PaymentMethodChoice,
  };
}

export function getReceivingNumberForProvider(
  conf: PaymentsGatewayConfig,
  provider: ManualProviderChoice
): string {
  switch (provider) {
    case "merchant_bkash":
      return conf.merchant_bkash_account_number || "";
    case "manual_nagad":
      return conf.nagad_account_number || "";
    case "merchant_nagad":
      return conf.merchant_nagad_account_number || "";
    case "manual_bkash":
    default:
      return conf.bkash_account_number || "";
  }
}

export interface QrPosterInfo {
  enabled: boolean;
  url: string | null;
  title: string;
  width: number;
  height: number;
}

export function getQrPosterForProvider(
  conf: PaymentsGatewayConfig,
  provider: ManualProviderChoice
): QrPosterInfo {
  const rawUrl = conf[`${provider}_qr_url` as keyof PaymentsGatewayConfig]
    ? String(conf[`${provider}_qr_url` as keyof PaymentsGatewayConfig]).trim()
    : "";
  const resolvedUrl = resolveCoverImageUrl(rawUrl);
  const qrFlag = Boolean(conf[`${provider}_qr_enabled` as keyof PaymentsGatewayConfig]);
  const enabled = Boolean(qrFlag && resolvedUrl && isManualProviderEnabled(conf, provider));

  return {
    enabled,
    url: enabled ? resolvedUrl : null,
    title: String(conf[`${provider}_qr_title` as keyof PaymentsGatewayConfig] || ""),
    width: Number(conf[`${provider}_qr_width` as keyof PaymentsGatewayConfig] || 0),
    height: Number(conf[`${provider}_qr_height` as keyof PaymentsGatewayConfig] || 0),
  };
}

export function isManualProviderEnabled(
  conf: PaymentsGatewayConfig,
  provider: ManualProviderChoice
): boolean {
  if (!conf.manual_enabled) return false;
  switch (provider) {
    case "manual_bkash":
      return Boolean(conf.manual_bkash_enabled && conf.bkash_account_number);
    case "merchant_bkash":
      return Boolean(conf.merchant_bkash_enabled && conf.merchant_bkash_account_number);
    case "manual_nagad":
      return Boolean(conf.manual_nagad_enabled && conf.nagad_account_number);
    case "merchant_nagad":
      return Boolean(conf.merchant_nagad_enabled && conf.merchant_nagad_account_number);
    default:
      return false;
  }
}

export function getAvailableManualProviders(conf: PaymentsGatewayConfig): ManualProviderChoice[] {
  return MANUAL_PROVIDER_ORDER.filter((p) => isManualProviderEnabled(conf, p));
}

export function getManualCheckoutTabLabel(conf: PaymentsGatewayConfig): {
  title: string;
  subtitle: string;
} {
  const avail = getAvailableManualProviders(conf);
  const hasMerchant = avail.some((p) => p.startsWith("merchant_"));
  const hasPersonal = avail.some((p) => p.startsWith("manual_"));
  if (hasMerchant && hasPersonal) {
    return { title: "বিকাশ ও নগদ", subtitle: "Make Payment / Send Money" };
  }
  if (hasMerchant) {
    return { title: "মার্চেন্ট পেমেন্ট", subtitle: "Make Payment (bKash / Nagad)" };
  }
  return { title: "ম্যানুয়াল পেমেন্ট", subtitle: "Send Money (Personal)" };
}

export function resolvePreferredMethod(conf: PaymentsGatewayConfig): PaymentMethodChoice {
  if (conf.default_method === "bkash" && conf.bkash_enabled !== false) return "bkash";
  if (conf.default_method === "nagad" && conf.nagad_enabled === true) return "nagad";
  if (conf.default_method === "manual" && conf.manual_enabled === true) return "manual";
  if (conf.bkash_enabled !== false) return "bkash";
  if (conf.manual_enabled === true) return "manual";
  if (conf.nagad_enabled === true) return "nagad";
  return "bkash";
}

export function resolveEffectiveManualProvider(
  conf: PaymentsGatewayConfig,
  preferred?: ManualProviderChoice | null
): ManualProviderChoice {
  if (preferred && isManualProviderEnabled(conf, preferred)) {
    return preferred;
  }
  const avail = getAvailableManualProviders(conf);
  return avail[0] || "manual_bkash";
}

export function resolvePreferredManualProvider(conf: PaymentsGatewayConfig): ManualProviderChoice {
  return resolveEffectiveManualProvider(conf, null);
}

export function normalizeBdMobileInput(rawPhone: string): string | null {
  const cleaned = (rawPhone || "").trim().replace(/[\s\-]+/g, "");
  let norm = cleaned;
  if (norm.startsWith("+880")) {
    norm = norm.slice(3);
  } else if (norm.startsWith("880")) {
    norm = norm.slice(2);
  }
  return /^01[3-9]\d{8}$/.test(norm) ? norm : null;
}

export function normalizeTrxIdInput(rawTrx: string): string | null {
  const trx = (rawTrx || "").trim().replace(/\s+/g, "").toUpperCase();
  return /^[A-Z0-9]{6,32}$/.test(trx) ? trx : null;
}
