# -*- coding: utf-8 -*-
"""
apps/users_auth/api.py
Unified Authentication & Identity Router Facade for PORASUNA.
Mounts modular routers under apps/users_auth/routers/ and preserves backwards-compatible exports.
"""

from ninja import Router

from apps.users_auth.routers.shared import *  # noqa: F401, F403
from apps.users_auth.routers.auth import router as auth_router
from apps.users_auth.routers.admin_users import router as admin_users_router
from apps.users_auth.routers.admin_otp import router as admin_otp_router
from apps.users_auth.routers.admin_devices import router as admin_devices_router
from apps.users_auth.routers.admin_sessions import router as admin_sessions_router
from apps.users_auth.routers.admin_resets import router as admin_resets_router
from apps.users_auth.routers.admin_roles import router as admin_roles_router
from apps.users_auth.routers.admin_staff_groups import router as admin_staff_groups_router

router = Router()
router.add_router("", auth_router)
router.add_router("", admin_users_router)
router.add_router("", admin_otp_router)
router.add_router("", admin_devices_router)
router.add_router("", admin_sessions_router)
router.add_router("", admin_resets_router)
router.add_router("", admin_roles_router)
router.add_router("", admin_staff_groups_router)
