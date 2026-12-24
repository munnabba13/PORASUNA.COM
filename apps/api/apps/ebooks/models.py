# -*- coding: utf-8 -*-
"""
apps/ebooks/models.py
Domain 2: E-Book Catalog, Categories, Authors, Files, Dual Storage, Entitlements & Reading Progress.
Reconciled with PRD v2.0.0, Database Specification v2.0.0, and Architecture v4.0.0 (24-table schema).
"""

import uuid
from decimal import Decimal
from django.db import models
from django.conf import settings


class EBookCategory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=160, unique=True)
    parent = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='children'
    )
    icon_url = models.TextField(null=True, blank=True)
    display_order = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'ebook_categories'
        verbose_name = 'ই-বুক ক্যাটাগরি (E-Book Category)'
        verbose_name_plural = 'ই-বুক ক্যাটাগরিগুলো (E-Book Categories)'
        ordering = ['display_order', 'name']

    def __str__(self):
        return self.name


class EBookAuthor(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170, unique=True)
    bio = models.TextField(null=True, blank=True)
    avatar_url = models.TextField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'ebook_authors'
        verbose_name = 'ই-বুক লেখক (E-Book Author)'
        verbose_name_plural = 'ই-বুক লেখকবৃন্দ (E-Book Authors)'
        ordering = ['name']

    def __str__(self):
        return self.name


class EBook(models.Model):
    STORAGE_PROVIDERS = [
        ('server_local', 'সার্ভার লোকাল ভলিউম (/data/ebook_storage)'),
        ('google_drive', 'গুগল ড্রাইভ প্রাইভেট স্টোরেজ'),
    ]

    STATUS_CHOICES = [
        ('DRAFT', 'খসড়া (Draft)'),
        ('PUBLISHED', 'প্রকাশিত (Published)'),
        ('ARCHIVED', 'আর্কাইভ (Archived)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=280, unique=True)
    category = models.ForeignKey(EBookCategory, on_delete=models.RESTRICT, related_name='ebooks')
    author = models.ForeignKey(EBookAuthor, on_delete=models.RESTRICT, related_name='ebooks')
    regular_price = models.DecimalField(max_digits=14, decimal_places=2)
    sale_price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    cover_image_url = models.TextField(null=True, blank=True)
    description = models.TextField(null=True, blank=True)
    total_pages = models.IntegerField(default=0)
    sample_pages_spec = models.CharField(
        max_length=255,
        blank=True,
        default="",
        verbose_name='নমুনা পৃষ্ঠা নির্ধারণ (Sample Pages Spec, e.g. 1-5, 8, 10-12)'
    )
    is_downloadable = models.BooleanField(default=False)
    storage_provider = models.CharField(max_length=30, choices=STORAGE_PROVIDERS, default='server_local')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ebooks'
        verbose_name = 'ডিজিটাল ই-বুক (Digital E-Book)'
        verbose_name_plural = 'ডিজিটাল ই-বুকসমূহ (Digital E-Books)'
        indexes = [
            models.Index(fields=['status', 'published_at'], name='idx_ebooks_status_pub'),
            models.Index(fields=['category', 'status'], name='idx_ebooks_cat_status'),
            models.Index(fields=['author', 'status'], name='idx_ebooks_auth_status'),
        ]

    def __str__(self):
        return f"{self.title} - {self.author.name}"

    @property
    def price(self) -> Decimal:
        return self.sale_price if (self.sale_price is not None and self.sale_price > Decimal("0.00")) else self.regular_price



class EBookFile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ebook = models.ForeignKey(EBook, on_delete=models.CASCADE, related_name='files')
    FORMAT_CHOICES = [
        ('pdf', 'PDF ডকুমেন্ট (PDF Document)'),
        ('html', 'HTML ই-বুক (HTML E-Book)'),
    ]

    direct_pdf_file = models.FileField(
        upload_to='temp_pdf_uploads/',
        null=True,
        blank=True,
        verbose_name='সরাসরি ফাইল আপলোড (PDF / HTML File Upload)'
    )
    storage_provider = models.CharField(max_length=30, default='server_local')
    file_path_or_id = models.TextField(blank=True, default='')  # Drive file ID or local volume relative path
    file_format = models.CharField(max_length=10, choices=FORMAT_CHOICES, default='pdf', verbose_name='ফাইলের ধরন (File Format)')
    file_size_bytes = models.BigIntegerField(default=0)
    sha256_hash = models.CharField(max_length=64, blank=True, default='')
    is_sample = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'ebook_files'
        verbose_name = 'ই-বুক ফাইল রেফারেন্স (E-Book File)'
        verbose_name_plural = 'ই-বুক ফাইলসমূহ (E-Book Files)'

    def clean(self):
        super().clean()
        # Handle direct file upload (PDF or HTML) if provided
        if self.direct_pdf_file:
            from apps.core_platform.storage.server_storage import ServerStorageProvider
            provider = ServerStorageProvider()
            upload_res = provider.upload_file(self.direct_pdf_file.file, self.direct_pdf_file.name)
            self.storage_provider = 'server_local'
            self.file_path_or_id = upload_res['storage_file_id']
            self.file_size_bytes = upload_res['size_bytes']
            self.sha256_hash = upload_res['sha256']

            # Auto-detect format from file extension
            fname_lower = (self.direct_pdf_file.name or '').lower()
            if fname_lower.endswith(('.html', '.htm')):
                self.file_format = 'html'
            else:
                self.file_format = 'pdf'

            # Calculate pages/sections
            if self.file_format == 'pdf':
                try:
                    import pypdf
                    abs_path = provider._get_absolute_path(self.file_path_or_id)
                    reader = pypdf.PdfReader(str(abs_path))
                    num_pages = len(reader.pages)
                    if num_pages > 0 and self.ebook:
                        self.ebook.total_pages = num_pages
                        self.ebook.storage_provider = 'server_local'
                        self.ebook.save(update_fields=['total_pages', 'storage_provider'])
                except Exception:
                    pass
            elif self.file_format == 'html':
                try:
                    abs_path = provider._get_absolute_path(self.file_path_or_id)
                    with open(abs_path, 'r', encoding='utf-8', errors='ignore') as hf:
                        html_text = hf.read()
                        import re
                        headings = len(re.findall(r'<h[1-3][^>]*>', html_text, re.IGNORECASE))
                        pages = max(1, headings if headings > 1 else max(1, len(html_text) // 3000))
                        if self.ebook:
                            self.ebook.total_pages = pages
                            self.ebook.storage_provider = 'server_local'
                            self.ebook.save(update_fields=['total_pages', 'storage_provider'])
                except Exception:
                    if self.ebook:
                        self.ebook.storage_provider = 'server_local'
                        self.ebook.save(update_fields=['storage_provider'])

            try:
                self.direct_pdf_file.delete(save=False)
            except Exception:
                pass
            self.direct_pdf_file = None

        # Auto-extract Google Drive ID if full URL, partial URL or Drive ID is pasted
        if self.file_path_or_id:
            import re
            raw_val = self.file_path_or_id.strip()
            raw_lower = raw_val.lower()
            if ".html" in raw_lower or ".htm" in raw_lower:
                self.file_format = 'html'

            if "drive.google.com" in raw_lower or "/file/d/" in raw_lower or "/view" in raw_lower or "usp=sharing" in raw_lower:
                m = re.search(r'/file/d/([a-zA-Z0-9_-]+)', raw_val)
                if not m:
                    m = re.search(r'id=([a-zA-Z0-9_-]+)', raw_val)
                if not m:
                    m = re.search(r'^([a-zA-Z0-9_-]{25,})', raw_val)
                if m:
                    self.file_path_or_id = m.group(1)
                self.storage_provider = 'google_drive'
            elif len(raw_val) >= 25 and re.match(r'^[a-zA-Z0-9_-]+$', raw_val) and self.storage_provider == 'google_drive':
                self.file_path_or_id = raw_val

        # Auto-fill SHA-256 hash if empty
        if not self.sha256_hash:
            import hashlib
            seed = f"{self.ebook_id}_{self.file_path_or_id}_{self.is_sample}_{uuid.uuid4().hex}"
            self.sha256_hash = hashlib.sha256(seed.encode('utf-8')).hexdigest()

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"File for {self.ebook.title} ({self.storage_provider}, {'Sample' if self.is_sample else 'Full'})"


class StorageConnection(models.Model):
    PROVIDERS = [
        ('google_drive', 'গুগল ড্রাইভ প্রাইভেট স্টোরেজ'),
        ('server_local', 'সার্ভার লোকাল ভলিউম (/data/ebook_storage)'),
    ]

    id = models.CharField(max_length=50, primary_key=True)  # e.g., 'google_drive_primary', 'server_storage_primary'
    provider = models.CharField(max_length=30, choices=PROVIDERS)
    credentials_json = models.JSONField(null=True, blank=True)
    base_path_or_folder_id = models.TextField()
    is_active = models.BooleanField(default=True)
    health_status = models.CharField(max_length=20, default='HEALTHY')
    last_checked_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'storage_connections'
        verbose_name = 'স্টোরেজ কানেকশন অ্যাডাপ্টার (Storage Connection)'
        verbose_name_plural = 'স্টোরেজ কানেকশন অ্যাডাপ্টারসমূহ (Storage Connections)'

    def __str__(self):
        return f"{self.id} ({self.provider}) [{self.health_status}]"


class BookEntitlement(models.Model):
    STATUS_CHOICES = [
        ('ACTIVE', 'সক্রিয় (Active)'),
        ('REVOKED', 'বাতিল (Revoked)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='book_entitlements')
    ebook = models.ForeignKey(EBook, on_delete=models.RESTRICT, related_name='entitlements')
    order = models.ForeignKey('commerce.Order', null=True, blank=True, on_delete=models.RESTRICT, related_name='entitlements')
    is_download_allowed = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='ACTIVE')
    granted_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'book_entitlements'
        unique_together = ('user', 'ebook')
        verbose_name = 'বই পড়ার লাইব্রেরি অধিকার (Book Entitlement)'
        verbose_name_plural = 'বই পড়ার লাইব্রেরি অধিকারসমূহ (Book Entitlements)'
        indexes = [
            models.Index(fields=['user', 'status'], name='idx_entitlements_user_status'),
        ]

    def __str__(self):
        return f"{self.user} -> {self.ebook.title} ({self.status})"


class ReadingProgress(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='reading_progress')
    ebook = models.ForeignKey(EBook, on_delete=models.CASCADE, related_name='reading_progress')
    last_read_page = models.IntegerField(default=1)
    total_pages = models.IntegerField(default=1)
    scroll_offset_ratio = models.DecimalField(max_digits=5, decimal_places=4, default=0.0000)
    reading_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    last_device_name = models.CharField(max_length=128, null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'reading_progress'
        unique_together = ('user', 'ebook')
        verbose_name = 'রিডিং প্রগ্রেস ও ট্র্যাকিং (Reading Progress)'
        verbose_name_plural = 'রিডিং প্রগ্রেস রেকর্ডসমূহ (Reading Progress Records)'
        indexes = [
            models.Index(fields=['user', 'updated_at'], name='idx_read_prog_user_upd'),
        ]

    def __str__(self):
        return f"{self.user} @ {self.ebook.title}: Page {self.last_read_page} ({self.reading_percentage}%)"


class EBookCombo(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255, verbose_name="কম্বো শিরোনাম (Combo Title)")
    slug = models.SlugField(max_length=280, unique=True)
    tagline = models.CharField(max_length=255, null=True, blank=True, verbose_name="ট্যাগলাইন / সাব-টাইটেল (Tagline)")
    description = models.TextField(null=True, blank=True, verbose_name="কম্বোর বিবরণ (Description)")
    cover_image_url = models.TextField(null=True, blank=True, verbose_name="কভার / ব্যানার ছবি URL (Cover URL)")
    ebooks = models.ManyToManyField(EBook, related_name='combos', verbose_name="অন্তর্ভুক্ত ই-বুকসমূহ (Included E-Books)")
    regular_price = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"), verbose_name="মূল দামের যোগফল (Regular Price)")
    combo_price = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="কম্বো অফার মূল্য (Combo Offer Price)")
    badge_text = models.CharField(max_length=100, default="স্পেশাল কম্বো অফার", verbose_name="অফার ব্যাজ (Offer Badge)")
    is_active = models.BooleanField(default=True, verbose_name="সক্রিয় স্ট্যাটাস (Active)")
    display_order = models.IntegerField(default=0, verbose_name="ডিসপ্লে ক্রম (Display Order)")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ebook_combos'
        verbose_name = 'কম্বো ও বান্ডেল অফার (E-Book Combo Offer)'
        verbose_name_plural = 'কম্বো ও বান্ডেল অফারসমূহ (E-Book Combo Offers)'
        ordering = ['display_order', '-created_at']

    def __str__(self):
        return f"{self.title} (৳{self.combo_price})"

    @property
    def savings_amount(self) -> Decimal:
        return max(Decimal("0.00"), self.regular_price - self.combo_price)

    @property
    def discount_percentage(self) -> int:
        if self.regular_price and self.regular_price > Decimal("0.00"):
            pct = ((self.regular_price - self.combo_price) / self.regular_price) * Decimal("100.0")
            return max(0, int(round(pct)))
        return 0


class EBookBookmark(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ebook_bookmarks')
    ebook = models.ForeignKey(EBook, on_delete=models.CASCADE, related_name='bookmarks')
    page_number = models.IntegerField(default=1)
    title = models.CharField(max_length=200)
    snippet = models.TextField(blank=True, default='')
    color = models.CharField(max_length=20, default='emerald')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ebook_bookmarks'
        verbose_name = 'ই-বুক বুকমার্ক (Bookmark)'
        verbose_name_plural = 'ই-বুক বুকমার্কসমূহ (Bookmarks)'
        ordering = ['page_number', '-created_at']
        indexes = [
            models.Index(fields=['user', 'ebook', 'page_number'], name='idx_bk_user_ebook_page'),
        ]

    def __str__(self):
        return f"{self.user} @ {self.ebook.title} p.{self.page_number}: {self.title}"


class EBookStudyNote(models.Model):
    TYPE_CHOICES = [
        ('highlight', 'হাইলাইট (Highlight)'),
        ('note', 'স্টিকি নোট (Sticky Note)'),
        ('flashcard', 'ফ্ল্যাশকার্ড (Flashcard)'),
    ]

    COLOR_CHOICES = [
        ('yellow', 'হলুদ (রিভিশন)'),
        ('emerald', 'সবুজ (গুরুত্বপূর্ণ)'),
        ('sky', 'নীল (সূত্র/নিয়ম)'),
        ('rose', 'লাল (কঠিন/CQ)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ebook_study_notes')
    ebook = models.ForeignKey(EBook, on_delete=models.CASCADE, related_name='study_notes')
    page_number = models.IntegerField(default=1)
    note_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default='note')
    color = models.CharField(max_length=20, choices=COLOR_CHOICES, default='yellow')
    quote_text = models.TextField(blank=True, default='')
    note_text = models.TextField(blank=True, default='')
    is_mastered = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ebook_study_notes'
        verbose_name = 'ই-বুক নোট ও হাইলাইট (Study Note & Highlight)'
        verbose_name_plural = 'ই-বুক নোট ও হাইলাইটসমূহ (Study Notes & Highlights)'
        ordering = ['page_number', '-created_at']
        indexes = [
            models.Index(fields=['user', 'ebook', 'page_number'], name='idx_sn_user_ebook_page'),
        ]

    def __str__(self):
        return f"{self.user} @ {self.ebook.title} p.{self.page_number} ({self.note_type})"


class DailyReadingActivity(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='daily_reading_activities')
    activity_date = models.DateField()
    seconds_spent = models.IntegerField(default=0)
    pages_turned = models.IntegerField(default=0)
    last_ebook = models.ForeignKey(EBook, null=True, blank=True, on_delete=models.SET_NULL, related_name='daily_activities')
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ebook_daily_reading_activity'
        unique_together = ('user', 'activity_date')
        verbose_name = 'দৈনিক পড়াশোনার হিসাব (Daily Reading Activity)'
        verbose_name_plural = 'দৈনিক পড়াশোনার হিসাবসমূহ (Daily Reading Activities)'
        ordering = ['-activity_date']

    def __str__(self):
        return f"{self.user} on {self.activity_date}: {self.seconds_spent}s"


class UserReaderPreference(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reader_preference',
    )
    preferences = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ebook_user_reader_preferences'
        verbose_name = 'রিডার প্রোফাইল প্রেফারেন্স (Reader Preference)'
        verbose_name_plural = 'রিডার প্রোফাইল প্রেফারেন্সসমূহ (Reader Preferences)'

    def __str__(self):
        return f"ReaderPrefs({self.user})"


class EBookContentChunk(models.Model):
    """
    Indexed page-level text chunks for Book-Wide RAG retrieval.
    Security: Never expose raw full-book chunks through any public API endpoint.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ebook = models.ForeignKey(
        EBook,
        on_delete=models.CASCADE,
        related_name='content_chunks',
    )
    file_id = models.UUIDField(null=True, blank=True)
    page_number = models.IntegerField(default=1)
    chapter_title = models.CharField(max_length=255, blank=True, default='')
    chunk_index = models.IntegerField(default=0)
    content = models.TextField()
    token_estimate = models.IntegerField(default=0)
    embedding_json = models.JSONField(default=list, blank=True)
    content_hash = models.CharField(max_length=64, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'ebook_content_chunks'
        verbose_name = 'AI বইয়ের কন্টেন্ট চাঙ্ক (RAG Chunk)'
        verbose_name_plural = 'AI বইয়ের কন্টেন্ট চাঙ্কসমূহ (RAG Chunks)'
        ordering = ['page_number', 'chunk_index']
        indexes = [
            models.Index(fields=['ebook', 'page_number'], name='idx_rag_ebook_page'),
            models.Index(fields=['ebook', 'chunk_index'], name='idx_rag_ebook_cidx'),
        ]

    def __str__(self):
        return f"Chunk({self.ebook_id} p.{self.page_number} #{self.chunk_index})"


class EBookAiCachedAnswer(models.Model):
    """
    Permanent PostgreSQL L2 cache for stateless AI study answers.
    Saves Gemini API tokens across Redis restarts and TTL expiry, and tracks
    `hit_count` for cost-savings analytics inside the admin dashboard.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    cache_key = models.CharField(max_length=255, unique=True, db_index=True)
    ebook = models.ForeignKey(
        EBook,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name='ai_cached_answers',
    )
    page_number = models.IntegerField(default=1)
    action = models.CharField(max_length=40, default='custom')
    source = models.CharField(max_length=32, default='page_context')
    model = models.CharField(max_length=80, blank=True, default='')
    answer = models.TextField()
    citations_json = models.JSONField(default=list, blank=True)
    hit_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    last_hit_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'ebook_ai_cached_answers'
        verbose_name = 'সংরক্ষিত AI উত্তর ক্যাশ (AI Answer Cache)'
        verbose_name_plural = 'সংরক্ষিত AI উত্তর ক্যাশসমূহ (AI Answer Caches)'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['ebook', 'page_number', 'action'], name='idx_ai_cache_ep_act'),
        ]

    def __str__(self):
        return f"AiCache({self.ebook_id} p.{self.page_number} {self.action} hits={self.hit_count})"
