# Updated models.py
from django.db import models
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.utils import timezone
from django.contrib.postgres.fields import ArrayField


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("The Email must be set")
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    ROLE_CHOICES = [
        ('student', 'Student'),
        ('teacher', 'Teacher'),
        ('alumni', 'Alumni'),
    ]
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=255)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='student')
    must_change_password = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['name']
    
    class Meta:
        db_table = 'users'
        verbose_name = 'User'
        verbose_name_plural = 'Users'
    
    def __str__(self):
        return self.email


class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    xp = models.IntegerField(default=0)
    level = models.IntegerField(default=1)
    streak_days = models.IntegerField(default=0)
    last_activity_date = models.DateField(null=True, blank=True)
    daily_goal_progress = models.IntegerField(default=0)
    last_daily_goal_date = models.DateField(null=True, blank=True)

    def __str__(self):
        return f"{self.user.email} - Lvl {self.level}"

class Question(models.Model):
    text = models.TextField()
    correct_answer = models.TextField()
    concept = models.TextField(blank=True, null=True)
    category = models.CharField(
        max_length=50,
        choices=[
            ('technical', 'Technical'),
            ('behavioral', 'Behavioral'),
            ('system_design', 'System Design'),
            ('coding', 'Coding'),
            ('theoretical', 'Theoretical'),
        ],
        default='theoretical',
        help_text='High-level category for filtering'
    )
    sub_category = models.CharField(
        max_length=100,
        blank=True,
        help_text='Specific topic (e.g., "recursion", "leadership", "scalability")'
    )
    ideal_duration_seconds = models.IntegerField(
        null=True,
        blank=True,
        help_text='Expected time for a good answer (for interview practice)'
    )
    evaluation_rubric = models.JSONField(
        default=dict,
        blank=True,
        help_text='Structured criteria for grading (STAR method, technical depth, etc.)'
    )
    bloom_level = models.TextField(blank=True, null=True)
    difficulty = models.IntegerField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = True
        db_table = 'questions'
        ordering = ['-created_at']
        verbose_name_plural = 'Questions'
        indexes = [
            models.Index(fields=['category', 'sub_category']),
            models.Index(fields=['concept', 'bloom_level']),
        ]
    
    def __str__(self):
        return f"{self.concept}: {self.text[:50]}"


class Response(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)  # Fixed
    question = models.ForeignKey(Question, on_delete=models.CASCADE)  # Fixed
    submitted_answer = models.TextField(blank=True, null=True)
    audio_file_path = models.CharField(
        max_length=500,
        blank=True,
        null=True,
        help_text='Path to recorded audio file (S3, local storage, etc.)'
    )
    transcription = models.TextField(
        blank=True,
        help_text='Auto-transcribed text from audio (Whisper API)'
    )
    response_duration_seconds = models.FloatField(
        null=True,
        blank=True,
        help_text='How long user took to answer'
    )
    interview_session = models.ForeignKey(
        'InterviewSession',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='responses',
        help_text='Interview session this response belongs to'
    )
    is_correct = models.BooleanField(blank=True, null=True)
    confidence_score = models.FloatField(blank=True, null=True)
    timestamp = models.DateTimeField(default=timezone.now)  # Changed

    class Meta:
        managed = True
        db_table = 'responses'
        ordering = ['-timestamp']
        verbose_name_plural = 'Responses'
    
    def __str__(self):
        return f"{self.user.email} - {self.question.id}"


class Mastery(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)  # Fixed
    concept = models.TextField(default="general")
    current_level = models.TextField(blank=True, null=True)
    last_updated = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = True
        db_table = 'mastery'
        ordering = ['-last_updated']
        verbose_name_plural = 'Mastery Records'
        unique_together = [['user', 'concept']]  # Prevent duplicates
    
    def __str__(self):
        return f"{self.user.email} - {self.concept}"
class ManualReviewQueue(models.Model):
    """
    Stores questions that users explicitly mark for manual review.
    Records are automatically deleted when the user answers the question correctly.
    """
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='manual_reviews')
    question = models.ForeignKey(Question, on_delete=models.CASCADE, related_name='manual_reviews')
    added_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        managed = True
        db_table = 'manual_review_queue'
        verbose_name_plural = 'Manual Review Queue'
        unique_together = [('user', 'question')]
        indexes = [
            models.Index(fields=['user', '-added_at']),
        ]
    
    def __str__(self):
        return f"{self.user.email} marked Q{self.question.id} for review"


class SkippedQuestion(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    question = models.ForeignKey(Question, on_delete=models.CASCADE)
    skipped_at = models.DateTimeField(auto_now_add=True)
    skip_count = models.PositiveIntegerField(default=1)            # allow multiple skips → increment
    # optional: last_skip_reason = models.CharField(max_length=60, blank=True)

    class Meta:
        managed = True
        db_table = 'skipped_questions'
        verbose_name_plural = 'Skipped Questions'
        unique_together = [('user', 'question')]
        
    def __str__(self):
        return f"{self.user.email} skipped {self.question.id}"


class UserQuestionInteraction(models.Model):   # Core SRS/learning fields combined with skip/review flags
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    question = models.ForeignKey(Question, on_delete=models.CASCADE)
    
    # Core SRS/learning fields
    last_seen        = models.DateTimeField(null=True, blank=True)
    next_review_due  = models.DateTimeField(null=True, blank=True, db_index=True)
    ease_factor      = models.FloatField(default=2.5)
    interval_days    = models.FloatField(default=1.0)
    review_count     = models.PositiveIntegerField(default=0)
    correct_count    = models.PositiveIntegerField(default=0)
    streak           = models.PositiveIntegerField(default=0)
    
    # NEW flags that replace the need for separate tables in many cases
    wants_manual_review = models.BooleanField(default=False, db_index=True)
    is_skipped          = models.BooleanField(default=False)      # or use a small integer for skip streak
    
    class Meta:
        managed = True
        db_table = 'user_question_interactions'
        verbose_name_plural = 'User Question Interactions'
        unique_together = [('user', 'question')]
        indexes = [
            models.Index(fields=['user', 'next_review_due']),
            models.Index(fields=['user', 'wants_manual_review']),
        ]
        
    def __str__(self):
        return f"{self.user.email} -> Q{self.question.id} (Review: {self.wants_manual_review})"


class SpacedRepetitionQueue(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    question = models.ForeignKey(Question, on_delete=models.CASCADE)
    review_time = models.DateTimeField()
    status = models.CharField(max_length=50, default='pending')
    
    # SM-2 Fields
    ease_factor = models.FloatField(default=2.5)
    repetition_count = models.IntegerField(default=0)
    last_interval = models.IntegerField(default=1)  # days
    last_quality = models.IntegerField(default=0)  # 0-5

    class Meta:
        managed = True
        db_table = 'spaced_repetition_queue'
        ordering = ['review_time']
        verbose_name_plural = 'Spaced Repetition Queue'
        indexes = [
            models.Index(fields=['user', 'review_time', 'status']),
            models.Index(fields=['user', 'status']),
        ]
    
    def __str__(self):
        return f"{self.user.email} - {self.question.id}"


class LearningEvent(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)  # Fixed
    event_type = models.CharField(max_length=100,default="unknown")  # Changed
    payload = models.JSONField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)  # Changed

    class Meta:
        managed = True
        db_table = 'learning_events'
        ordering = ['-created_at']
        verbose_name_plural = 'Learning Events'
    
    def __str__(self):
        return f"{self.user.email} - {self.event_type}"


class VoiceDeliveryMetrics(models.Model):
    """
    Voice and delivery quality metrics
    Only populated for voice-based responses
    Linked 1:1 with Response
    """
    response = models.OneToOneField(Response, on_delete=models.CASCADE, related_name='voice_metrics')
    
    # Speech characteristics
    speech_rate_wpm = models.FloatField(null=True, blank=True, help_text='Words per minute (ideal: 120-150)')
    clarity_score = models.FloatField(null=True, blank=True, help_text='Pronunciation clarity (0-100, from speech recognition confidence)')
    
    # Filler words
    filler_words_count = models.IntegerField(default=0, help_text='Count of um, uh, like, you know, etc.')
    filler_words_list = models.JSONField(default=list, blank=True, help_text='Detected filler words with timestamps')
    
    # Tone analysis
    tone_analysis = models.JSONField(default=dict, blank=True, help_text='Emotion/tone scores')
    
    # Pauses and pacing
    pause_count = models.IntegerField(default=0, help_text='Number of significant pauses (>1 second)')
    average_pause_duration = models.FloatField(null=True, blank=True, help_text='Average pause length in seconds')
    
    # Volume/energy
    volume_variance = models.FloatField(null=True, blank=True, help_text='Variance in volume (monotone vs dynamic)')
    
    # AI-generated feedback
    delivery_feedback = models.TextField(blank=True, help_text='Real-time feedback on delivery quality')
    overall_delivery_score = models.FloatField(null=True, blank=True, help_text='Composite score (0-100) for delivery quality')
    
    # Metadata
    analyzed_at = models.DateTimeField(auto_now_add=True)
    analysis_model = models.CharField(max_length=100, blank=True, help_text='Which AI model analyzed this')
    
    class Meta:
        managed = True
        db_table = 'voice_delivery_metrics'
        ordering = ['-analyzed_at']
        verbose_name_plural = 'Voice Delivery Metrics'

    def __str__(self):
        return f"Voice Metrics - Res. {self.response.id}"


class InterviewSession(models.Model):
    """
    Groups multiple questions/responses into one interview practice session
    Useful for tracking overall interview performance
    """
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='interview_sessions')
    
    # Session metadata
    session_type = models.CharField(
        max_length=50,
        choices=[
            ('technical', 'Technical Interview'),
            ('behavioral', 'Behavioral Interview'),
            ('mock_full', 'Full Mock Interview'),
            ('quick_practice', 'Quick Practice'),
        ],
        default='quick_practice'
    )
    started_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(null=True, blank=True)
    duration_minutes = models.IntegerField(null=True, blank=True, help_text='Total session duration')
    
    # Performance summary
    questions_attempted = models.IntegerField(default=0)
    questions_correct = models.IntegerField(default=0)
    average_response_time = models.FloatField(null=True, blank=True, help_text='Average time per question in seconds')
    
    # Voice metrics (aggregated)
    average_clarity_score = models.FloatField(null=True, blank=True)
    average_delivery_score = models.FloatField(null=True, blank=True)
    total_filler_words = models.IntegerField(default=0)
    
    # Overall assessment
    session_feedback = models.TextField(blank=True, help_text='AI-generated overall session feedback')
    session_score = models.FloatField(null=True, blank=True, help_text='Overall session score (0-100)')
    
    # Recommendations
    strengths = models.JSONField(default=list, blank=True, help_text='Identified strengths from this session')
    areas_for_improvement = models.JSONField(default=list, blank=True, help_text='Areas to focus on')
    
    class Meta:
        managed = True
        db_table = 'interview_sessions'
        ordering = ['-started_at']
        verbose_name_plural = 'Interview Sessions'
        indexes = [
            models.Index(fields=['user', '-started_at']),
        ]

    def __str__(self):
        return f"Session {self.id} - {self.user.email}"


# ── New Models for Mock Interview & Placement Cell ───────────────────────────────────

class PlacementCell(models.Model):
    name = models.CharField(max_length=255)
    domain = models.CharField(max_length=100, unique=True)
    created_at = models.DateTimeField(default=timezone.now)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'tutor_placementcell'
        verbose_name = 'Placement Cell'
        verbose_name_plural = 'Placement Cells'

    def __str__(self):
        return self.name


class Student(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='student')
    college = models.ForeignKey(PlacementCell, on_delete=models.CASCADE, related_name='students')
    roll_number = models.CharField(max_length=50)
    cohort_year = models.IntegerField()
    branch = models.CharField(max_length=100)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'tutor_student'
        verbose_name = 'Student'
        verbose_name_plural = 'Students'
        indexes = [
            models.Index(fields=['college']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.roll_number}"


class CompanyPack(models.Model):
    college = models.ForeignKey(PlacementCell, on_delete=models.CASCADE, related_name='company_packs')
    company_name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    refresh_date = models.DateField()
    version = models.IntegerField(default=1)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'tutor_companypack'
        verbose_name = 'Company Pack'
        verbose_name_plural = 'Company Packs'
        unique_together = [['college', 'company_name', 'version']]

    def __str__(self):
        return f"{self.company_name} v{self.version} ({self.college.name})"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        from django.core.cache import cache
        cache.delete(f"dashboard_summary_{self.college_id}")



class TutorQuestion(models.Model):
    CATEGORY_CHOICES = [
        ('technical', 'Technical'),
        ('behavioral', 'Behavioral'),
        ('system_design', 'System Design'),
        ('coding', 'Coding'),
        ('theoretical', 'Theoretical'),
    ]
    company_pack = models.ForeignKey(CompanyPack, on_delete=models.CASCADE, related_name='questions')
    question_text = models.TextField()
    category = models.CharField(max_length=50, choices=CATEGORY_CHOICES, default='technical')
    concept = models.CharField(max_length=120, blank=True, default='')
    expected_keywords = ArrayField(models.CharField(max_length=255))
    rubric_guidelines = models.TextField()
    difficulty = models.CharField(
        max_length=20,
        choices=[('easy', 'Easy'), ('medium', 'Medium'), ('hard', 'Hard')]
    )
    bloom_level = models.CharField(
        max_length=20,
        choices=[
            ('remember', 'Remember'),
            ('understand', 'Understand'),
            ('apply', 'Apply'),
            ('analyze', 'Analyze'),
            ('evaluate', 'Evaluate'),
            ('create', 'Create')
        ]
    )
    is_active = models.BooleanField(default=True)
    source = models.CharField(max_length=30, default='seeded')
    submitted_by_name = models.CharField(max_length=120, blank=True, default='')

    class Meta:
        db_table = 'tutor_question'
        verbose_name = 'Tutor Question'
        verbose_name_plural = 'Tutor Questions'
        indexes = [
            models.Index(fields=['company_pack']),
        ]

    def __str__(self):
        return f"{self.company_pack.company_name} - Q{self.id}"


class TutorInterviewSession(models.Model):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='sessions')
    college = models.ForeignKey(PlacementCell, on_delete=models.CASCADE, related_name='sessions')
    company_pack = models.ForeignKey(CompanyPack, on_delete=models.SET_NULL, null=True, blank=True)
    interview_type = models.CharField(
        max_length=20,
        choices=[
            ('technical', 'Technical'),
            ('hr', 'HR'),
            ('company_specific', 'Company Specific')
        ]
    )
    current_state = models.CharField(max_length=50, default='Session Created')
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    duration_seconds = models.IntegerField(default=0)
    status = models.CharField(
        max_length=20,
        default='ongoing',
        db_index=True,
        choices=[
            ('ongoing', 'Ongoing'),
            ('completed', 'Completed'),
            ('abandoned', 'Abandoned')
        ]
    )
    # TASK-010 Memory tracking
    session_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    session_summary = models.TextField(blank=True, default='')

    class Meta:
        db_table = 'tutor_interviewsession'
        verbose_name = 'Tutor Interview Session'
        verbose_name_plural = 'Tutor Interview Sessions'
        indexes = [
            models.Index(fields=['student']),
            models.Index(fields=['college']),
        ]

    def __str__(self):
        return f"MockSession {self.id} - {self.student.user.email}"


class Answer(models.Model):
    session = models.ForeignKey(TutorInterviewSession, on_delete=models.CASCADE, related_name='answers')
    question = models.ForeignKey(TutorQuestion, on_delete=models.SET_NULL, null=True, blank=True)
    transcript_text = models.TextField()
    audio_duration_seconds = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'tutor_answer'
        verbose_name = 'Answer'
        verbose_name_plural = 'Answers'

    def __str__(self):
        return f"Answer {self.id} - Session {self.session.id}"


class SemanticEvaluation(models.Model):
    answer = models.ForeignKey(Answer, on_delete=models.CASCADE, related_name='semantic_evaluations')
    score = models.DecimalField(max_digits=4, decimal_places=2)
    evidence_quotes = ArrayField(models.TextField(), default=list, blank=True)
    matching_concepts = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    missing_concepts = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    strengths = models.TextField(blank=True, default='')
    weaknesses = models.TextField(blank=True, default='')
    confidence = models.DecimalField(max_digits=3, decimal_places=2)
    feedback = models.TextField(blank=True, default='')
    evaluator_model = models.CharField(max_length=50)
    # TASK-009 v3: Explainability & auditability
    recommended_topics = ArrayField(
        models.CharField(max_length=200),
        default=list,
        blank=True,
    )
    score_explanation = ArrayField(
        models.CharField(max_length=300),
        default=list,
        blank=True,
    )
    evaluation_version = models.CharField(max_length=10, default='v2')

    class Meta:
        db_table = 'tutor_semanticevaluation'
        verbose_name = 'Semantic Evaluation'
        verbose_name_plural = 'Semantic Evaluations'

    def __str__(self):
        return f"SemEval {self.id} - Answer {self.answer.id}"


class VoiceEvaluation(models.Model):
    answer = models.ForeignKey(Answer, on_delete=models.CASCADE, related_name='voice_evaluations')
    pace_wpm = models.IntegerField()
    filler_words_count = models.IntegerField()
    filler_words_detected = ArrayField(models.CharField(max_length=50), default=list, blank=True)
    pause_duration_seconds = models.DecimalField(max_digits=4, decimal_places=2)
    clarity_score = models.DecimalField(max_digits=3, decimal_places=2, null=True, blank=True)
    transcription_confidence = models.DecimalField(max_digits=3, decimal_places=2)
    voice_metrics_version = models.CharField(max_length=20, default='v1')
    # TASK-009 v3: Audio quality gate
    voice_quality_low = models.BooleanField(default=False)

    class Meta:
        db_table = 'tutor_voiceevaluation'
        verbose_name = 'Voice Evaluation'
        verbose_name_plural = 'Voice Evaluations'

    def __str__(self):
        return f"VoiceEval {self.id} - Answer {self.answer.id}"


class StudentProfile(models.Model):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='profiles')
    college = models.ForeignKey(PlacementCell, on_delete=models.CASCADE, related_name='profiles')
    weak_concepts = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    strong_concepts = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    improvement_trend = models.DecimalField(max_digits=4, decimal_places=2, default=0.00)
    readiness_index = models.DecimalField(max_digits=4, decimal_places=2, default=0.00)
    updated_at = models.DateTimeField(auto_now=True)

    # TASK-009 v3: Incremental PRI aggregates (O(1) computation)
    total_semantic_score_sum = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_semantic_count = models.IntegerField(default=0)
    total_voice_score_sum = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_voice_count = models.IntegerField(default=0)
    total_concepts_covered = models.IntegerField(default=0)
    total_concepts_expected = models.IntegerField(default=0)
    completed_sessions = models.IntegerField(default=0)
    total_sessions = models.IntegerField(default=0)

    # TASK-009 v3: Improvement tracking (the moat)
    first_pri = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    latest_pri = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    best_pri = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    # TASK-010 Long-Term Memory
    profile_summary = models.TextField(blank=True, default='')
    concept_mastery = models.JSONField(default=dict, blank=True)
    recurring_mistakes = models.JSONField(default=dict, blank=True)
    stale_concepts = models.JSONField(default=dict, blank=True)
    concept_last_tested = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = 'tutor_studentprofile'
        verbose_name = 'Student Profile'
        verbose_name_plural = 'Student Profiles'
        indexes = [
            models.Index(fields=['student']),
        ]

    def __str__(self):
        return f"Profile {self.student.roll_number}"


class StudentProfileSnapshot(models.Model):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='profile_snapshots')
    session = models.ForeignKey(TutorInterviewSession, on_delete=models.CASCADE, related_name='profile_snapshots')
    profile_summary = models.TextField(blank=True, default='')
    readiness_index = models.DecimalField(max_digits=5, decimal_places=2)
    concept_mastery = models.JSONField(default=dict, blank=True)
    recurring_mistakes = models.JSONField(default=dict, blank=True)
    stale_concepts = models.JSONField(default=dict, blank=True)
    generated_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'tutor_studentprofilesnapshot'
        verbose_name = 'Student Profile Snapshot'
        verbose_name_plural = 'Student Profile Snapshots'
        ordering = ['-generated_at']

    def __str__(self):
        return f"Snapshot {self.id} for {self.student.roll_number}"


class StaffProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='staff_profile')
    college = models.ForeignKey(PlacementCell, on_delete=models.CASCADE, related_name='staff_profiles')
    role = models.CharField(max_length=50, default='placement_officer')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'tutor_staffprofile'
        verbose_name = 'Staff Profile'
        verbose_name_plural = 'Staff Profiles'

    def __str__(self):
        return f"{self.user.email} - {self.role} ({self.college.name})"


class CohortAnalyticsSnapshot(models.Model):
    college = models.ForeignKey(PlacementCell, on_delete=models.CASCADE, related_name='cohort_snapshots')
    generated_at = models.DateTimeField(auto_now_add=True)
    avg_pri = models.DecimalField(max_digits=5, decimal_places=2)
    completion_rate = models.DecimalField(max_digits=5, decimal_places=2)
    active_students = models.IntegerField()
    weak_concepts = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = 'tutor_cohortanalyticssnapshot'
        verbose_name = 'Cohort Analytics Snapshot'
        verbose_name_plural = 'Cohort Analytics Snapshots'
        ordering = ['-generated_at']

    def __str__(self):
        return f"Cohort Snapshot {self.id} for {self.college.name} at {self.generated_at}"



class SurveyRecord(models.Model):
    session = models.ForeignKey(TutorInterviewSession, on_delete=models.CASCADE, related_name='surveys')
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='surveys')
    score_trust_rating = models.IntegerField(null=True, blank=True)
    feedback_text = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'tutor_surveyrecord'
        verbose_name = 'Survey Record'
        verbose_name_plural = 'Survey Records'

    def __str__(self):
        return f"Survey {self.id} - Session {self.session.id}"


class AuditLog(models.Model):
    college = models.ForeignKey(PlacementCell, on_delete=models.CASCADE, related_name='audit_logs')
    user_id = models.IntegerField()
    action_type = models.CharField(max_length=100)
    target_object = models.CharField(max_length=100)
    details = models.TextField(blank=True, null=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'tutor_auditlog'
        verbose_name = 'Audit Log'
        verbose_name_plural = 'Audit Logs'
        indexes = [
            models.Index(fields=['college']),
        ]

    def __str__(self):
        return f"AuditLog {self.id} - {self.action_type}"


class AsyncJob(models.Model):
    id = models.CharField(max_length=100, primary_key=True)
    session = models.ForeignKey(TutorInterviewSession, on_delete=models.CASCADE, related_name='async_jobs')
    status = models.CharField(
        max_length=20,
        default='processing',
        choices=[
            ('processing', 'Processing'),
            ('completed', 'Completed'),
            ('failed', 'Failed')
        ]
    )
    progress = models.IntegerField(default=0)
    error_code = models.CharField(max_length=100, blank=True, null=True)
    result_payload = models.JSONField(blank=True, null=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    task_type = models.CharField(max_length=50, blank=True, null=True)
    duration_ms = models.IntegerField(null=True, blank=True)

    class Meta:
        db_table = 'tutor_asyncjob'
        verbose_name = 'Async Job'
        verbose_name_plural = 'Async Jobs'

    def __str__(self):
        return f"Job {self.id} ({self.status})"


# ── Alumni Hub Models (Teacher-Approved Mentorship & Direct Resume Sharing) ──

class AlumniMentor(models.Model):
    user = models.OneToOneField(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='mentor_profile')
    name = models.CharField(max_length=120)
    role = models.CharField(max_length=120)
    company = models.CharField(max_length=120)
    batch = models.CharField(max_length=32, default="Class of '22")
    avatar_url = models.URLField(max_length=500, blank=True, default="")
    focus_bio = models.TextField()
    skills = models.JSONField(default=list)
    faculty_moderator = models.CharField(max_length=120, default="Prof. Sharma")
    max_active_mentees = models.IntegerField(default=4)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'tutor_alumnimentor'
        ordering = ['id']

    def __str__(self):
        return f"{self.name} ({self.role} @ {self.company})"


class StudentResume(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='alumni_resume')
    file = models.FileField(upload_to='resumes/')
    original_filename = models.CharField(max_length=255)
    extracted_text = models.TextField(blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'tutor_studentresume'

    def __str__(self):
        return f"{self.user.email} - {self.original_filename}"


class AlumniConnection(models.Model):
    STATUS_CHOICES = [
        ('pending_teacher', 'Pending Teacher Approval'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
        ('cancelled', 'Cancelled'),
        ('disconnected', 'Disconnected'),
    ]

    student = models.ForeignKey(User, on_delete=models.CASCADE, related_name='alumni_connections')
    mentor = models.ForeignKey(AlumniMentor, on_delete=models.CASCADE, related_name='student_connections')
    status = models.CharField(max_length=32, choices=STATUS_CHOICES, default='pending_teacher')
    note = models.TextField(blank=True, default="")
    approved_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_alumni_connections',
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    disconnected_by = models.CharField(max_length=20, blank=True, default="")
    disconnected_at = models.DateTimeField(null=True, blank=True)
    validation_status = models.CharField(max_length=40, blank=True, default="")
    student_last_read_at = models.DateTimeField(null=True, blank=True)
    alumni_last_read_at = models.DateTimeField(null=True, blank=True)
    resume_seen_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'tutor_alumniconnection'
        unique_together = ('student', 'mentor')
        ordering = ['-updated_at']

    def __str__(self):
        return f"{self.student.email} <-> {self.mentor.name} ({self.status})"


class AlumniMessage(models.Model):
    SENDER_CHOICES = [
        ('student', 'Student'),
        ('alumni', 'Alumni'),
    ]

    connection = models.ForeignKey(AlumniConnection, on_delete=models.CASCADE, related_name='messages')
    sender_role = models.CharField(max_length=20, choices=SENDER_CHOICES)
    sender_name = models.CharField(max_length=120)
    body = models.TextField()
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'tutor_alumnimessage'
        ordering = ['created_at', 'id']

    def __str__(self):
        return f"[{self.connection_id}] {self.sender_role}: {self.body[:40]}"


class SubmittedInterviewQuestion(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending Teacher Review'),
        ('published_pack', 'Published to Company Pack'),
        ('published_bank', 'Published to Question Bank'),
        ('dismissed', 'Dismissed'),
    ]

    mentor = models.ForeignKey(
        AlumniMentor,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='submitted_questions',
    )
    submitted_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='alumni_question_submissions',
    )
    company = models.CharField(max_length=120)
    round_type = models.CharField(max_length=60, default='System Design')
    category = models.CharField(max_length=50, default='system_design')
    difficulty = models.CharField(max_length=20, default='medium')
    question_text = models.TextField()
    answer_notes = models.TextField(blank=True, default='')
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='pending')
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_submissions',
    )
    published_pack = models.ForeignKey(CompanyPack, on_delete=models.SET_NULL, null=True, blank=True)
    published_question = models.ForeignKey(Question, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'tutor_submittedinterviewquestion'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.company} ({self.round_type}): {self.question_text[:45]}"


class CourseMaterialRecord(models.Model):
    topic_key = models.CharField(max_length=200, unique=True)
    subject = models.CharField(max_length=80)
    concept_slug = models.CharField(max_length=120, db_index=True)
    rel_path = models.CharField(max_length=255)
    chunks_count = models.IntegerField(default=0)
    last_indexed_at = models.DateTimeField(default=timezone.now)
    updated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        db_table = 'tutor_coursematerialrecord'
        ordering = ['topic_key']

    def __str__(self):
        return f"{self.topic_key} -> {self.rel_path}"


class AccountInviteToken(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='invite_tokens')
    token = models.CharField(max_length=96, unique=True, db_index=True)
    role = models.CharField(max_length=20, choices=User.ROLE_CHOICES, default='alumni')
    invited_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='sent_account_invites',
    )
    department_or_company = models.CharField(max_length=120, blank=True, default='')
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'tutor_accountinvitetoken'
        ordering = ['-created_at']

    def __str__(self):
        return f"Invite({self.user.email}, role={self.role}, used={bool(self.used_at)})"

