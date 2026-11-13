# PORASUNA --- Product Idea & Vision

> **A unified, secure, omnichannel academic-learning, skills-development
> and education-business ecosystem**
>
> **Document type:** Product concept and strategic vision\
> **Project:** PORASUNA\
> **Prepared from:** `architecture.md`, `plan.md`, `prompt.md`, and a
> reference-platform review of 10 Minute School, Bondi Pathshala, Shikho
> and Ghoori Learning (12 November 2026)
>
> **Update note:** Sections 19--31 are a product-expansion addendum.
> They extend the original PORASUNA concept into academic pathways and
> skill/career development. Where the addendum expands earlier
> product-scope or navigation suggestions, use the addendum as the
> current product direction. The original technical architecture and
> security principles remain the baseline.

------------------------------------------------------------------------

## 1. The Idea in One Sentence

**PORASUNA is a complete digital learning ecosystem where learners can
follow academic pathways from school through board and admission
examinations, build practical and professional skills, attend live
classes, practise, take examinations, submit projects and written work,
receive teacher feedback, and purchase educational resources---all
through one connected platform, while teachers and administrators manage
learning, content, commerce and growth from a unified control system.**

PORASUNA should not be positioned as only a Learning Management System
(LMS), a course-selling website, or a video library. Its bigger
opportunity is to become the **digital operating system for an education
business**: one platform connecting academic delivery, student
engagement, content protection, assessment, commerce, finance, and
marketing.

## 2. The Product Vision

Build a dependable, modern and scalable education platform that makes
high-quality learning accessible across devices while giving an
education provider control over its academic operations and digital
business.

A student should not have to move between separate websites and tools to
watch a lesson, join a class, read a sheet, sit for an exam, submit an
assignment, check a result, or buy a course. These activities should
feel like parts of one continuous learning experience.

At the same time, an administrator should not have to manage separate
systems for courses, study materials, payments, accounting, student
access, and marketing reports. PORASUNA brings those operations together
under one platform and one administrative control layer.

### Vision

**To create one connected digital destination for learning, teaching,
assessment and education commerce.**

### Mission

-   Make structured academic learning and lifelong skill development
    easier to access and follow.
-   Support learners from school foundations and board examinations to
    university admission, career readiness and professional growth.
-   Give teachers and industry practitioners practical tools to deliver
    lessons, mentor learners and review student work.
-   Help education providers protect and manage their digital content.
-   Connect academic activity with payments, accounting and business
    analytics.
-   Build a technology foundation that can serve web and mobile users
    through a shared backend.

## 3. The Problem PORASUNA Solves

Many education businesses operate through a disconnected collection of
tools:

-   Recorded lessons are hosted in one place.
-   Live classes are conducted through separate meeting services.
-   PDFs and study sheets are shared through external links.
-   Examinations and results are managed elsewhere.
-   Written assignments arrive through messaging apps or cloud links.
-   Payments, enrollment and invoices are handled separately.
-   Marketing performance is difficult to connect with actual sales.

This fragmentation creates extra work for administrators and teachers
and makes the student experience inconsistent.

PORASUNA addresses this by connecting the complete learning and business
journey in one system.

  -----------------------------------------------------------------------
  Common challenge                    PORASUNA approach
  ----------------------------------- -----------------------------------
  Learning resources are scattered    One course and materials hub

  Students lose their place in        Video progress tracking and
  recorded lessons                    auto-resume

  Live classes use different services One live-class hub for supported
                                      platforms

  Paid and free resources need        A universal Downloadable ON/OFF
  different access rules              policy

  Students need to submit handwritten Google Drive link-based submission
  work                                workflow

  Teachers need to review work        A dedicated review and feedback
  efficiently                         portal

  Online exams need reliable timing   Server-authoritative exam engine
  and results                         and automated evaluation

  Course sales and finance are        Payment, enrollment, invoice and
  disconnected                        accounting workflow

  Marketing cannot be tied clearly to UTM attribution, Meta CAPI, GA4 and
  revenue                             ROAS reporting

  Future apps may require another     One REST API for web and future
  backend                             mobile apps
  -----------------------------------------------------------------------

## 4. The Central Product Concept: The PORASUNA Learning Loop

The most important product idea is to connect every academic activity
into a continuous cycle:

**Learn → Attend → Practise → Assess → Review → Improve**

1.  **Learn:** A student follows a structured course, watches recorded
    lessons in the PORASUNA player and reads the related study
    materials.
2.  **Attend:** The student joins scheduled live classes through the
    course's live-class hub.
3.  **Practise:** The student uses course resources, quizzes,
    assignments and practice materials.
4.  **Assess:** The student takes timed online examinations or submits a
    handwritten answer script.
5.  **Review:** The student receives automated results where applicable,
    or marks and feedback from a teacher for reviewed submissions.
6.  **Improve:** The student returns to lessons and materials, using
    progress and result information to guide the next stage of study.

The platform's existing planned capabilities provide the foundation for
this loop. A unified progress view can bring together lesson completion,
last-watched position, exam attempts, results, and assignment status.

### Proposed signature experience: My Learning Journey

A student's dashboard should answer five questions immediately:

-   What should I study next?
-   Where did I stop in my last lesson?
-   When is my next live class?
-   Which exams or assignments need my attention?
-   What are my recent results and teacher feedback?

This is a proposed experience layer built from the progress, live-class,
exam and submission capabilities described in the source documents. It
does not require PORASUNA to begin as an AI product.

## 5. Who PORASUNA Serves

### 5.1 Students

Students need one simple place to:

-   Discover and enroll in available courses.
-   Watch recorded lessons with familiar playback controls.
-   Resume lessons from their previous position.
-   Join upcoming or currently live classes.
-   Read or download study sheets according to the resource permission.
-   Take online exams and see results and merit positions.
-   Submit handwritten exam scripts, homework and assignments using
    Google Drive links.
-   View teacher marks and feedback.
-   Purchase courses, books or study materials and access them after
    successful payment.
-   Use their permitted devices without unnecessary account-sharing
    friction.

### 5.2 Teachers

Teachers need tools to:

-   Manage the learning resources assigned to them.
-   Attach materials using Google Drive or Cloudflare R2.
-   Set whether each supported resource is downloadable.
-   Schedule live classes using supported meeting or webinar platforms.
-   Review student submissions.
-   Enter marks and written feedback.
-   Help students follow the course curriculum.

The source policy does not allow teachers to upload files directly to
the hosting server's local disk.

### 5.3 Administrators and Education Business Owners

Administrators need a central control system to:

-   Manage users, roles, courses, lessons and materials.
-   Control content sources and download permissions.
-   Manage student device access.
-   Schedule and oversee live classes.
-   Manage examinations and results.
-   Sell courses and digital products.
-   Review payments, invoices and accounting records.
-   Monitor campaign attribution, sales and affiliate performance.
-   Control platform-wide settings, maintenance mode and notices.
-   Prepare the platform for future mobile applications.

## 6. The Main Product Pillars

### Pillar 1 --- Unified Learning Hub

The learning hub is the student's main destination. It brings together:

-   Course catalog and enrollment.
-   Course chapters, lessons and topics.
-   Recorded video lectures.
-   Related study sheets and resources.
-   Live-class schedules and join links.
-   Exam and assignment activities.
-   Learning progress and results.

The experience should be consistent across desktop and mobile screens.

### Pillar 2 --- PORASUNA Secure Video Experience

All supported recorded lessons should be presented through a
recognisable, PORASUNA-branded player.

Planned player capabilities include:

-   Play and pause.
-   Ten-second rewind and forward.
-   Playback speed controls from 0.5x to 2.0x.
-   Quality selection where the source supports it.
-   Volume and mute controls.
-   Timeline scrubbing.
-   Fullscreen mode.
-   Auto-resume from the last saved position.
-   Progress synchronisation with the backend.

The source documents identify YouTube Unlisted, Google Drive, Bunny.net
and direct video sources as possible inputs. The final playback
experience must be tested separately for each provider because their
embed and playback capabilities differ.

**Product principle:** students should have a consistent learning
interface even when the underlying media provider changes.

### Pillar 3 --- Live Class and Webinar Hub

PORASUNA should turn scheduled live teaching into a clear, discoverable
part of each course.

Planned integrations:

-   Google Meet.
-   Zoom.
-   Jitsi Meet, including an in-portal experience where supported.
-   Custom webinar and supported live-stream links.

The live-class experience should include:

-   Class date, start time and end time.
-   A dynamic countdown before the session.
-   A clear "Live Now" state when the class begins.
-   A one-click join action.
-   Enrollment-based access validation.
-   A post-class recording link that can be added to the course archive.

This creates a useful connection between live teaching and the recorded
learning library.

### Pillar 4 --- Universal Content Permission System

One of PORASUNA's strongest product differentiators is a consistent
**Downloadable ON/OFF** permission on supported course resources, study
sheets and digital products.

  -----------------------------------------------------------------------
  Setting                             Student experience
  ----------------------------------- -----------------------------------
  **ON --- Downloadable**             An authorised student can access
                                      the file's download option. Copying
                                      and printing are permitted
                                      according to the resource policy.

  **OFF --- Protected viewer**        The student reads the resource in
                                      the protected PORASUNA viewer,
                                      without a normal download option.
  -----------------------------------------------------------------------

The setting should be managed from the relevant admin or teacher form
and enforced by the backend---not merely hidden in the user interface.

The protected reader is planned to provide:

-   A clean, watermark-free reading interface.
-   Fullscreen reading.
-   Working document links and table-of-contents navigation.
-   Copy and print deterrence.
-   PDF rendering and mathematical notation support.

This permission model should be consistent in the course curriculum,
materials library and digital shop.

### Pillar 5 --- Role-Based Content and Submission Workflow

PORASUNA should apply different file-handling permissions according to
user role.

  -----------------------------------------------------------------------
  Role                                Supported content workflow
  ----------------------------------- -----------------------------------
  Administrator                       Google Drive PDF link, Cloudflare
                                      R2, or direct local server upload

  Teacher                             Google Drive PDF link or Cloudflare
                                      R2

  Student                             Submit exam scripts, homework and
                                      assignments through the student's
                                      own Google Drive share link
  -----------------------------------------------------------------------

The student submission process should be straightforward:

1.  The student uploads the handwritten work or assignment to Google
    Drive.
2.  The student submits the share link in PORASUNA.
3.  PORASUNA validates and records the submission.
4.  The teacher opens the submission in the review portal.
5.  The teacher enters marks and feedback.
6.  The student sees the updated review status, marks and feedback.

This approach reduces the need to store every student-uploaded image or
PDF on the main application server.

### Pillar 6 --- Examination and Performance Engine

PORASUNA should support both objective online exams and teacher-reviewed
written submissions.

Planned online exam capabilities include:

-   Server-authoritative start and end times.
-   A focused examination interface.
-   Automatic saving of selected answers.
-   Automatic submission when time expires.
-   Automated evaluation and configured negative marking.
-   Result sheets and merit positions.
-   Redis-backed live exam state and leaderboard processing.

The written-submission workflow complements objective exams by allowing
teachers to review handwritten answers.

**The intended outcome:** students can practise, sit for exams, receive
results and obtain teacher feedback without leaving the PORASUNA
ecosystem.

### Pillar 7 --- Education Commerce and Financial Control

PORASUNA is also an education-business platform.

The commercial layer should connect product discovery, checkout, payment
confirmation and access delivery.

Planned capabilities:

-   Paid and free course enrollment.
-   Digital study-sheet and e-book sales.
-   Downloadable permission for eligible digital products.
-   bKash direct payment integration.
-   Local bKash-style simulator for development testing.
-   Manual transaction ID submission and administrator approval.
-   SSLCommerz support.
-   Automatic enrollment after successful payment.
-   PDF invoice generation.
-   Double-entry accounting records and ledger reporting.

The key business rule is that a confirmed payment should trigger a
controlled workflow: update the order, activate the correct entitlement,
generate the invoice and create the corresponding accounting entries.

### Pillar 8 --- Omnichannel Platform

PORASUNA should be built around one backend and a versioned REST API.

The planned delivery channels are:

-   **Web:** Next.js web application.
-   **PWA:** Installable web experience with appropriate
    application-shell caching.
-   **Android:** Future Flutter application.
-   **iOS:** Future Flutter application.

A student should be able to use the same account and core learning
services across supported channels, subject to the platform's device and
access policies.

The goal is to avoid building separate academic and business logic for
each client.

### Pillar 9 --- Growth, Attribution and Business Intelligence

PORASUNA should connect marketing activity with actual business
outcomes.

Planned capabilities include:

-   Meta Pixel.
-   Meta Conversions API (CAPI).
-   Google Analytics 4.
-   UTM campaign capture.
-   Referral and affiliate attribution.
-   Purchase-event deduplication.
-   Campaign sales and ROAS reports.
-   Teacher affiliate commission reporting.

This allows administrators to evaluate campaigns using recorded orders
and revenue rather than relying only on clicks or page views.

## 7. What Makes PORASUNA Innovative?

The innovation is not one isolated feature. It is the way the features
work together.

### 7.1 One Learning Journey, Not Separate Tools

Recorded lessons, live classes, study sheets, exams, written submissions
and teacher feedback are connected to the same course and student
account.

### 7.2 One Permission Switch Across the Content Business

A consistent Downloadable ON/OFF policy applies to supported learning
materials and digital products. Administrators and teachers can manage
the intended access mode without creating a separate delivery system for
every resource type.

### 7.3 Live-to-Recorded Continuity

A live class does not have to disappear after the meeting ends. Its
recording can be added to the course archive and presented through the
same branded video experience used for recorded lessons.

### 7.4 Student-Owned Submission Storage

Students can submit work using their own Google Drive links. This
reduces the need for PORASUNA to receive and retain every large
assignment file directly.

### 7.5 Two-Device Access with Student Control

The planned two-device policy recognises that a student may study on
both a phone and a computer. When a third device is introduced, the
student can choose a device to replace, subject to the configured
monthly swap limit, while administrators retain a reset option.

### 7.6 Academic Activity Connected to Business Operations

The platform connects learning access with payments, invoices,
accounting, campaign attribution and sales reporting. This is especially
valuable for an education provider that operates courses and digital
products as a business.

### 7.7 One Backend for Multiple Channels

The same API can support the web platform and future Flutter
applications. This reduces duplicated business logic and provides a more
maintainable long-term foundation.

## 8. Example End-to-End User Journeys

### Journey A --- A Student Purchases and Starts a Course

1.  The student discovers a course through the PORASUNA website.
2.  The student opens the course details and reviews its contents.
3.  The student completes checkout using an available payment method.
4.  PORASUNA confirms the payment.
5.  The order is marked as paid and the course enrollment is activated.
6.  An invoice is generated and the accounting entry is recorded.
7.  The student opens the course dashboard.
8.  The student watches a recorded lesson and the platform saves the
    last-watched position.
9.  The student returns later and resumes from the saved position.

### Journey B --- A Student Attends a Live Class

1.  The teacher schedules a class under a course.
2.  The student sees the upcoming session and countdown in the course
    dashboard.
3.  At the scheduled time, the class changes to a "Live Now" state.
4.  The student joins using the configured platform.
5.  After the class, the teacher adds the recording link.
6.  The recording becomes available in the course archive.

### Journey C --- A Student Submits a Written Assignment

1.  The student completes the written work.
2.  The student uploads the pages or PDF to their own Google Drive.
3.  The student submits the share link through PORASUNA.
4.  The teacher opens the submission in the review portal.
5.  The teacher enters marks and feedback.
6.  The student sees the review on their dashboard.

### Journey D --- An Administrator Sells a Protected Digital Book

1.  The administrator creates a digital product.
2.  The administrator selects the file source.
3.  The administrator sets Downloadable to OFF.
4.  The student purchases the product.
5.  After payment confirmation, the product becomes available to the
    buyer.
6.  The buyer reads it through the protected PORASUNA viewer.

### Journey E --- An Administrator Evaluates a Marketing Campaign

1.  A visitor arrives through a tagged campaign link.
2.  PORASUNA records the relevant UTM and referral information.
3.  The visitor purchases a course or digital product.
4.  The order retains the campaign attribution.
5.  Browser and server-side events are sent with a shared event
    identifier for deduplication.
6.  The administrator reviews campaign sales and ROAS reports.

## 9. Proposed Product Experience and Navigation

The following is a suggested information architecture, not a claim that
every screen has already been designed.

### Public Website

-   Home
-   Academic courses (class, board, subject and exam year)
-   Admission preparation
-   Skills and professional development
-   Course bundles and learning paths
-   Books, study materials and digital shop
-   Free classes and free resources
-   Teacher/instructor directory
-   About PORASUNA
-   Notices, articles and updates
-   Login and registration

### Student Dashboard

-   My Learning Journey
-   My Courses
-   Recorded Lessons
-   Live Classes
-   Study Materials
-   Online Exams
-   Written Submissions
-   Results and Feedback
-   Orders and Invoices
-   My Devices
-   Account Settings

### Teacher Workspace

-   Assigned Courses
-   Lessons and Materials
-   Live Class Scheduler
-   Student Submissions
-   Script Review and Feedback
-   Teaching Activity Overview

### Administration Workspace

-   Overview Dashboard
-   Users and Roles
-   Courses and Curriculum
-   Content and Materials
-   Digital Products and Orders
-   Exams and Results
-   Live Classes
-   Payments and Invoices
-   Accounting and Ledgers
-   Marketing and ROAS
-   Affiliate Reporting
-   Platform Settings and Remote Config

## 10. Business Model

The source documents establish course enrollment, free and paid
materials, digital products and e-book sales as commercial foundations.

PORASUNA can generate revenue through:

1.  **Paid courses:** One-time purchase and enrollment.
2.  **Digital study materials:** Paid study sheets, notes and
    educational resources.
3.  **E-books:** Digital book sales with product-level download
    permissions.
4.  **Free learning resources:** Free content that introduces students
    to the platform and supports course discovery.

Possible future extensions---such as subscriptions, course bundles,
institutional licensing or memberships---may be evaluated later. The new
product direction also makes room for skills bundles, cohort-based
programmes, career pathways, teacher-led workshops and institutional
learning packages. These are staged opportunities, not requirements for
the first release.

## 11. Technology and Architecture Direction

The three source documents establish the following intended technology
direction:

  -----------------------------------------------------------------------
  Layer                               Planned technology
  ----------------------------------- -----------------------------------
  Web frontend                        Next.js 15, App Router and
                                      TypeScript

  UI                                  Tailwind CSS, shadcn/ui and Lucide
                                      Icons

  Backend                             Python 3.12+, Django 5 and Django
                                      Ninja

  Architecture                        Modular monolith with versioned
                                      REST API

  Primary database                    PostgreSQL 16+

  Cache and real-time state           Redis 7

  Background jobs                     ARQ

  Video experience                    Custom PORASUNA player using
                                      suitable provider integrations

  PDF and document rendering          PDF.js, Paged.js and MathJax 3

  Payments                            bKash Direct API, simulator, manual
                                      TrxID workflow and SSLCommerz

  Analytics                           Meta Pixel, Meta CAPI and GA4

  PWA                                 Serwist

  Future mobile apps                  Flutter

  Deployment                          VPS, Docker and Coolify
  -----------------------------------------------------------------------

### Architectural principle

Use a **modular monolith**, not a collection of prematurely separated
microservices. Keep the domain modules clearly separated while
maintaining one coherent backend and API.

The planned domain areas are:

-   Core platform and configuration.
-   Users, authentication and device management.
-   Courses, lessons, video and live classes.
-   Materials and protected document delivery.
-   Exams, analytics and submissions.
-   Orders and payments.
-   Administration and finance.

The database migration must preserve the existing legacy data and
business rules before new features are layered on top.

## 12. Delivery Roadmap

The implementation plan should be followed in controlled phases so that
each foundation is verified before the next major capability is added.

  -----------------------------------------------------------------------
  Phase                               Main outcome
  ----------------------------------- -----------------------------------
  0\. Foundation                      Monorepo, frontend, backend,
                                      environment and tooling

  1\. Data migration                  PostgreSQL schema, legacy model
                                      mapping and verified data migration

  2\. Authentication                  Hybrid web/mobile authentication
                                      and two-device policy

  3\. Learning delivery               Courses, lessons, custom player and
                                      live-class hub

  4\. Content protection              Materials, protected reader and
                                      Downloadable ON/OFF

  5\. Assessment                      Live exams, auto-save, evaluation
                                      and leaderboard

  6\. Commerce and finance            bKash modes, enrollment, invoices
                                      and double-entry accounting

  7\. Student submissions             Google Drive submission and teacher
                                      review portal

  8\. Growth analytics                Meta CAPI, GA4, UTM attribution and
                                      ROAS reporting

  9\. Launch foundation               Remote configuration, PWA and
                                      production deployment
  -----------------------------------------------------------------------

### Recommended release strategy

**Release 1 --- Core learning platform**

Prioritise the foundation, data migration, authentication, course
delivery, student dashboard and basic content management.

**Release 2 --- Academic engagement**

Add the live-class hub, protected materials, online exams, written
submissions and teacher review.

**Release 3 --- Commercial operations**

Complete payment workflows, automatic enrollment, invoices, accounting
and digital product sales.

**Release 4 --- Growth and omnichannel readiness**

Complete marketing attribution, PWA, operational monitoring and
production hardening. Then proceed to Flutter mobile clients using the
same API.

This release grouping is a product-delivery recommendation. The detailed
phase-by-phase implementation instructions remain in `plan.md`.

## 13. Success Metrics

The following are proposed product metrics. Exact targets should be set
after a baseline is available.

### Learning and engagement

-   Course enrollment-to-first-lesson conversion.
-   Lesson completion rate.
-   Recorded lesson resume rate.
-   Live-class attendance rate.
-   Exam participation and completion rate.
-   Assignment submission and review turnaround time.

### Student experience

-   Successful login rate.
-   Device replacement support requests.
-   Payment-to-course-access time.
-   Student return rate.
-   Support requests related to accessing learning materials.

### Business performance

-   Course and digital-product sales.
-   Checkout completion rate.
-   Payment success rate.
-   Revenue by campaign and referral source.
-   Campaign ROAS.
-   Affiliate-attributed sales.
-   Refund, cancellation and payment reconciliation rates.

### Platform reliability

-   API availability and response time.
-   Video playback failure rate by provider.
-   Exam submission reliability.
-   Background job failure rate.
-   Database backup and restore verification.
-   Production deployment success rate.

## 14. Security, Privacy and Engineering Principles

PORASUNA should be secure by design, but its product claims must remain
technically realistic.

### Content protection

Browser-side restrictions---such as blocking context menus, disabling
text selection or hiding print controls---can discourage casual copying.
They cannot guarantee that a user will never capture content through
screenshots, screen recording, browser tools or another device.

Therefore:

-   Enforce authorization and purchase entitlements on the backend.
-   Use short-lived signed access URLs or tokens where supported by the
    media provider.
-   Keep private storage credentials and signing secrets on the server.
-   Avoid exposing permanent origin URLs.
-   Use provider-supported DRM or access controls where available and
    commercially appropriate.
-   Test each source provider independently.
-   Describe the viewer as a protected or deterrent-based experience,
    not as an impossible-to-bypass system.

### Authentication and device policy

-   Use secure password handling and appropriate token/session
    lifetimes.
-   Enforce device limits on the backend.
-   Provide clear device replacement and account recovery flows.
-   Record security-relevant events.
-   Avoid relying on browser fingerprinting as the only proof of device
    identity.

### Privacy and analytics

-   Collect only the information needed to operate the platform.
-   Protect student records, submissions and payment data.
-   Apply appropriate access control to teacher and administrator tools.
-   Handle analytics consent and applicable privacy requirements.
-   Treat Meta CAPI and GA4 as measurement systems; no tracking solution
    can guarantee perfect attribution for every transaction.

### Reliability

-   Use database transactions for payment, enrollment and accounting
    workflows.
-   Make payment callbacks and background jobs idempotent.
-   Keep backups and test restoration.
-   Monitor failed jobs, payment mismatches and media-provider errors.
-   Test high-concurrency examinations before public launch.

### Offline behaviour

PWA caching should respect each resource's permission. Public
application assets and explicitly downloadable resources can be
considered for caching. Protected resources should not silently become
available offline in a way that bypasses their access policy.

## 15. Important Decisions to Confirm Before Full Development

The source documents provide a strong direction, but the following
implementation details should be explicitly confirmed:

1.  **Legacy database mapping:** Verify all 43 MySQL tables, their
    relationships, indexes, constraints and business rules before
    migration.
2.  **Module boundaries:** Standardise the final names and count of
    Django domain apps across the architecture, implementation plan and
    repository.
3.  **Media provider capabilities:** Confirm which playback controls,
    quality options, embedding restrictions and access protections are
    actually supported by each provider.
4.  **DRM policy:** Define exactly what Downloadable ON and OFF mean for
    PDFs, HTML resources, videos and digital products.
5.  **Device replacement policy:** Confirm the monthly self-service swap
    limit, administrator override process and recovery rules.
6.  **Payment operations:** Confirm production merchant credentials,
    webhook verification, refunds, reconciliation and manual transaction
    review.
7.  **Exam rules:** Confirm question types, negative marking,
    tie-breaking rules, result publication and written-exam evaluation
    requirements.
8.  **Data migration acceptance:** Define how row counts, relationships,
    financial balances and historical records will be reconciled.
9.  **Mobile application scope:** Confirm which web features must be
    available in the first Flutter release.
10. **Operational ownership:** Define who manages content, customer
    support, payment disputes, backups and production incidents.

## 16. What PORASUNA Should Not Become

To protect the product's focus, PORASUNA should avoid:

-   Becoming only a collection of video links.
-   Treating every feature as a separate disconnected application.
-   Building mobile apps before the shared API and core workflows are
    stable.
-   Promising absolute anti-piracy protection that browser technology
    cannot guarantee.
-   Adding advanced AI features before reliable academic data and core
    learning workflows exist.
-   Allowing payment, enrollment and accounting records to become
    inconsistent.
-   Making the student interface complicated because the administrator
    system is feature-rich.

## 17. The Long-Term Opportunity

Once the core platform is stable, PORASUNA can evolve from a connected
LMS into a more intelligent learning environment.

Potential future extensions include:

-   A personalised study recommendation layer based on learner goals,
    lesson progress and exam performance.
-   Weak-topic analysis based on question-level results.
-   A Bangla-first academic doubt-solving assistant grounded in approved
    curriculum and course materials.
-   Skill pathways that connect courses, practical projects, portfolio
    evidence and career-readiness milestones.
-   Suggested revision plans before scheduled exams.
-   Student progress summaries for teachers.
-   More detailed course engagement analytics.
-   Additional mobile-first learning experiences.
-   Institutional or multi-branch administration, if the business later
    requires it.

These are future product opportunities, not assumptions about the
current implementation scope. They should be prioritised only after the
underlying data is reliable and the core platform is operating
successfully.

## 18. Final Product Definition

**PORASUNA is an omnichannel learning platform that connects academic
success, practical skill development and the complete education-business
workflow.**

For learners, it is one destination to build strong school foundations,
prepare for SSC/HSC and admission examinations, develop job-relevant
skills, attend classes, practise, take exams, build projects, submit
work, receive feedback and access purchased resources.

For teachers, it is a practical workspace to deliver lessons, manage
resources, conduct live classes and evaluate student work.

For administrators, it is a central operating system for academic
management, content permissions, student access, payments, accounting,
marketing and business growth.

Its strongest differentiator is the integration of these capabilities
into one coherent experience, supported by a modular backend and a
shared API for future web and mobile channels.

> **PORASUNA --- Learn. Practise. Achieve. All in One Platform.**

------------------------------------------------------------------------

# Product Expansion Addendum --- Academic, Skills and Experience Strategy

> **Research and planning date:** 12 November 2026\
> **Purpose:** Expand the original PORASUNA product vision using
> publicly visible patterns from the four reference platforms supplied
> for this project.\
> **Important:** The course ideas and product features below are
> proposals for PORASUNA, not claims that they are already implemented.
> Competitor observations describe publicly accessible pages reviewed on
> the date above; platform catalogues and offers can change.

## 19. Strategic Expansion: From an LMS to a Learning and Career Platform

The original PORASUNA vision is strong in learning delivery,
examinations, submissions, commerce and administration. The next product
opportunity is to broaden the learning catalogue and make course
discovery a first-class experience.

PORASUNA should serve three connected learner needs:

1.  **Academic success:** understand school subjects, prepare for board
    examinations and enter the next stage of education.
2.  **Practical capability:** learn digital, creative, communication and
    business skills through guided practice.
3.  **Career progression:** turn skills into demonstrable projects,
    portfolios, certificates and job-readiness.

These should not become separate products. A learner should be able to
move from HSC ICT to a beginner programming course, then to a
web-development learning path, without creating another account or
learning profile.

### Proposed positioning

**PORASUNA --- Learn for exams. Build real skills. Prepare for what
comes next.**

The platform should be Bengali-first for the Bangladesh market, with
English support where it improves learning and career outcomes.

## 20. Reference-Platform Review: What to Learn and What to Adapt

### 20.1 10 Minute School --- Academic and skills discovery, structured course pages

Publicly visible patterns reviewed:

-   Navigation separates school/college learning, skills, books and
    other resources.
-   Academic discovery is organised by class and examination cohort,
    including SSC/HSC years and subject/group bundles.
-   Skills are grouped into clear categories such as language learning,
    freelancing, bundles, skills and IT, design and creative, career
    readiness, kids, professional and free courses.
-   Course listings expose category names and course counts, with
    list/grid view options on the category experience.
-   The homepage uses distinct content sections for academic batches,
    English learning, live/recorded learning, practice, offline
    learning, testimonials and app promotion.
-   Course detail pages make the offer understandable through a compact
    course summary: instructor, estimated duration, video/lesson counts,
    practice tests, lecture sheets, books, support group and access
    duration.
-   Detailed course pages then explain the instructor, curriculum,
    learning outcomes, target audience, course features, student
    testimonials, payment process and FAQs.
-   Bundles communicate the value of enrolling in several related
    courses together.
-   Free resources and sample content help learners explore before
    purchasing.

**PORASUNA adaptation:**

-   Use separate but connected Academic, Admission, Skills and Books
    entry points.
-   Let students browse academic programmes by class, board, year,
    group/stream and subject.
-   Let adult learners browse skills by goal, level and career
    direction.
-   Make every course detail page answer: Who is this for? What will I
    learn? What is included? How long will it take? Who teaches it? What
    will I be able to do afterwards?
-   Show free previews, useful downloadable samples and transparent
    course contents.
-   Create bundles around real learner goals rather than arbitrary
    product combinations.
-   Use instructor credibility and genuine learner outcomes as evidence,
    not exaggerated promises.

### 20.2 Bondi Pathshala --- Exam-focused programmes and physical learning materials

Publicly visible patterns reviewed:

-   Strong focus on SSC, HSC, revision batches, university/medical
    admission and Arts/Commerce pathways.
-   Courses are presented as structured programmes with subject-wise
    chapters, recorded lessons, teacher information and exam-focused
    goals.
-   The platform connects courses with its own publication catalogue,
    including books, practice books and model-test resources.
-   The newer course experience promotes a consolidated home for
    courses, AI-assisted question solving, live/recorded/archive
    classes, exams and leaderboards, doubt solving, and publication/book
    orders.
-   The visible course value proposition combines teaching, practice,
    assessment and teacher guidance.

**PORASUNA adaptation:**

-   Offer exam-year-specific batches and revision programmes.
-   Connect digital courses with printed books, practice sheets and
    model-test books.
-   Support question-type-based learning: concept, MCQ, short question,
    creative/CQ and model-test practice where the curriculum requires
    them.
-   Make exam preparation a complete programme with a routine, class
    archive, weekly assessment and revision plan.
-   Add an AI/teacher doubt workflow, but make teacher escalation and
    answer-quality reporting available.

### 20.3 Shikho --- Visual explanation and academic feedback

Publicly visible patterns reviewed:

-   Academic programmes combine live and recorded classes, animated
    videos, practice MCQ tests, live MCQ tests, class notes, smart notes
    and report cards.
-   The website uses subject-specific animated lesson examples to make
    abstract concepts easier to understand.
-   Admission preparation is presented as a distinct pathway.
-   Shikho also has a separate Bengali-language AI question-solving
    experience that accepts typed or image-based questions and explains
    answers.

**PORASUNA adaptation:**

-   Introduce short animated explainers for difficult concepts,
    especially mathematics, physics, chemistry, biology and ICT.
-   Pair each video with a quick understanding check and a practice set.
-   Give students a simple report card that explains strengths, weak
    topics and recommended next steps.
-   Support image-based doubt submission as a future AI-assisted
    feature, with clear accuracy limitations and teacher review.

### 20.4 Ghoori Learning --- Goal-based skills catalogue and bundles

Publicly visible patterns reviewed:

-   The catalogue spans creativity/design, professional development,
    technology, personal development, sales/marketing, freelance
    marketplaces, development, language learning, business,
    teaching/academic and free courses.
-   Examples include photography, graphic design, video creation, motion
    graphics, web development, digital marketing, English, professional
    Excel, CV writing, interview skills and business topics.
-   Bundles group several related courses into an outcome-oriented
    package, such as content creation, freelancing, photography, English
    and career preparation.
-   A goal-oriented quiz helps learners choose a direction.
-   Course cards expose learner counts, topic tags, price/discount and
    share-and-earn messaging; a points quiz is also visible.

**PORASUNA adaptation:**

-   Build a course-finder quiz around goals such as "prepare for an
    exam", "speak English confidently", "get a job", "start freelancing"
    or "learn programming".
-   Create skill bundles with a clear outcome and a recommended learning
    order.
-   Consider referral rewards and learning points only after the core
    course and payment experience is reliable.
-   Avoid making discounts, urgency timers or gamification more
    prominent than course quality and outcomes.

## 21. Proposed Course Catalogue

The catalogue below is a proposed product taxonomy and idea bank. It
should be launched in stages, not populated all at once.

### 21.1 Academic programmes

  -----------------------------------------------------------------------
  Level / pathway                     Proposed programmes and course
                                      formats
  ----------------------------------- -----------------------------------
  Primary foundations (Class 1--5)    Bangla reading and writing, English
                                      foundations, mathematics, science
                                      discovery, digital literacy,
                                      reading comprehension and study
                                      habits

  Junior secondary (Class 6--8)       Class-wise full academic
                                      programmes, subject courses,
                                      chapter explainers, homework
                                      support, weekly tests and term-exam
                                      preparation

  SSC (Class 9--10)                   Science, Business Studies and
                                      Humanities programmes; subject-wise
                                      courses; board-question practice;
                                      MCQ/CQ/SQ preparation;
                                      practical/viva support; revision
                                      and model-test batches

  HSC (Class 11--12)                  Science, Business Studies and
                                      Humanities programmes; subject-wise
                                      full syllabus; chapter-based
                                      practice; board preparation;
                                      practical preparation; final
                                      revision

  University admission                Public university unit preparation,
                                      GST/cluster admission, engineering,
                                      medical/dental, agriculture,
                                      nursing and other relevant
                                      admission tracks

  English and language for learners   Academic English, grammar, writing,
                                      vocabulary, spoken English, IELTS
                                      foundation and test preparation

  Foundation and remedial learning    Mathematics foundations, English
                                      foundations, science foundations
                                      and bridge courses for learners who
                                      need to close prerequisite gaps

  Public and private exam preparation BCS, bank recruitment, NTRCA,
  (future)                            government recruitment and other
                                      verified examination tracks,
                                      subject to content capacity and
                                      demand
  -----------------------------------------------------------------------

**Academic course formats:**

-   Full-year or full-syllabus batch.
-   Single-subject course.
-   Chapter-wise recorded course.
-   Live cohort/batch with a routine.
-   Short revision programme.
-   Final preparation or crash course.
-   Board-question and question-bank practice.
-   Weekly exam and full model-test programme.
-   Free introductory class or sample chapter.

Each academic programme should identify its curriculum, class, board
where applicable, exam year, group/stream, subjects, syllabus coverage
and assessment pattern. Do not mix different exam years or curricula
without clearly labelling the difference.

### 21.2 Skills and professional programmes

  -----------------------------------------------------------------------
  Category                            Course ideas
  ----------------------------------- -----------------------------------
  Language and communication          Spoken English, English grammar,
                                      business English, IELTS Academic,
                                      IELTS General, presentation, public
                                      speaking, writing and communication

  Programming and technology          Computer fundamentals, HTML/CSS,
                                      JavaScript, Python, C programming,
                                      full-stack web development,
                                      WordPress, app-development
                                      foundations, data analysis and AI
                                      literacy

  Design and creative work            Canva, graphic design, Photoshop,
                                      Illustrator, UI/UX design,
                                      branding, photography, video
                                      editing, motion graphics and
                                      content creation

  Freelancing and creator economy     Freelancing foundations,
                                      Upwork/Fiverr profile building,
                                      client communication, proposal
                                      writing, pricing, portfolio
                                      creation, delivery management and
                                      marketplace safety

  Digital marketing and sales         Social media marketing,
                                      Facebook/Meta ads, SEO, content
                                      strategy, email marketing,
                                      analytics, e-commerce and sales
                                      fundamentals

  Office and workplace productivity   Microsoft Word, Excel, PowerPoint,
                                      Google Workspace, spreadsheets,
                                      business documentation and
                                      productivity systems

  Career readiness                    CV/resume writing, LinkedIn
                                      profile, interview preparation, job
                                      search, workplace etiquette,
                                      negotiation, teamwork and
                                      leadership

  Business and entrepreneurship       Small-business foundations,
                                      e-commerce operations, F-commerce,
                                      customer service, bookkeeping
                                      basics, business communication and
                                      startup validation

  Personal development                Time management, learning how to
                                      learn, critical thinking, problem
                                      solving, financial literacy and
                                      confidence building

  Kids and teen enrichment            Coding for kids, safe internet use,
                                      creative writing, robotics
                                      foundations, presentation and
                                      digital creativity
  -----------------------------------------------------------------------

### 21.3 Outcome-oriented skill bundles

Bundles should have a coherent sequence and an explicit outcome.

1.  **English Confidence Path:** grammar foundations → vocabulary →
    speaking practice → presentation → interview communication.
2.  **Freelancing Starter Path:** choose a skill → build sample projects
    → create a portfolio → write proposals → communicate with clients.
3.  **Graphic Design Path:** design principles → Canva →
    Photoshop/Illustrator foundations → brand assets → portfolio
    project.
4.  **Web Developer Starter Path:** HTML → CSS → JavaScript → Git/GitHub
    → responsive project → portfolio.
5.  **Digital Marketer Path:** marketing foundations → content planning
    → social media → paid ads → analytics → campaign project.
6.  **Office Productivity Path:** Word → Excel → PowerPoint → Google
    Workspace → practical office assignment.
7.  **Career Starter Path:** CV → LinkedIn → communication → interview
    practice → workplace readiness.
8.  **Content Creator Path:** scripting → mobile video → editing →
    thumbnail/design → publishing and analytics.

Bundle completion should produce a tangible result, such as a portfolio,
campaign plan, website, presentation, CV or project---not just a
collection of watched videos.

### 21.4 Recommended first catalogue

To keep quality high, begin with a focused catalogue:

**Academic pilot:** - Class 6--8 mathematics and English support. - SSC
full-syllabus or subject-wise preparation. - HSC Science and HSC
common-subject preparation. - One focused admission-preparation pilot
after teacher/content capacity is confirmed.

**Skills pilot:** - Spoken English. - IELTS foundation or preparation. -
Python programming for beginners. - Graphic design with Canva/Photoshop
foundations. - Digital marketing fundamentals. - Excel and workplace
productivity. - CV writing and interview preparation.

**Free acquisition content:** - Sample lessons. - Chapter explainers. -
Short diagnostic quizzes. - Board-exam preparation guides. - Free skill
starter lessons. - Downloadable sample notes where the content licence
permits it.

The exact pilot should be selected using teacher availability, demand
validation, content production cost and expected learner support
workload.

## 22. Course Discovery and Public Website Experience

### 22.1 Recommended main navigation

-   **Academic:** Class 1--12, SSC, HSC and subject-based learning.
-   **Admission:** university, engineering, medical, GST, nursing and
    other admission tracks.
-   **Skills:** technology, design, freelancing, language, business and
    professional development.
-   **Books & Materials:** printed books, e-books, notes, question banks
    and practice sheets.
-   **Free Learning:** free courses, sample lessons, quizzes and
    resources.
-   **For Teachers:** instructor application and teaching opportunities.
-   Search, language switch, login and account actions.

Keep the primary navigation short. On mobile, use a compact menu and
persistent search/course-discovery entry point.

### 22.2 Recommended homepage content order

1.  **Hero section:** one clear PORASUNA promise, a short supporting
    statement, primary "Explore Courses" action and secondary "Find My
    Learning Path" action.
2.  **Quick discovery:** "I am a school student", "I am preparing for
    admission", "I want to learn a skill" and "I want to grow my
    career".
3.  **Browse by academic level:** class, SSC, HSC and admission.
4.  **Popular academic programmes:** show relevant course cards and a
    clear "View all" route.
5.  **Skills for your next step:** curated skill categories and
    career-oriented bundles.
6.  **Free learning zone:** free classes, sample lessons, question
    practice and downloadable resources.
7.  **How PORASUNA learning works:** watch, practise, ask, assess and
    improve.
8.  **Meet the instructors:** credible teacher profiles with
    subject/skill expertise.
9.  **Student stories and verified outcomes:** authentic testimonials
    and case studies with consent.
10. **Books and study kits:** relevant printed and digital learning
    materials.
11. **Upcoming live classes or events:** only when there are real
    scheduled sessions.
12. **App/PWA promotion:** explain offline and mobile benefits
    accurately.
13. **FAQs, support and footer:** payment, access, refund, privacy and
    contact information.

Do not fill the homepage with every course. Use curated sections, clear
category links and a strong search experience.

### 22.3 Course-card content design

Every course card should show the information needed to compare options
without opening every detail page:

-   Course thumbnail with consistent aspect ratio and readable text.
-   Category and level badge.
-   Course title.
-   Instructor name.
-   One-line outcome or value proposition.
-   Course format: recorded, live, cohort or blended.
-   Duration and lesson count where known.
-   Beginner/intermediate/advanced level for skills courses.
-   Rating and learner count only when based on real data.
-   Price, discount and bundle saving where applicable.
-   A clear action: "View Course" or "Enroll".

Do not show fabricated ratings, student counts, scarcity messages or
discount timers. Empty or unavailable values should be omitted rather
than invented.

### 22.4 Course detail page: recommended structure

Use the following structure as the PORASUNA course-page standard:

1.  Course title, category, instructor, short outcome statement and
    primary enrollment action.
2.  Preview video or sample lesson.
3.  A concise "What you get" summary: duration, lessons, live sessions,
    tests, resources, projects, support and access period.
4.  "Who this course is for" and prerequisites.
5.  Learning outcomes written as things the learner can actually do.
6.  Curriculum/module/lesson outline.
7.  Teaching format and weekly routine, if applicable.
8.  Instructor profile and relevant credentials.
9.  Practice, assessment and project details.
10. Included books, notes, downloadable resources or support group.
11. Student reviews and verified success stories.
12. Pricing, bundle options, payment methods and access policy.
13. Refund/access terms and technical requirements.
14. FAQs and support contact.

The 10 Minute School IELTS course page is a useful structural reference
because it separates the course summary, instructor, curriculum,
outcomes, exclusive features, testimonials, payment instructions and
FAQs. PORASUNA should adapt this information architecture while keeping
its own visual identity.

## 23. Student Learning Experience: Proposed Signature Features

### 23.1 PORASUNA Learning Passport

One learner profile should connect academic and skills progress.

It can contain:

-   Current class/academic level and learning goals.
-   Enrolled programmes and completed modules.
-   Exam results and topic mastery.
-   Completed skill courses and practical projects.
-   Earned certificates and verified achievements.
-   Saved courses and future learning goals.

This becomes the learner's long-term record, not just a list of
purchased courses.

### 23.2 Find My Learning Path --- Goal-based course finder

Create a short guided quiz that asks about the learner's current level,
interests, goal, available study time and preferred language.

Example outcomes:

-   "Prepare for SSC Science."
-   "Improve spoken English."
-   "Start freelancing with graphic design."
-   "Become a beginner web developer."
-   "Prepare for a university admission test."

The result should be a recommended sequence with free starter content,
required courses and an estimated study commitment. Recommendations
should explain why each course is suggested and allow the learner to
edit their goal.

### 23.3 PORASUNA Bondhu --- Bengali-first AI learning assistant

Proposed future feature inspired by the image-question and Bengali
explanation experiences visible on Shikho and Bondi Pathshala.

Possible capabilities:

-   Accept typed Bangla, English or Banglish questions.
-   Accept an image of a textbook or handwritten question.
-   Explain a solution step by step instead of returning only a final
    answer.
-   Offer hints first, then a fuller explanation.
-   Link answers to the relevant course lesson, chapter or approved
    learning resource.
-   Generate a small follow-up practice set.
-   Let the learner flag an incorrect or unclear answer.
-   Escalate unresolved questions to a teacher or moderated doubt forum.

**Trust and safety requirements:**

-   Ground academic answers in approved curriculum/course material where
    possible.
-   Clearly label AI-generated explanations and acknowledge uncertainty.
-   Do not claim 100% correctness.
-   Do not use AI as the sole authority for grading high-stakes
    examinations.
-   Protect uploaded student images and apply a clear retention/deletion
    policy.
-   Apply age-appropriate safeguards for younger learners.
-   Provide human review and feedback mechanisms.

This is a later-stage feature. The core course, content and assessment
data must be reliable first.

### 23.4 Smart Study Planner

Create a study plan from the learner's exam date, syllabus, available
study time and recent performance.

The planner can:

-   Break a syllabus into daily and weekly tasks.
-   Reserve time for live classes and homework.
-   Prioritise weak topics.
-   Schedule spaced revision.
-   Remind learners about upcoming tests and assignment deadlines.
-   Re-plan missed tasks without shaming the learner.

The plan should be editable. Students should be able to mark a task
complete, postpone it or ask a teacher for help.

### 23.5 Interactive and animated learning

For concept-heavy subjects, support:

-   Animated explainers.
-   Diagram and process walkthroughs.
-   Short in-video questions.
-   Interactive graphs, maps, timelines and simulations where
    appropriate.
-   Captions and searchable lesson transcripts.
-   A short recap at the end of each lesson.

A lesson should follow a simple rhythm: explain → demonstrate → check
understanding → practise → recap.

### 23.6 Practice and Exam Lab

Extend the existing exam engine with a richer academic practice
experience:

-   Chapter/topic-wise question bank.
-   Question tags for curriculum, board, exam year, subject, chapter,
    question type and difficulty.
-   MCQ, short-answer and creative/CQ practice where applicable.
-   Timed quizzes and full model tests.
-   OMR-style answer-sheet practice and evaluation where supported.
-   Explanations for correct answers and common mistakes.
-   Personal performance reports and weak-topic analysis.
-   Optional cohort or national leaderboards with privacy controls.

For younger learners, default to personal progress and mastery rather
than public ranking. Leaderboards should be optional and designed to
encourage learning, not humiliation.

### 23.7 Skill Project Studio

A skill course should include a practical deliverable.

Examples:

-   Design: create a poster, social campaign or brand kit.
-   Programming: publish a responsive website or small application.
-   Marketing: build a campaign plan and reporting sheet.
-   Video: edit and export a short video.
-   Excel: complete a business-report workbook.
-   Communication: record a presentation or complete a mock interview.

Students submit project links/files through the existing submission
workflow. Instructors can review, grade with a rubric and provide
feedback. Approved projects can be added to the learner's portfolio.

### 23.8 Learning community and doubt support

Add moderated learning spaces connected to courses:

-   Course-specific discussion boards.
-   Ask-a-teacher question threads.
-   Scheduled mentor office hours.
-   Cohort announcements and class reminders.
-   Peer study groups.
-   Teacher-reviewed solution discussions.

Do not expose student phone numbers or private contact information in
public groups. Include reporting, moderation, block and safeguarding
controls.

### 23.9 Blended learning and study kits

Connect online courses with physical books and printed study kits:

-   Course-linked book recommendations.
-   Printed master books and exercise books.
-   Practice sheets and model-test books.
-   Book preview pages.
-   Order tracking and delivery status.
-   A digital companion resource for each eligible book.

The existing commerce and digital-product system can provide the
foundation. Physical delivery needs its own inventory, shipping, return
and fulfilment workflows.

## 24. Updated Information Architecture

### Public website

-   Home
-   Academic
    -   Primary foundations
    -   Class 6--8
    -   SSC
    -   HSC
    -   Subject-wise courses
-   Admission
    -   University
    -   Engineering
    -   Medical/Dental
    -   GST/Cluster
    -   Nursing and other verified tracks
-   Skills
    -   Language
    -   Technology
    -   Design and Creative
    -   Freelancing
    -   Marketing and Business
    -   Professional Development
    -   Personal Development
    -   Kids
-   Course Bundles / Learning Paths
-   Books and Study Materials
-   Free Learning
-   Instructors
-   Blog / Study Guides
-   About, Support, Notices
-   Login / Registration

### Student dashboard

-   My Learning Journey
-   Continue Learning
-   My Academic Programmes
-   My Skill Courses
-   My Learning Passport
-   My Study Planner
-   Live Classes and Events
-   Practice and Exam Lab
-   My Assignments and Projects
-   Doubt Solving / PORASUNA Bondhu
-   Results and Feedback
-   Certificates and Portfolio
-   Books, Orders and Invoices
-   My Devices
-   Account and Privacy Settings

### Teacher / instructor workspace

-   Instructor Overview
-   Assigned Courses and Cohorts
-   Curriculum and Lesson Management
-   Live Class Scheduler
-   Question Bank and Assessments
-   Assignment and Project Review
-   Doubt Forum / Student Questions
-   Rubrics and Feedback
-   Learner Progress
-   Instructor Profile and Payouts (if instructor compensation is
    introduced)

### Administration workspace

Retain the original administration modules and add:

-   Academic taxonomy and curriculum management.
-   Skills taxonomy and career-path management.
-   Course discovery, category and bundle merchandising.
-   Course landing-page content blocks.
-   Instructor onboarding and verification.
-   Learning-path and diagnostic-quiz configuration.
-   AI knowledge-source and answer-quality oversight.
-   Community moderation and safeguarding.
-   Project rubric and certificate configuration.
-   Physical book inventory and fulfilment, if enabled.

## 25. Content Model and Metadata Requirements

The catalogue should support academic and skills courses without forcing
both into the same rigid structure.

### 25.1 Shared course fields

-   Title and short description.
-   Category and subcategory.
-   Course type: academic, admission, language, skill, professional or
    workshop.
-   Instructor(s).
-   Thumbnail, preview video and language.
-   Target audience and prerequisites.
-   Learning outcomes.
-   Level and estimated duration.
-   Curriculum/modules/lessons.
-   Assessment and project configuration.
-   Resource list and permission rules.
-   Delivery format: recorded, live cohort, blended or self-paced.
-   Price, discount, access duration and bundle relationships.
-   Publication status and SEO metadata.

### 25.2 Academic-specific fields

-   Class/grade.
-   Curriculum and syllabus version.
-   Board, where applicable.
-   Exam year/batch.
-   Group/stream: Science, Business Studies or Humanities.
-   Subject and paper.
-   Chapter/topic mapping.
-   Question type and marks distribution.
-   Exam date and revision schedule, where relevant.

### 25.3 Skills-specific fields

-   Skill category and subcategory.
-   Learner level: beginner, intermediate or advanced.
-   Career/learning goal.
-   Tools/software required.
-   Prerequisite skills.
-   Practical project(s).
-   Portfolio evidence requirements.
-   Certificate eligibility.
-   Expected deliverable.
-   Career pathway/bundle relationship.

### 25.4 Keep course, cohort and product separate

A **course** is the reusable learning content. A **cohort/batch** is a
scheduled delivery instance with dates, teacher assignments and live
sessions. A **commerce product** is the purchasable offer or
entitlement.

This separation allows the same course to run as multiple batches, be
sold individually or inside a bundle, and be reused in future academic
years without duplicating all content.

## 26. Content Design and Editorial Standards

PORASUNA should adopt a consistent, student-friendly content system.

### 26.1 Language and localisation

-   Bengali-first explanations for Bangladesh curriculum and beginner
    audiences.
-   English terminology where it is standard or useful, with a simple
    Bangla explanation when needed.
-   English-first course delivery when the skill requires it, supported
    by Bangla guidance where appropriate.
-   Consistent spelling, subject terminology, transliteration and
    notation.
-   Examples relevant to Bangladeshi students, workplaces and everyday
    life.

### 26.2 Lesson design template

Each lesson should ideally include:

1.  Lesson title and one clear learning objective.
2.  Prerequisite or quick-recall prompt.
3.  Short explanation or video.
4.  Worked example or demonstration.
5.  Common mistake / misconception.
6.  Quick check or practice activity.
7.  Summary and key terms.
8.  Related notes, worksheet or resource.
9.  Recommended next lesson.

### 26.3 Visual and interaction standards

-   Use consistent typography, spacing, iconography and course-thumbnail
    rules.
-   Give each category a recognisable but restrained visual treatment.
-   Use diagrams and animation when they explain a concept, not as
    decoration.
-   Keep primary actions obvious and labels descriptive.
-   Ensure readable Bangla typography on low-resolution mobile screens.
-   Provide captions, transcripts and keyboard-accessible controls where
    feasible.
-   Keep course pages scannable with section headings, summaries and
    progressive disclosure.
-   Avoid long walls of promotional text and excessive pop-ups.

## 27. Business Model Expansion

Retain the original course, digital resource and e-book commerce
foundations. Consider these staged additions:

1.  **Single course purchase:** one-time access to a course.
2.  **Academic batch enrolment:** scheduled access to a programme with
    live classes and assessments.
3.  **Skill bundles:** several related courses packaged around a defined
    outcome.
4.  **Learning subscriptions:** monthly or annual access to a defined
    catalogue, only after content volume and support capacity justify
    it.
5.  **Books and study kits:** printed books and course-linked materials.
6.  **Workshops and bootcamps:** short, instructor-led programmes.
7.  **Institutional packages:** school, coaching centre, university club
    or employer access with role-based reporting.
8.  **Scholarships and sponsored seats:** controlled discount or
    sponsored access for eligible learners.
9.  **Affiliate/referral programme:** track referrals transparently and
    pay commissions only on verified eligible transactions.

Do not launch every pricing model at once. Start with single courses,
batches, bundles and the existing payment workflow; validate
subscriptions and institutional sales later.

## 28. Product Rollout Priorities

This is a product/content rollout plan that runs alongside the original
technical delivery roadmap.

  -----------------------------------------------------------------------
  Stage                   Product outcome         Priority
  ----------------------- ----------------------- -----------------------
  A. Discovery foundation Academic/skills         Must have
                          taxonomy, course        
                          filters, course cards,  
                          course detail template, 
                          instructor profiles and 
                          free-resource pages     

  B. Academic pilot       Selected class/SSC/HSC  Must have
                          courses, structured     
                          curriculum, recorded    
                          lessons, notes, quizzes 
                          and weekly tests        

  C. Admission and        Exam-year batches,      High
  revision                question banks, mock    
                          tests, revision plans   
                          and admission tracks    

  D. Skills academy       Initial language, IT,   High
                          design, marketing and   
                          career-readiness        
                          courses with practical  
                          projects                

  E. Learning engagement  Course community, doubt Medium
                          solving, project        
                          reviews, certificates   
                          and Learning Passport   

  F. Personalisation      Goal-based course       Medium
                          finder, smart study     
                          planner and mastery     
                          recommendations         

  G. AI and career        PORASUNA Bondhu,        Later
  ecosystem               portfolio showcase,     
                          career pathways and     
                          institutional           
                          partnerships            
  -----------------------------------------------------------------------

### Recommended first public release

Do not wait for hundreds of courses. Launch with a smaller, high-quality
selection:

-   A few complete academic programmes with reliable teacher and
    assessment coverage.
-   A small group of high-demand skill courses.
-   A visible free-learning area.
-   Consistent course detail pages and a useful search/filter
    experience.
-   Reliable payments, entitlement activation and student dashboard.
-   A real support and refund process.

A well-organised catalogue of 10 excellent courses is better than 100
incomplete or poorly supported courses.

## 29. Additional Success Metrics

Add these to the original platform metrics:

### Discovery and conversion

-   Search-to-course-detail click-through rate.
-   Course-detail-to-checkout conversion.
-   Free-preview-to-enrolment conversion.
-   Course-finder completion and recommendation acceptance.
-   Bundle attach rate and repeat purchase rate.

### Academic outcomes

-   Topic mastery improvement between diagnostic and follow-up tests.
-   Weekly practice completion.
-   Mock-exam participation and completion.
-   Course completion by class, subject and cohort.
-   Assignment feedback turnaround time.

### Skills and career outcomes

-   Project submission and approval rate.
-   Portfolio completion rate.
-   Skill-bundle completion rate.
-   Certificate completion/verification rate.
-   Learner-reported confidence or job-readiness improvement, clearly
    labelled as self-reported.
-   Verified employment or freelance outcomes only when learners
    voluntarily provide evidence and consent.

### Trust and quality

-   Course refund and complaint rate.
-   Teacher response time.
-   AI answer feedback and correction rate, if AI is launched.
-   Content freshness and curriculum review status.
-   Student/guardian satisfaction and support resolution time.

Avoid using time-on-platform as the main success metric. The goal is
effective learning, not keeping students online for longer.

## 30. Additional Product Principles and Risks

1.  **Do not copy competitor branding or page assets.** Learn from their
    information architecture and content clarity; build a distinctive
    PORASUNA identity.
2.  **Do not promise exam results, guaranteed GPA, guaranteed admission
    or guaranteed income.** Describe learning outcomes honestly.
3.  **Keep academic and skill content quality-controlled.** Each course
    needs an accountable instructor/editor and a review date.
4.  **Do not let AI replace teachers.** Use it for hints, explanations
    and practice, with clear escalation and correction paths.
5.  **Respect student privacy.** Obtain appropriate consent for
    testimonials, public portfolios, learner photos, rankings and
    guardian access.
6.  **Protect minors.** Apply age-appropriate communication, community
    moderation and data handling.
7.  **Avoid manipulative gamification.** Points and streaks should
    support practice, not create anxiety or pressure.
8.  **Make offline access intentional.** Downloaded lessons and notes
    must follow entitlement, expiry and content-protection rules.
9.  **Make accessibility part of design.** Captions, readable text,
    keyboard support and low-bandwidth performance matter.
10. **Keep the first release focused.** Course quality, discovery,
    playback, practice, payments and support come before advanced AI or
    complex social features.

## 31. Reference Websites and Review Notes

The following public pages were reviewed for product patterns. This is a
product research snapshot, not a full usability audit of logged-in
student apps or private admin panels.

### 10 Minute School

-   Homepage: https://10minuteschool.com/
-   Skills catalogue: https://10minuteschool.com/en/skills/
-   Course categories: https://10minuteschool.com/en/categories/
-   IELTS course detail example:
    https://10minuteschool.com/product/ielts-course/
-   Bundle catalogue: https://10minuteschool.com/categories/bundle/

### Bondi Pathshala

-   Homepage: https://bondipathshala.education/
-   Course catalogue: https://bondipathshala.education/courses
-   Final revision batch example:
    https://bondipathshala.education/courses/frbp-final-revision-batch-powerplay

### Shikho

-   Homepage: https://shikho.com/
-   Academic and admission programmes:
    https://shikho.com/courses/admission
-   Bengali AI question-solving experience: https://ai.shikho.com/

### Ghoori Learning

-   Homepage: https://ghoorilearning.com/
-   All courses: https://ghoorilearning.com/all-courses
-   Course catalogue: https://ghoorilearning.com/courses/

### Review limitation

Publicly accessible website content and indexed catalogue pages were
reviewed on 12 November 2026. Some dynamic content may not be fully
represented in text extraction, and logged-in app screens, payment flows
and private dashboards were not independently tested. Recheck the live
pages before using any competitor-specific detail in a public
presentation or implementation specification.

------------------------------------------------------------------------

## 32. Source-of-Truth Alignment and the Main Purpose of PORASUNA

This revision aligns the product vision with the two approved project
documents:

-   **`plan.md` is the primary execution blueprint.** Its Phase 0--9
    order, implementation tasks, verification steps and Definition of
    Done govern the development sequence.
-   **`architecture.md` is the technical architecture reference.** It
    defines the omnichannel modular monolith, media providers, content
    permissions, authentication, device policy, storage boundaries,
    analytics and deployment model.
-   **`idea_updated.md` explains the product experience and future
    opportunity.** Academic learning, admission preparation, skill
    development and career pathways expand the catalogue, but they must
    not replace or weaken the capabilities in the first two documents.

### 32.1 The main project purpose

PORASUNA is not a greenfield course website that discards the existing
education business. The project is to modernise and consolidate the
existing PORASUNA learning and business system while preserving its
legacy academic data and important business rules.

The source project bases are:

1.  The existing CodeIgniter 3 PORASUNA platform, including its 43 MySQL
    tables, full LMS, examinations, shop and accounting data.
2.  The `porasuna_1.1` DRM engine, including the two-device concept, Web
    Crypto AES-GCM/IndexedDB work, MathJax 3, Paged.js and the bKash
    simulator.

The intended result is one branded, high-converting, flexible and
omnichannel education platform that connects:

-   Academic and admission courses.
-   Skills, language and professional-development courses.
-   Recorded and live teaching.
-   A custom PORASUNA video experience.
-   Protected and downloadable study materials.
-   Online examinations, question banks, OMR-style evaluation and
    leaderboards.
-   Written exam-script and assignment submission.
-   Teacher review, marks and feedback.
-   Course, book and digital-resource commerce.
-   bKash and other supported payments.
-   Invoices and double-entry accounting.
-   Marketing attribution, Meta CAPI, GA4 and affiliate reporting.
-   A shared API for the web, PWA and future Flutter applications.

**The expanded academic and skills catalogue is a product layer on top
of this foundation---not a reason to remove, postpone indefinitely or
redesign away the core implementation requirements.**

## 33. Non-Negotiable Functional Characteristics

This section consolidates the functional requirements that must remain
visible in the product specification and developer handover.

### 33.1 PORASUNA custom hardened video player

All supported recorded lessons should appear inside a recognisable
PORASUNA-branded player, regardless of the underlying media provider.

**Planned source support:**

-   YouTube Unlisted and supported public embeds.
-   Google Drive video sources where supported.
-   Bunny.net Stream / HLS.
-   Direct MP4 or other supported direct video sources.

**Required player controls:**

-   Play and pause.
-   Ten-second rewind and ten-second forward.
-   Playback speed: 0.5x, 0.75x, 1x, 1.25x, 1.5x and 2x.
-   Quality selection: Auto, 360p, 480p, 720p and 1080p, where the
    source supports those renditions.
-   Volume and mute.
-   Timeline scrubbing.
-   Fullscreen toggle and the `f` keyboard shortcut.
-   Automatic resume from the last saved position.
-   Course and lesson progress synchronisation.

The implementation plan specifies saving `last_watched_timestamp`
approximately every five seconds to local state and the backend.

**Content and click protection targets:**

-   Keep the student inside the PORASUNA learning interface.
-   Use custom controls and a click-interception layer where technically
    compatible with the source provider.
-   Prevent unintended clicks on provider branding or external watch
    links where the provider's embed model permits it.
-   Disable the player context menu where appropriate.
-   Avoid exposing permanent origin URLs; use backend-authorised
    playback and short-lived signed access where supported.
-   Use Bunny.net signed HLS tokens with expiry and the configured
    access policy.

The implementation must test YouTube, Google Drive, Bunny.net and direct
video sources independently. Their embed APIs, controls and protection
capabilities are not identical.

### 33.2 Live classes and webinar engine

A course should have a dedicated Live Class Hall. Teachers and
administrators should be able to create, edit and schedule sessions.

**Required media types:**

-   `google_meet`
-   `zoom`
-   `jitsi`
-   `webinar`, including supported Facebook Live or custom webinar
    streams

**Live-class data and behaviour:**

-   Course, title, media type, join link, class date, start time, end
    time and description.
-   Zoom meeting passcode where applicable.
-   Dynamic countdown in the form `Starts in: Xd Xh Xm Xs`.
-   Automatic transition to a visible `Live Now` state when the
    scheduled start time arrives.
-   A clear one-click Join Class action.
-   Enrollment validation before showing or granting access to a private
    class.
-   Embedded Jitsi meeting support through `@jitsi/react-sdk`, where
    deployment and browser permissions allow it.
-   A post-class recording link that the teacher or administrator can
    attach to the course archive.
-   Recorded sessions should become accessible through the same PORASUNA
    video-learning experience.

### 33.3 Universal Downloadable ON/OFF permission

The same permission concept must be available across the supported
content and sales areas.

  Content area                               Required permission
  ------------------------------------------ ---------------------
  Course topics and lecture notes            `is_downloadable`
  Study sheets and materials library         `is_downloadable`
  Digital shop products, including e-books   `is_downloadable`

**Switch ON --- Downloadable mode:**

-   Show a clear Download File / Download PDF action.
-   Allow the authorised learner to save the file.
-   Permit copying and printing according to the resource policy.

**Switch OFF --- Protected reader mode:**

-   Do not show a normal download action.
-   Open the material in the PORASUNA clean protected reader.
-   Keep fullscreen reading available.
-   Keep table-of-contents links, internal jumps and document links
    usable.
-   Render mathematical notation and Bangla text clearly.
-   Apply the planned copy/print deterrence controls.

The permission must be enforced by backend entitlement and delivery
logic, not only by hiding a button in the frontend. The Phase 4
implementation prompt explicitly includes the `Topic`, `StudySheet` and
`Product` models.

### 33.4 Role-based media and document provisioning

The upload policy is a core operational rule.

  -----------------------------------------------------------------------
  User role                           Allowed source methods
  ----------------------------------- -----------------------------------
  Administrator                       Google Drive PDF link, Cloudflare
                                      R2 and direct hosting-server local
                                      upload

  Teacher                             Google Drive PDF link and
                                      Cloudflare R2; no direct
                                      hosting-server disk upload

  Student                             Own Google Drive share link for
                                      written exam scripts, homework and
                                      assignments
  -----------------------------------------------------------------------

Additional requirements:

-   The admin-only local upload path should be protected by role checks.
-   Teachers must not be given the administrator's local-server upload
    permission.
-   The student submission workflow should record and validate the
    supplied Google Drive URL.
-   The system should not require every student script or assignment to
    be copied onto the main application server.
-   Material source metadata should support `gdrive`, `r2` and `local`
    where the relevant model and role permit it.

### 33.5 Clean protected document reader

When Downloadable is OFF, the planned student experience is a clean,
distraction-free reading canvas.

Required experience:

-   No floating student-name or phone-number watermark.
-   Fullscreen reading.
-   Clickable table of contents and internal document links.
-   High-DPI PDF rendering.
-   Bangla font support, including the planned `Hind Siliguri`
    typography.
-   MathJax 3 mathematical notation.
-   PDF.js / Paged.js rendering support.
-   Google Drive source proxying through the backend where needed, so
    the student is not sent to the Drive pop-out or native download
    interface.
-   Planned browser-level deterrence for text selection, context menu,
    copy, print and save shortcuts.
-   Planned `beforeprint` handling for the protected viewer.

The source architecture also identifies Blob URL document loading, Web
Crypto AES-GCM and IndexedDB as useful implementation foundations from
`porasuna_1.1`. These should be evaluated and applied where they fit the
final document-delivery design.

### 33.6 Smart two-device lock

The student account should support a maximum of two active registered
devices, such as one phone and one laptop.

Required behaviour:

1.  The client submits the device fingerprint and device name during
    login.
2.  The backend checks active device records.
3.  A recognised device can continue using its existing slot.
4.  A new device can be registered if a slot is available.
5.  A third new device receives a device-limit response, with the active
    devices listed.
6.  The student can select an existing device to replace.
7.  The old device's session/token is revoked and the new device is
    registered.
8.  Self-service device replacement is limited to **two swaps per
    month**, as specified in `plan.md`.
9.  An administrator can reset a student's device slots from the admin
    panel.

Authentication must support:

-   HttpOnly cookie-based access for the web client.
-   Bearer-token access for mobile clients.
-   Backend enforcement using the user-device records and Redis-backed
    active-session/revocation state.

### 33.7 Examination, practice and performance engine

The exam system must support both the original examination workflow and
the expanded Practice and Exam Lab.

**Core implementation requirements:**

-   Server-authoritative exam start and end timestamps.
-   A focused exam interface with a visible countdown.
-   Question rendering with MathJax 3 support.
-   Save each selected answer through the backend and Redis-backed exam
    state.
-   Automatic submission when the server-defined time expires.
-   Automated evaluation using the existing marking rules, including
    configured negative marking.
-   OMR-style result presentation where applicable.
-   Result sheets, merit positions and percentile information.
-   Redis Hashes for active answer state.
-   Redis Sorted Sets for leaderboard ranking.
-   ARQ background processing for evaluation and related tasks.

The plan's performance target includes generating a leaderboard for up
to 10,000 learners in under one second. The implementation plan's
explicit verification step also calls for a simulated 50-student
simultaneous submission test. These should be treated as separate
load-test milestones: first verify the specified acceptance test, then
conduct progressively larger capacity tests.

**Academic practice extensions:**

-   Chapter/topic-wise question banks.
-   Curriculum, board, exam year, subject, chapter, question-type and
    difficulty tags.
-   MCQ, short-answer and creative/CQ practice where appropriate.
-   Timed quizzes, weekly tests and full model exams.
-   Correct-answer explanations and common-mistake guidance.
-   Weak-topic analysis and personal performance reports.
-   Optional cohort or public leaderboards with privacy controls.

### 33.8 Written submissions and teacher review

Students should be able to submit:

-   Handwritten exam-script images or PDFs.
-   Homework.
-   Course assignments.
-   Practical or project work.

The specified workflow is:

1.  The student uploads the file to their own Google Drive.
2.  The student submits the share link through PORASUNA.
3.  PORASUNA validates the URL format and records the submission.
4.  The teacher opens the submission in the review portal.
5.  The teacher enters marks, status and written feedback.
6.  The student sees the reviewed result in their dashboard.

The teacher review screen should use a split-view layout:

-   Left: submitted Google Drive script/document preview.
-   Right: marks, status, comments and feedback form.

The planned `StudentSubmission` record includes `exam_id`, `student_id`,
`gdrive_url`, `marks_obtained`, `feedback` and `status`.

### 33.9 Payments, enrolment, invoices and accounting

The commerce system should support the following bKash modes:

  -----------------------------------------------------------------------
  Mode                                Purpose
  ----------------------------------- -----------------------------------
  `live_pgw`                          Official bKash Tokenized Checkout
                                      API flow: token grant, checkout
                                      create and execute

  `sandbox_sim`                       Local development simulator with
                                      the specified bKash-style pink
                                      `#e2136e` interface

  `manual_trx`                        Student submits a Send Money
                                      transaction ID; administrator
                                      approves or rejects it
  -----------------------------------------------------------------------

The local simulator credentials specified in the plan are OTP `123456`
and PIN `12121`. They are development-test values only and must not be
used as production credentials.

Also retain:

-   SSLCommerz support from the architecture/product plan.
-   Payment status and order reconciliation.
-   Automatic course entitlement/enrollment after confirmed payment.
-   PDF invoice generation.
-   Double-entry journal voucher creation.
-   The existing chart-of-accounts and ledger model.

The payment-success workflow should be performed transactionally:

1.  Mark the order as paid.
2.  Activate the purchased course or product entitlement.
3.  Generate the invoice.
4.  Create the corresponding journal voucher and ledger items.

The specified accounting direction includes the appropriate debit to the
bKash MFS Asset Account and credit to Course Sales Revenue, following
the existing chart-of-accounts and legacy accounting rules. Where the
existing accounting workflow requires Accounts Receivable or another
clearing account, preserve that mapping rather than inventing a new
accounting treatment.

### 33.10 Growth marketing and attribution

The marketing layer must connect visits, campaigns, orders and revenue.

**Browser-side events:**

-   Meta Pixel.
-   GA4.
-   `PageView`.
-   `ViewContent`.
-   `InitiateCheckout`.
-   `Purchase`.

**Server-side and reporting requirements:**

-   Meta Conversions API (CAPI).
-   Google Analytics Measurement Protocol where configured.
-   Purchase event dispatch after confirmed payment.
-   Hashed phone/email fields where permitted and appropriate.
-   Currency `BDT`, purchase value and shared event ID.
-   Browser/server event deduplication using the order UUID as the event
    ID.
-   UTM capture, including `utm_source` and `utm_campaign`.
-   Referral tracking through `ref`.
-   Campaign-level sales and ROAS reporting.
-   Teacher affiliate commission reporting.

The reporting goal is to connect campaign activity to confirmed order
revenue, not merely to clicks or page views.

### 33.11 Remote configuration, PWA and deployment

The platform should expose the central configuration endpoint:

`/api/v1/core/config`

The configuration system should support:

-   Maintenance-mode toggle.
-   Minimum/forced application version.
-   Emergency announcement or alert banner.
-   Central feature flags and remote configuration for supported
    clients.

The PWA should use Serwist / `@serwist/next` and support:

-   Installable application experience.
-   App-shell caching.
-   Font and essential static-asset caching.
-   Intentional offline behaviour.
-   No accidental offline exposure of protected or expired resources.

Production deployment should follow the specified VPS and Coolify
approach:

-   Private GitHub repository.
-   Git push/webhook-triggered deployment.
-   Ubuntu 24.04 LTS VPS.
-   Next.js 15 standalone runtime.
-   Django Ninja / Uvicorn ASGI service.
-   ARQ background worker.
-   Redis 7.
-   PostgreSQL 16.
-   Nginx or Traefik reverse proxy.
-   SSL certificate renewal through Let's Encrypt.
-   Dockerfiles and production Docker Compose configuration.
-   Health checks and database backup strategy, including the planned
    S3-compatible backup destination.

## 34. Exact Engineering Roadmap --- Preserve the Ten Phases in `plan.md`

The following sequence is the project's implementation order. Product
expansion must not silently reorder or replace these phases.

  --------------------------------------------------------------------------
  Phase                   Main objective          Required outcome
  ----------------------- ----------------------- --------------------------
  **0. Monorepo and       Establish the web/API   `apps/web` Next.js 15 App
  tooling**               workspace and           Router + TypeScript;
                          development foundation  `apps/api` Django 5 +
                                                  Django Ninja ASGI;
                                                  environment examples and
                                                  runnable services

  **1. Database and       Migrate the existing    Mapped Django models,
  legacy migration**      43-table MySQL system   migration script,
                          to PostgreSQL 16        preserved records and
                                                  row-count/data-integrity
                                                  verification

  **2. Authentication and Implement hybrid        HttpOnly cookies, Bearer
  device lock**           web/mobile              tokens, device
                          authentication and the  registration, 409
                          two-device policy       conflict, monthly-limited
                                                  self-service swap and
                                                  admin reset

  **3. Courses, video and Deliver course          Course/lesson/topic APIs,
  live classes**          curriculum, custom      playback controls,
                          video player and Live   progress resume, Bunny
                          Class Hall              signed stream token and
                                                  supported live-class
                                                  integrations

  **4. Materials and      Implement the universal Topic, StudySheet and
  DRM**                   Downloadable ON/OFF     Product permissions;
                          switch and protected    download mode; clean
                          reader                  protected viewer; Drive
                                                  proxy where needed

  **5. Exam engine**      Deliver                 Server timer, Redis answer
                          high-concurrency        autosave, timeout
                          examination and         submission, negative
                          leaderboard processing  marking, ARQ evaluation
                                                  and ranking

  **6. Payments and       Complete bKash modes,   Live gateway, local
  finance**               order fulfilment and    simulator, manual TrxID
                          double-entry accounting review, automatic
                                                  enrollment, invoice and
                                                  journal voucher

  **7. Student            Deliver Drive-link      Student submission form,
  submissions**           submission and teacher  Drive preview, marks,
                          evaluation              status and feedback

  **8. Marketing and      Connect browser/server  Meta Pixel, Meta CAPI,
  tracking**              events, campaign        GA4, UTM/referral capture,
                          attribution and         ROAS and commission
                          affiliate analytics     reporting

  **9. PWA and production Prepare the installable Remote config, Serwist
  deployment**            client, remote          PWA, Docker production
                          configuration and VPS   setup, Coolify deployment
                          deployment              and operational
                                                  verification
  --------------------------------------------------------------------------

### 34.1 Phase 0 --- Foundation details

The initial repository should contain:

-   `apps/web` for Next.js 15, App Router and TypeScript.
-   `apps/api` for Django 5, Django Ninja and ASGI.
-   Node.js 20+ and pnpm for the web workspace.
-   Python 3.12+ and Poetry or `venv` for the API workspace.
-   Git version control.
-   Tailwind CSS v4 and shadcn/ui.
-   Base UI components including Button, Input, Switch, Dialog and
    Toast.
-   An `.env.example` covering `DATABASE_URL`, `REDIS_URL`, `BKASH_*`,
    `BUNNY_*` and `META_*`.
-   Working local web and API development servers.

### 34.2 Phase 1 --- Legacy data preservation

The migration must:

-   Inspect the original `porasun1_course.sql`.
-   Map all 43 MySQL tables and their relationships.
-   Preserve course, lesson, topic, user, exam, question, order, payment
    and accounting data.
-   Create the PostgreSQL 16 schema through Django migrations.
-   Implement `migrate_legacy_data.py`.
-   Map the old PDF-download permission into the new permission model.
-   Verify row counts and important relationships between the old and
    new databases.
-   Investigate financial balances and historical records, not just
    basic table counts.

No new catalogue feature should justify discarding legacy records or
changing historical financial meaning.

### 34.3 Phase 2 --- Authentication and device enforcement

The web and mobile authentication methods must be implemented in one
backend policy. The web client uses secure HttpOnly cookies; future
mobile clients use Bearer tokens.

The device workflow must be verified with at least three separate
browser profiles:

-   First device: successful login.
-   Second device: successful login.
-   Third new device: clear device-limit conflict and replacement flow.
-   Replaced device: previous session revoked.
-   Monthly self-service replacement count: maximum two.
-   Administrator reset: available and auditable.

### 34.4 Phase 3 --- Course and teaching delivery

Build the course detail and curriculum APIs, topic list, custom video
player, progress saving, signed Bunny stream token service and
live-class CRUD.

The student-facing experience should connect:

-   Course overview.
-   Curriculum and lessons.
-   Recorded video.
-   Related notes.
-   Upcoming live classes.
-   Join action.
-   Recording archive.
-   Course progress.

### 34.5 Phase 4 --- Protected and downloadable materials

The backend must decide whether the authorised user receives a download
response or a protected-viewer response. The frontend must render the
matching experience.

The switch must be available in the appropriate admin/teacher forms and
in the product/material management workflow. The role-specific upload
restrictions remain in force.

### 34.6 Phase 5 --- Exam processing

The exam client must use server-provided timing. Answer state must be
saved as the learner works, and timeout submission must not depend on
the browser remaining open.

The evaluation and ranking services should be tested for correctness
before increasing concurrency. Preserve the configured legacy
negative-marking rules.

### 34.7 Phase 6 --- Payment and finance

Payment confirmation, entitlement activation, invoice creation and
journal posting must be reliable and idempotent. Simulator payments must
be clearly separated from live gateway transactions.

Manual TrxID approval must retain an audit trail of the administrator
decision.

### 34.8 Phase 7 --- Written work review

The student and teacher experiences must be connected through the same
submission record. Students should see the review state, marks and
feedback after the teacher submits the evaluation.

### 34.9 Phase 8 --- Attribution and growth reporting

The same purchase must not be counted twice when both browser and server
events are received. The order should retain campaign/referral
attribution so reporting can use actual order data.

### 34.10 Phase 9 --- Production readiness

The production build must be verified through Docker Compose before
deployment. Confirm that:

-   The public website loads.
-   The API health endpoint responds.
-   PostgreSQL and Redis are reachable by the correct services.
-   The background worker is running.
-   PWA installation works.
-   Remote maintenance and alert configuration work.
-   TLS is active.
-   Backups and restoration procedures are documented and tested.

## 35. Technical Architecture Contract

### 35.1 System shape

PORASUNA should use an **omnichannel modular monolith**, not prematurely
separated microservices.

-   One Django Ninja backend.
-   One versioned REST API under `/api/v1`.
-   One primary PostgreSQL database.
-   Redis for short-lived state, sessions and high-speed examination
    operations.
-   ARQ for background jobs.
-   Clear Django domain boundaries.
-   Shared business rules for web and future mobile clients.

### 35.2 Client and service map

  -----------------------------------------------------------------------
  Layer                               Planned implementation
  ----------------------------------- -----------------------------------
  Public/student web                  Next.js 15, App Router, TypeScript

  UI system                           Tailwind CSS v4, shadcn/ui, Lucide
                                      Icons

  API/backend                         Python 3.12+, Django 5, Django
                                      Ninja, Uvicorn ASGI

  Main database                       PostgreSQL 16

  Cache and exam state                Redis 7

  Background tasks                    ARQ

  Video controls                      Video.js / Plyr and HLS.js where
                                      appropriate

  Live meeting embed                  `@jitsi/react-sdk` where supported

  PDF/document rendering              PDF.js, Paged.js and MathJax 3

  Browser cryptography/storage        Web Crypto API and IndexedDB where
                                      appropriate

  File/object storage                 Cloudflare R2

  External file source                Google Drive API / controlled
                                      streaming

  Admin-only local files              Hosting server local media
                                      directory

  Video delivery                      Bunny.net Stream/HLS and supported
                                      YouTube/direct sources

  Payments                            bKash Tokenized Checkout, local
                                      simulator, manual TrxID and
                                      SSLCommerz

  Analytics                           Meta Pixel, Meta CAPI, GA4 and
                                      configured server-side measurement

  PWA                                 Serwist

  Future mobile clients               Flutter Android and iOS

  Deployment                          Docker, Coolify, VPS, Nginx/Traefik
                                      and Let's Encrypt
  -----------------------------------------------------------------------

### 35.3 Backend domain boundaries

The plan identifies these domain areas:

-   `users_auth`
-   `catalog_courses`
-   `materials_drm`
-   `exams_analytics`
-   `orders_payments`
-   `admin_finance`
-   `core_cms`

These names should be retained as the current domain map until the
engineering team confirms the final Django app structure.

**Important source-document consistency note:** `plan.md` describes the
implementation as six modular apps in one agent prompt, but its
model-mapping list enumerates seven domain apps when `core_cms` is
included. The final app count and boundaries must be standardised before
implementation; this document does not silently choose one.

### 35.4 Core API areas

The architecture groups API responsibilities around:

-   `/api/v1/auth`
-   `/api/v1/courses`
-   `/api/v1/materials`
-   `/api/v1/submissions`
-   `/api/v1/exams`
-   `/api/v1/payments`
-   `/api/v1/marketing`
-   `/api/v1/finance`
-   `/api/v1/core/config`

Endpoint naming should be standardised in the API contract before
frontend integration.

## 36. Course, Cohort, Product and Content Model

PORASUNA's academic and skill catalogue must work alongside the existing
legacy LMS model.

Keep these concepts separate:

-   **Course:** reusable learning content, curriculum, lessons,
    resources and assessments.
-   **Cohort/batch:** a scheduled delivery instance with dates, assigned
    instructors, live classes and assessment dates.
-   **Commerce product:** the purchasable offer or entitlement. It may
    represent a course, a cohort seat, a bundle, a book or a digital
    resource.

This separation allows one course to run in multiple batches, be sold
individually or as part of a bundle, and be reused in another academic
year without duplicating all course content.

### 36.1 Shared course metadata

Retain the proposed shared catalogue fields:

-   Title and short description.
-   Category and subcategory.
-   Course type.
-   Instructor(s).
-   Thumbnail, preview video and language.
-   Target audience and prerequisites.
-   Learning outcomes.
-   Level and estimated duration.
-   Curriculum, modules, lessons and topics.
-   Assessment and project configuration.
-   Resources and permission rules.
-   Delivery format: recorded, live cohort, blended or self-paced.
-   Price, discount, access duration and bundle relationships.
-   Publication status and SEO metadata.

### 36.2 Academic metadata

-   Class/grade.
-   Curriculum and syllabus version.
-   Education board where applicable.
-   Exam year and batch.
-   Group/stream: Science, Business Studies or Humanities.
-   Subject and paper.
-   Chapter/topic mapping.
-   Question type and marks distribution.
-   Exam date and revision schedule where relevant.

### 36.3 Skills metadata

-   Skill category and subcategory.
-   Beginner, intermediate or advanced level.
-   Career or learning goal.
-   Required tools/software.
-   Prerequisite skills.
-   Practical projects.
-   Portfolio evidence requirements.
-   Certificate eligibility.
-   Expected deliverable.
-   Career pathway or bundle relationship.

The new metadata should be introduced through deliberate schema changes
and migrations. It must not break the existing 43-table data migration
or current course, exam and commerce relationships.

## 37. User Experience and Interface Design Contract

The public website, learning dashboard and administration system should
feel like one product, but each should be designed for its own task.

### 37.1 Public course-discovery experience

Retain the 10 Minute School-inspired information architecture already
described in Section 22:

-   Clear hero and primary course-discovery action.
-   Separate Academic, Admission, Skills, Books & Materials and Free
    Learning entry points.
-   Class-wise and exam-wise browsing.
-   Search and filters.
-   Course cards with real instructor, duration, format, lesson count
    and price information.
-   Detailed course pages with outcomes, curriculum, teacher
    information, support, resources, assessment and FAQs.
-   Course bundles and free learning resources.
-   Genuine teacher profiles and verified testimonials.
-   Responsive navigation and clear login/enrollment actions.

Use the reference platforms for layout and content-clarity lessons only.
PORASUNA must have its own branding, typography, imagery and component
system.

### 37.2 Student learning dashboard

The first screen after login should prioritise:

1.  Continue Learning.
2.  Next recommended lesson or task.
3.  Upcoming live class.
4.  Pending exam or assignment.
5.  Recent result and teacher feedback.
6.  Course progress.
7.  Saved academic and skill learning goals.

The dashboard must not become a crowded admin-style control panel.

### 37.3 Course learning screen

A course screen should make the curriculum easy to navigate and keep the
learner oriented:

-   Course/module/lesson navigation.
-   PORASUNA video player.
-   Lesson notes and study materials.
-   Download action only when permission allows.
-   Live class status and join action.
-   Related quiz or practice.
-   Lesson completion and next-step navigation.

### 37.4 Role-specific interface

**Student:** course discovery, learning, exams, submissions, results,
orders, devices and privacy.

**Teacher:** assigned courses, content management, live scheduling,
question banks, submission review, rubrics, feedback and learner
progress.

**Administrator:** users/roles, legacy and new curriculum, courses,
cohorts, products, permissions, payments, invoices, ledgers, marketing,
affiliates, platform settings and remote configuration.

### 37.5 Localisation and accessibility

-   Bengali-first guidance for Bangladesh academic programmes and
    beginner audiences.
-   English terminology where it is standard, with clear Bangla
    explanations where helpful.
-   English-first instruction for skills that require it, with Bangla
    support where appropriate.
-   Readable Bangla typography, including the planned `Hind Siliguri`
    font where suitable.
-   Captions, transcripts, keyboard-accessible controls and clear focus
    states where feasible.
-   Low-bandwidth performance and responsive mobile layouts.
-   Clear labels and helpful error messages in device, payment, exam and
    submission flows.

## 38. Security, Reliability and Honest Product Claims

The product should implement the protection controls specified in the
architecture while describing their guarantees accurately.

### 38.1 Content protection

The source plan expresses a goal of complete copy, print and download
prevention. Browser-level controls such as disabling context menus, text
selection, keyboard shortcuts or print controls can deter casual
copying, but cannot guarantee prevention of screenshots, external screen
recording, browser inspection or capture using another device.

Therefore:

-   Enforce course/product entitlement on the backend.
-   Use short-lived signed URLs or tokens where the provider supports
    them.
-   Keep storage credentials and signing secrets on the server.
-   Use provider-supported DRM or access controls where commercially and
    technically available.
-   Test each media provider independently.
-   Keep the requested clean, watermark-free reading experience.
-   Describe the reader as protected and deterrent-based rather than
    claiming that all possible capture is impossible.

The same distinction applies to IDM and download extensions: tokenised
HLS and provider security can reduce unauthorised downloading, but a
universal guarantee across every source provider must not be assumed.

### 38.2 Device security

-   Enforce the two-device rule on the backend.
-   Revoke replaced sessions.
-   Keep an auditable device history.
-   Provide a clear recovery and administrator-reset process.
-   Do not rely on browser fingerprinting as the only proof of device
    identity.

### 38.3 Payment and financial integrity

-   Verify payment callbacks and transaction status.
-   Make payment processing and background tasks idempotent.
-   Use database transactions for order, entitlement, invoice and ledger
    updates.
-   Retain audit history for manual TrxID decisions.
-   Separate sandbox/simulator data from production financial records.
-   Reconcile gateway settlements with the accounting ledger.

### 38.4 Marketing privacy and measurement

Meta CAPI and GA4 improve measurement coverage, but no analytics system
can guarantee perfect attribution for every purchase. Respect applicable
consent and privacy requirements, use event deduplication and report
known measurement limitations.

### 38.5 Examination reliability

-   Treat the server as the authority for exam timing and final
    submission.
-   Persist answers reliably.
-   Make timeout submission safe to retry.
-   Test concurrent attempts and result calculations.
-   Protect question banks and unpublished answers through role-based
    access.

### 38.6 AI and learner protection

-   AI assistance remains a later-stage feature.
-   Ground PORASUNA Bondhu in approved course/curriculum material where
    possible.
-   Clearly label AI-generated explanations and uncertainty.
-   Do not use AI as the sole authority for high-stakes grading.
-   Protect student-uploaded images and apply retention rules.
-   Provide teacher escalation and age-appropriate safeguards.

## 39. Decisions and Inconsistencies to Resolve Before Coding

The source documents are the governing requirements, but a few details
need a single engineering decision before implementation.

  -------------------------------------------------------------------------------
  Topic                   What the source documents say   Required resolution
  ----------------------- ------------------------------- -----------------------
  Django app count        The plan says six modular apps  Confirm the final app
                          in one prompt but lists seven   count and module
                          app names including `core_cms`  boundaries

  Device endpoint name    Plan uses                       Select one canonical
                          `/api/v1/auth/device/swap`;     endpoint and update
                          architecture sequence uses      both documents
                          `/api/v1/auth/device/replace`   

  Monthly device swaps    Plan specifies a maximum of two Retain this as the
                          self-service swaps per month    default rule unless the
                                                          owner changes it

  Legacy download field   Existing database refers to     Define and test the
                          `topic.is_pdf_download`; new    migration mapping
                          design uses `is_downloadable`   

  Product download        Phase 4 explicitly includes     Ensure the final model
  permission              `Product`, while earlier model  and admin form include
                          additions mention Topic and     Product too
                          StudySheet                      

  Material source type    Proposed choices are `gdrive`,  Enforce role rules:
                          `r2` and `local`                local is
                                                          administrator-only

  Live media values       The documents use `webinar` and Standardise the enum
                          also mention Facebook Live      and provider metadata

  Video protection        Requirements include YouTube,   Test capabilities per
                          Google Drive and Bunny.net      provider; do not assume
                                                          identical DRM/control
                                                          support

  Exam performance        The plan includes a 50-student  Define staged load-test
                          test; the architecture          targets and report
                          describes thousands of learners measured results

  Analytics completeness  The documents describe 100%     Define measurable event
                          tracking as a goal              delivery, deduplication
                                                          and reconciliation
                                                          targets without
                                                          promising perfect
                                                          attribution

  Mobile scope            The shared REST API is intended Stabilise and document
                          for future Flutter Android/iOS  the API before starting
                          clients                         full mobile-client
                                                          development
  -------------------------------------------------------------------------------

These are implementation clarifications, not reasons to remove the
stated product characteristics.

## 40. Keep Product Rollout Separate from Engineering Phases

There are two different roadmaps:

1.  **Engineering roadmap:** the exact ten phases in `plan.md`, from
    Phase 0 through Phase 9.
2.  **Product and content rollout:** the staged release of academic
    programmes, admission preparation, skills courses, learning
    communities, personalisation and later AI features.

They should be coordinated, but not confused.

A recommended order is:

-   First, establish the platform foundation and preserve legacy data.
-   Deliver authentication, core course learning, video and live
    classes.
-   Complete protected materials and the examination engine.
-   Complete payment, accounting and written-submission workflows.
-   Add attribution, PWA and production operations.
-   Launch a carefully selected academic and skills catalogue with real
    teacher/content capacity.
-   Add advanced personalisation, community and AI after core learning
    data and support workflows are dependable.
-   Build Flutter applications after the shared REST API and core web
    workflows are stable.

The public launch should prioritise a small number of complete,
well-supported courses rather than a very large catalogue with
incomplete lessons or weak learner support.

## 41. Consolidated Definition of Done

PORASUNA should not be considered complete until the following
source-plan outcomes are implemented and verified:

1.  **Official product identity:** the live platform uses PORASUNA
    branding.
2.  **Universal permission switch:** Downloadable ON/OFF works for
    course content, sales products and the materials library.
3.  **Protected reader:** Downloadable OFF opens the clean,
    watermark-free reader with fullscreen and working links, plus the
    planned copy/print deterrence controls.
4.  **Custom video player:** supported sources play through the
    PORASUNA-branded interface with the required controls, progress
    resume and provider-specific access protections.
5.  **Student Drive submission:** learners can submit their own Google
    Drive links for written exam scripts and homework; teachers can
    review and return marks/feedback.
6.  **Two-device access:** the two-device limit, self-service
    replacement dialogue, monthly swap limit and administrator reset
    work correctly.
7.  **Marketing measurement:** Meta CAPI and GA4 events are integrated,
    deduplicated where applicable and tested against recorded orders.
8.  **Omnichannel readiness:** the versioned REST API supports the web
    client and is documented and stable for future Flutter Android/iOS
    clients.

In addition, the operational acceptance checklist should verify:

-   No loss of legacy records during migration.
-   Correct payment-to-enrollment and accounting workflows.
-   Correct exam timing, autosave, timeout submission and result
    calculation.
-   Role-based upload restrictions.
-   Live-class scheduling, countdown, join access and recording archive.
-   Remote configuration and maintenance mode.
-   PWA installation and intentional offline behaviour.
-   Production health checks, backups, TLS and deployment recovery.

------------------------------------------------------------------------

## Updated Final Product Definition

**PORASUNA is a unified, secure, high-converting and omnichannel
education platform for Bangladesh that modernises the existing PORASUNA
LMS and education-business system while preserving its legacy data and
core operating requirements.**

For school and college learners, it provides class-wise academic
programmes, SSC/HSC preparation, admission pathways, recorded and live
classes, notes, practice, examinations and teacher feedback.

For lifelong learners and aspiring professionals, it provides practical
courses in language, technology, programming, design, freelancing,
marketing, business and career readiness---supported by projects,
portfolios and certificates.

For teachers and instructors, it provides a workspace to deliver
lessons, manage course resources, schedule live classes, build
assessments, review written work and guide learner progress.

For administrators and education businesses, it provides one operating
system for curriculum, courses, cohorts, products, content permissions,
student access, payments, invoices, accounting, marketing, affiliate
reporting and platform operations.

Its technical foundation is the approved omnichannel modular monolith:
Next.js 15 web/PWA, Django 5 and Django Ninja, PostgreSQL 16, Redis 7,
ARQ workers and a versioned REST API for future Flutter clients.

Its defining product advantage is the connection between **academic
achievement, practical capability and career progression**, supported by
secure content delivery, reliable assessment and a complete
education-commerce workflow.

> **PORASUNA --- Learn for Exams. Build Real Skills. Grow for Life.**
