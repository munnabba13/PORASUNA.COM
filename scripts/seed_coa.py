"""
Seed Script for PORASUNA Double-Entry Chart of Accounts (COA).
Synchronized with Architecture §11 & PRD §5.12.
"""

import os
import sys

# Standard Chart of Accounts Master Data
INITIAL_COA_ACCOUNTS = [
    {
        "code": "10101000",
        "name": "Cash at Bank (Operational)",
        "account_type": "ASSET",
        "description": "Primary company operating bank account for operational cash."
    },
    {
        "code": "10215101",
        "name": "bKash Merchant Settlement Clearing",
        "account_type": "ASSET",
        "description": "bKash merchant wallet clearing account awaiting bank transfer."
    },
    {
        "code": "10215102",
        "name": "Nagad Merchant Settlement Clearing",
        "account_type": "ASSET",
        "description": "Nagad merchant clearing account awaiting settlement."
    },
    {
        "code": "10215103",
        "name": "SSLCommerz Settlement Clearing",
        "account_type": "ASSET",
        "description": "SSLCommerz aggregator clearing account awaiting payout."
    },
    {
        "code": "10215104",
        "name": "Shurjopay Settlement Clearing",
        "account_type": "ASSET",
        "description": "Shurjopay aggregator clearing account awaiting payout."
    },
    {
        "code": "10300000",
        "name": "Accounts Receivable - Courier COD",
        "account_type": "ASSET",
        "description": "Receivables from logistics couriers (Steadfast/Pathao) for COD book parcels."
    },
    {
        "code": "20105000",
        "name": "Accounts Payable - Teacher Royalty Escrow",
        "account_type": "LIABILITY",
        "description": "Withdrawable teacher royalties held under 48-hr refund escrow."
    },
    {
        "code": "40105000",
        "name": "Course Sales Revenue",
        "account_type": "REVENUE",
        "description": "Platform gross margin and course revenue recognition."
    },
    {
        "code": "40109000",
        "name": "Physical Book & Delivery Fee Revenue",
        "account_type": "REVENUE",
        "description": "Gross revenue collected for hardcopy lecture books and delivery fees."
    },
    {
        "code": "50110000",
        "name": "Gateway Processing Fee Expense",
        "account_type": "EXPENSE",
        "description": "Direct MFS transaction processing fees (e.g. 1.5% bKash fee)."
    },
    {
        "code": "50180025",
        "name": "Cost of Goods Sold (COGS) - Printed Books",
        "account_type": "EXPENSE",
        "description": "Direct printing and binding costs for hardcopy course notes."
    },
    {
        "code": "50180030",
        "name": "Courier Delivery Fee Expense",
        "account_type": "EXPENSE",
        "description": "Courier shipping charges paid to logistics partners."
    }
]

def seed_accounts():
    print("🌱 Initializing Chart of Accounts for PORASUNA...")
    for acc in INITIAL_COA_ACCOUNTS:
        print(f"  [{acc['code']}] {acc['name']} ({acc['account_type']})")
    print(f"\n✅ Total {len(INITIAL_COA_ACCOUNTS)} Accounts Prepared.")

if __name__ == "__main__":
    seed_accounts()

