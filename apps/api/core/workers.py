"""
ARQ Worker Configuration for PORASUNA Background Tasks.
Implements Queue Segregation:
- Queue 1: high_priority (Auth OTP, Payment Webhooks, Invoices)
- Queue 2: bulk_evaluation (MCQ/Written Exam Grading, OMR Cards, Meta CAPI)
"""

import os
from arq.connections import RedisSettings

REDIS_HOST = os.getenv('REDIS_HOST', '127.0.0.1')
REDIS_PORT = int(os.getenv('REDIS_PORT', '6379'))
REDIS_PASSWORD = os.getenv('REDIS_PASSWORD', None)

class BaseWorkerSettings:
    redis_settings = RedisSettings(
        host=REDIS_HOST,
        port=REDIS_PORT,
        password=REDIS_PASSWORD,
        database=0
    )
    max_jobs = 20
    job_timeout = 60

class WorkerSettings(BaseWorkerSettings):
    """Worker handling high-priority tasks (OTP, payments, receipts)."""
    queue_name = 'high_priority'
    functions = []

class BulkWorkerSettings(BaseWorkerSettings):
    """Worker dedicated to high-volume exam evaluations to prevent blocking transactions."""
    queue_name = 'bulk_evaluation'
    max_jobs = 50
    job_timeout = 300
    functions = []

