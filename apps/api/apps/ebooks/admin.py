# -*- coding: utf-8 -*-
from django.contrib import admin
from .models import (
    EBookCategory, EBookAuthor, EBook, EBookFile,
    StorageConnection, BookEntitlement, ReadingProgress, EBookCombo,
    EBookContentChunk, EBookAiCachedAnswer,
)


class EBookFileInline(admin.TabularInline):
    model = EBookFile
    extra = 1
    fields = ('direct_pdf_file', 'storage_provider', 'file_path_or_id', 'file_format', 'file_size_bytes', 'sha256_hash', 'is_sample', 'uploaded_at')
    readonly_fields = ('uploaded_at',)


@admin.register(EBookCategory)
class EBookCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'parent', 'display_order', 'is_active', 'created_at')
    list_filter = ('is_active', 'created_at')
    search_fields = ('name', 'slug')
    prepopulated_fields = {'slug': ('name',)}
    ordering = ('display_order', 'name')


@admin.register(EBookAuthor)
class EBookAuthorAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'is_active', 'created_at')
    list_filter = ('is_active', 'created_at')
    search_fields = ('name', 'slug', 'bio')
    prepopulated_fields = {'slug': ('name',)}
    ordering = ('name',)


@admin.register(EBook)
class EBookAdmin(admin.ModelAdmin):
    list_display = (
        'title', 'author', 'category', 'regular_price', 'sale_price',
        'is_downloadable', 'storage_provider', 'status', 'published_at', 'created_at'
    )
    list_filter = ('status', 'storage_provider', 'is_downloadable', 'category', 'created_at')
    search_fields = ('title', 'slug', 'author__name', 'category__name', 'description')
    prepopulated_fields = {'slug': ('title',)}
    inlines = [EBookFileInline]
    readonly_fields = ('id', 'created_at', 'updated_at')
    ordering = ('-created_at',)
    date_hierarchy = 'created_at'


@admin.register(EBookFile)
class EBookFileAdmin(admin.ModelAdmin):
    list_display = ('ebook', 'storage_provider', 'file_format', 'file_size_bytes', 'is_sample', 'uploaded_at')
    list_filter = ('storage_provider', 'file_format', 'is_sample', 'uploaded_at')
    search_fields = ('ebook__title', 'file_path_or_id', 'sha256_hash')
    fields = ('ebook', 'direct_pdf_file', 'storage_provider', 'file_path_or_id', 'file_format', 'file_size_bytes', 'sha256_hash', 'is_sample')
    readonly_fields = ('id', 'uploaded_at')
    date_hierarchy = 'uploaded_at'


@admin.register(StorageConnection)
class StorageConnectionAdmin(admin.ModelAdmin):
    list_display = ('id', 'provider', 'base_path_or_folder_id', 'is_active', 'health_status', 'last_checked_at')
    list_filter = ('provider', 'is_active', 'health_status')
    search_fields = ('id', 'base_path_or_folder_id')
    readonly_fields = ('last_checked_at',)


@admin.register(BookEntitlement)
class BookEntitlementAdmin(admin.ModelAdmin):
    list_display = ('user', 'ebook', 'is_download_allowed', 'status', 'granted_at', 'revoked_at')
    list_filter = ('status', 'is_download_allowed', 'granted_at')
    search_fields = ('user__email', 'user__phone', 'ebook__title', 'order__order_number')
    readonly_fields = ('id', 'granted_at')
    date_hierarchy = 'granted_at'


@admin.register(ReadingProgress)
class ReadingProgressAdmin(admin.ModelAdmin):
    list_display = ('user', 'ebook', 'last_read_page', 'total_pages', 'reading_percentage', 'last_device_name', 'updated_at')
    list_filter = ('updated_at',)
    search_fields = ('user__email', 'user__phone', 'ebook__title', 'last_device_name')
    readonly_fields = ('id', 'updated_at')
    date_hierarchy = 'updated_at'


@admin.register(EBookCombo)
class EBookComboAdmin(admin.ModelAdmin):
    list_display = ('title', 'regular_price', 'combo_price', 'is_active', 'display_order', 'created_at')
    list_filter = ('is_active', 'created_at')
    search_fields = ('title', 'slug', 'tagline')
    prepopulated_fields = {'slug': ('title',)}
    filter_horizontal = ('ebooks',)
    readonly_fields = ('id', 'created_at', 'updated_at')
    ordering = ('display_order', '-created_at')


@admin.register(EBookContentChunk)
class EBookContentChunkAdmin(admin.ModelAdmin):
    list_display = ('ebook', 'page_number', 'chapter_title', 'chunk_index', 'token_estimate', 'created_at')
    list_filter = ('created_at',)
    search_fields = ('ebook__title', 'chapter_title')
    readonly_fields = ('id', 'ebook', 'file_id', 'page_number', 'chapter_title', 'chunk_index', 'token_estimate', 'content_hash', 'created_at')
    exclude = ('embedding_json', 'content')

    def has_add_permission(self, request):
        return False


@admin.register(EBookAiCachedAnswer)
class EBookAiCachedAnswerAdmin(admin.ModelAdmin):
    list_display = ('ebook', 'page_number', 'action', 'source', 'model', 'hit_count', 'last_hit_at', 'created_at')
    list_filter = ('action', 'source', 'created_at')
    search_fields = ('ebook__title', 'cache_key')
    readonly_fields = ('id', 'cache_key', 'ebook', 'page_number', 'action', 'source', 'model', 'hit_count', 'last_hit_at', 'created_at')

    def has_add_permission(self, request):
        return False
