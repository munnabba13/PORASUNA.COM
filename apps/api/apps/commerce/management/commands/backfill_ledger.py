# -*- coding: utf-8 -*-
from django.core.management.base import BaseCommand
from apps.commerce.accounting import backfill_historical_ledger


class Command(BaseCommand):
    help = "Idempotently backfill double-entry general ledger journal entries from historical commerce records."

    def add_arguments(self, parser):
        parser.add_argument(
            "--allow-closed",
            action="store_true",
            help="Raise on CLOSED/LOCKED periods instead of skipping closed historical periods.",
        )

    def handle(self, *args, **options):
        stats = backfill_historical_ledger(allow_closed_adjustment=bool(options.get("allow_closed")))
        self.stdout.write(
            self.style.SUCCESS(
                f"Backfill complete: orders={stats['orders_posted']}, refunds={stats['refunds_posted']}, "
                f"commissions={stats['commissions_posted']}, clawbacks={stats['clawbacks_posted']}, "
                f"payouts={stats['payouts_posted']}, skipped_closed={stats['skipped_closed']}"
            )
        )
