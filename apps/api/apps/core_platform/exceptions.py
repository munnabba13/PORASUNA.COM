# -*- coding: utf-8 -*-
from typing import Any, Dict, Optional

# Master registry of 61 Error Codes from api-spec.md §11
PORASUNA_ERROR_REGISTRY: Dict[str, Dict[str, Any]] = {
    "IDENTIFIER_ALREADY_EXISTS": {
        "status": 400,
        "message": "এই ফোন নম্বর বা ইমেইল দিয়ে পূর্বেই অ্যাকাউন্ট খোলা হয়েছে।",
        "description": "নিবন্ধনে ডুপ্লিকেট মোবাইল বা ইমেইল প্রবেশ করালে।"
    },
    "IDEMPOTENCY_KEY_REQUIRED": {
        "status": 400,
        "message": "আর্থিক ও স্পর্শকাতর মিউটেশনে Idempotency-Key হেডার আবশ্যক।",
        "description": "চিহ্নিত এন্ডপয়েন্টে Idempotency-Key হেডার অনুপস্থিত থাকলে।"
    },
    "SSRF_ATTEMPT_BLOCKED": {
        "status": 400,
        "message": "ড্রাইভ লিংকটি অবৈধ বা নিরাপত্তা ঝুঁকিপূর্ণ আইপিতে নির্দেশ করছে।",
        "description": "প্রাইভেট আইপি, ক্লাউড মেটাডাটা বা নন-ড্রাইভ লিংক সাবমিশন চেষ্টা।"
    },
    "INVALID_OTP_CODE": {
        "status": 400,
        "message": "ওটিপি কোডটি সঠিক নয়। অনুগ্রহ করে পুনরায় চেষ্টা করুন।",
        "description": "ভুল ৬-ডিজিটের এসএমএস ওটিপি প্রবেশ করালে।"
    },
    "BAD_REQUEST": {
        "status": 400,
        "message": "অনুরোধটি ত্রুটিপূর্ণ অথবা ইনপুট ভ্যালিডেশন ব্যর্থ হয়েছে।",
        "description": "সাধারণ ক্লায়েন্ট ইনপুট সিনট্যাক্স বা ভ্যালিডেশন ত্রুটি।"
    },
    "INVALID_CREDENTIALS": {
        "status": 401,
        "message": "ভুল মোবাইল নম্বর বা পাসওয়ার্ড প্রদান করা হয়েছে।",
        "description": "লগইন তথ্যে গরমিল। ৩ বার ব্যর্থ হলে টার্নস্টাইল চ্যালেঞ্জ।"
    },
    "TOKEN_EXPIRED": {
        "status": 401,
        "message": "আপনার লগইন সেশনের মেয়াদ শেষ হয়ে গেছে। পুনরায় লগইন করুন।",
        "description": "১৫ মিনিটের JWT এক্সেস টোকেন মেয়াদোত্তীর্ণ হলে।"
    },
    "PENDING_TOKEN_EXPIRED": {
        "status": 401,
        "message": "ডিভাইস প্রতিস্থাপন সেশনের মেয়াদ (৫ মিনিট) শেষ হয়ে গেছে।",
        "description": "২-ডিভাইস সোয়াপের জন্য প্রাপ্ত সাময়িক টোকেন মেয়াদোত্তীর্ণ হলে।"
    },
    "INVALID_WEBHOOK_SIGNATURE": {
        "status": 401,
        "message": "ওয়েবহুকের HMAC সিগনেচার যাচাই ব্যর্থ হয়েছে।",
        "description": "গেটওয়ে প্রেরিত প্রি-শেয়ার্ড সিক্রেট হ্যাশ না মিললে।"
    },
    "UNAUTHORIZED": {
        "status": 401,
        "message": "অনুমোদিত নয়। অনুগ্রহ করে লগইন করুন।",
        "description": "অথেনটিকেশন টোকেন বা সেশন অনুপস্থিত।"
    },
    "SANDBOX_DISABLED": {
        "status": 403,
        "message": "প্রোডাকশন পরিবেশে পেমেন্ট স্যান্ডবক্স সিমুলেটর সম্পূর্ণ নিষিদ্ধ।",
        "description": "লাইভ সার্ভারে sandbox মোড কল করার চেষ্টা করলে।"
    },
    "DOWNLOAD_FORBIDDEN_DRM": {
        "status": 403,
        "message": "এই শিটটি কপিরাইট সুরক্ষিত। এটি কেবল স্ক্রিনে পড়ার জন্য উন্মুক্ত।",
        "description": "is_downloadable = false থাকা শিটের সরাসরি ডাউনলোড এপিআই কল।"
    },
    "DRM_PROTECTED_MATERIAL": {
        "status": 403,
        "message": "এই স্টাডি মেটেরিয়ালটি সরাসরি ডাউনলোডের অনুমতি নেই। এটি শুধুমাত্র অ্যাপ/ব্রাউজার ক্যানভাসে পড়ার জন্য সংরক্ষিত।",
        "description": "is_downloadable = false থাকা মেটেরিয়ালের সরাসরি ডাউনলোড চেষ্টা।"
    },
    "ACCESS_DENIED_EXPIRED": {
        "status": 403,
        "message": "আপনার ব্যাচের মেয়াদ শেষ হয়ে গেছে। পুনরায় সাবস্ক্রাইব করুন।",
        "description": "ব্যাচ মেয়াদ শেষে ভিডিও বা শিটে প্রবেশের সেন্ট্রাল এনটাইটেলমেন্ট ব্লক।"
    },
    "NOT_LINKED_TO_STUDENT": {
        "status": 403,
        "message": "আপনি এই শিক্ষার্থীর অভিভাবক হিসেবে অনুমোদিত নন।",
        "description": "অভিভাবক টোকেনে নির্দিষ্ট শিক্ষার্থীর লিঙ্ক ভেরিফাইড না থাকলে।"
    },
    "MAKER_CANNOT_BE_CHECKER": {
        "status": 403,
        "message": "মেকার নিজে নিজের প্রস্তুতকৃত ড্রাফট অনুমোদন করতে পারবে না।",
        "description": "টু-পারসন নিয়মে একই ব্যবহারকারী মেকার ও চেকার হিসেবে পোস্ট চেষ্টা করলে।"
    },
    "CHECKER_REQUIRED": {
        "status": 403,
        "message": "হোম ও প্রাইসিং পেজ পাবলিশে দ্বিতীয় আরেকজন অ্যাডমিনের অনুমোদন আবশ্যক।",
        "description": "হাই-রিস্ক CMS পেজ তৈরিকারক কর্তৃক এককভাবে পাবলিশ চেষ্টা।"
    },
    "EXAM_NOT_OPEN": {
        "status": 403,
        "message": "পরীক্ষার নির্ধারিত সময় এখনো শুরু হয়নি।",
        "description": "লাইভ কনটেস্ট উইন্ডোর শুরুর সময়ের পূর্বে স্টার্ট রিকোয়েস্ট।"
    },
    "DEVICE_NOT_ACTIVE": {
        "status": 403,
        "message": "আপনার বর্তমান ডিভাইসটি নিবন্ধিত ২টি স্লটের অন্তর্ভুক্ত নয়।",
        "description": "অন্য কোনো অননুমোদিত ব্রাউজার বা ডিভাইস থেকে এক্সাম শুরু চেষ্টা।"
    },
    "DEVICE_SWAP_MONTHLY_LIMIT": {
        "status": 403,
        "message": "চলতি মাসে অনুমোদিত সর্বোচ্চ ২টি ডিভাইস প্রতিস্থাপন সম্পন্ন হয়েছে।",
        "description": "এক ক্যালেন্ডার মাসে তৃতীয়বার ডিভাইস সোয়াপ চেষ্টা করলে।"
    },
    "FORBIDDEN": {
        "status": 403,
        "message": "আপনার এই কার্য সম্পাদনের অনুমতি নেই।",
        "description": "রোল বা পারমিশন অপর্যাপ্ত।"
    },
    "COUPON_NOT_FOUND": {
        "status": 404,
        "message": "কুপন কোডটি সঠিক নয়।",
        "description": "ডাটাবেসে অস্তিত্বহীন কুপন কোড।"
    },
    "CERTIFICATE_NOT_FOUND": {
        "status": 404,
        "message": "প্রদত্ত সনদ আইডির কোনো বৈধ রেকর্ড পাওয়া যায়নি।",
        "description": "পাবলিক ভেরিফিকেশনে ভুল বা জাল সনদ আইডি দিলে অভিন্ন ৪০৪।"
    },
    "NOT_FOUND": {
        "status": 404,
        "message": "অনুরোধকৃত রিসোর্সটি পাওয়া যায়নি।",
        "description": "ইউআরএল বা অবজেক্টের অস্তিত্ব নেই।"
    },
    "DEVICE_LIMIT_EXCEEDED": {
        "status": 409,
        "message": "আপনার সর্বোচ্চ ২টি ডিভাইস স্লট ইতিমধ্যেই অন্য ডিভাইসে নিবন্ধিত।",
        "description": "লগইনের সময় উভয় ডিভাইস স্লট পূর্ণ থাকলে সোয়াপ টোকেনসহ কনফ্লিক্ট।"
    },
    "TRX_ID_ALREADY_USED": {
        "status": 409,
        "message": "এই বিকাশ TrxID দিয়ে পূর্বেই পেমেন্ট যাচাই সম্পন্ন হয়েছে।",
        "description": "পুনরায় ব্যবহৃত TrxID দিয়ে পেমেন্ট সাবমিশন চেষ্টা।"
    },
    "ORDER_ALREADY_PAID": {
        "status": 409,
        "message": "এই অর্ডারটির মূল্য ইতিমধ্যে পরিশোধিত হয়েছে।",
        "description": "পরিশোধিত অর্ডারে পুনরায় পেমেন্ট সেশন তৈরির চেষ্টা।"
    },
    "ATTEMPT_ALREADY_EXISTS": {
        "status": 409,
        "message": "আপনি ইতিমধ্যে এই মডেল টেস্টে অংশ নিয়েছেন। পুনশ্চ চেষ্টা নিষিদ্ধ।",
        "description": "একক চেষ্টার পরীক্ষায় দ্বিতীয়বার শুরু করার চেষ্টা।"
    },
    "ALREADY_SUBMITTED": {
        "status": 409,
        "message": "আপনার পরীক্ষার খাতা ইতিমধ্যে মূল্যায়নের জন্য জমা দেওয়া হয়েছে।",
        "description": "সাবমিট করা পরীক্ষায় পুনরায় উত্তর সিঙ্ক বা সাবমিশন চেষ্টা।"
    },
    "SEQ_GAP": {
        "status": 409,
        "message": "নেটওয়ার্ক ড্রপের কারণে আগের উত্তরের সিঙ্ক মিসিং রয়েছে।",
        "description": "উত্তরের সিকোয়েন্সে ফাঁক থাকলে ড্রপ-প্রুফ রি-সিঙ্ক সংকেত।"
    },
    "VOUCHER_IMMUTABLE": {
        "status": 409,
        "message": "পোস্ট করা ভাউচারে কোনো পরিবর্তন বা মুছে ফেলা সম্পূর্ণ নিষিদ্ধ।",
        "description": "পোস্ট করা একাউন্টিং লেজারে এডিট বা ডিলিটের চেষ্টা।"
    },
    "VOUCHER_ALREADY_POSTED": {
        "status": 409,
        "message": "ভাউচারটি পূর্বেই পোস্ট করা সম্পন্ন হয়েছে।",
        "description": "একই ভাউচার একাধিকবার পোস্ট করার চেষ্টা।"
    },
    "IDEMPOTENCY_CONFLICT": {
        "status": 409,
        "message": "একই Idempotency-Key ভিন্ন পে-লোড সহ পাঠানো হয়েছে।",
        "description": "আইডেমপোটেন্সি কি বিদ্যমান কিন্তু পেলোড হ্যাশ মেলেনি।"
    },
    "EXAM_CLOSED": {
        "status": 410,
        "message": "পরীক্ষার লাইভ সাবমিশন উইন্ডো চিরতরে বন্ধ হয়ে গেছে।",
        "description": "উইন্ডো শেষ হওয়ার পর লেট সাবমিশন চেষ্টা।"
    },
    "PARENT_PAYMENT_EXPIRED": {
        "status": 410,
        "message": "অভিভাবক পেমেন্ট লিঙ্কের ২৪ ঘণ্টার মেয়াদ অতিক্রান্ত হয়েছে।",
        "description": "মেয়াদোত্তীর্ণ প্যারেন্ট টোকেন দিয়ে চেকআউট চেষ্টা।"
    },
    "INVALID_PHONE_FORMAT": {
        "status": 422,
        "message": "মোবাইল নম্বরটি বাংলাদেশি প্রমিত E.164 ফরম্যাটে (+8801...) দিন।",
        "description": "ভুল ফরম্যাটের ফোন নম্বর সাবমিশন।"
    },
    "COURSE_NOT_READY": {
        "status": 422,
        "message": "কোর্সে কোনো সক্রিয় কারিকুলাম টপিক নেই। অপূর্ণাঙ্গ কোর্স প্রকাশ নিষিদ্ধ।",
        "description": "টপিকহীন কোর্স ড্রাফট পাবলিশের চেষ্টা।"
    },
    "CONTRAST_FAILED": {
        "status": 422,
        "message": "থিমের কালার কন্ট্রাস্ট WCAG 2.1 AA মানদণ্ড (৪.৫:১) পূরণ করেনি।",
        "description": "অ্যাক্সেসিবিলিটি গেট ব্যর্থ।"
    },
    "COUPON_EXPIRED": {
        "status": 422,
        "message": "এই কুপন কোডটির মেয়াদ শেষ হয়ে গেছে।",
        "description": "মেয়াদোত্তীর্ণ কুপন প্রয়োগ।"
    },
    "COUPON_LIMIT_EXCEEDED": {
        "status": 422,
        "message": "কুপনটির সর্বোচ্চ ব্যবহারের সার্বিক সীমা পূর্ণ হয়ে গেছে।",
        "description": "ব্যবহারের সীমা অতিক্রম।"
    },
    "COUPON_RESERVE_OUT_OF_QUOTA": {
        "status": 422,
        "message": "কুপনের সকল কোটা বর্তমানে অন্যান্য শিক্ষার্থীর কার্টে হোল্ড আছে।",
        "description": "১৫ মিনিটের রিজার্ভেশন কোটা শেষ।"
    },
    "INSTALLMENT_NOT_ELIGIBLE": {
        "status": 422,
        "message": "কিস্তি সুবিধা কেবলমাত্র ৳৫,০০০ বা তার বেশি মূল্যের কোর্সে প্রযোজ্য।",
        "description": "৫,০০০ টাকার নিচের কোর্সে কিস্তি সুবিধা চাওয়ার চেষ্টা।"
    },
    "REFUND_BLOCKED_CERTIFICATE": {
        "status": 422,
        "message": "কোর্সের ডিজিটাল সার্টিফিকেট ইস্যু থাকায় রিফান্ড নীতি প্রযোজ্য নয়।",
        "description": "সার্টিফিকেট পাওয়া কোর্সে রিফান্ড আবেদন।"
    },
    "REFUND_INELIGIBLE_WATCH": {
        "status": 422,
        "message": "কোর্সের ভিডিও ওয়াচ অগ্রগতি ১৫%-এর বেশি। রিফান্ড অযোগ্য।",
        "description": "১৫% এর বেশি ভিডিও দেখে রিফান্ড আবেদন।"
    },
    "REFUND_INELIGIBLE_TIME": {
        "status": 422,
        "message": "কোর্স ক্রয়ের সময় থেকে ৪৮ ঘণ্টার সময়সীমা অতিক্রান্ত হয়েছে।",
        "description": "৪৮ ঘণ্টা পর রিফান্ড আবেদন।"
    },
    "CERTIFICATE_NOT_ELIGIBLE": {
        "status": 422,
        "message": "১০০% ভিডিও ওয়াচ ও পরীক্ষা সমাপ্তি ব্যতিরেকে সনদ দাবি করা যাবে না।",
        "description": "অপূর্ণ কোর্সে সনদ দাবি।"
    },
    "INSUFFICIENT_WITHDRAWABLE": {
        "status": 422,
        "message": "উত্তোলনের জন্য পর্যাপ্ত উন্মুক্ত ব্যালেন্স নেই (এসক্রো লকড ব্যালেন্স ছাড়া)।",
        "description": "৪৮ ঘণ্টার এসক্রো ব্যালেন্স উত্তোলনের চেষ্টা।"
    },
    "VOUCHER_UNBALANCED": {
        "status": 422,
        "message": "মোট ডেবিট এবং মোট ক্রেডিট সমান নয়। ভাউচারটি ভারসাম্যহীন।",
        "description": "অসম ডেবিট ও ক্রেডিট সহ ভাউচার পোস্টিং চেষ্টা।"
    },
    "VALIDATION_ERROR": {
        "status": 422,
        "message": "প্রদত্ত তথ্যের বিন্যাস বা ফিল্ড ভ্যালিডেশন ব্যর্থ হয়েছে।",
        "description": "ইনপুট ভ্যালিডেশন ফেইলিওর।"
    },
    "PERIOD_CLOSED": {
        "status": 423,
        "message": "এই হিসাবকালটি ক্লোজড। ক্লোজড পিরিয়ডে ব্যাক-ডেটেড পোস্টিং নিষিদ্ধ।",
        "description": "বন্ধ অর্থবছরে ভাউচার পোস্টিং চেষ্টা।"
    },
    "CAPTCHA_REQUIRED": {
        "status": 428,
        "message": "অস্বাভাবিক ট্রাফিকের কারণে টার্নস্টাইল চ্যালেঞ্জ পূরণ আবশ্যক।",
        "description": "টার্নস্টাইল ক্যাপচা প্রয়োজন।"
    },
    "MFA_REQUIRED": {
        "status": 428,
        "message": "সংবেদনশীল স্টাফ অ্যাকাউন্টের জন্য 2FA TOTP কোড প্রদান আবশ্যক।",
        "description": "MFA টোকেন রিকোয়ার্ড।"
    },
    "CHALLENGE_EXPIRED": {
        "status": 428,
        "message": "ওটিপি চ্যালেঞ্জের ৩ মিনিটের মেয়াদ শেষ হয়েছে। নতুন ওটিপি নিন।",
        "description": "ওটিপি সেশনের মেয়াদ শেষ।"
    },
    "CHALLENGE_VOIDED_MAX": {
        "status": 428,
        "message": "৩ বার ভুল ওটিপি দেওয়ার কারণে চ্যালেঞ্জটি বাতিল করা হয়েছে।",
        "description": "৩ বার ভুল ওটিপি ইনপুট।"
    },
    "OTP_COOLDOWN_ACTIVE": {
        "status": 429,
        "message": "পরবর্তী ওটিপি পাঠানোর পূর্বে অনুগ্রহ করে ৬০ সেকেন্ড অপেক্ষা করুন।",
        "description": "৬০ সেকেন্ড কুলডাউন সক্রিয়।"
    },
    "OTP_DAILY_LIMIT_EXCEEDED": {
        "status": 429,
        "message": "২৪ ঘণ্টায় অনুমোদিত সর্বোচ্চ ৫টি ওটিপি রিকোয়েস্টের কোটা শেষ হয়েছে।",
        "description": "দৈনিক ৫টি ওটিপি সীমা অতিক্রান্ত।"
    },
    "IP_BLOCKED": {
        "status": 429,
        "message": "বারবার ভুল চেষ্টার কারণে এই আইপি/ডিভাইস ১৫ মিনিটের জন্য সাময়িক ব্লক।",
        "description": "জিরো স্টুডেন্ট লকআউট নীতির আওতায় আইপি থ্রটলিং।"
    },
    "SUBMIT_RETRY_LATER": {
        "status": 429,
        "message": "সাবমিশন বাফারে চাপ বেশি। অনুগ্রহ করে ৫ সেকেন্ড পর পুনরায় চেষ্টা করুন।",
        "description": "কনকারেন্সি বাফার থ্রটলিং।"
    },
    "RATE_LIMIT_EXCEEDED": {
        "status": 429,
        "message": "অনেক বেশি অনুরোধ করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।",
        "description": "টায়ার্ড রেট লিমিট অতিক্রম।"
    },
    "INTERNAL_SERVER_ERROR": {
        "status": 500,
        "message": "সার্ভারে অপ্রত্যাশিত ত্রুটি ঘটেছে। সেন্ট্রাল সেন্ট্রি অ্যালার্ট পাঠানো হয়েছে।",
        "description": "আনহ্যান্ডেল্ড সার্ভার এক্সেপশন।"
    },
    "MAINTENANCE_MODE": {
        "status": 503,
        "message": "সার্ভারে শিডিউলড মেইনটেন্যান্স চলছে। কিছুক্ষণ পর আবার আসুন।",
        "description": "প্ল্যাটফর্ম মেইনটেন্যান্স উইন্ডো।"
    },
    "SERVICE_UNAVAILABLE": {
        "status": 503,
        "message": "সেবা সাময়িকভাবে অনুপলব্ধ। অনুগ্রহ করে কিছুক্ষণ পর পুনরায় চেষ্টা করুন।",
        "description": "ডিপেনডেন্সি বা গেটওয়ে ডাউন।"
    }
}

class PorasunaException(Exception):
    def __init__(self, code: str = "INTERNAL_SERVER_ERROR", message: Optional[str] = None, status: Optional[int] = None, details: Optional[Dict[str, Any]] = None):
        reg = PORASUNA_ERROR_REGISTRY.get(code, {})
        self.code = code
        self.status = status or reg.get("status", 500)
        self.message = message or reg.get("message", "একটি অভ্যন্তরীণ ত্রুটি ঘটেছে।")
        self.details = details or {}
        super().__init__(self.message)

class IdempotencyKeyRequiredException(PorasunaException):
    def __init__(self, details: Optional[Dict[str, Any]] = None):
        super().__init__(code="IDEMPOTENCY_KEY_REQUIRED", details=details)

class IdempotencyConflictException(PorasunaException):
    def __init__(self, details: Optional[Dict[str, Any]] = None):
        super().__init__(code="IDEMPOTENCY_CONFLICT", details=details)

class DeviceLimitExceededException(PorasunaException):
    def __init__(self, details: Optional[Dict[str, Any]] = None):
        super().__init__(code="DEVICE_LIMIT_EXCEEDED", details=details)

class RateLimitExceededException(PorasunaException):
    def __init__(self, details: Optional[Dict[str, Any]] = None):
        super().__init__(code="RATE_LIMIT_EXCEEDED", details=details)

class UnauthorizedException(PorasunaException):
    def __init__(self, details: Optional[Any] = None, message: Optional[str] = None):
        if isinstance(details, str) and message is None:
            message, details = details, None
        super().__init__(code="UNAUTHORIZED", message=message, details=details)

class InvalidCredentialsException(PorasunaException):
    def __init__(self, details: Optional[Any] = None, message: Optional[str] = None):
        if isinstance(details, str) and message is None:
            message, details = details, None
        super().__init__(code="INVALID_CREDENTIALS", message=message, details=details)

class ForbiddenException(PorasunaException):
    def __init__(self, details: Optional[Any] = None, message: Optional[str] = None):
        if isinstance(details, str) and message is None:
            message, details = details, None
        super().__init__(code="FORBIDDEN", message=message, details=details)

class NotFoundException(PorasunaException):
    def __init__(self, details: Optional[Any] = None, message: Optional[str] = None):
        if isinstance(details, str) and message is None:
            message, details = details, None
        super().__init__(code="NOT_FOUND", message=message, details=details)

class ValidationException(PorasunaException):
    def __init__(self, message: Optional[str] = None, details: Optional[Dict[str, Any]] = None):
        super().__init__(code="VALIDATION_ERROR", message=message, details=details)
