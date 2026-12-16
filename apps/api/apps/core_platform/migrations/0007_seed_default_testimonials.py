# -*- coding: utf-8 -*-
from django.db import migrations


DEFAULT_TESTIMONIALS = [
    {
        "student_name": "তানভীর আহমেদ",
        "student_name_en": "Tanvir Ahmed",
        "role_label": "HSC ব্যাচ ২৬, ঢাকা কলেজ",
        "role_label_en": "HSC Batch '26, Dhaka College",
        "quote": "এইচএসসি পরীক্ষার সময় প্রচুর গাইড বই লাগে। পড়াশুনা.com-এ সাশ্রয়ী মূল্যে ডিজিটাল বই পেয়েছি। কোনো ওয়াটারমার্ক ছাড়া পড়ার অভিজ্ঞতা সত্যিই অনন্য!",
        "quote_en": "During HSC exams we need so many guidebooks. On Porasuna.com I found affordable digital e-books with a clean watermark-free reading experience!",
        "rating": 5,
        "avatar_color": "emerald",
        "status": "APPROVED",
        "is_active": True,
        "is_featured": True,
        "display_order": 1,
    },
    {
        "student_name": "সাদিয়া আফরোজ",
        "student_name_en": "Sadia Afroz",
        "role_label": "মেডিকেল ভর্তি পরীক্ষার্থী",
        "role_label_en": "Medical Admission Candidate",
        "quote": "মোবাইল ও ল্যাপটপ — দুটি ডিভাইসে একই সাথে সিঙ্ক হয়ে কাজ করে। বাসে যেতে যেতে ফোনে পড়ি, বাসায় ফিরে ল্যাপটপেই ঠিক সেই পৃষ্ঠা থেকে পড়া শুরু করতে পারি।",
        "quote_en": "Both mobile and laptop stay synced seamlessly. I read on my phone during my commute and continue right from the same page on my laptop at home.",
        "rating": 5,
        "avatar_color": "blue",
        "status": "APPROVED",
        "is_active": True,
        "is_featured": True,
        "display_order": 2,
    },
    {
        "student_name": "রাকিবুল হাসান",
        "student_name_en": "Rakibul Hasan",
        "role_label": "ঢাকা বিশ্ববিদ্যালয়",
        "role_label_en": "University of Dhaka",
        "quote": "বিকাশ দিয়ে কেনার সাথে সাথেই ১ সেকেন্ডে বই অ্যাক্টিভ হয়ে যায়। কোনো টেকনিক্যাল জটিলতা নেই। বাংলা সাহিত্যের সব দুর্লভ বই এখানে পেয়েছি।",
        "quote_en": "Instant activation right after paying with bKash — zero technical hassle. I found rare Bangla literature editions all in one place.",
        "rating": 5,
        "avatar_color": "purple",
        "status": "APPROVED",
        "is_active": True,
        "is_featured": True,
        "display_order": 3,
    },
]


def seed_testimonials(apps, schema_editor):
    StudentTestimonial = apps.get_model("core_platform", "StudentTestimonial")
    if StudentTestimonial.objects.exists():
        return
    for item in DEFAULT_TESTIMONIALS:
        StudentTestimonial.objects.create(**item)


def unseed_testimonials(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("core_platform", "0006_studenttestimonial"),
    ]

    operations = [
        migrations.RunPython(seed_testimonials, unseed_testimonials),
    ]
