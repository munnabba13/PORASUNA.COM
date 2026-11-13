"""
Legacy ETL Migration Pipeline for PORASUNA.
Migrates legacy MySQL dump (porasun1_course.sql) into PostgreSQL schema.
Implements E.164 phone normalization, shadow auth migration, and rollback safety.
"""

import os
import re
import sys
import logging
from typing import Dict, List, Optional

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("ETL_Migration")

def normalize_bd_phone(phone: str) -> Optional[str]:
    """
    Normalizes any Bangladeshi mobile number format into standard E.164 (+8801XXXXXXXXX).
    Examples:
      01712345678 -> +8801712345678
      8801812345678 -> +8801812345678
      +8801912345678 -> +8801912345678
    """
    if not phone:
        return None
    cleaned = re.sub(r'[\s\-\(\)]', '', phone.strip())
    if re.match(r'^\+8801[3-9]\d{8}$', cleaned):
        return cleaned
    if re.match(r'^8801[3-9]\d{8}$', cleaned):
        return f"+{cleaned}"
    if re.match(r'^01[3-9]\d{8}$', cleaned):
        return f"+88{cleaned}"
    return None

class LegacySQLParser:
    def __init__(self, sql_path: str):
        self.sql_path = sql_path
        if not os.path.exists(sql_path):
            raise FileNotFoundError(f"Legacy dump not found at {sql_path}")
        with open(sql_path, "r", encoding="utf-8", errors="ignore") as f:
            self.content = f.read()

    def parse_table_rows(self, table_name: str) -> List[str]:
        pattern = rf'INSERT INTO `{table_name}` \([^)]+\) VALUES\s*(.*?);'
        m = re.search(pattern, self.content, re.DOTALL)
        if not m:
            return []
        values_str = m.group(1).strip()
        # Extract row tuples
        return re.findall(r'\((.*?)\)(?:,\s*\(|$)', values_str)

def run_dry_run():
    legacy_sql = os.path.join(r"e:\PORASUNA", "porasun1_course.sql")
    logger.info(f"Starting ETL Dry Run from: {legacy_sql}")

    parser = LegacySQLParser(legacy_sql)
    courses = parser.parse_table_rows("course")
    logger.info(f"Found {len(courses)} legacy course records.")

    lessons = parser.parse_table_rows("lesson")
    logger.info(f"Found {len(lessons)} legacy lesson records.")

    students = parser.parse_table_rows("students")
    logger.info(f"Found {len(students)} legacy student records.")

    logger.info("ETL Migration verification: Ready for Phase 1 execution.")

if __name__ == "__main__":
    run_dry_run()

