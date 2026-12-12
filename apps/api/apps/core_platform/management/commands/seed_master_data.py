# -*- coding: utf-8 -*-
"""
core_platform/management/commands/seed_master_data.py
Master Seed Bootstrapper for PORASUNA Platform.
Populates canonical reference data:
- 8 System RBAC Roles
- Master Chart of Accounts (COA) with Standard 8-Digit Operational Codes
- Accounting Periods
- UI Localization Strings (BN + EN)
- Central Feature Flags
"""

import uuid
from datetime import date
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.users_auth.models import Role
from apps.finance.models import ChartOfAccount, AccountingPeriod
from apps.cms.models import UIString, FeatureFlag


class Command(BaseCommand):
    help = "Seeds canonical master reference data (Roles, COA, Periods, UI Strings, Feature Flags)"

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("Starting Master Seed Data Bootstrap..."))

        with transaction.atomic():
            self._seed_roles()
            self._seed_chart_of_accounts()
            self._seed_accounting_periods()
            self._seed_ui_strings()
            self._seed_feature_flags()

        self.stdout.write(self.style.SUCCESS("✓ Master Seed Data Bootstrap Completed Successfully!"))

    def _seed_roles(self):
        roles_data = [
            ('SUPER_ADMIN', 'Super Administrator', 'Full platform governance, security controls, feature toggles and emergency overrides (PRD §4).', True),
            ('FINANCE_MAKER', 'Finance Maker (Junior Accountant)', 'Prepares draft journal vouchers, reconciles bank/gateway deposits, and flags discrepancies (PRD §4).', True),
            ('FINANCE_CHECKER', 'Finance Checker (Senior Accountant)', 'Four-eyes authorizing officer for posting vouchers, approving refunds, and issuing payouts (PRD §4).', True),
            ('ACADEMIC_OPERATOR', 'Academic Operator', 'Curriculum structuring, live class scheduling, cohort management, and question bank moderation (PRD §4).', True),
            ('INSTRUCTOR', 'Course Instructor', 'Course author, live lecture presenter, student mentor, and written assignment evaluator (PRD §4).', True),
            ('SUPPORT_AGENT', 'Customer Support Agent', 'Ticket resolution, OTP device-reset proxy, parent inquiry assistance, and shipment tracking (PRD §4).', True),
            ('PARENT', 'Parent / Legal Guardian', 'Progress digest monitor, attendance and exam grade viewer, and fee payer via Ask Parent to Pay (PRD §4).', True),
            ('STUDENT', 'Enrolled Student', 'Learner enrolled in courses, taking exams, attending live classes, and tracking progress (PRD §4).', True),
        ]
        count = 0
        for role_id, name, desc, is_sys in roles_data:
            _, created = Role.objects.update_or_create(
                id=role_id,
                defaults={
                    'name': name,
                    'description': desc,
                    'is_system_role': is_sys,
                }
            )
            count += 1
        self.stdout.write(f"  [Roles] Seeded {count} canonical RBAC roles.")

    def _seed_chart_of_accounts(self):
        # 1. Root Accounts
        roots = [
            ('1000', 'Assets', 'ASSET', None, False),
            ('2000', 'Liabilities', 'LIABILITY', None, False),
            ('3000', 'Equity', 'EQUITY', None, False),
            ('4000', 'Revenue', 'REVENUE', None, False),
            ('5000', 'Expenses', 'EXPENSE', None, False),
        ]
        root_map = {}
        for code, name, rtype, parent, clearing in roots:
            obj, _ = ChartOfAccount.objects.update_or_create(
                account_code=code,
                defaults={
                    'account_name': name,
                    'root_type': rtype,
                    'parent': parent,
                    'is_reconciled_clearing': clearing,
                    'is_active': True,
                }
            )
            root_map[code] = obj

        # 2. Level 2 Major Categories
        level2 = [
            ('1100', 'Current Assets', 'ASSET', root_map['1000'], False),
            ('1200', 'Non-Current Assets', 'ASSET', root_map['1000'], False),
            ('2100', 'Current Liabilities', 'LIABILITY', root_map['2000'], False),
            ('4100', 'Operating Revenue', 'REVENUE', root_map['4000'], False),
            ('5100', 'Direct Operating Expenses', 'EXPENSE', root_map['5000'], False),
        ]
        l2_map = {}
        for code, name, rtype, parent, clearing in level2:
            obj, _ = ChartOfAccount.objects.update_or_create(
                account_code=code,
                defaults={
                    'account_name': name,
                    'root_type': rtype,
                    'parent': parent,
                    'is_reconciled_clearing': clearing,
                    'is_active': True,
                }
            )
            l2_map[code] = obj

        # 3. Standard 8-Digit Operational Accounts
        operational_accounts = [
            # Cash & Clearing Accounts (Assets)
            ('10101000', 'Operational Bank Account (Main)', 'ASSET', l2_map['1100'], False),
            ('10102000', 'bKash Collection Clearing Account', 'ASSET', l2_map['1100'], True),
            ('10215101', 'bKash PGW Clearing Account', 'ASSET', l2_map['1100'], True),
            ('10215102', 'Nagad PGW Clearing Account', 'ASSET', l2_map['1100'], True),
            ('10215103', 'SSLCommerz PGW Clearing Account', 'ASSET', l2_map['1100'], True),
            ('10301000', 'Student Installments Receivable', 'ASSET', l2_map['1100'], False),

            # Payables, Deferred Revenue & Escrow (Liabilities)
            ('20101000', 'Deferred Course Revenue', 'LIABILITY', l2_map['2100'], False),
            ('20103000', 'Teacher Royalties Payable (70%)', 'LIABILITY', l2_map['2100'], False),
            ('20104000', 'VAT and Withholding Tax Payable', 'LIABILITY', l2_map['2100'], False),
            ('20105000', 'Affiliate Commissions Payable', 'LIABILITY', l2_map['2100'], False),

            # Equity
            ('30101000', 'Retained Earnings', 'EQUITY', root_map['3000'], False),

            # Revenue & Contra-Revenue
            ('40101000', 'Paid Course Sales Revenue (30%)', 'REVENUE', l2_map['4100'], False),
            ('40102000', 'Physical Book Sales Revenue', 'REVENUE', l2_map['4100'], False),
            ('40109000', 'Coupon Discounts Contra-Revenue', 'REVENUE', l2_map['4100'], False),

            # Operating Expenses
            ('50101000', 'Payment Gateway Processing Fees', 'EXPENSE', l2_map['5100'], False),
            ('50180005', 'Payment Gateway Transaction Charges', 'EXPENSE', l2_map['5100'], False),
            ('50180030', 'Courier Return Bad Debt Expense', 'EXPENSE', l2_map['5100'], False),
        ]
        for code, name, rtype, parent, clearing in operational_accounts:
            ChartOfAccount.objects.update_or_create(
                account_code=code,
                defaults={
                    'account_name': name,
                    'root_type': rtype,
                    'parent': parent,
                    'is_reconciled_clearing': clearing,
                    'is_active': True,
                }
            )
        total_coa = ChartOfAccount.objects.count()
        self.stdout.write(f"  [COA] Seeded {total_coa} hierarchical accounts (including standard 8-digit codes).")

    def _seed_accounting_periods(self):
        count = 0
        for year in [2026, 2027]:
            for month in range(1, 13):
                pname = f"{year}-{month:02d}"
                start_d = date(year, month, 1)
                # determine last day of month
                if month in [1, 3, 5, 7, 8, 10, 12]:
                    last_day = 31
                elif month in [4, 6, 9, 11]:
                    last_day = 30
                else:
                    last_day = 29 if year % 4 == 0 else 28
                end_d = date(year, month, last_day)

                AccountingPeriod.objects.update_or_create(
                    fiscal_year=year,
                    period_month=month,
                    defaults={
                        'period_name': pname,
                        'start_date': start_d,
                        'end_date': end_d,
                        'is_closed': False,
                    }
                )
                count += 1
        self.stdout.write(f"  [Periods] Seeded {count} monthly accounting periods (2026-2027).")

    def _seed_ui_strings(self):
        ui_strings_data = [
            ('common', 'brand_name', 'bn', 'পড়াশুনা (PORASUNA)'),
            ('common', 'brand_name', 'en', 'PORASUNA'),
            ('auth', 'login_title', 'bn', 'আপনার অ্যাকাউন্টে লগইন করুন'),
            ('auth', 'login_title', 'en', 'Log in to your account'),
            ('auth', 'otp_prompt', 'bn', 'আপনার ফোনে পাঠানো ওটিপি কোডটি লিখুন'),
            ('auth', 'otp_prompt', 'en', 'Enter the OTP code sent to your phone'),
            ('commerce', 'pay_now', 'bn', 'এখনই পেমেন্ট করুন'),
            ('commerce', 'pay_now', 'en', 'Pay Now'),
            ('exams', 'exam_submit', 'bn', 'পরীক্ষা জমা দিন'),
            ('exams', 'exam_submit', 'en', 'Submit Exam'),
            ('exams', 'merit_rank', 'bn', 'মেধাক্রম'),
            ('exams', 'merit_rank', 'en', 'Merit Rank'),
            ('errors', 'device_limit', 'bn', 'আপনার সর্বোচ্চ ২টি ডিভাইসের সীমা অতিক্রান্ত হয়েছে।'),
            ('errors', 'device_limit', 'en', 'Your maximum 2-device limit has been exceeded.'),
        ]
        count = 0
        for ns, key, loc, val in ui_strings_data:
            UIString.objects.update_or_create(
                namespace=ns,
                key=key,
                locale=loc,
                defaults={'value': val, 'version': 1}
            )
            count += 1
        self.stdout.write(f"  [UI Strings] Seeded {count} bilingual localization strings.")

    def _seed_feature_flags(self):
        flags = [
            ('SANDBOX_SIMULATOR', 'Allows bKash/Nagad mock payments in sandbox development mode', True, 100, 'development'),
            ('ASK_PARENT_TO_PAY', 'Enables signed cryptographic links for parents to pay student fees', True, 100, 'development'),
            ('SPEED_BONUS_SCORING', 'Sub-0.0001 speed bonus calculation for tie-breaking leaderboard', True, 100, 'development'),
            ('CLEAN_DRM_READER', 'Canvas DRM PDF rendering with screenshot and print protection', True, 100, 'development'),
        ]
        count = 0
        for key, desc, enabled, pct, env in flags:
            FeatureFlag.objects.update_or_create(
                flag_key=key,
                defaults={
                    'description': desc,
                    'is_enabled': enabled,
                    'rollout_percentage': pct,
                    'environment': env,
                }
            )
            count += 1
        self.stdout.write(f"  [Feature Flags] Seeded {count} system feature flags.")
