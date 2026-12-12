import { test, expect } from "@playwright/test";

test.describe("PORASUNA Authentication Flows (E2E)", () => {
  test("login form validates inputs, toggles password visibility, and enforces Remember Me", async ({
    page,
  }) => {
    await page.route("**/api/v1/auth/otp/status", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            otp_enabled: true,
            email_otp_enabled: true,
            mobile_otp_enabled: false,
            otp_test_mode_enabled: false,
            turnstile_enabled: false,
          },
        }),
      });
    });

    await page.route("**/api/v1/auth/social/config", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            google_login_enabled: false,
            facebook_login_enabled: false,
            google_enabled: false,
            facebook_enabled: false,
          },
        }),
      });
    });

    await page.goto("/login");
    await expect(page.locator("#login-identifier")).toBeVisible();

    const pwInput = page.locator("#login-password");
    await pwInput.fill("StrongPass@2026!");
    await expect(pwInput).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: /পাসওয়ার্ড দেখুন/i }).click();
    await expect(pwInput).toHaveAttribute("type", "text");

    // Unchecking Remember Me stores session in sessionStorage rather than localStorage
    let capturedBody: Record<string, any> = {};
    await page.route("**/api/v1/auth/login", async (route) => {
      capturedBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            access_token: "e2e.access.tok",
            refresh_token: "e2e.refresh.tok",
            remember_me: false,
            user: {
              id: "usr-1",
              email: "e2e@porasuna.com",
              phone: "+8801711000001",
              first_name: "E2E",
              roles: ["CUSTOMER"],
            },
          },
        }),
      });
    });
    await page.route("**/api/v1/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { id: "usr-1", email: "e2e@porasuna.com", first_name: "E2E", roles: ["CUSTOMER"] },
        }),
      });
    });
    await page.route("**/api/v1/library", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.locator("#login-identifier").fill("e2e@porasuna.com");
    await page.getByLabel(/মনে রাখুন/i).uncheck();
    await page.getByRole("button", { name: "লগইন করুন" }).click();

    await expect(page).toHaveURL(/\/library/);
    expect(capturedBody.remember_me).toBe(false);

    const sessionToken = await page.evaluate(() => sessionStorage.getItem("access_token"));
    const localToken = await page.evaluate(() => localStorage.getItem("access_token"));
    expect(sessionToken).toBe("e2e.access.tok");
    expect(localToken).toBeNull();
  });

  test("register page displays existing-account prompt with login link and password strength rules", async ({
    page,
  }) => {
    await page.goto("/register");

    await page.locator("#reg-fullname").fill("Test Student");
    await page.locator("#reg-email").fill("existing@porasuna.com");
    await page.locator("#reg-phone").fill("01711000000");

    // Weak password keeps submit disabled and renders live policy rules
    await page.locator("#reg-password").fill("abc12345");
    await expect(page.getByText(/১টি বড় হাতের অক্ষর/)).toBeVisible();
    await expect(page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" })).toBeDisabled();

    // Strong password enables submit button
    await page.locator("#reg-password").fill("StrongPass@2026!");
    await expect(page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" })).toBeEnabled();

    await page.route("**/api/v1/auth/register", async (route) => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          success: false,
          error: {
            code: "IDENTIFIER_ALREADY_EXISTS",
            message: "এই ইমেইল ঠিকানা দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে।",
            details: { field: "email" },
          },
        }),
      });
    });

    await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
    const loginPrompt = page.getByRole("link", { name: /লগইন করুন/i });
    await expect(loginPrompt).toBeVisible();
    await expect(loginPrompt).toHaveAttribute("href", /\/login\?.*identifier=existing%40porasuna\.com/);
  });

  test("dashboard route guard redirects unauthenticated visitor to login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?redirect=%2Fdashboard/);
  });
});
