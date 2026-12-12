# -*- coding: utf-8 -*-
"""
apps/core_platform/management/commands/seed_porasuna.py
Seeds initial database state for PORASUNA Phase 1:
- Superuser: admin@porasuna.com / Admin@123456
- System Roles (SUPER_ADMIN, CUSTOMER, SUPPORT_AGENT)
- Initial Categories
- Initial Authors
- Sample E-Books with files
- Storage Connections
- Promo Coupon: PORASUNA20
"""

from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from datetime import timedelta

from apps.users_auth.models import User, Role, UserRole, StaffProfile
from apps.ebooks.models import (
    EBookCategory, EBookAuthor, EBook, EBookFile, StorageConnection
)
from apps.commerce.models import Coupon
from apps.core_platform.models import PlatformSetting
from apps.core_platform.cms_settings import seed_frontend_cms_settings


class Command(BaseCommand):
    help = "Seeds initial database state for PORASUNA (Categories, Authors, E-Books, Storage, Coupon, Superuser)"

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("Starting PORASUNA Phase 1 Database Seeding..."))

        with transaction.atomic():
            # 1. System Roles
            self.stdout.write("  Seeding system roles...")
            roles = [
                ('SUPER_ADMIN', 'Super Administrator', 'Full platform governance and administrative control', True),
                ('CUSTOMER', 'Customer / Reader', 'Registered reader with library and reading access', True),
                ('SUPPORT_AGENT', 'Support Agent', 'Customer care, device reset and assistance', True),
            ]
            role_objs = {}
            for r_id, r_name, r_desc, is_sys in roles:
                obj, _ = Role.objects.update_or_create(
                    id=r_id,
                    defaults={'name': r_name, 'description': r_desc, 'is_system_role': is_sys}
                )
                role_objs[r_id] = obj

            # 2. Superuser admin@porasuna.com / Admin@123456
            self.stdout.write("  Creating superuser: admin@porasuna.com...")
            admin_user, _ = User.objects.update_or_create(
                email="admin@porasuna.com",
                defaults={
                    "first_name": "Platform",
                    "last_name": "Admin",
                    "phone": "+8801700000000",
                    "is_staff": True,
                    "is_superuser": True,
                    "is_active": True,
                    "email_verified": True,
                    "phone_verified": True,
                }
            )
            admin_user.set_password("Admin@123456")
            admin_user.save()
            UserRole.objects.get_or_create(user=admin_user, role=role_objs['SUPER_ADMIN'])
            StaffProfile.objects.update_or_create(
                user=admin_user,
                defaults={
                    "employee_code": "ADM-001",
                    "department": "Platform Governance",
                    "designation": "Super Administrator"
                }
            )

            # 3. Storage Connections
            self.stdout.write("  Seeding storage connections...")
            StorageConnection.objects.update_or_create(
                id="server_storage_primary",
                defaults={
                    "provider": "server_local",
                    "base_path_or_folder_id": "/data/ebook_storage/vault",
                    "is_active": True,
                    "health_status": "HEALTHY",
                }
            )
            StorageConnection.objects.update_or_create(
                id="google_drive_primary",
                defaults={
                    "provider": "google_drive",
                    "base_path_or_folder_id": "1AbCdEfGhIjKlMnOpQrStUvWxYz",
                    "is_active": True,
                    "health_status": "HEALTHY",
                }
            )

            # 4. Categories
            self.stdout.write("  Seeding categories...")
            cat_data = [
                ("বিজ্ঞান ও প্রযুক্তি", "science-technology", 1),
                ("সাহিত্য ও উপন্যাস", "literature", 2),
                ("ক্যারিয়ার ও স্কিল ডেভেলপমেন্ট", "career-skills", 3),
                ("ইসলামিক জ্ঞান ও জীবন", "islamic-studies", 4),
            ]
            categories = {}
            for name, slug, order in cat_data:
                cat, _ = EBookCategory.objects.update_or_create(
                    slug=slug,
                    defaults={"name": name, "display_order": order, "is_active": True}
                )
                categories[slug] = cat

            # 5. Authors
            self.stdout.write("  Seeding authors...")
            author_data = [
                ("আরিফ আজাদ", "arif-azad", "জনপ্রিয় সমকালীন চিন্তাশীল লেখক ও গবেষক।"),
                ("ঝংকার মাহবুব", "jhankar-mahbub", "সিনিয়র সফটওয়্যার ইঞ্জিনিয়ার, শিক্ষাবিদ ও লেখক।"),
                ("ড. মুহম্মদ জাফর ইকবাল", "muhammed-zafar-iqbal", "বিশিষ্ট কথাসাহিত্যিক, পদার্থবিদ ও লেখক।"),
            ]
            authors = {}
            for name, slug, bio in author_data:
                author, _ = EBookAuthor.objects.update_or_create(
                    slug=slug,
                    defaults={"name": name, "bio": bio, "is_active": True}
                )
                authors[slug] = author

            # 6. Sample E-Books
            self.stdout.write("  Seeding sample e-books...")
            book1, _ = EBook.objects.update_or_create(
                slug="programming-hero-python",
                defaults={
                    "title": "পাইথন দিয়ে প্রোগ্রামিং শেখা",
                    "category": categories["science-technology"],
                    "author": authors["jhankar-mahbub"],
                    "regular_price": Decimal("350.00"),
                    "sale_price": Decimal("280.00"),
                    "total_pages": 240,
                    "is_downloadable": False,
                    "storage_provider": "server_local",
                    "status": "PUBLISHED",
                    "published_at": timezone.now(),
                    "description": "সহজ বাংলায় প্রোগ্রামিংয়ের হাতেখড়ি ও বাস্তবমুখী প্রজেক্ট তৈরির পূর্ণাঙ্গ নির্দেশিকা।",
                }
            )
            EBookFile.objects.update_or_create(
                ebook=book1,
                is_sample=False,
                defaults={
                    "storage_provider": "server_local",
                    "file_path_or_id": "/data/ebook_storage/vault/programming-hero-python.pdf",
                    "file_format": "pdf",
                    "file_size_bytes": 14580210,
                    "sha256_hash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                }
            )

            book2, _ = EBook.objects.update_or_create(
                slug="paradoxical-sajid",
                defaults={
                    "title": "প্যারাডক্সিক্যাল সাজিদ",
                    "category": categories["islamic-studies"],
                    "author": authors["arif-azad"],
                    "regular_price": Decimal("280.00"),
                    "sale_price": Decimal("240.00"),
                    "total_pages": 192,
                    "is_downloadable": False,
                    "storage_provider": "google_drive",
                    "status": "PUBLISHED",
                    "published_at": timezone.now(),
                    "description": "যুক্তির কষ্টিপাথরে বিশ্বাসের অনন্য আখ্যান ও সমকালীন চিন্তার খোরাক।",
                }
            )
            EBookFile.objects.update_or_create(
                ebook=book2,
                is_sample=False,
                defaults={
                    "storage_provider": "google_drive",
                    "file_path_or_id": "1AbCdEfGhIjKlMnOpQrStUvWxYz",
                    "file_format": "pdf",
                    "file_size_bytes": 11245000,
                    "sha256_hash": "f2ca1bb6c7e907d06dafe4687e579fce76b37e4e93b7605022da52e6ccc26fd2",
                }
            )

            # 7. Promo Coupon PORASUNA20
            self.stdout.write("  Seeding coupon: PORASUNA20...")
            Coupon.objects.update_or_create(
                code="PORASUNA20",
                defaults={
                    "discount_type": "PERCENTAGE",
                    "discount_value": Decimal("20.00"),
                    "max_discount_cap": Decimal("200.00"),
                    "min_order_amount": Decimal("100.00"),
                    "valid_from": timezone.now(),
                    "valid_until": timezone.now() + timedelta(days=365),
                    "usage_limit_total": 5000,
                    "usage_limit_per_user": 1,
                    "is_active": True,
                }
            )

            # 8. Platform Settings
            self.stdout.write("  Seeding platform settings...")
            PlatformSetting.objects.update_or_create(
                id="bkash_live_enabled",
                defaults={"value": {"enabled": False}, "description": "Enable bKash Live Payment Gateway", "is_public": True}
            )
            PlatformSetting.objects.update_or_create(
                id="meta_capi_enabled",
                defaults={"value": {"enabled": True}, "description": "Enable Meta Conversions API Server Dispatch", "is_public": False}
            )
            PlatformSetting.objects.update_or_create(
                id="dual_storage_primary",
                defaults={"value": {"provider": "server_local"}, "description": "Primary E-Book Storage Engine", "is_public": False}
            )
            seed_frontend_cms_settings()

        self.stdout.write(self.style.SUCCESS("✓ PORASUNA Phase 1 Database Seeding Completed Successfully!"))
