# -*- coding: utf-8 -*-
from django.contrib import admin
from django.urls import path, re_path
from django.http import JsonResponse
from django.conf import settings
from django.conf.urls.static import static
from django.views.static import serve
from config.api import api

admin.site.site_header = "PORASUNA সেন্ট্রাল কন্ট্রোল প্যানেল"
admin.site.site_title = "PORASUNA Admin Portal"
admin.site.index_title = "ই-বুক মার্কেটপ্লেস ও প্ল্যাটফর্ম অ্যাডমিনিস্ট্রেশন"

def root_health_ready_view(request):
    from apps.core_platform.health import check_deep_health
    data = check_deep_health()
    return JsonResponse(data, status=200 if data.get("status") == "healthy" else 503)

def root_health_live_view(request):
    from apps.core_platform.health import check_liveness
    return JsonResponse(check_liveness(), status=200)

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/v1/', api.urls),
    path('health/ready', root_health_ready_view),
    path('health/live', root_health_live_view),
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
else:
    urlpatterns += [
        re_path(r'^static/(?P<path>.*)$', serve, {'document_root': settings.STATIC_ROOT}),
        re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    ]
