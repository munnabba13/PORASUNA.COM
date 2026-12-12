import { test, expect } from "@playwright/test";

test.describe("PORASUNA Manual bKash & Nagad Payment Flow (E2E)", () => {
  test("displays strictly isolated bKash and Nagad instructions, official support 01570263959, and submits manual payment", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("access_token", "e2e.student.tok");
      window.localStorage.setItem(
        "user_info",
        JSON.stringify({ id: "u1", email: "student@example.com", first_name: "Rafiq" })
      );
    });

    await page.route("**/api/v1/public/settings**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            payment_gateways_config: {
              value: {
                bkash_enabled: false,
                nagad_enabled: false,
                manual_enabled: true,
                manual_bkash_enabled: true,
                manual_nagad_enabled: true,
                bkash_account_number: "01711112222",
                bkash_account_type: "personal",
                nagad_account_number: "01833334444",
                nagad_account_type: "personal",
                support_contact_number: "01570263959",
                helpline_number: "01570263959",
                default_method: "manual",
              },
            },
          },
        }),
      });
    });

    await page.route("**/api/v1/cart", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: "item-1",
                ebook_id: "ebook-1",
                title: "গণিত মাস্টার ক্লাস ১০",
                slug: "math-10",
                price: "350.00",
              },
            ],
            subtotal: "350.00",
          },
        }),
      });
    });

    let capturedCheckoutPayload: any = null;
    await page.route("**/api/v1/checkout/manual", async (route) => {
      capturedCheckoutPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            order_id: "ord-1",
            order_number: "ORD-2026-9001",
            payment_id: "PAY-MAN-9001",
            gateway: capturedCheckoutPayload.payment_method,
            gateway_name:
              capturedCheckoutPayload.payment_method === "manual_nagad"
                ? "নগদ (পার্সোনাল)"
                : "বিকাশ (পার্সোনাল)",
            receiving_account_number:
              capturedCheckoutPayload.payment_method === "manual_nagad"
                ? "01833334444"
                : "01711112222",
            sender_phone: capturedCheckoutPayload.sender_phone,
            transaction_id: capturedCheckoutPayload.transaction_id,
            payable_amount: "350.00",
            support_contact_number: "01570263959",
          },
        }),
      });
    });

    await page.goto("/cart");

    // Official Support Number box must be clickable with tel:01570263959
    const supportTelLinks = page.locator('a[href="tel:01570263959"]');
    await expect(supportTelLinks.first()).toBeVisible();

    // Initially Personal bKash is selected -> shows ONLY bKash receiving number 01711112222
    const recvNum = page.getByTestId("manual-receiving-number");
    await expect(recvNum).toHaveText("01711112222");
    await expect(page.getByText("বিকাশ (পার্সোনাল):")).toBeVisible();
    await expect(page.getByText("01833334444")).not.toBeVisible();
    await expect(page.getByText("পেমেন্ট নির্দেশাবলি:")).toBeVisible();

    // Switch to Personal Nagad -> immediately shows Nagad 01833334444 & hides bKash number
    await page.getByRole("tab", { name: /নগদ/i }).click();
    await expect(recvNum).toHaveText("01833334444");
    await expect(page.getByText("নগদ (পার্সোনাল):")).toBeVisible();
    await expect(page.getByText("01711112222")).not.toBeVisible();

    // Fill sender mobile & TrxID and submit
    await page.getByPlaceholder("01XXXXXXXXX").fill("+8801955667788");
    await page.getByPlaceholder(/BKL9X87ZQ2/i).fill("nag9x12ab");
    await page.getByRole("button", { name: /ম্যানুয়াল পেমেন্ট সাবমিট/i }).click();

    await expect.poll(() => capturedCheckoutPayload).not.toBeNull();
    expect(capturedCheckoutPayload.payment_method).toBe("manual_nagad");
    expect(capturedCheckoutPayload.sender_phone).toBe("01955667788");
    expect(capturedCheckoutPayload.transaction_id).toBe("NAG9X12AB");

    // Confirmation screen displays order ref, receiving number & post-payment support reminder 01570263959
    await expect(page.getByText("ORD-2026-9001")).toBeVisible();
    await expect(page.getByText("01833334444")).toBeVisible();
    await expect(page.locator('a[href="tel:01570263959"]').first()).toBeVisible();
  });

  test("supports bKash Merchant and Nagad Merchant Make Payment separately from Personal options", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem("access_token", "e2e.student.tok");
      window.localStorage.setItem(
        "user_info",
        JSON.stringify({ id: "u2", email: "merchant_student@example.com", first_name: "Nadia" })
      );
    });

    await page.route("**/api/v1/public/settings**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            payment_gateways_config: {
              value: {
                bkash_enabled: false,
                nagad_enabled: false,
                manual_enabled: true,
                manual_bkash_enabled: true,
                merchant_bkash_enabled: true,
                manual_nagad_enabled: true,
                merchant_nagad_enabled: true,
                bkash_account_number: "01711112222",
                bkash_account_type: "personal",
                merchant_bkash_account_number: "01722223333",
                nagad_account_number: "01833334444",
                nagad_account_type: "personal",
                merchant_nagad_account_number: "01844445555",
                manual_bkash_qr_enabled: true,
                manual_bkash_qr_url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
                merchant_bkash_qr_enabled: true,
                merchant_bkash_qr_url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
                merchant_nagad_qr_enabled: false,
                merchant_nagad_qr_url: null,
                support_contact_number: "01570263959",
                helpline_number: "01570263959",
                default_method: "manual",
              },
            },
          },
        }),
      });
    });

    await page.route("**/api/v1/cart", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: "item-m1",
                ebook_id: "ebook-m1",
                title: "পদার্থবিজ্ঞান স্পেশাল",
                slug: "physics-special",
                price: "550.00",
              },
            ],
            subtotal: "550.00",
          },
        }),
      });
    });

    let capturedMerchantPayload: any = null;
    await page.route("**/api/v1/checkout/merchant", async (route) => {
      capturedMerchantPayload = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            order_id: "ord-m1",
            order_number: "ORD-2026-M777",
            invoice_number: "INV-20261209-M777",
            receipt_number: "INV-20261209-M777",
            receipt_status: "PENDING_VERIFICATION",
            payment_id: "MRC_NGD_777",
            gateway: capturedMerchantPayload.payment_method,
            gateway_name: "নগদ (মার্চেন্ট Make Payment)",
            account_type: "merchant",
            receiving_account_number: "01844445555",
            sender_phone: capturedMerchantPayload.sender_phone,
            transaction_id: capturedMerchantPayload.transaction_id,
            payable_amount: "550.00",
            support_contact_number: "01570263959",
          },
        }),
      });
    });

    await page.goto("/cart");

    // Verify bKash Merchant switches away from Personal bKash into Make Payment mode with its distinct QR
    await page.getByTestId("provider-tab-merchant_bkash").click();
    await expect(page.getByTestId("manual-receiving-number")).toHaveText("01722223333");
    await expect(page.getByTestId("manual-account-type-badge")).toContainText("Merchant");
    await expect(page.getByTestId("payment-qr-poster-card")).toBeVisible();
    await expect(page.getByTestId("payment-qr-image")).toHaveAttribute("src", /mP8z8BQ/);
    await page.getByTestId("payment-qr-enlarge-btn").click();
    await expect(page.getByTestId("payment-qr-zoom-modal")).toBeVisible();
    await page.getByRole("button", { name: "Close QR Preview" }).click();
    await expect(page.getByText("01711112222")).not.toBeVisible();

    // Switch to Nagad Merchant & verify isolation + graceful hidden state when QR is disabled
    await page.getByTestId("provider-tab-merchant_nagad").click();
    await expect(page.getByTestId("manual-receiving-number")).toHaveText("01844445555");
    await expect(page.getByTestId("manual-account-type-badge")).toContainText("Make Payment");
    await expect(page.getByTestId("payment-qr-poster-card")).not.toBeVisible();
    await expect(page.getByText("01722223333")).not.toBeVisible();

    await page.getByPlaceholder("01XXXXXXXXX").fill("01966778899");
    await page.getByPlaceholder(/BKL9X87ZQ2/i).fill("mrcngd777");
    await page.getByRole("button", { name: /ম্যানুয়াল পেমেন্ট সাবমিট/i }).click();

    await expect.poll(() => capturedMerchantPayload).not.toBeNull();
    expect(capturedMerchantPayload.payment_method).toBe("merchant_nagad");
    await expect(page.getByText("INV-20261209-M777")).toBeVisible();
    await expect(page.getByText("01844445555")).toBeVisible();
  });
});
