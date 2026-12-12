# -*- coding: utf-8 -*-
"""
apps/users_auth/email.py
Email Notification & Delivery Engine for PORASUNA Digital E-Book Marketplace.
Primary OTP Channel for user authentication, registration, password reset, and device swap challenges.
"""

import logging
from pathlib import Path
from typing import Dict, Any, Optional
from email.message import MIMEPart
from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)

BRAND_LOGO_CID = "porasuna-brand-logo"
BRAND_LOGO_ASSET_PATH = Path(__file__).resolve().parent / "assets" / "brand-logo.png"


def _load_brand_logo_bytes() -> Optional[bytes]:
    """Loads the official Porasuna.com BrandIcon PNG bytes for inline CID email embedding."""
    try:
        if BRAND_LOGO_ASSET_PATH.is_file():
            return BRAND_LOGO_ASSET_PATH.read_bytes()
    except Exception as err:
        logger.warning(f"Could not read brand logo asset at {BRAND_LOGO_ASSET_PATH}: {err}")
    return None


def _build_brand_header_html(brand_name: str, tagline: str, has_cid_logo: bool = True) -> str:
    """
    Renders an email-client-safe (Gmail/Outlook/Apple Mail) brand lockup banner
    matching Porasuna's official Dark Navy-Teal gradient & BrandIcon.
    """
    logo_cell = ""
    if has_cid_logo:
        logo_cell = f"""
              <td style="vertical-align: middle; padding-right: 12px;">
                <img src="cid:{BRAND_LOGO_CID}" width="46" height="46" alt="Porasuna.com" style="display: block; width: 46px; height: 46px; border-radius: 12px; border: 1.5px solid rgba(255, 255, 255, 0.24);" />
              </td>"""
    return f"""
    <!-- Brand Header -->
    <div style="background-color: #075E59; background: linear-gradient(135deg, #101B2B 0%, #075E59 58%, #0B836C 100%); padding: 26px 24px; text-align: center; color: #ffffff;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 0 auto;">
        <tr>{logo_cell}
          <td style="vertical-align: middle; text-align: left;">
            <div style="font-size: 24px; font-weight: 800; letter-spacing: -0.4px; line-height: 1.1; color: #ffffff; margin: 0;">
              {brand_name}<span style="color: #FB7185; font-size: 16px; font-weight: 800; margin-left: 1px;">.com</span>
            </div>
            <div style="font-size: 11px; font-weight: 600; color: #5EEAD4; margin-top: 4px; letter-spacing: 0.2px;">
              {tagline}
            </div>
          </td>
        </tr>
      </table>
    </div>"""

BENGALI_DIGIT_MAP = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def _to_bengali_digits(val: int) -> str:
    return str(val).translate(BENGALI_DIGIT_MAP)


PURPOSE_TITLES = {
    "LOGIN": "লগইন ভেরিফিকেশন (Login)",
    "REGISTRATION": "নতুন অ্যাকাউন্ট নিবন্ধন (Registration)",
    "PASSWORD_RESET": "পাসওয়ার্ড রিসেট (Password Reset)",
    "DEVICE_SWAP": "ডিভাইস সোয়াপ সিকিউরিটি চ্যালেঞ্জ (Device Swap)",
}

PURPOSE_DESCRIPTIONS = {
    "LOGIN": "আপনার অ্যাকাউন্টে নিরাপদে লগইন করার জন্য",
    "REGISTRATION": "পড়াশুনা.com এ আপনার নতুন অ্যাকাউন্ট সক্রিয় করার জন্য",
    "PASSWORD_RESET": "আপনার অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করার জন্য",
    "DEVICE_SWAP": "নতুন ডিভাইসে আপনার বই ও লাইব্রেরি পড়ার অনুমতি দেওয়ার জন্য",
}


def render_otp_email_html(
    code: str,
    purpose: str = "LOGIN",
    expiry_minutes: Optional[int] = None,
    has_cid_logo: bool = True,
) -> str:
    purpose_title = PURPOSE_TITLES.get(purpose, "নিরাপত্তা ভেরিফিকেশন")
    purpose_desc = PURPOSE_DESCRIPTIONS.get(purpose, "ভেরিফিকেশন সম্পন্ন করার জন্য")
    mins = expiry_minutes if expiry_minutes is not None else (5 if purpose == "PASSWORD_RESET" else 1)
    bn_mins = _to_bengali_digits(mins)

    if purpose == "PASSWORD_RESET":
        header_html = _build_brand_header_html(
            brand_name="Porasuna",
            tagline="Digital E-Book &amp; Smart Reader",
            has_cid_logo=has_cid_logo,
        )
        return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Porasuna.com - Password Reset Verification Code</title>
</head>
<body style="margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #F0FAF7; color: #12141F;">
  <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; border: 1px solid #D9F5EB; overflow: hidden; box-shadow: 0 12px 28px -6px rgba(16, 27, 43, 0.10);">
    {header_html}
    <div style="padding: 34px 28px; text-align: center;">
      <div style="display: inline-block; padding: 6px 14px; background: #F0FAF7; border: 1px solid #D9F5EB; border-radius: 9999px; font-size: 12px; font-weight: 700; color: #075E59; margin-bottom: 16px;">
        Password Reset Verification
      </div>
      <h2 style="font-size: 20px; font-weight: 800; color: #101B2B; margin: 0 0 12px 0;">
        Hello,
      </h2>
      <p style="font-size: 14px; color: #475569; line-height: 1.65; margin: 0 0 22px 0;">
        We received a request to reset the password associated with your <strong>Porasuna.com</strong> account. Your password reset verification code is:
      </p>
      <div style="background: #F0FAF7; border: 2px dashed #07866F; border-radius: 14px; padding: 18px 26px; display: inline-block; margin-bottom: 22px;">
        <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #075E59; font-family: 'Courier New', Courier, monospace;">{code}</span>
      </div>
      <div style="background: #F0FAF7; border: 1px solid #D9F5EB; border-radius: 10px; padding: 10px 16px; margin-bottom: 20px; font-size: 12px; font-weight: 700; color: #075E59;">
        This verification code is valid for {mins} minutes.
      </div>
      <p style="font-size: 12px; color: #64748b; line-height: 1.6; margin: 0 0 14px 0;">
        If you did not request a password reset, you can safely ignore this email. Your existing password will remain unchanged.
      </p>
      <p style="font-size: 12px; color: #101B2B; font-weight: 700; margin: 0;">
        Thank you for using Porasuna.com.<br/>The Porasuna.com Team
      </p>
    </div>
    <div style="background: #F8FAFC; border-top: 1px solid #E2E8F0; padding: 16px 24px; text-align: center; font-size: 11px; color: #94a3b8;">
      © 2026 Porasuna.com — All rights reserved.
    </div>
  </div>
</body>
</html>"""

    header_html = _build_brand_header_html(
        brand_name="পড়াশুনা",
        tagline="ডিজিটাল ই-বুক ও স্মার্ট রিডার",
        has_cid_logo=has_cid_logo,
    )
    html = f"""<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>পড়াশুনা.com ওটিপি ভেরিফিকেশন</title>
</head>
<body style="margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f1f5f9; color: #1e293b;">
  <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05);">
    {header_html}

    <!-- Body Content -->
    <div style="padding: 36px 28px; text-align: center;">
      <div style="display: inline-block; padding: 6px 14px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 9999px; font-size: 12px; font-weight: 700; color: #047857; margin-bottom: 16px;">
        {purpose_title}
      </div>

      <h2 style="font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 10px 0;">
        আপনার ওটিপি ভেরিফিকেশন কোড
      </h2>

      <p style="font-size: 14px; color: #64748b; line-height: 1.6; margin: 0 0 24px 0;">
        পড়াশুনা.com এ {purpose_desc} নিচের ৬-সংখ্যার ওটিপি কোডটি ব্যবহার করুন:
      </p>

      <!-- OTP Box -->
      <div style="background: #f8fafc; border: 2px dashed #cbd5e1; border-radius: 14px; padding: 18px 24px; display: inline-block; margin-bottom: 24px;">
        <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #0f172a; font-family: 'Courier New', Courier, monospace;">{code}</span>
      </div>

      <!-- Expiry Alert -->
      <div style="background: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; padding: 10px 16px; margin-bottom: 24px; font-size: 12px; font-weight: 600; color: #be123c;">
        ⏱️ এই কোডের মেয়াদ আগামী {bn_mins} মিনিট পর্যন্ত কার্যকর থাকবে।
      </div>

      <p style="font-size: 12px; color: #94a3b8; line-height: 1.5; margin: 0;">
        ⚠️ আপনি যদি এই ওটিপির জন্য অনুরোধ না করে থাকেন, তবে নির্দ্বিধায় এই ইমেইলটি উপেক্ষা করুন। আপনার অ্যাকাউন্ট সুরক্ষিত রাখতে ওটিপি কোডটি কারো সাথে শেয়ার করবেন না।
      </p>
    </div>

    <!-- Footer -->
    <div style="background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 18px 24px; text-align: center; font-size: 11px; color: #94a3b8;">
      © 2026 JOS / PORASUNA.COM — সর্বস্বত্ব সংরক্ষিত।
    </div>
  </div>
</body>
</html>
"""
    return html


def get_effective_smtp_config() -> Dict[str, Any]:
    """
    Resolves SMTP configuration from Admin GlobalAuthSetting first,
    falling back to Django settings / environment variables.
    """
    db_cfg: Dict[str, Any] = {}
    try:
        from apps.users_auth.models import GlobalAuthSetting
        db_cfg = GlobalAuthSetting.get_otp_smtp_config()
    except Exception:
        db_cfg = {}

    host = (db_cfg.get("host") or getattr(settings, "EMAIL_HOST", "") or "").strip()
    try:
        port = int(db_cfg.get("port") or getattr(settings, "EMAIL_PORT", 587) or 587)
    except (TypeError, ValueError):
        port = 587
    username = (db_cfg.get("username") or getattr(settings, "EMAIL_HOST_USER", "") or "").strip()
    password = db_cfg.get("password") or getattr(settings, "EMAIL_HOST_PASSWORD", "") or ""
    use_tls = db_cfg.get("use_tls")
    if use_tls is None:
        use_tls = bool(getattr(settings, "EMAIL_USE_TLS", True))
    from_email = (
        db_cfg.get("from_email")
        or username
        or getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@porasuna.com")
    ).strip()

    has_smtp = bool(host and host.lower() != "localhost" and username and password)
    return {
        "host": host,
        "port": port,
        "username": username,
        "password": password,
        "use_tls": bool(use_tls),
        "from_email": from_email,
        "has_smtp": has_smtp,
        "source": "admin_db" if (db_cfg.get("host") and has_smtp) else ("env" if has_smtp else "none"),
    }


def send_otp_email(
    email: str,
    code: str,
    purpose: str = "LOGIN",
    allow_simulated: bool = False,
    expiry_seconds: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Primary OTP Dispatcher via Live SMTP Email.
    Sends HTML OTP email via Admin-configured or env SMTP.
    Only simulates to console when `allow_simulated=True` (Test Mode / automated tests).
    """
    import sys
    from django.core.mail import EmailMultiAlternatives, get_connection

    clean_email = email.lower().strip()
    purpose_title = PURPOSE_TITLES.get(purpose, "নিরাপত্তা ভেরিফিকেশন")
    computed_expiry_minutes = (
        max(1, (int(expiry_seconds) + 59) // 60)
        if expiry_seconds is not None
        else None
    )
    if purpose == "PASSWORD_RESET":
        reset_mins = computed_expiry_minutes if computed_expiry_minutes is not None else 5
        # Never expose OTP in the email subject line
        subject = "Porasuna.com - Password Reset Verification Code"
        plain_message = (
            "Hello,\n\n"
            "We received a request to reset the password associated with your Porasuna.com account.\n\n"
            f"Your password reset verification code is: {code}\n\n"
            f"This verification code is valid for {reset_mins} minutes.\n\n"
            "If you did not request a password reset, you can safely ignore this email. "
            "Your existing password will remain unchanged.\n\n"
            "Thank you for using Porasuna.com.\n"
            "The Porasuna.com Team"
        )
    else:
        bn_mins = _to_bengali_digits(computed_expiry_minutes if computed_expiry_minutes is not None else 1)
        # Never expose OTP code in email subject lines / lock-screen previews
        subject = f"পড়াশুনা.com ওটিপি ভেরিফিকেশন কোড — {purpose_title}"
        plain_message = f"পড়াশুনা.com ওটিপি কোড: {code}\nউদ্দেশ্য: {purpose_title}\nমেয়াদ: {bn_mins} মিনিট।"
    logo_bytes = _load_brand_logo_bytes()
    html_content = render_otp_email_html(
        code,
        purpose,
        expiry_minutes=computed_expiry_minutes,
        has_cid_logo=bool(logo_bytes),
    )

    smtp = get_effective_smtp_config()
    is_automated_test = "test" in sys.argv

    logger.info(f"[EMAIL OTP DISPATCH] To: {clean_email} | Purpose: {purpose} | SMTP Ready: {smtp['has_smtp']}")

    try:
        if smtp["has_smtp"] and not is_automated_test:
            connection = get_connection(
                backend="django.core.mail.backends.smtp.EmailBackend",
                host=smtp["host"],
                port=smtp["port"],
                username=smtp["username"],
                password=smtp["password"],
                use_tls=smtp["use_tls"],
                timeout=15,
            )
            msg = EmailMultiAlternatives(
                subject=subject,
                body=plain_message,
                from_email=smtp["from_email"],
                to=[clean_email],
                connection=connection,
            )
            msg.attach_alternative(html_content, "text/html")
            if logo_bytes:
                logo_part = MIMEPart()
                logo_part.set_content(
                    logo_bytes,
                    maintype="image",
                    subtype="png",
                    disposition="inline",
                    cid=f"<{BRAND_LOGO_CID}>",
                    filename="porasuna-logo.png",
                )
                msg.attach(logo_part)
            msg.send(fail_silently=False)
            return {
                "success": True,
                "channel": "EMAIL",
                "email": clean_email,
                "provider": "smtp",
                "status": "SENT",
            }
        elif allow_simulated or is_automated_test:
            print(f"\n=======================================================")
            print(f"📧 [EMAIL OTP SENT] Recipient: {clean_email}")
            print(f"🔑 OTP CODE: {code}")
            print(f"📌 PURPOSE: {purpose} ({purpose_title})")
            print(f"=======================================================\n")
            return {
                "success": True,
                "channel": "EMAIL",
                "email": clean_email,
                "provider": "console_simulated",
                "status": "SENT_SIMULATED",
            }
        else:
            return {
                "success": False,
                "channel": "EMAIL",
                "email": clean_email,
                "provider": "unconfigured",
                "status": "SMTP_NOT_CONFIGURED",
                "error": "লাইভ ইমেইল SMTP সেটআপ করা নেই। অ্যাডমিন ড্যাশবোর্ড (/dashboard/users/otp) থেকে SMTP হোস্ট, ইমেইল ও অ্যাপ পাসওয়ার্ড সেভ করুন।",
            }
    except Exception as err:
        logger.error(f"Failed to dispatch email OTP to {clean_email}: {err}")
        return {
            "success": False,
            "channel": "EMAIL",
            "email": clean_email,
            "provider": "smtp",
            "error": str(err),
            "status": "FAILED",
        }


def _send_branded_html_email(
    *,
    to_email: str,
    subject: str,
    plain_message: str,
    html_content: str,
    simulated_tag: str = "EMAIL NOTIFICATION",
) -> Dict[str, Any]:
    """Shared SMTP / locmem_test / simulated-console dispatcher with branded inline CID logo support."""
    from django.core.mail import EmailMultiAlternatives, get_connection
    import sys

    clean_email = (to_email or "").strip().lower()
    if not clean_email or "@" not in clean_email:
        return {"success": False, "status": "INVALID_EMAIL"}

    logo_bytes = _load_brand_logo_bytes()
    smtp = get_effective_smtp_config()
    is_automated_test = "test" in sys.argv

    try:
        if smtp["has_smtp"] and not is_automated_test:
            connection = get_connection(
                backend="django.core.mail.backends.smtp.EmailBackend",
                host=smtp["host"],
                port=smtp["port"],
                username=smtp["username"],
                password=smtp["password"],
                use_tls=smtp["use_tls"],
                timeout=15,
            )
            msg = EmailMultiAlternatives(
                subject=subject,
                body=plain_message,
                from_email=smtp["from_email"],
                to=[clean_email],
                connection=connection,
            )
            msg.attach_alternative(html_content, "text/html")
            if logo_bytes:
                logo_part = MIMEPart()
                logo_part.set_content(
                    logo_bytes,
                    maintype="image",
                    subtype="png",
                    disposition="inline",
                    cid=f"<{BRAND_LOGO_CID}>",
                    filename="porasuna-logo.png",
                )
                msg.attach(logo_part)
            msg.send(fail_silently=False)
            return {"success": True, "email": clean_email, "provider": "smtp", "status": "SENT"}
        elif is_automated_test:
            send_mail(subject, plain_message, smtp["from_email"], [clean_email], fail_silently=False)
            return {"success": True, "email": clean_email, "provider": "locmem_test", "status": "SENT_TEST"}
        else:
            logger.info(f"[{simulated_tag}] Email queued/simulated for {clean_email}")
            return {"success": True, "email": clean_email, "provider": "console_simulated", "status": "SENT_SIMULATED"}
    except Exception as err:
        logger.warning(f"Failed to send email ({simulated_tag}) to {clean_email}: {err}")
        return {"success": False, "email": clean_email, "status": "FAILED", "error": str(err)}


def send_password_changed_notification_email(to_email: str, user_name: str = "") -> Dict[str, Any]:
    """
    Sends a confirmation email notifying the user that their account password was updated.
    """
    greeting_name = (user_name or "").strip() or "প্রিয় শিক্ষার্থী"
    subject = "পড়াশুনা.com — আপনার অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করা হয়েছে"
    plain_message = (
        f"আসসালামু আলাইকুম {greeting_name},\n\n"
        "আপনার পড়াশুনা.com (Porasuna.com) অ্যাকাউন্টের পাসওয়ার্ড সম্প্রতি সফলভাবে পরিবর্তন করা হয়েছে "
        "এবং নিরাপত্তার স্বার্থে পূর্বের অন্যান্য সেশনগুলো লগআউট করা হয়েছে।\n\n"
        "যদি এটি আপনি না হয়ে থাকেন, তবে অনুগ্রহ করে অবিলম্বে পাসওয়ার্ড রিসেট করুন এবং আমাদের সাপোর্টে যোগাযোগ করুন।\n\n"
        "ধন্যবাদ,\nপড়াশুনা.com সিকিউরিটি টিম"
    )
    logo_bytes = _load_brand_logo_bytes()
    header_html = _build_brand_header_html(
        brand_name="Porasuna",
        tagline="Account Security Notification",
        has_cid_logo=bool(logo_bytes),
    )
    html_content = f"""<!DOCTYPE html>
<html lang="bn">
<head><meta charset="utf-8"><title>Password Changed — Porasuna.com</title></head>
<body style="margin:0;padding:0;background-color:#F0FAF7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#12141F;">
  <div style="max-width:520px;margin:28px auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #D9F5EB;box-shadow:0 10px 25px rgba(7,94,89,0.08);">
    {header_html}
    <div style="padding:28px 28px 24px 28px;font-size:14px;line-height:1.7;">
      <p style="margin:0 0 12px 0;font-weight:700;">আসসালামু আলাইকুম {greeting_name},</p>
      <p style="margin:0 0 14px 0;">
        আপনার <strong>পড়াশুনা.com</strong> অ্যাকাউন্টের পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে। নিরাপত্তার স্বার্থে অন্য সব ডিভাইস/সেশন থেকে লগআউট করা হয়েছে।
      </p>
      <div style="background:#FFF1F2;border:1px solid #FECDD3;border-radius:10px;padding:12px 14px;font-size:13px;color:#881337;">
        যদি আপনি এই পরিবর্তন না করে থাকেন, অনুগ্রহ করে দ্রুত নতুন করে পাসওয়ার্ড রিসেট করুন এবং আমাদের হেল্পডেস্কে যোগাযোগ করুন।
      </div>
    </div>
    <div style="background:#F8FAFC;padding:14px 24px;text-align:center;font-size:11px;color:#64748B;border-top:1px solid #E2E8F0;">
      Porasuna.com • Security Audit Notification
    </div>
  </div>
</body>
</html>"""
    return _send_branded_html_email(
        to_email=to_email,
        subject=subject,
        plain_message=plain_message,
        html_content=html_content,
        simulated_tag="SECURITY NOTIFICATION",
    )


def send_refund_confirmation_email(
    to_email: str,
    *,
    order_number: str,
    amount: str,
    reason: str = "",
    gateway_refund_id: str = "",
    is_partial: bool = False,
) -> Dict[str, Any]:
    """Dispatches refund settlement confirmation email to customer."""
    from django.utils.html import escape

    refund_type = "আংশিক রিফান্ড" if is_partial else "পূর্ণ রিফান্ড"
    subject = f"পড়াশুনা.com — অর্ডার {order_number} এর {refund_type} সম্পন্ন হয়েছে"
    plain_message = (
        f"আসসালামু আলাইকুম,\n\n"
        f"আপনার অর্ডার {order_number}-এর বিপরীতে ৳{amount} টাকা ({refund_type}) সফলভাবে প্রসেস করা হয়েছে।\n"
        f"রেফারেন্স আইডি: {gateway_refund_id or 'N/A'}\n"
        f"কারণ: {reason or 'গ্রাহক রিফান্ড'}\n\n"
        "ধন্যবাদ,\nপড়াশুনা.com ফাইন্যান্স টিম"
    )
    logo_bytes = _load_brand_logo_bytes()
    header_html = _build_brand_header_html(
        brand_name="Porasuna",
        tagline="Refund Settlement Confirmation",
        has_cid_logo=bool(logo_bytes),
    )
    html_content = f"""<!DOCTYPE html>
<html lang="bn">
<head><meta charset="utf-8"><title>Refund Confirmation — Porasuna.com</title></head>
<body style="margin:0;padding:0;background-color:#F0FAF7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#12141F;">
  <div style="max-width:520px;margin:28px auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #D9F5EB;">
    {header_html}
    <div style="padding:28px;font-size:14px;line-height:1.7;">
      <p style="margin:0 0 12px 0;font-weight:700;">{escape(refund_type)} সম্পন্ন হয়েছে</p>
      <p style="margin:0 0 12px 0;">অর্ডার নম্বর: <strong>{escape(order_number)}</strong></p>
      <p style="margin:0 0 12px 0;">রিফান্ড পরিমাণ: <strong>৳{escape(amount)}</strong></p>
      <p style="margin:0 0 12px 0;">রেফারেন্স: <code>{escape(gateway_refund_id or 'N/A')}</code></p>
      <p style="margin:0;color:#475569;font-size:13px;">কারণ: {escape(reason or 'গ্রাহক রিফান্ড')}</p>
    </div>
  </div>
</body>
</html>"""
    return _send_branded_html_email(
        to_email=to_email,
        subject=subject,
        plain_message=plain_message,
        html_content=html_content,
        simulated_tag="REFUND NOTIFICATION",
    )

