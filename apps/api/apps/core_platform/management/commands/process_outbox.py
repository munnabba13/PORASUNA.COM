# -*- coding: utf-8 -*-
import time
from django.core.management.base import BaseCommand
from apps.core_platform.outbox import process_pending_outbox_events


class Command(BaseCommand):
    help = "Processes pending transactional outbox events (SMS, emails, external webhooks)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--batch-size",
            type=int,
            default=50,
            help="Number of events to process per run."
        )
        parser.add_argument(
            "--daemon",
            action="store_true",
            help="Run continuously as a background polling daemon."
        )
        parser.add_argument(
            "--interval",
            type=float,
            default=3.0,
            help="Sleep interval in seconds between polls when in daemon mode."
        )

    def handle(self, *args, **options):
        batch_size = options["batch_size"]
        daemon = options["daemon"]
        interval = options["interval"]

        self.stdout.write(self.style.SUCCESS(f"Starting Transactional Outbox processor (batch={batch_size}, daemon={daemon})..."))

        if not daemon:
            res = process_pending_outbox_events(batch_size=batch_size)
            self.stdout.write(
                self.style.SUCCESS(
                    f"Processed {res['dispatched']} events successfully ({res['failed']} failed, {res['remaining_pending']} remaining)."
                )
            )
            return

        while True:
            try:
                res = process_pending_outbox_events(batch_size=batch_size)
                if res["total_picked"] > 0:
                    self.stdout.write(
                        self.style.SUCCESS(
                            f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] Dispatched {res['dispatched']} events (failed: {res['failed']})."
                        )
                    )
                time.sleep(interval)
            except KeyboardInterrupt:
                self.stdout.write(self.style.WARNING("Outbox daemon stopped by user."))
                break
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"Error in outbox daemon: {e}"))
                time.sleep(interval)
