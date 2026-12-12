> [!WARNING]
> **[HISTORICAL / OUT-OF-SCOPE — PRE-PIVOT LMS EXPANSION]**  
> Proposes out-of-scope EdTech LMS features (XP gamification for exams/courses, Study Planner, Gemini LMS Tutor, Flutter w/ Question Bank & Bunny HLS). Strictly excluded from authoritative **Digital & Smart Meter and Book-Selling E-commerce Platform** scope ([`PRODUCT_SCOPE.md`](./reconstruction/PRODUCT_SCOPE.md)).

# 🗺️ PORASUNA Post-Launch Stage G Technical Blueprints & Architecture
**Document Version:** 1.0.0  
**Status:** Approved Technical Architecture & Schema Template  
**Target Execution:** Post-Launch Stage G Expansion  
**Platform:** Next-Generation Bangladeshi EdTech LMS & Education Commerce OS  

---

## 📑 Table of Contents
1. [Overview & Stage G Scope](#1-overview--stage-g-scope)
2. [G1: Learning Passport & Gamification Engine](#2-g1-learning-passport--gamification-engine)
3. [G2: Goal-Based Course Finder & Diagnostic Funnel](#3-g2-goal-based-course-finder--diagnostic-funnel)
4. [G3: Smart Study Planner & Dynamic Calendar Engine](#4-g3-smart-study-planner--dynamic-calendar-engine)
5. [G4: PORASUNA Bondhu AI (Gemini 1.5 Flash Multimodal Academic Tutor)](#5-g4-porasuna-bondhu-ai-gemini-15-flash-multimodal-academic-tutor)
6. [G5: Flutter Cross-Platform Mobile Client Architecture](#6-g5-flutter-cross-platform-mobile-client-architecture)
7. [Stage G Database Migration Template](#7-stage-g-database-migration-template)

---

## 1. Overview & Stage G Scope

Stage G represents the post-launch innovation milestone of PORASUNA, designed to maximize student engagement, retention, personalized academic navigation, and ubiquitous access across Bangladesh.

```mermaid
graph TD
    User([Student Learner]) --> G1[G1: Learning Passport & XP Engine]
    User --> G2[G2: Goal-Based Course Finder]
    User --> G3[G3: Smart Study Planner]
    User --> G4[G4: PORASUNA Bondhu AI]
    User --> G5[G5: Flutter Android/iOS App]

    G1 --> DB[(PostgreSQL 16 & Redis 7)]
    G2 --> DB
    G3 --> DB
    G4 --> Gemini[Gemini 1.5 Flash API Gateway]
    G5 --> Caddy[Caddy HTTP/3 Edge Gateway]
```

---

## 2. G1: Learning Passport & Gamification Engine

### 2.1 Concept & XP Economy
The Learning Passport provides every student with a verified academic profile tracking learning milestones, total study hours, exam streaks, and skill badges.
- **Video Lecture Completed:** `+10 XP` (Requires $\ge 90\%$ watched segments).
- **Model Test Exam Submitted:** `+50 XP` ($+10$ bonus XP if accuracy $> 80\%$).
- **Daily Study Streak:** `+15 XP` per consecutive day active (milestone bonuses at 7, 30, and 100 days).
- **Peer Doubt Answer Upvoted:** `+5 XP`.

### 2.2 Database Schema
```sql
CREATE TABLE learning_passports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    total_xp INT NOT NULL DEFAULT 0,
    current_tier VARCHAR(30) NOT NULL DEFAULT 'BRONZE', -- BRONZE, SILVER, GOLD, PLATINUM, TITANIUM
    current_streak_days INT NOT NULL DEFAULT 0,
    longest_streak_days INT NOT NULL DEFAULT 0,
    last_activity_date DATE,
    total_study_minutes INT NOT NULL DEFAULT 0,
    is_public BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_learning_passport_student UNIQUE (student_id)
);

CREATE TABLE skill_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    badge_code VARCHAR(50) NOT NULL UNIQUE,
    title_bn VARCHAR(150) NOT NULL,
    description_bn TEXT NOT NULL,
    icon_svg_url VARCHAR(500) NOT NULL,
    required_xp INT NOT NULL DEFAULT 0,
    badge_category VARCHAR(30) NOT NULL -- PHYSICS, MATH, ATTENDANCE, EXAM_TOPPER
);

CREATE TABLE user_earned_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    passport_id UUID NOT NULL REFERENCES learning_passports(id) ON DELETE CASCADE,
    badge_id UUID NOT NULL REFERENCES skill_badges(id) ON DELETE RESTRICT,
    earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_badge UNIQUE (passport_id, badge_id)
);
```

---

## 3. G2: Goal-Based Course Finder & Diagnostic Funnel

### 3.1 Funnel Architecture
A 3-step dynamic diagnostic assessment that matches the student to targeted HSC/Admission bundles:
1. **Target Goal Selection:** Engineering (BUET/CKRUET), Medical (BMDC/AFMC), General University A-Unit (DU/JU/RU), or HSC Board GPA-5 Booster.
2. **Current Academic Diagnostic:** Self-assessed or 5-question micro-quiz confidence score (Basic, Intermediate, Advanced).
3. **Daily Study Time Availability:** 2–4 hours, 4–6 hours, or Full-Time ($8+$ hours).

### 3.2 Recommendation Engine Algorithm
$$\text{Score}(C) = w_1 \cdot \text{TrackMatch}(C) + w_2 \cdot \text{DifficultyFit}(C) + w_3 \cdot \text{Popularity}(C) - w_4 \cdot \text{PriceFriction}$$
Where weights $w = [0.45, 0.30, 0.15, 0.10]$.

---

## 4. G3: Smart Study Planner & Dynamic Calendar Engine

### 4.1 Automated Backward Scheduling
Students input their target exam date (e.g. HSC Exam Start Date: `2026-06-15`). The planner calculates the remaining days, divides the enrolled courses' topics into daily study milestones, and reserves the final 30 days for revision and full-length model tests.

### 4.2 Dynamic Rescheduling Rule
If a student misses 3 consecutive days of topics, the algorithm automatically redistributes the incomplete topics across future low-load days (Fridays / weekends) without pushing past the final revision window.

---

## 5. G4: PORASUNA Bondhu AI (Gemini 1.5 Flash Multimodal Academic Tutor)

### 5.1 Architecture & Socratic Tutoring Guardrails
PORASUNA Bondhu AI is an integrated academic companion using Google Gemini 1.5 Flash.
- **Multimodal Support:** Accepts photos of mathematical equations, physics diagrams, or Bengali textbooks.
- **Socratic Directive:** Strictly forbidden from outputting direct answers to homework. Instead, guides the student step-by-step:
  > *"এখানে নিউটনের দ্বিতীয় সূত্র $F = ma$ ব্যবহার করতে হবে। লক্ষ্য করো, বস্তুটির উপর ঘর্ষণ বল কত কাজ করছে?"*
- **Mathematical Rendering:** Outputs clean LaTeX wrapped in `$...$` and `$$...$$` parsed natively by KaTeX on frontend.
- **Rate Limit:** 20 queries/day per free student; 100 queries/day for enrolled students.

---

## 6. G5: Flutter Cross-Platform Mobile Client Architecture

### 6.1 Technical Stack
- **Framework:** Flutter 3.24+ (Dart 3.5+)
- **State Management:** Riverpod 2.5 with code generation (`@riverpod`)
- **Networking:** Dio with custom interceptors for Bearer JWT token rotation, 2-Device Lock handling, and request retry
- **Offline Storage:** Drift (SQLite ORM) for offline question bank caching; `flutter_secure_storage` for biometric tokens
- **Media Engine:** `better_player` with FairPlay / Widevine DRM and Bunny.net HLS Token integration

```
flutter_app/
├── lib/
│   ├── core/
│   │   ├── network/ (dio_client, token_interceptor)
│   │   ├── storage/ (secure_storage, database)
│   │   └── theme/ (porasuna_emerald_gold)
│   ├── features/
│   │   ├── auth/ (otp, login, 2_device_lock)
│   │   ├── academics/ (player, hls_stream, downloads)
│   │   ├── exams/ (offline_buffer, exam_sync)
│   │   └── passport/ (xp_counter, badges)
```

---

## 7. Stage G Database Migration Template

```python
# -*- coding: utf-8 -*-
# Generated template for Stage G Migration in Django
from django.db import migrations, models
import django.db.models.deletion
import uuid

class Migration(migrations.Migration):

    dependencies = [
        ('cms', '0003_appreleaseversion_remoteconfig'),
        ('users_auth', '0001_initial'),
    ]

    operations = [
        migrations.CreateModel(
            name='LearningPassport',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('total_xp', models.IntegerField(default=0)),
                ('current_tier', models.CharField(default='BRONZE', max_length=30)),
                ('current_streak_days', models.IntegerField(default=0)),
                ('longest_streak_days', models.IntegerField(default=0)),
                ('last_activity_date', models.DateField(blank=True, null=True)),
                ('total_study_minutes', models.IntegerField(default=0)),
                ('is_public', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('student', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='learning_passport', to='users_auth.user')),
            ],
            options={'db_table': 'learning_passports'},
        ),
        migrations.CreateModel(
            name='StudyPlan',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('title', models.CharField(max_length=200)),
                ('target_exam_date', models.DateField()),
                ('daily_target_hours', models.DecimalField(decimal_places=1, default=4.0, max_digits=3)),
                ('is_active', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('student', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='study_plans', to='users_auth.user')),
            ],
            options={'db_table': 'study_plans'},
        ),
        migrations.CreateModel(
            name='AIDoubtSession',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ('subject', models.CharField(max_length=100)),
                ('question_text', models.TextField()),
                ('image_r2_key', models.CharField(blank=True, max_length=255, null=True)),
                ('ai_response_latex', models.TextField()),
                ('tokens_used', models.IntegerField(default=0)),
                ('rating', models.SmallIntegerField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('student', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='ai_doubt_sessions', to='users_auth.user')),
            ],
            options={'db_table': 'ai_doubt_sessions'},
        ),
    ]
```
