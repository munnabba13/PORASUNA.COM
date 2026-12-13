# PORASUNA Android SMS Listener & Auto-Verification Setup

এই ডকুমেন্টে **Personal / Merchant bKash এবং Nagad** পেমেন্টের SMS থেকে স্বয়ংক্রিয়ভাবে `TrxID` ও `Amount` মিলিয়ে অর্ডার কনফার্ম করার সম্পূর্ণ ব্যাকএন্ড ও অ্যান্ড্রয়েড সেটআপ গাইড দেওয়া হয়েছে।

---

## ১. সিস্টেম আর্কিটেকচার (Bidirectional Matching)

ব্যাকএন্ডে **দুই দিক থেকেই অটো-ম্যাচিং** কাজ করে, যাতে আগে SMS আসুক বা আগে ইউজার `TrxID` সাবমিট করুক—দুই ক্ষেত্রেই ইনস্ট্যান্ট ই-বুক আনলক হয়:

1. **SMS আগে এলে:** Android অ্যাপ `POST /api/v1/webhooks/sms-payment` এন্ডপয়েন্টে HMAC-SHA256 স্বাক্ষরসহ SMS পাঠায় -> সার্ভার `IncomingSmsPayment` টেবিলে `UNUSED` হিসেবে সংরক্ষণ করে -> এরপর ইউজার চেকআউটে `TrxID` সাবমিট করা মাত্রই ম্যাচ করে অর্ডার `COMPLETED` ও বই আনলক করে।
2. **অর্ডার আগে সাবমিট হলে:** ইউজার `PENDING` অর্ডার সাবমিট করার পর ব্রাউজার স্ক্রিন প্রতি ৪ সেকেন্ডে অর্ডার স্ট্যাটাস চেক করে -> কয়েক সেকেন্ড পর ফোন থেকে SMS Webhook পৌঁছালেই সার্ভার অটো-ভেরিফাই করে এবং ইউজারের স্ক্রিনে সাথে সাথে **"আমার লাইব্রেরি খুলুন"** বাটন দেখায়।

### নিরাপত্তা গার্ডসমূহ
- **HMAC-SHA256 + Timestamp Replay Protection:** `X-Signature` এবং `X-Timestamp` (সর্বোচ্চ ৩০০ সেকেন্ড ব্যবধান) ছাড়া কোনো Webhook রিকোয়েস্ট গ্রহণ করা হয় না। `SMS_WEBHOOK_SECRET` ফাঁকা থাকলে এন্ডপয়েন্ট `503` রিটার্ন করে (fail-closed)।
- **Outgoing SMS ফিল্টার:** `You have sent`, `Cash Out`, `Mobile Recharge`, `Pay Bill`, বা `Payment ... to` টাইপের আউটগোয়িং SMS স্বয়ংক্রিয়ভাবে উপেক্ষিত (`IGNORED`) হয়।
- **Strict Validation:** `provider` (`BKASH`/`NAGAD`), `trx_id`, `amount`, এবং (ফোন থেকে পাঠানো হলে) `receiver_number` সব মিললে তবেই অটো-অ্যাপ্রুভ হয়; গরমিল হলে `PENDING` থেকে যায় অ্যাডমিন রিভিউয়ের জন্য।

---

## ২. সার্ভার কনফিগারেশন (`.env.production`)

লাইভ সার্ভারের `.env.production` ফাইলে নিচের ভেরিয়েবলগুলো যোগ করুন:

```env
SMS_WEBHOOK_SECRET=<openssl rand -hex 32 বা python secrets.token_hex(32) দিয়ে তৈরি কী>
SMS_AUTO_VERIFY_ENABLED=True
SMS_MATCH_REQUIRE_SENDER_PHONE=False
```

মাইগ্রেশন চালান:
```bash
python manage.py migrate --settings=config.settings.prod
```

---

## ৩. Webhook API স্পেসিফিকেশন

- **Endpoint:** `POST https://porasuna.com/api/v1/webhooks/sms-payment`
- **Headers:**
  - `Content-Type: application/json`
  - `X-Timestamp: <unix_epoch_seconds>` (যেমন: `"1797078000"`)
  - `X-Signature: <hex HMAC-SHA256 of "{X-Timestamp}.{raw_json_body}" using SMS_WEBHOOK_SECRET>`
- **Body:**
  ```json
  {
    "sender_id": "bKash",
    "body": "You have received Tk 500.00 from 01711223344. Fee Tk 0.00. Balance Tk 1500.00. TrxID BKX7788991",
    "receiver_number": "01711000801",
    "device_id": "porasuna_sim_phone_01"
  }
  ```

### অ্যাডমিন মনিটরিং API
- `GET /api/v1/admin/sms-payments?status=UNUSED|MATCHED|UNPARSED` — আসা সব SMS রেকর্ড দেখার জন্য।
- `POST /api/v1/admin/sms-payments/{sms_id}/match` — কোনো `UNUSED` SMS ম্যানুয়ালি পুনরায় ম্যাচ করার জন্য।
- Django Admin (`/admin/commerce/incomingsmspayment/`) থেকেও সব রেকর্ড দেখা যাবে।

---

## ৪. Android SMS Listener (Kotlin + WorkManager) নমুনা

নিজস্ব ফোনের জন্য Google Play Store-এ না দিয়ে সরাসরি APK বিল্ড করে ইনস্টল করুন। অ্যাপের মধ্যে অফলাইন কিউ/রিট্রাইয়ের জন্য **WorkManager** ব্যবহার করা জরুরি:

### `AndroidManifest.xml` পারমিশন
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.RECEIVE_SMS" />
```

### `SmsReceiver.kt` + `SmsUploadWorker.kt`
```kotlin
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (Telephony.Sms.Intents.SMS_RECEIVED_ACTION != intent.action) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isEmpty()) return

        val sender = messages[0].displayOriginatingAddress ?: return
        if (!sender.equals("bKash", ignoreCase = true) &&
            !sender.equals("NAGAD", ignoreCase = true) &&
            sender != "16247" && sender != "16167") {
            return
        }

        val fullBody = messages.joinToString(separator = "") { it.messageBody ?: "" }
        val input = workDataOf(
            "sender_id" to sender,
            "body" to fullBody,
            "receiver_number" to "017XXXXXXXX", // আপনার রিসিভিং সিম নম্বর
            "device_id" to "porasuna_phone_01"
        )

        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val work = OneTimeWorkRequestBuilder<SmsUploadWorker>()
            .setInputData(input)
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(context).enqueue(work)
    }
}
```

### `SmsUploadWorker.kt` (HMAC-SHA256 Signing)
```kotlin
class SmsUploadWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val senderId = inputData.getString("sender_id") ?: return Result.failure()
        val bodyText = inputData.getString("body") ?: return Result.failure()
        val receiverNum = inputData.getString("receiver_number") ?: ""
        val deviceId = inputData.getString("device_id") ?: ""

        val json = JSONObject().apply {
            put("sender_id", senderId)
            put("body", bodyText)
            put("receiver_number", receiverNum)
            put("device_id", deviceId)
        }.toString()

        val timestamp = (System.currentTimeMillis() / 1000L).toString()
        val secret = BuildConfig.SMS_WEBHOOK_SECRET
        val mac = Mac.getInstance("HmacSHA256").apply {
            init(SecretKeySpec(secret.toByteArray(Charsets.UTF_8), "HmacSHA256"))
        }
        val sigBytes = mac.doFinal("$timestamp.$json".toByteArray(Charsets.UTF_8))
        val signature = sigBytes.joinToString("") { "%02x".format(it) }

        val req = Request.Builder()
            .url("https://porasuna.com/api/v1/webhooks/sms-payment")
            .addHeader("Content-Type", "application/json")
            .addHeader("X-Timestamp", timestamp)
            .addHeader("X-Signature", signature)
            .post(json.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        return try {
            OkHttpClient().newCall(req).execute().use { resp ->
                when {
                    resp.isSuccessful -> Result.success()
                    resp.code in 500..599 -> Result.retry()
                    else -> Result.failure()
                }
            }
        } catch (_: Exception) {
            Result.retry()
        }
    }
}
```

### ফোনে সেটআপ চেকলিস্ট
1. Android ফোনে `SMS` পারমিশন Allow করুন।
2. **Settings -> Apps -> [App Name] -> Battery -> Unrestricted** করুন।
3. Xiaomi/Oppo/Vivo/Realme ফোন হলে **Autostart** চালু রাখুন এবং রিসেন্ট অ্যাপ স্ক্রিনে লক করে রাখুন।
4. প্রথম চালুর আগে আপনার ফোনে আসা আসল bKash ও Nagad SMS-এর টেক্সট টেস্ট করে দেখুন (কোনো ফরম্যাট `UNPARSED` এলে `/admin/commerce/incomingsmspayment/` থেকে আসল টেক্সট দেখে প্যাটার্ন আপডেট করা যাবে)।
