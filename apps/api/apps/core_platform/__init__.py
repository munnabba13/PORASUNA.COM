# -*- coding: utf-8 -*-
import sys

# Ensure core_platform alias is registered
sys.modules['core_platform'] = sys.modules[__name__]
