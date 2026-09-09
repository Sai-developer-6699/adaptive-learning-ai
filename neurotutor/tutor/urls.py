from django.urls import path
from .views import (
    health_check,
    submit_answer, register, login, logout, user_profile,
    get_random_question, get_hint, get_explanation, get_concept_map, get_course_material, get_course_catalog,
    get_dashboard_stats, get_question_history,
    get_mastery_summary, get_next_question, get_recommended_concepts,
    # Spaced Repetition
    get_review_queue, get_review_stats, skip_question,
    # New Review and Skip APIs
    mark_question_for_review, get_manual_reviews, get_question_by_id, rate_review,
    # Gamification
    get_heatmap_data, get_leaderboard, get_user_stats,
    # v1 Voice interview views
    create_interview_session, submit_audio, submit_text_answer, complete_interview_session, get_interview_history, get_task_status,
    get_session_status, get_session_next_question, get_session_report,
    get_question_evaluation,
    get_student_dashboard, get_cohort_readiness,
    get_dashboard_summary, get_student_recommendations,
    get_student_timeline, get_cohort_recommendations,
    get_admin_dashboard,
    get_company_packs,
)
from .alumni_views import (
    alumni_directory,
    alumni_resume,
    alumni_connect,
    alumni_cancel_request,
    alumni_disconnect,
    alumni_connection_messages,
    teacher_connection_requests,
    teacher_approve_request,
    teacher_reject_request,
    mentor_dashboard,
    mentor_connection_resume,
    mentor_connection_validation_status,
    mentor_submissions,
)
from .teacher_views import (
    teacher_overview,
    teacher_connections_board,
    teacher_revoke_connection,
    teacher_knowledge_topics,
    teacher_knowledge_material,
    teacher_question_metadata,
    teacher_questions,
    teacher_question_autotag,
    teacher_company_packs,
    teacher_pack_add_question,
    teacher_submissions_list,
    teacher_submission_decide,
    teacher_alumni_roster,
    teacher_alumni_roster_detail,
    teacher_alumni_roster_invite,
    admin_teachers_list_create,
    admin_teacher_detail,
    auth_invite_inspect,
    auth_invite_accept,
)
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

urlpatterns = [
    # ── Health (for load balancers / k8s) ──────────────────────────────────
    path('health/',             health_check,           name='health_check'),
    # ── Auth ──────────────────────────────────────────────────────────────
    path('auth/register/',      register,               name='register'),
    path('auth/login/',         login,                  name='login'),
    path('auth/logout/',        logout,                 name='logout'),
    path('auth/profile/',       user_profile,           name='profile'),
    path('auth/token/',         TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/token/refresh/', TokenRefreshView.as_view(),    name='token_refresh'),
    path('auth/invite/accept/',            auth_invite_accept,  name='auth_invite_accept'),
    path('auth/invite/<str:token>/',       auth_invite_inspect, name='auth_invite_inspect'),

    # ── Quiz ──────────────────────────────────────────────────────────────
    path('submit-answer/',      submit_answer,          name='submit_answer'),
    path('question/random/',    get_random_question,    name='random_question'),
    path('question/id/<int:question_id>/', get_question_by_id, name='get_question_by_id'),
    path('question/hint/',      get_hint,               name='get_hint'),
    path('question/explanation/', get_explanation,      name='get_explanation'),
    path('question/mark-review/', mark_question_for_review, name='mark_question_for_review'),
    path('question/rate-review/', rate_review,          name='rate_review'),
    path('question/skip/',      skip_question,          name='skip_question'),

    # ── Dashboard ─────────────────────────────────────────────────────────
    path('dashboard/stats/',    get_dashboard_stats,    name='dashboard_stats'),
    path('dashboard/history/',  get_question_history,   name='question_history'),

    # ── Mastery ───────────────────────────────────────────────────────────
    path('mastery/summary/',    get_mastery_summary,    name='mastery_summary'),
    path('mastery/next-question/', get_next_question,   name='next_question'),
    path('mastery/recommended/', get_recommended_concepts, name='recommended_concepts'),
    
    # ── Course Material ───────────────────────────────────────────────────
    path('course/material/',    get_course_material,    name='course_material'),
    path('course/catalog/',     get_course_catalog,     name='course_catalog'),

    # ── Spaced Repetition ─────────────────────────────────────────────────
    path('review/queue/',       get_review_queue,       name='review_queue'),
    path('review/stats/',       get_review_stats,       name='review_stats'),
    path('user/manual-reviews/', get_manual_reviews,    name='get_manual_reviews'),

    # ── Gamification ──────────────────────────────────────────────────────
    path('gamification/me/',         get_user_stats,    name='user_stats'),
    path('gamification/heatmap/',    get_heatmap_data,  name='heatmap_data'),
    path('gamification/leaderboard/', get_leaderboard,  name='leaderboard'),

    # ── Phase 8: Concept Map ──────────────────────────────────────────────────
    path('concept/map/',             get_concept_map,   name='concept_map'),
    path('course/material/',         get_course_material, name='course_material'),

    # ── Voice Interview Pipeline (v1 API Spec) ──────────────────────────────────
    path('v1/interview/packs/',                      get_company_packs,          name='v1_interview_packs'),
    path('v1/interview/history/',                    get_interview_history,      name='v1_interview_history'),
    path('v1/interview/session/create/',             create_interview_session,   name='v1_create_session'),
    path('v1/interview/session/<int:session_id>/submit-audio/', submit_audio, name='v1_submit_audio'),
    path('v1/interview/session/<int:session_id>/submit-text/', submit_text_answer, name='v1_submit_text'),
    path('v1/interview/session/<int:session_id>/complete/', complete_interview_session, name='v1_complete_session'),
    path('v1/interview/session/<int:session_id>/status/',       get_session_status,      name='v1_session_status'),
    path('v1/interview/session/<int:session_id>/next-question/', get_session_next_question, name='v1_session_next_question'),
    path('v1/interview/session/<int:session_id>/report/',        get_session_report,      name='v1_session_report'),
    path('v1/interview/session/<int:session_id>/question/<int:qid>/evaluation/', get_question_evaluation, name='v1_question_evaluation'),
    path('v1/tasks/<str:task_id>/',                              get_task_status,         name='v1_task_status'),
    path('v1/dashboard/student/<int:student_id>/',               get_student_dashboard,   name='v1_student_dashboard'),
    path('v1/dashboard/cohort-readiness/',                       get_cohort_readiness,    name='v1_cohort_readiness'),
    path('v1/dashboard/summary/',                                get_dashboard_summary,   name='v1_dashboard_summary'),
    path('v1/dashboard/student/<int:student_id>/recommendations/', get_student_recommendations, name='v1_student_recommendations'),
    path('v1/dashboard/student/<int:student_id>/timeline/',       get_student_timeline,    name='v1_student_timeline'),
    path('v1/dashboard/cohort/recommendations/',                 get_cohort_recommendations, name='v1_cohort_recommendations'),
    path('v1/dashboard/admin/',                                  get_admin_dashboard,     name='v1_dashboard_admin'),

    # ── Alumni Hub (Teacher-Approved Mentorship & Direct Resume Validation) ───
    path('alumni/directory/',                             alumni_directory,             name='alumni_directory'),
    path('alumni/resume/',                                alumni_resume,                name='alumni_resume'),
    path('alumni/connect/',                               alumni_connect,               name='alumni_connect'),
    path('alumni/connections/<int:conn_id>/cancel/',      alumni_cancel_request,        name='alumni_cancel_request'),
    path('alumni/connections/<int:conn_id>/disconnect/',  alumni_disconnect,            name='alumni_disconnect'),
    path('alumni/connections/<int:conn_id>/messages/',    alumni_connection_messages,   name='alumni_connection_messages'),
    path('alumni/teacher/requests/',                      teacher_connection_requests,  name='teacher_connection_requests'),
    path('alumni/teacher/requests/<int:conn_id>/approve/', teacher_approve_request,     name='teacher_approve_request'),
    path('alumni/teacher/requests/<int:conn_id>/reject/',  teacher_reject_request,      name='teacher_reject_request'),

    # ── Alumni Mentor Portal ──────────────────────────────────────────────────
    path('alumni/mentor/me/',                                        mentor_dashboard,                    name='mentor_dashboard'),
    path('alumni/mentor/connections/<int:conn_id>/resume/',          mentor_connection_resume,            name='mentor_connection_resume'),
    path('alumni/mentor/connections/<int:conn_id>/validation-status/', mentor_connection_validation_status, name='mentor_connection_validation_status'),
    path('alumni/mentor/submissions/',                               mentor_submissions,                  name='mentor_submissions'),

    # ── Teacher / Faculty Portal ──────────────────────────────────────────────
    path('teacher/overview/',                               teacher_overview,               name='teacher_overview'),
    path('teacher/connections/',                            teacher_connections_board,      name='teacher_connections_board'),
    path('teacher/connections/<int:conn_id>/revoke/',       teacher_revoke_connection,      name='teacher_revoke_connection'),
    path('teacher/knowledge/topics/',                       teacher_knowledge_topics,       name='teacher_knowledge_topics'),
    path('teacher/knowledge/material/',                     teacher_knowledge_material,     name='teacher_knowledge_material'),
    path('teacher/question-metadata/',                      teacher_question_metadata,      name='teacher_question_metadata'),
    path('teacher/questions/',                              teacher_questions,              name='teacher_questions'),
    path('teacher/questions/auto-tag/',                     teacher_question_autotag,       name='teacher_question_autotag'),
    path('teacher/packs/',                                  teacher_company_packs,          name='teacher_company_packs'),
    path('teacher/packs/<int:pack_id>/questions/',          teacher_pack_add_question,      name='teacher_pack_add_question'),
    path('teacher/submissions/',                            teacher_submissions_list,       name='teacher_submissions_list'),
    path('teacher/submissions/<int:sub_id>/decide/',        teacher_submission_decide,      name='teacher_submission_decide'),
    path('teacher/roster/',                                 teacher_alumni_roster,          name='teacher_alumni_roster'),
    path('teacher/roster/<int:mentor_id>/',                 teacher_alumni_roster_detail,   name='teacher_alumni_roster_detail'),
    path('teacher/roster/<int:mentor_id>/invite/',          teacher_alumni_roster_invite,   name='teacher_alumni_roster_invite'),

    # ── Super Admin: Teacher Provisioning ─────────────────────────────────────
    path('admin/teachers/',                                 admin_teachers_list_create,     name='admin_teachers_list_create'),
    path('admin/teachers/<int:user_id>/',                   admin_teacher_detail,           name='admin_teacher_detail'),
]

