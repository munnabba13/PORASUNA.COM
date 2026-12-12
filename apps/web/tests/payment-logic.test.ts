import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_PAYMENTS_CONFIG,
  getAvailableManualProviders,
  getQrPosterForProvider,
  normalizeBdMobileInput,
  normalizeTrxIdInput,
  resolveEffectiveManualProvider,
  resolvePreferredMethod,
  getReceivingNumberForProvider,
} from "@/lib/payment-config";
import {
  getGatewayStyle,
  getOrderStatusStyle,
  getPaymentStatusStyle,
} from "@/components/dashboard/orders/types";

test("payment-config isolates Personal vs Merchant bKash/Nagad providers and receiving numbers", () => {
  const conf = {
    ...DEFAULT_PAYMENTS_CONFIG,
    manual_enabled: true,
    manual_bkash_enabled: true,
    merchant_bkash_enabled: true,
    manual_nagad_enabled: false,
    merchant_nagad_enabled: true,
    bkash_account_number: "01711112222",
    merchant_bkash_account_number: "01722223333",
    nagad_account_number: "01833334444",
    merchant_nagad_account_number: "01844445555",
  };

  const avail = getAvailableManualProviders(conf);
  assert.deepEqual(avail, ["manual_bkash", "merchant_bkash", "merchant_nagad"]);
  assert.equal(getReceivingNumberForProvider(conf, "manual_bkash"), "01711112222");
  assert.equal(getReceivingNumberForProvider(conf, "merchant_bkash"), "01722223333");
  assert.equal(getReceivingNumberForProvider(conf, "merchant_nagad"), "01844445555");
  assert.equal(resolveEffectiveManualProvider(conf, "manual_nagad"), "manual_bkash");
});

test("getQrPosterForProvider strictly hides QR when disabled or missing URL", () => {
  const conf = {
    ...DEFAULT_PAYMENTS_CONFIG,
    manual_enabled: true,
    manual_bkash_enabled: true,
    merchant_bkash_enabled: true,
    bkash_account_number: "01711112222",
    merchant_bkash_account_number: "01722223333",
    manual_bkash_qr_enabled: true,
    manual_bkash_qr_url: "/media/qr-personal.png",
    merchant_bkash_qr_enabled: false,
    merchant_bkash_qr_url: "/media/qr-merchant.png",
  };

  const personalQr = getQrPosterForProvider(conf, "manual_bkash");
  assert.equal(personalQr.enabled, true);
  assert.ok(personalQr.url?.includes("/media/qr-personal.png"));

  const merchantQr = getQrPosterForProvider(conf, "merchant_bkash");
  assert.equal(merchantQr.enabled, false);
  assert.equal(merchantQr.url, null);
});

test("mobile, TrxID normalization and preferred gateway resolution work accurately", () => {
  assert.equal(normalizeBdMobileInput("+8801712-345678"), "01712345678");
  assert.equal(normalizeBdMobileInput("8801812345678"), "01812345678");
  assert.equal(normalizeBdMobileInput("01234567890"), null);

  assert.equal(normalizeTrxIdInput("  bkl 9x87 zq2 "), "BKL9X87ZQ2");
  assert.equal(normalizeTrxIdInput("abc"), null);

  assert.equal(
    resolvePreferredMethod({
      ...DEFAULT_PAYMENTS_CONFIG,
      bkash_enabled: false,
      nagad_enabled: false,
      manual_enabled: true,
      default_method: "bkash",
    }),
    "manual"
  );
});

test("order and payment status badge mappers cover SUBMITTED, PROCESSING, REJECTED, CANCELLED, and gateways", () => {
  assert.ok(getOrderStatusStyle("CANCELLED").label.includes("CANCELLED"));
  assert.ok(getOrderStatusStyle("REJECTED").label.includes("REJECTED"));
  assert.ok(getPaymentStatusStyle("SUBMITTED").label.includes("SUBMITTED"));
  assert.ok(getPaymentStatusStyle("PROCESSING").label.includes("PROCESSING"));
  assert.ok(getPaymentStatusStyle("REJECTED").label.includes("REJECTED"));
  assert.equal(getGatewayStyle("merchant_bkash").label, "BKASH MERCHANT");
  assert.equal(getGatewayStyle("manual_nagad").label, "PERSONAL NAGAD");
});
