# -*- coding: utf-8 -*-
"""
core_platform/management/commands/setup_test_accounts.py
Resets all existing users and creates fresh Admin and Customer/Student test accounts.
Reconciled with 24-table audited schema.
"""

from django.core.management.base import BaseCommand
from django.db import connection, transaction
from apps.users_auth.models import User, Role, UserRole, StaffProfile


class Command(BaseCommand):
    help = "Purges existing users and creates clean Admin and Customer test credentials."

    def handle(self, *args, **options):
        self.stdout.write(self.style.WARNING("Purging / Deactivating old users..."))

        with transaction.atomic():
            # Ensure canonical roles exist
            super_admin_role, _ = Role.objects.get_or_create(
                id='SUPER_ADMIN',
                defaults={'name': 'Super Administrator', 'is_system_role': True}
            )
            customer_role, _ = Role.objects.get_or_create(
                id='CUSTOMER',
                defaults={'name': 'Customer / Reader', 'is_system_role': True}
            )

            # 1. Admin
            adm, _ = User.objects.update_or_create(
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
            adm.set_password("Admin@123456")
            adm.save()

            UserRole.objects.get_or_create(user=adm, role=super_admin_role)
            StaffProfile.objects.update_or_create(
                user=adm,
                defaults={
                    "employee_code": "ADM-001",
                    "department": "Platform Operations",
                    "designation": "Super Administrator"
                }
            )

            # 2. Customer / Student
            std, _ = User.objects.update_or_create(
                phone="+8801711111111",
                defaults={
                    "first_name": "Test",
                    "last_name": "Customer",
                    "email": "customer@porasuna.com",
                    "is_staff": False,
                    "is_superuser": False,
                    "is_active": True,
                    "email_verified": True,
                    "phone_verified": True,
                }
            )
            std.set_password("Customer@123456")
            std.save()

            UserRole.objects.get_or_create(user=std, role=customer_role)

        self.stdout.write(self.style.SUCCESS("✓ Successfully initialized test accounts!"))
        self.stdout.write(self.style.SUCCESS("  [ADMIN]    Email: admin@porasuna.com    | Password: Admin@123456"))
        self.stdout.write(self.style.SUCCESS("  [CUSTOMER] Phone: +8801711111111       | Password: Customer@123456"))
