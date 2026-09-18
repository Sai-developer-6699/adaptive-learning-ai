from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import UserRateThrottle, AnonRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import get_user_model
from .serializers import UserSerializer, RegisterSerializer, QuestionSerializer
from django.shortcuts import render, get_object_or_404
from django.utils import timezone
from .models import Question, Response as UserResponse, LearningEvent, Response as QuizResponse, Mastery, UserQuestionInteraction, SkippedQuestion, ManualReviewQueue
from adrf.decorators import api_view as async_api_view  # Use ADRF
from .ai_service import ai_service
import traceback
from .agents.orchestrator import orchestrator
from asgiref.sync import sync_to_async
from .services.mastery_service import mastery_service, MasteryService
from .services.adaptive_service import AdaptiveService
from .services.spaced_repetition_service import spaced_repetition_service
from .services.gamification_service import gamification_service
import logging
import os
from django.conf import settings

logger = logging.getLogger(__name__)

# ── Rate Throttle Classes ────────────────────────────────────────────────────
class HintThrottle(UserRateThrottle):
    """10 hints per hour per user — prevents LLM quota exhaustion"""
    rate = '10/hour'
    scope = 'hint'

class ExplanationThrottle(UserRateThrottle):
    """5 explanations per hour per user"""
    rate = '5/hour'
    scope = 'explanation'

class SubmitThrottle(UserRateThrottle):
    """120 answer submissions per hour per user (~2/min)"""
    rate = '120/hour'
    scope = 'submit'


def _check_throttle(request, throttle_class):
    """
    Manually run a DRF throttle class against a request.
    Returns a 429 Response if throttled, else None.
    Compatible with both sync and async views.
    """
    throttle = throttle_class()
    if not throttle.allow_request(request, None):
        wait = throttle.wait()
        resp = Response(
            {'error': 'Rate limit exceeded. Please slow down.',
             'retry_after': int(wait) if wait else 60},
            status=status.HTTP_429_TOO_MANY_REQUESTS
        )
        if wait:
            resp['Retry-After'] = int(wait)
        return resp
    return None

# Initialize Adaptive Service
adaptive_service = AdaptiveService()


def index(request):
    return render(request, 'index.html')


@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    """
    Production health check. Returns 200 if app is up.
    Optional: ?db=1 to check database connectivity.
    """
    from django.db import connection
    payload = {'status': 'ok'}
    if request.query_params.get('db'):
        try:
            connection.ensure_connection()
            payload['db'] = 'ok'
        except Exception as e:
            logger.exception("Health check DB failed")
            return Response({'status': 'error', 'db': 'failed'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response(payload, status=status.HTTP_200_OK)


User = get_user_model()

@api_view(['POST'])
@permission_classes([AllowAny])
def register(request):
    """Register a new user"""
    serializer = RegisterSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.save()
        
        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)
        
        return Response({
            'user': UserSerializer(user).data,
            'tokens': {
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            }
        }, status=status.HTTP_201_CREATED)
    
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([AllowAny])
def login(request):
    """Login user and return JWT tokens"""
    email = request.data.get('email')
    password = request.data.get('password')
    
    if not email or not password:
        return Response(
            {'error': 'Please provide both email and password'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    try:
        user = User.objects.get(email=email)
    except User.DoesNotExist:
        return Response(
            {'error': 'Invalid credentials'},
            status=status.HTTP_401_UNAUTHORIZED
        )
    
    if not user.check_password(password):
        return Response(
            {'error': 'Invalid credentials'},
            status=status.HTTP_401_UNAUTHORIZED
        )
    
    if not user.is_active:
        return Response(
            {'error': 'Account is disabled'},
            status=status.HTTP_401_UNAUTHORIZED
        )

    # Generate JWT tokens
    refresh = RefreshToken.for_user(user)
    
    return Response({
        'user': UserSerializer(user).data,
        'tokens': {
            'refresh': str(refresh),
            'access': str(refresh.access_token),
        }
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout(request):
    """Logout user by blacklisting refresh token"""
    try:
        refresh_token = request.data.get('refresh_token')
        token = RefreshToken(refresh_token)
        token.blacklist()  # This requires token blacklist app
        
        return Response(
            {'message': 'Successfully logged out'},
            status=status.HTTP_200_OK
        )
    except Exception as e:
        return Response(
            {'error': 'Invalid token'},
            status=status.HTTP_400_BAD_REQUEST
        )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def user_profile(request):
    """Get current user profile"""
    serializer = UserSerializer(request.user)
    return Response(serializer.data)


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_random_question(request):
    """
    ASYNC: Get an adaptive question based on the user's current mastery level.
    Falls back to random if no adaptive question is available.
    Accepts optional ?concept= and ?category= query params.
    """
    concept = request.query_params.get('concept', None)
    category = request.query_params.get('category', None)

    # Try adaptive selection first (async wrapper)
    try:
        question = await sync_to_async(mastery_service.get_next_question)(
            request.user, concept=concept, category=category
        )
    except Exception as e:
        logger.warning(f"Adaptive question selection failed, falling back to random: {e}")
        question = None

    # Fallback: random question (async wrapper)
    if not question:
        def _get_random():
            from tutor.models import SkippedQuestion, Response as UserResponse
            answered_correctly = UserResponse.objects.filter(
                user=request.user, is_correct=True
            ).values_list('question_id', flat=True)
            skipped = SkippedQuestion.objects.filter(
                user=request.user
            ).values_list('question_id', flat=True)
            excluded_ids = list(answered_correctly) + list(skipped)

            qs = Question.objects.exclude(id__in=excluded_ids)
            if concept:
                qs = qs.filter(concept__iexact=concept)
            if category and category.lower() != 'all':
                qs = qs.filter(category__iexact=category)
            return qs.order_by('?').first()
        
        question = await sync_to_async(_get_random)()

    if not question:
        return Response({'error': 'No questions available'}, status=404)

    serializer = QuestionSerializer(question)
    data = serializer.data
    from tutor.data.course_catalog import resolve_material_path
    _, rel_path = resolve_material_path(question.concept)
    data['material_topic'] = rel_path[:-3] if rel_path and rel_path.endswith('.md') else (question.concept or '')

    # Phase 8: include prerequisite_hint and latencies via ConceptMapper
    # Uses the ConceptMapperAgent via the orchestrator (now awaited natively)
    try:
        agent_result = await orchestrator.get_concept_map(
            concept=question.concept,
            user_id=request.user.pk,
        )
        if isinstance(agent_result, dict):
            data['prerequisite_hint'] = agent_result.get('prerequisite_hint', '')
            # Pass latencies so the "Agent Terminal" in frontend lights up
            if 'latencies' in agent_result:
                data['agent_latencies'] = agent_result['latencies']
    except Exception as e:
        logger.warning(f"Failed to enrich random question with concept map: {e!r}")

    return Response(data)


# ... (Previous code)



# ── Specific Question ───────────────────────────────────────────────────

@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_question_by_id(request, question_id):
    """
    Fetch a specific question by ID, primarily used for practicing explicit questions
    from the Manual Review queue.
    """
    try:
        question = await sync_to_async(get_object_or_404)(Question, id=question_id)
        serializer = QuestionSerializer(question)
        data = serializer.data
        
        # Phase 8: include prerequisite_hint and latencies via ConceptMapper
        try:
            agent_result = await orchestrator.get_concept_map(
                concept=question.concept,
                user_id=request.user.pk,
            )
            if isinstance(agent_result, dict):
                data['prerequisite_hint'] = agent_result.get('prerequisite_hint', '')
                if 'latencies' in agent_result:
                    data['agent_latencies'] = agent_result['latencies']
        except Exception as e:
            logger.warning(f"Failed to enrich specific question with concept map: {e!r}")
            
        return Response(data)
    except Exception as e:
        logger.error(f"Error fetching question {question_id}: {e}")
        return Response({'error': 'Failed to fetch question'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


# ── Quality Rating (Memory) ───────────────────────────────────────────────────
@async_api_view(['POST'])
@permission_classes([IsAuthenticated])
async def rate_review(request):
    """
    Called after a specific question is answered right, to just schedule spaced repetition.
    Accepts question_id and quality.
    """
    question_id = request.data.get('question_id')
    quality = request.data.get('quality')
    
    if not question_id or quality is None:
        return Response({'error': 'question_id and quality are required'}, status=400)
        
    try:
        from tutor.models import Question
        from tutor.services.spaced_repetition_service import spaced_repetition_service
        question = await sync_to_async(get_object_or_404)(Question, id=question_id)
        
        # Schedule the review
        await sync_to_async(spaced_repetition_service.schedule_review)(
            user=request.user,
            question=question,
            quality=int(quality)
        )
        
        # Ensure it's removed from manual review queue
        def _clear_review_flag():
            from tutor.models import UserQuestionInteraction, ManualReviewQueue
            UserQuestionInteraction.objects.filter(
                user=request.user, 
                question=question
            ).update(wants_manual_review=False)
            
            ManualReviewQueue.objects.filter(
                user=request.user,
                question=question
            ).delete()
        await sync_to_async(_clear_review_flag)()
        
        return Response({'success': True})
    except Exception as e:
        logger.error(f"Error in rate_review for {question_id}: {e}")
        return Response({'error': 'Failed to schedule review'}, status=500)


# ✅ ASYNC VIEW - Use @async_api_view from ADRF
@async_api_view(['POST'])
@permission_classes([IsAuthenticated])
async def submit_answer(request):
    """
    ASYNC: Submit answer with AI feedback (rate-limited: 120/hour)
    """
    throttle_response = _check_throttle(request, SubmitThrottle)
    if throttle_response:
        return throttle_response

    question_id = request.data.get('question_id')
    user_answer = request.data.get('submitted_answer', '').strip()
    quality = request.data.get('quality')  # 0-5 (optional)
    
    if not question_id or not user_answer:
        return Response(
            {'error': 'question_id and submitted_answer are required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    # Async DB queries
    try:
        question = await sync_to_async(Question.objects.get)(id=question_id)
    except Question.DoesNotExist:
        return Response(
            {'error': 'Question not found'},
            status=status.HTTP_404_NOT_FOUND
        )
    
    # Phase 8: delegate to AgentOrchestrator (evaluation + hint + difficulty + concept_map)
    agent_output = await orchestrator.evaluate_answer(
        user=request.user,
        question=question,
        user_answer=user_answer,
    )
    is_correct          = agent_output.get('is_correct', False)
    verdict             = agent_output.get('verdict', 'incorrect')
    confidence          = agent_output.get('confidence', 0.0)
    eval_explanation    = agent_output.get('reasoning', '')
    _agent_hint         = agent_output.get('hint', None)
    _difficulty_rec     = agent_output.get('difficulty_recommendation', None)
    _concept_map        = agent_output.get('concept_map', None)
    _prerequisite_hint  = agent_output.get('prerequisite_hint', '')
    _agent_latencies    = agent_output.get('latencies', {})
    
    # Save response (async)
    quiz_response = await sync_to_async(QuizResponse.objects.create)(
        user=request.user,
        question=question,
        submitted_answer=user_answer,
        is_correct=is_correct,
        timestamp=timezone.now()
    )
    
    # Log event (async)
    await sync_to_async(LearningEvent.objects.create)(
        user=request.user,
        event_type='answer_submitted',
        payload={
            'question_id': question_id,
            'is_correct': is_correct,
            'concept': question.concept,
            'bloom_level': question.bloom_level
        }
    )
    
    # Track failures for Adaptive Curriculum + use hint from agent_output as feedback
    ai_feedback = _agent_hint  # hint already generated by HintAgent in stage-2
    if not is_correct:
        await sync_to_async(adaptive_service.track_failure)(
            user=request.user,
            concept=question.concept,
            question_text=question.text
        )
    
    updated_mastery = await sync_to_async(mastery_service.update_mastery)(
        user=request.user,
        concept=question.concept,
        is_correct=is_correct
    )
    
    # Remove from Review Queue if answered correctly
    if is_correct:
        def _clear_review_flag():
            # Clear the flag in UserQuestionInteraction
            UserQuestionInteraction.objects.filter(
                user=request.user, 
                question=question
            ).update(wants_manual_review=False)
            
            # Delete from ManualReviewQueue if it exists
            ManualReviewQueue.objects.filter(
                user=request.user,
                question=question
            ).delete()
        await sync_to_async(_clear_review_flag)()

    # Schedule Review (Spaced Repetition)
    if is_correct and quality is not None:
        try:
            await sync_to_async(spaced_repetition_service.schedule_review)(
                user=request.user,
                question=question,
                quality=int(quality)
            )
        except Exception as e:
            logger.error(f"Error scheduling review: {e}")
            
    # Gamification: Update stats (Async wrapper around sync service)
    xp_gained = 0
    new_level = 0
    streak_days = 0
    daily_goal_progress = 0
    goal_completed = False
    
    if is_correct:
        try:
            stats = await sync_to_async(gamification_service.update_user_stats)(
                user=request.user,
                xp_gain=gamification_service.XP_PER_QUESTION
            )
            xp_gained = gamification_service.XP_PER_QUESTION
            new_level = stats['level']
            streak_days = stats['streak_days']
            daily_goal_progress = stats['daily_goal_progress']
            goal_completed = stats.get('goal_completed', False)
        except Exception as e:
            logger.error(f"Error updating gamification stats: {e}")

    
    # Build user-facing message based on verdict
    if verdict == 'correct':
        verdict_message = f"✅ Correct — {eval_explanation}"
    elif verdict == 'partial':
        verdict_message = f"🟡 Partially correct — {eval_explanation}"
    else:
        verdict_message = f"❌ Incorrect — {eval_explanation}"

    return Response({
        'response_id': quiz_response.id,
        'is_correct': is_correct,
        # Evaluation details
        'verdict': verdict,
        'confidence': confidence,
        'verdict_message': verdict_message,
        # AI feedback / hint
        'feedback': ai_feedback,
        'concept': question.concept,
        'bloom_level': question.bloom_level,
        'correct_answer': question.correct_answer if not is_correct else None,
        'next_action': 'continue' if is_correct else 'retry_or_hint',
        'needs_quality_rating': is_correct and quality is None,
        # Mastery info
        'current_mastery': updated_mastery.current_level,
        'mastery_progress': f"{MasteryService.BLOOM_LEVELS[updated_mastery.current_level]}/6",
        # Gamification info
        'xp_gained': xp_gained,
        'new_level': new_level,
        'streak_days': streak_days,
        'daily_goal_progress': daily_goal_progress,
        'goal_completed': goal_completed,
        # Phase 8 — multi-agent extras
        'difficulty_recommendation': _difficulty_rec,
        'concept_map': _concept_map,
        'prerequisite_hint': _prerequisite_hint,
        'agent_latencies': _agent_latencies,
    }, status=status.HTTP_200_OK)


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_hint(request):
    """
    ASYNC: Get Socratic hint for a question (rate-limited: 10/hour)
    """
    # Rate limit check
    throttle_response = _check_throttle(request, HintThrottle)
    if throttle_response:
        return throttle_response

    question_id = request.query_params.get('question_id')
    
    if not question_id:
        return Response(
            {'error': 'question_id is required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    # Async DB query
    try:
        question = await sync_to_async(Question.objects.get)(id=question_id)
    except Question.DoesNotExist:
        return Response(
            {'error': 'Question not found'},
            status=status.HTTP_404_NOT_FOUND
        )
    
    # Count previous attempts (async)
    attempt_count = await sync_to_async(
        QuizResponse.objects.filter(
            user=request.user,
            question=question
        ).count
    )()
    
    # Phase 8: delegate to HintAgent via orchestrator
    hint_data = await orchestrator.get_hint(user=request.user, question=question)

    return Response({
        'hint': hint_data.get('hint', ''),
        'hint_level': hint_data.get('hint_level', 1),
        'attempt_count': attempt_count,
        'can_show_answer': attempt_count >= 3
    }, status=status.HTTP_200_OK)


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_explanation(request):
    """
    Get full explanation after multiple failed attempts (rate-limited: 5/hour)
    """
    # Rate limit check
    throttle_response = _check_throttle(request, ExplanationThrottle)
    if throttle_response:
        return throttle_response

    question_id = request.query_params.get('question_id')
    
    if not question_id:
        return Response(
            {'error': 'question_id is required'},
            status=status.HTTP_400_BAD_REQUEST
        )
    
    try:
        question = await sync_to_async(Question.objects.get)(id=question_id)
    except Question.DoesNotExist:
        return Response(
            {'error': 'Question not found'},
            status=status.HTTP_404_NOT_FOUND
        )
    
    # (Removed artificial attempt requirement here)
    
    # Phase 8: delegate to ExplanationAgent via orchestrator
    try:
        explanation_data = await orchestrator.get_explanation(user=request.user, question=question)
        explanation_text = explanation_data.get('explanation', '')
        key_concepts = explanation_data.get('key_concepts', [])
        analogy = explanation_data.get('analogy', '')
    except Exception as e:
        logger.error(f"Error generating explanation: {e}")
        explanation_text = None
        key_concepts = []
        analogy = ''

    return Response({
        'explanation': explanation_text or 'Unable to generate explanation. Please try again.',
        'key_concepts': key_concepts,
        'analogy': analogy,
        'correct_answer': question.correct_answer,
        'status': 'success' if explanation_text else 'fallback'
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_dashboard_stats(request):
    """Get user statistics for dashboard"""
    user = request.user
    
    # Calculate stats
    total_questions = UserResponse.objects.filter(user=user).count()
    correct_answers = UserResponse.objects.filter(user=user, is_correct=True).count()
    incorrect_answers = total_questions - correct_answers
    
    # Get recent activity
    recent_responses = UserResponse.objects.filter(user=user).order_by('-timestamp')[:10]
    recent_data = []
    for response in recent_responses:
        recent_data.append({
            'question': response.question.text,
            'is_correct': response.is_correct,
            'timestamp': response.timestamp.isoformat()
        })
    
    return Response({
        'total_questions': total_questions,
        'correct_answers': correct_answers,
        'incorrect_answers': incorrect_answers,
        'recent_activity': recent_data
    })

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_question_history(request):
    """Get user's question history"""
    user = request.user
    responses = UserResponse.objects.filter(user=user).order_by('-timestamp')
    data = []
    for response in responses:
        data.append({
            'question': response.question.text,
            'submitted_answer': response.submitted_answer,
            'is_correct': response.is_correct,
            'timestamp': response.timestamp.isoformat()
        })
    return Response(data)

@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_mastery_summary(request):
    """
    Get user's overall mastery statistics.
    Optional query params: ?limit= & ?offset= for paginating concepts list.
    """
    summary = await sync_to_async(mastery_service.get_mastery_summary)(
        request.user
    )
    try:
        limit = int(request.query_params.get('limit', 0)) or 0
        offset = int(request.query_params.get('offset', 0)) or 0
    except (TypeError, ValueError):
        limit, offset = 0, 0
    if limit > 0 or offset > 0:
        concepts = summary.get('concepts', [])
        total = len(concepts)
        if offset > 0 or limit > 0:
            end = (offset + limit) if limit > 0 else None
            summary = {**summary, 'concepts': concepts[offset:end], 'total_concepts': total}
    return Response(summary)


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_next_question(request):
    """
    Get adaptive next question based on mastery, with optional ?concept= and ?category= filters.
    """
    
    concept = request.query_params.get('concept')
    category = request.query_params.get('category')
    
    question = await sync_to_async(mastery_service.get_next_question)(
        request.user,
        concept,
        category,
    )
    
    if not question:
        # Get recommended concepts
        recommended = await sync_to_async(mastery_service.get_recommended_concepts)(
            request.user
        )
        
        return Response({
            'message': 'No more questions available' if (concept or category) else 'All questions mastered!',
            'concept': concept,
            'category': category,
            'recommended_concepts': recommended,
            'should_advance': True
        })
    
    # Get current mastery for this concept
    try:
        mastery = await sync_to_async(Mastery.objects.get)(
            user=request.user,
            concept=question.concept
        )
        current_level = mastery.current_level
    except Mastery.DoesNotExist:
        current_level = 'remember'

    from tutor.data.course_catalog import resolve_material_path
    _, rel_path = resolve_material_path(question.concept)
    material_topic = rel_path[:-3] if rel_path and rel_path.endswith('.md') else (question.concept or '')
    
    return Response({
        'question': {
            'id': question.id,
            'text': question.text,
            'concept': question.concept,
            'category': question.category,
            'sub_category': question.sub_category,
            'bloom_level': question.bloom_level,
            'difficulty': question.difficulty,
            'material_topic': material_topic,
        },
        'current_mastery': current_level,
        'target_level': question.bloom_level
    })


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_recommended_concepts(request):
    """
    Get concepts user should focus on
    """
    
    limit = int(request.query_params.get('limit', 3))
    
    recommended = await sync_to_async(mastery_service.get_recommended_concepts)(
        request.user,
        limit
    )
    
    return Response(recommended)


# ==========================================
# Spaced Repetition Views (Phase 5)
# ==========================================

@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_review_queue(request):
    """
    Get questions due for review (SM-2)
    """
    limit = int(request.query_params.get('limit', 20))
    
    due_reviews = await sync_to_async(spaced_repetition_service.get_due_reviews)(
        request.user, 
        limit
    )
    
    questions = []
    # Async iteration over synchronous query results needs care, but list() was called in service
    for review in due_reviews:
        questions.append({
            'id': review.question.id,
            'text': review.question.text,
            'concept': review.question.concept,
            'bloom_level': review.question.bloom_level,
            'correct_answer': review.question.correct_answer, # Send answer for self-grading
            'review_data': {
                'ease_factor': review.ease_factor,
                'repetition': review.repetition_count,
                'last_interval': review.last_interval
            }
        })
    
    return Response({
        'questions': questions,
        'count': len(questions)
    })


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_review_stats(request):
    """
    Get review statistics
    """
    stats = await sync_to_async(spaced_repetition_service.get_review_stats)(
        request.user
    )
    
    return Response(stats)


# ==========================================
# Gamification Views (Phase 6)
# ==========================================

@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_heatmap_data(request):
    """
    Get activity heatmap data (last 365 days)
    """
    data = await sync_to_async(gamification_service.get_heatmap_data)(
        request.user
    )
    return Response(data)


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_leaderboard(request):
    """
    Get top users by XP
    """
    leaderboard = await sync_to_async(
        lambda: list(gamification_service.get_leaderboard(limit=5))
    )()

    data = []
    for profile in leaderboard:
        # Use .name (custom User model has no .username field)
        display_name = getattr(profile.user, 'name', None) or profile.user.email.split('@')[0]
        data.append({
            'username': display_name,
            'xp': profile.xp,
            'level': profile.level,
            'avatar': None
        })

    return Response(data)


@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_user_stats(request):
    """
    Get current user's gamification stats: XP, level, streak, daily goal.
    Called by the frontend at /gamification/me/
    """
    profile = await sync_to_async(gamification_service.get_or_create_profile)(
        request.user
    )
    today = timezone.now().date()

    # Reset daily goal if it's a new day
    if profile.last_daily_goal_date != today:
        daily_progress = 0
    else:
        daily_progress = profile.daily_goal_progress

    return Response({
        'xp':                   profile.xp,
        'level':                profile.level,
        'streak_days':          profile.streak_days,
        'daily_goal_progress':  daily_progress,
        'daily_goal_target':    gamification_service.DAILY_GOAL_TARGET,
        'last_activity_date':   profile.last_activity_date.isoformat() if profile.last_activity_date else None,
    })


# ── Phase 8: Concept Map endpoint ───────────────────────────────────────────
@async_api_view(['GET'])
@permission_classes([IsAuthenticated])
async def get_concept_map(request):
    """
    GET /api/concept/map/?concept=<name>
    Returns prerequisites, successors, related concepts and a prerequisite hint
    for the requested concept without requiring a specific question.
    """
    concept = request.query_params.get('concept', '').strip()
    if not concept:
        return Response({'error': 'concept is required'}, status=status.HTTP_400_BAD_REQUEST)

    data = await orchestrator.get_concept_map(concept=concept, user_id=request.user.pk)
    return Response(data, status=status.HTTP_200_OK)


@async_api_view(['GET'])
@permission_classes([AllowAny])
async def get_course_material(request):
    """
    Serve course material content for a given concept.
    
    Returns the markdown content of the course material file for the requested concept.
    """
    concept = request.query_params.get('concept', '').strip()
    if not concept:
        return Response({'error': 'concept is required'}, status=status.HTTP_400_BAD_REQUEST)
    
    # Map concepts to course material paths
    concept_to_material_path = {
        # Data Structures
        'arrays': 'data_structures/arrays.md',
        'hash_tables': 'data_structures/hash_tables.md',
        'trees': 'data_structures/trees.md',
        'binary_search_trees': 'data_structures/binary_search_trees.md',
        'heaps': 'data_structures/heaps.md',
        'graphs': 'data_structures/graphs.md',
        'tries': 'data_structures/tries.md',
        
        # Algorithms
        'sorting_algorithms': 'algorithms/sorting.md',
        'searching_algorithms': 'algorithms/searching.md',
        'dynamic_programming': 'algorithms/dynamic_programming.md',
        'greedy_algorithms': 'algorithms/greedy.md',
        'divide_and_conquer': 'algorithms/divide_and_conquer.md',
        'backtracking': 'algorithms/backtracking.md',
        
        # Programming Basics
        'variables': 'programming_basics/variables.md',
        'data_types': 'programming_basics/data_types.md',
        'operators': 'programming_basics/operators.md',
        'conditionals': 'programming_basics/control_flow.md',
        'loops': 'programming_basics/loops.md',
        'functions': 'programming_basics/functions.md',
        'scope': 'programming_basics/scope.md',
        'recursion': 'programming_basics/recursion.md',
        
        # Database Systems
        'database_design': 'database_systems/database_design.md',
        'sql_basics': 'database_systems/sql_basics.md',
        'normalization': 'database_systems/normalization.md',
        'indexing': 'database_systems/indexing.md',
        'transactions': 'database_systems/transactions.md',
        'acid_properties': 'database_systems/acid_properties.md',
        'concurrency_control': 'database_systems/concurrency_control.md',
        'nosql_databases': 'database_systems/nosql_databases.md',
        'query_optimization': 'database_systems/query_optimization.md',
        'relational_model': 'database_systems/relational_model.md',
        'transaction_isolation_levels': 'database_systems/transaction_isolation_levels.md',
        'b_trees_and_b_plus_trees': 'database_systems/b_trees_and_b_plus_trees.md',
        'database_recovery_and_logging': 'database_systems/database_recovery_and_logging.md',
        'joins_and_query_execution': 'database_systems/joins_and_query_execution.md',
        
        # Operating Systems
        'process_management': 'operating_systems/process_management.md',
        'threads': 'operating_systems/threads.md',
        'cpu_scheduling': 'operating_systems/cpu_scheduling.md',
        'deadlock': 'operating_systems/deadlock.md',
        'memory_management': 'operating_systems/memory_management.md',
        'virtual_memory': 'operating_systems/virtual_memory.md',
        'paging': 'operating_systems/paging.md',
        'segmentation': 'operating_systems/segmentation.md',
        'file_systems': 'operating_systems/file_systems.md',
        'disk_scheduling': 'operating_systems/disk_scheduling.md',
        'process_synchronization': 'operating_systems/process_synchronization.md',
        'inter_process_communication': 'operating_systems/inter_process_communication.md',
        'system_calls_and_interrupts': 'operating_systems/system_calls_and_interrupts.md',
        'page_replacement_algorithms': 'operating_systems/page_replacement_algorithms.md',
        
        # System Design
        'scalability': 'system_design/scalability.md',
        'load_balancing': 'system_design/load_balancing.md',
        'caching': 'system_design/caching.md',
        'cdn': 'system_design/cdn.md',
        'microservices': 'system_design/microservices.md',
        'api_design': 'system_design/api_design.md',
        'rate_limiting': 'system_design/rate_limiting.md',
        'message_queues': 'system_design/message_queues.md',
        'distributed_systems': 'system_design/distributed_systems.md',
        'database_sharding': 'system_design/database_sharding.md',
        
        # Security
        'authentication': 'security/authentication.md',
        'authorization': 'security/authorization.md',
        'encryption': 'security/encryption.md',
        'hashing': 'security/hashing.md',
        'jwt': 'security/jwt.md',
        'oauth': 'security/oauth.md',
        'ssl_tls': 'security/ssl_tls.md',
        'sql_injection': 'security/sql_injection.md',
        'xss': 'security/xss.md',
        'csrf': 'security/csrf.md',
        
        # Software Engineering
        'solid_principles': 'software_engineering/solid_principles.md',
        'design_patterns': 'software_engineering/design_patterns.md',
        'testing': 'software_engineering/testing.md',
        'debugging': 'software_engineering/debugging.md',
        'code_review': 'software_engineering/code_review.md',
        'version_control': 'software_engineering/version_control.md',
        'documentation': 'software_engineering/documentation.md',
        'refactoring': 'software_engineering/refactoring.md',
        'agile': 'software_engineering/agile.md',
        'sdlc': 'software_engineering/sdlc.md',
        
        # Cloud Computing
        'serverless': 'cloud/serverless.md',
        'lambda': 'cloud/lambda.md',
        'rds': 'cloud/rds.md',
        'cloudformation': 'cloud/cloudformation.md',
        'gcp_basics': 'cloud/gcp.md',
        'azure_basics': 'cloud/azure.md',
        
        # Computer Networks
        'osi_model': 'computer_networks/osi.md',
        'tcp_ip': 'computer_networks/tcp_ip.md',
        'tcp_vs_udp': 'computer_networks/tcp_udp.md',
        'http_https': 'computer_networks/http.md',
        'dns': 'computer_networks/dns.md',
        'subnetting': 'computer_networks/subnetting.md',
        'vpc': 'computer_networks/vpc.md',
        'routing_algorithms': 'computer_networks/routing.md',
        'socket_programming': 'computer_networks/sockets.md',
        'network_security': 'computer_networks/security.md'
    }
    
    # Get the file path for the concept
    file_path = concept_to_material_path.get(concept)
    if not file_path:
        return Response({'error': 'No course material found for this concept'}, status=status.HTTP_404_NOT_FOUND)
    
    # Construct the full file path
    base_path = os.path.join(settings.BASE_DIR, 'data', 'course_materials')
    full_path = os.path.join(base_path, file_path)
    
    try:
        # Read the file content
        with open(full_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        return Response({
            'concept': concept,
            'content': content,
            'file_path': file_path
        }, status=status.HTTP_200_OK)
        
    except FileNotFoundError:
        return Response({'error': 'Course material file not found'}, status=status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Error reading course material for {concept}: {e}")
        return Response({'error': 'Internal server error'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)




# ── Review and Skip Question API Endpoints ────────────────────────────────────────
@api_view(['POST'])
@permission_classes([IsAuthenticated])
def mark_question_for_review(request):
    """
    Add a question to the manual review queue.
    """
    try:
        question_id = request.data.get('question_id')
        if not question_id:
            return Response(
                {'error': 'question_id is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        question = get_object_or_404(Question, id=question_id)
        user = request.user
        
        # Create or get the manual review record
        review_item, created = ManualReviewQueue.objects.get_or_create(
            user=user,
            question=question,
            defaults={'added_at': timezone.now()}
        )
        
        if created:
            logger.info(f"User {user.email} marked question {question_id} for review")
            return Response({
                'success': True,
                'message': 'Question marked for review successfully'
            }, status=status.HTTP_201_CREATED)
        else:
            return Response({
                'success': True,
                'message': 'Question already in review queue'
            }, status=status.HTTP_200_OK)
            
    except Exception as e:
        logger.error(f"Error marking question for review: {e}")
        return Response(
            {'error': 'Failed to mark question for review'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def skip_question(request):
    """
    Log a skip event for a question.
    """
    try:
        question_id = request.data.get('question_id')
        if not question_id:
            return Response(
                {'error': 'question_id is required'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        question = get_object_or_404(Question, id=question_id)
        user = request.user
        
        # Create or update the skip record
        skip_item, created = SkippedQuestion.objects.get_or_create(
            user=user,
            question=question,
            defaults={'skipped_at': timezone.now(), 'skip_count': 1}
        )
        
        if not created:
            # Increment skip count if already exists
            skip_item.skip_count += 1
            skip_item.save()
        
        logger.info(f"User {user.email} skipped question {question_id} (count: {skip_item.skip_count})")
        return Response({
            'success': True,
            'message': 'Skip logged successfully',
            'skip_count': skip_item.skip_count
        }, status=status.HTTP_200_OK)
            
    except Exception as e:
        logger.error(f"Error logging skip: {e}")
        return Response(
            {'error': 'Failed to log skip'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_manual_reviews(request):
    """
    Get all questions in the user's manual review queue.
    """
    try:
        user = request.user
        
        # Get all manual review items for the user
        reviews = ManualReviewQueue.objects.filter(user=user).select_related('question').order_by('-added_at')
        
        queue = []
        for review in reviews:
            # Generate mock mastery info as requested by the frontend
            queue.append({
                'id': review.question.id,
                'text': review.question.text,
                'question_text': review.question.text,
                'correct_answer': review.question.correct_answer,
                'concept': review.question.concept,
                'category': review.question.category,
                'sub_category': review.question.sub_category,
                'difficulty': 'medium', # Provide a default difficulty string to match UI colors ('easy', 'medium', 'hard', 'very_hard')
                'bloom_level': review.question.bloom_level,
                'added_at': review.added_at.isoformat(),
                'due_date': review.added_at.isoformat(), # mock for frontend Due Date
                'mastery_level': 0, # mock for frontend Mastery
                'review_streak': 0, # mock for frontend Streak
                'topics': [{'id': 1, 'name': review.question.concept or 'General'}] # mock for frontend badges
            })
            
        return Response({
            'queue': queue,
            'count': len(queue)
        }, status=status.HTTP_200_OK)
        
    except Exception as e:
        logger.error(f"Error getting manual reviews: {e}")
        return Response(
            {'error': 'Failed to get manual reviews'},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_course_material(request):
    """
    Get course material for a specific concept or topic key (e.g. `indexing` or `database_systems/indexing`).
    Resolves directly against all `.md` files in `data/course_materials/` via `course_catalog`.
    """
    concept = request.GET.get('concept') or request.GET.get('topic')
    if not concept:
        return Response(
            {'error': 'Missing concept parameter'}, 
            status=status.HTTP_400_BAD_REQUEST
        )
        
    try:
        from tutor.data.course_catalog import resolve_material_path

        file_path, rel_path = resolve_material_path(concept)
        
        # Check if the file exists locally
        if file_path and os.path.exists(file_path):
            try:
                with open(file_path, 'r', encoding='utf-8') as f:
                    material = f.read()
                    return Response({
                        'content': material,
                        'rel_path': rel_path,
                        'topic_key': rel_path[:-3] if rel_path.endswith('.md') else rel_path,
                        'source': 'local_md',
                    }, status=status.HTTP_200_OK)
            except Exception as e:
                logger.warning(f"Could not read local file {file_path}: {e}")
        
        # Fallback to LLM generation if local file doesn't exist
        logger.info(f"Local file not found for {concept}, falling back to LLM generation.")

        # We can ask the orchestrator to generate a mini learning module
        prompt = f"Write a comprehensive but concise crash-course markdown learning sheet explaining the computer science concept '{concept}'. Include code examples, time complexity where relevant, and use headers and bullet points. Make it engaging."
        
        # Instantiate legacy ai_service to use its robust _call_llm method
        from tutor.ai_service import ai_service
        from asgiref.sync import async_to_sync
        
        system_prompt = "You are an expert computer science tutor. Generate clean, well-formatted markdown."
        
        material = async_to_sync(ai_service._call_llm)(
            prompt=prompt,
            system_prompt=system_prompt,
            model="openai/gpt-oss-120b",
            temperature=0.5,
            max_tokens=1200
        )
        
        if not material:
            raise Exception("LLM returned empty material")
        return Response({'content': material, 'source': 'llm_fallback'}, status=status.HTTP_200_OK)
    except Exception as e:
        logger.error(f"Error fetching course material for {concept}: {e}")
        # Return fallback text
        fallback = f"# {concept.replace('_', ' ').title()}\n\nSorry, the learning material for this concept is currently offline. Please try again later."
        return Response({'content': fallback, 'source': 'offline_fallback'}, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_course_catalog(request):
    """
    Returns grouped subjects, concepts linked to exact `.md` files, and
    question counts per category so students can pick precise practice categories and notes.
    """
    from django.db.models import Count
    from tutor.data.course_catalog import QUESTION_CATEGORIES, scan_course_materials

    entries = scan_course_materials()
    q_by_concept = dict(
        Question.objects.values_list('concept').annotate(c=Count('id'))
    )
    q_by_cat = dict(
        Question.objects.values_list('category').annotate(c=Count('id'))
    )

    subjects_map = {}
    for e in entries:
        subj = e['subject']
        subjects_map.setdefault(subj, {
            'id': subj,
            'label': e['subject_label'],
            'topics': [],
        })
        subjects_map[subj]['topics'].append({
            'concept': e['concept'],
            'topic_key': e['topic_key'],
            'label': e['label'],
            'rel_path': e['rel_path'],
            'question_count': q_by_concept.get(e['concept'], 0),
        })

    categories = [
        {**c, 'count': q_by_cat.get(c['id'], 0)}
        for c in QUESTION_CATEGORIES
    ]

    return Response({
        'categories': categories,
        'subjects': list(subjects_map.values()),
        'total_questions': Question.objects.count(),
    }, status=status.HTTP_200_OK)


# ── Voice Interview Pipeline v1 Endpoints ─────────────────────────────────────
from tutor.models import (
    PlacementCell, Student, CompanyPack, TutorQuestion,
    TutorInterviewSession, Answer, SemanticEvaluation,
    VoiceEvaluation, StudentProfile, SurveyRecord, AuditLog, AsyncJob
)
import threading
import uuid
from tutor.tasks import process_evaluation_task, run_inline_evaluation, _select_pack_questions


def _get_or_create_student(user):
    student = Student.objects.filter(user=user).first()
    if student:
        return student
    cell, _ = PlacementCell.objects.get_or_create(
        name="NeuroTutor Academy",
        defaults={"domain": "neurotutor.ai", "is_active": True},
    )
    return Student.objects.create(
        user=user,
        college=cell,
        roll_number=f"NT-{user.id:04d}",
        cohort_year=2026,
        branch="CS",
    )


def _serialize_queued_questions(session):
    all_q = list(_select_pack_questions(session))
    answers_by_qid = {}
    for ans in Answer.objects.filter(session=session).prefetch_related('semantic_evaluations'):
        sem = ans.semantic_evaluations.first()
        answers_by_qid[ans.question_id] = {
            "score": int(float(sem.score) * 10) if sem else None,
            "summary": (sem.strengths or sem.feedback or "Evaluated by AI") if sem else "Response recorded",
        }
    return [
        {
            "id": q.id,
            "text": q.question_text,
            "category": q.category,
            "difficulty": q.difficulty,
            "bloom_level": q.bloom_level,
            "completed": q.id in answers_by_qid,
            "score": answers_by_qid[q.id]["score"] if q.id in answers_by_qid else None,
            "summary": answers_by_qid[q.id]["summary"] if q.id in answers_by_qid else None,
        }
        for q in all_q
    ]


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_interview_session(request):
    """
    POST /api/v1/interview/session/create/
    """
    student = _get_or_create_student(request.user)

    company_pack_id = request.data.get("company_pack_id")
    interview_type = request.data.get("interview_type", "technical")

    company_pack = get_object_or_404(CompanyPack, id=company_pack_id, college=student.college, is_active=True)

    from django.db import transaction
    with transaction.atomic():
        session = TutorInterviewSession.objects.create(
            student=student,
            college=student.college,
            company_pack=company_pack,
            interview_type=interview_type,
            current_state="Session Created",
            status="ongoing"
        )
        
        # Increment total_sessions on StudentProfile
        profile, _ = StudentProfile.objects.get_or_create(
            student=student,
            college=student.college
        )
        profile = StudentProfile.objects.select_for_update().get(id=profile.id)
        profile.total_sessions += 1
        profile.save(update_fields=["total_sessions", "updated_at"])

    queued = _serialize_queued_questions(session)

    return Response({
        "session_id": session.id,
        "current_state": session.current_state,
        "status": session.status,
        "company_name": company_pack.company_name,
        "interview_type": session.interview_type,
        "total_questions": len(queued),
        "queued_questions": queued,
        "created_at": session.created_at.isoformat()
    }, status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def submit_audio(request, session_id):
    """
    POST /api/v1/interview/session/{id}/submit-audio/
    Expects multipart form-data: audio_file, question_id, duration_seconds.
    """
    user = request.user
    session = get_object_or_404(TutorInterviewSession, id=session_id)

    # Tenant isolation check
    if session.student.user != user:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    audio_file = request.FILES.get("audio_file")
    question_id = request.data.get("question_id")
    duration_seconds = request.data.get("duration_seconds")

    if not audio_file:
        return Response(
            {"success": False, "error": {"code": "MISSING_AUDIO", "message": "Audio file is required."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    if not question_id:
        return Response(
            {"success": False, "error": {"code": "MISSING_QUESTION_ID", "message": "Question ID is required."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:
        duration_seconds = float(duration_seconds)
    except (ValueError, TypeError):
        return Response(
            {"success": False, "error": {"code": "INVALID_DURATION", "message": "Duration seconds must be a valid float number."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Duration limits validation: Minimum 2 seconds, Maximum 180 seconds
    if duration_seconds < 2.0 or duration_seconds > 180.0:
        return Response(
            {"success": False, "error": {"code": "AUDIO_OUT_OF_BOUNDS", "message": "Audio duration must be between 2 and 180 seconds."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    question = get_object_or_404(TutorQuestion, id=question_id, company_pack=session.company_pack)

    # Save audio_file temporarily inside MEDIA_ROOT/temp_audio/
    temp_dir = os.path.join(settings.MEDIA_ROOT, "temp_audio")
    os.makedirs(temp_dir, exist_ok=True)
    
    unique_suffix = uuid.uuid4().hex
    _, ext = os.path.splitext(audio_file.name)
    if not ext:
        ext = ".wav"  # fallback
    temp_filename = f"student_{session.id}_q_{question.id}_{unique_suffix}{ext}"
    temp_path = os.path.join(temp_dir, temp_filename)

    with open(temp_path, "wb+") as destination:
        for chunk in audio_file.chunks():
            destination.write(chunk)

    # Create AsyncJob entry to track execution
    job_uuid = str(uuid.uuid4())
    job = AsyncJob.objects.create(
        id=job_uuid,
        session=session,
        status="processing",
        progress=0
    )

    # Run inline background thread if Celery/Redis broker isn't actively running
    use_celery = False
    try:
        from celery import current_app
        if not getattr(settings, 'CELERY_TASK_ALWAYS_EAGER', False) and str(getattr(settings, 'CELERY_BROKER_URL', '')).startswith('redis'):
            with current_app.connection() as conn:
                conn.ensure_connection(max_retries=1)
            use_celery = True
    except Exception:
        use_celery = False

    if use_celery:
        process_evaluation_task.delay(
            session_id=session.id,
            question_id=question.id,
            audio_file_path=temp_path,
            duration_seconds=duration_seconds,
            job_id=job_uuid
        )
    else:
        t = threading.Thread(
            target=run_inline_evaluation,
            kwargs={
                "session_id": session.id,
                "question_id": question.id,
                "audio_file_path": temp_path,
                "duration_seconds": duration_seconds,
                "job_id": job_uuid,
            },
            daemon=True,
        )
        t.start()

    return Response({
        "task_id": job_uuid,
        "status": "processing"
    }, status=status.HTTP_202_ACCEPTED)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def submit_text_answer(request, session_id):
    """
    POST /api/v1/interview/session/{id}/submit-text/
    Allows submitting typed interview answers through the exact same real AI evaluator.
    """
    session = get_object_or_404(TutorInterviewSession, id=session_id)
    if session.student.user != request.user:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN,
        )

    question_id = request.data.get("question_id")
    transcript_text = (request.data.get("transcript_text") or "").strip()
    duration_seconds = float(request.data.get("duration_seconds") or 12.0)

    if not question_id or not transcript_text:
        return Response(
            {"success": False, "error": {"code": "MISSING_FIELDS", "message": "question_id and transcript_text are required."}},
            status=status.HTTP_400_BAD_REQUEST,
        )

    question = get_object_or_404(TutorQuestion, id=question_id, company_pack=session.company_pack)
    job_uuid = str(uuid.uuid4())
    AsyncJob.objects.create(id=job_uuid, session=session, status="processing", progress=0)

    t = threading.Thread(
        target=run_inline_evaluation,
        kwargs={
            "session_id": session.id,
            "question_id": question.id,
            "transcript_text": transcript_text,
            "duration_seconds": duration_seconds,
            "job_id": job_uuid,
        },
        daemon=True,
    )
    t.start()

    return Response({"task_id": job_uuid, "status": "processing"}, status=status.HTTP_202_ACCEPTED)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def complete_interview_session(request, session_id):
    """POST /api/v1/interview/session/{id}/complete/"""
    session = get_object_or_404(TutorInterviewSession, id=session_id)
    if session.student.user != request.user:
        return Response({"error": "Access Denied."}, status=status.HTTP_403_FORBIDDEN)

    answers = Answer.objects.filter(session=session)
    if answers.exists():
        semevals = SemanticEvaluation.objects.filter(answer__in=answers)
        avg_sem = sum(float(se.score) for se in semevals) / semevals.count() if semevals.exists() else 0.0
        session.session_score = round(avg_sem * 10.0, 2)
    session.status = "completed" if answers.exists() else "abandoned"
    session.current_state = "Completed" if answers.exists() else "Abandoned"
    session.save()

    return Response({
        "session_id": session.id,
        "status": session.status,
        "answered_count": answers.count(),
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_interview_history(request):
    """GET /api/v1/interview/history/ — student's real past mock interviews."""
    student = _get_or_create_student(request.user)
    sessions = (
        TutorInterviewSession.objects
        .filter(student=student)
        .select_related('company_pack')
        .order_by('-created_at')[:15]
    )
    items = []
    for s in sessions:
        ans_count = Answer.objects.filter(session=s).count()
        total_q = _select_pack_questions(s).count() if s.company_pack else 0
        semevals = SemanticEvaluation.objects.filter(answer__session=s)
        avg_sem = sum(float(se.score) for se in semevals) / semevals.count() if semevals.exists() else None
        items.append({
            "id": s.id,
            "company_name": s.company_pack.company_name if s.company_pack else "General",
            "interview_type": s.interview_type,
            "status": s.status,
            "answered_count": ans_count,
            "total_questions": total_q,
            "score_pct": int(round(avg_sem * 10)) if avg_sem is not None else (int(float(s.session_score)) if s.session_score is not None else None),
            "created_at": s.created_at.isoformat(),
        })
    return Response({"sessions": items}, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_task_status(request, task_id):
    """
    GET /api/v1/tasks/{task_id}/
    """
    job = get_object_or_404(AsyncJob, id=task_id)

    # Tenant isolation check
    if job.session.student.user != request.user:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    response_data = {
        "task_id": job.id,
        "status": job.status,
        "progress": job.progress,
        "error": job.error_code
    }

    if job.status == "completed" and job.result_payload:
        response_data["evaluation_id"] = job.result_payload.get("evaluation_id")
        response_data["next_question_id"] = job.result_payload.get("next_question_id")
        response_data["acknowledgment"] = job.result_payload.get("acknowledgment")
        response_data["question_text"] = job.result_payload.get("question_text")
        response_data["response_type"] = job.result_payload.get("response_type")
        response_data["audio_url"] = job.result_payload.get("audio_url")
        response_data["depth_score"] = job.result_payload.get("depth_score")
    else:
        response_data["evaluation_id"] = None
        response_data["next_question_id"] = None

    return Response(response_data, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_session_status(request, session_id):
    """
    GET /api/v1/interview/session/{id}/status/
    """
    session = get_object_or_404(TutorInterviewSession, id=session_id)

    # Tenant check
    if session.student.user != request.user:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    all_questions = TutorQuestion.objects.filter(company_pack=session.company_pack, is_active=True).order_by('id')
    total_questions = all_questions.count()
    
    answered_count = Answer.objects.filter(session=session).count()

    current_question_id = None
    if session.status == "ongoing":
        # Find next unanswered question
        answered_ids = Answer.objects.filter(session=session).values_list('question_id', flat=True)
        for q in all_questions:
            if q.id not in answered_ids:
                current_question_id = q.id
                break

    return Response({
        "session_id": session.id,
        "state": session.current_state,
        "question_number": min(answered_count + 1, total_questions),
        "total_questions": total_questions,
        "current_question_id": current_question_id,
        "remaining_time": 180
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_session_next_question(request, session_id):
    """
    GET /api/v1/interview/session/{id}/next-question/
    """
    session = get_object_or_404(TutorInterviewSession, id=session_id)

    if session.student.user != request.user:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    all_questions = _select_pack_questions(session)
    answered_ids = Answer.objects.filter(session=session).values_list('question_id', flat=True)
    
    next_question = None
    for q in all_questions:
        if q.id not in answered_ids:
            next_question = q
            break

    if not next_question:
        return Response(
            {"success": False, "error": {"code": "NO_MORE_QUESTIONS", "message": "All questions have been completed."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    tts_voice = (os.getenv("GROQ_TTS_VOICE", "daniel").strip() or "daniel").lower()
    output_filename = f"question_{next_question.id}_{tts_voice}.wav"
    audio_path = os.path.join(settings.MEDIA_ROOT, "questions", output_filename)

    # Ensure TTS audio is pre-synthesized and cached per question+voice
    from tutor.services.tts_service import tts_service
    audio_url = None
    if tts_service.is_tts_available():
        if os.path.exists(audio_path) or tts_service.generate_real_speech(next_question.question_text, audio_path):
            audio_url = f"{settings.MEDIA_URL}questions/{output_filename}"

    from tutor.services.timeline_planner import timeline_planner
    behavior_timeline = timeline_planner.generate_timeline(next_question.question_text)

    queued = _serialize_queued_questions(session)

    return Response({
        "question_id": next_question.id,
        "question_text": next_question.question_text,
        "category": next_question.category,
        "difficulty": next_question.difficulty,
        "bloom_level": next_question.bloom_level,
        "audio_url": audio_url,
        "behavior_timeline": behavior_timeline,
        "total_questions": len(queued),
        "queued_questions": queued,
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_session_report(request, session_id):
    """
    GET /api/v1/interview/session/{id}/report/
    """
    session = get_object_or_404(TutorInterviewSession, id=session_id)

    if session.student.user != request.user:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    answers = Answer.objects.filter(session=session)
    if not answers.exists():
        return Response(
            {"success": False, "error": {"code": "NO_ANSWERS", "message": "No answers exist for this session yet."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Calculate average scores
    semevals = SemanticEvaluation.objects.filter(answer__in=answers)
    voicevals = VoiceEvaluation.objects.filter(answer__in=answers)

    avg_sem = sum([float(se.score) for se in semevals]) / semevals.count() if semevals.exists() else 0.0
    
    valid_voice_scores = [float(ve.clarity_score) * 100 for ve in voicevals if ve.clarity_score is not None]
    if valid_voice_scores:
        avg_voice = sum(valid_voice_scores) / len(valid_voice_scores)
    else:
        avg_voice = None

    if avg_voice is not None:
        readiness = (avg_sem * 10 + avg_voice) / 2
    else:
        readiness = avg_sem * 10

    # Collect strengths and weaknesses
    strengths = []
    weaknesses = []
    for se in semevals:
        if se.strengths:
            strengths.extend([s.strip() for s in se.strengths.split(';') if s.strip()])
        if se.weaknesses:
            weaknesses.extend([w.strip() for w in se.weaknesses.split(';') if w.strip()])

    # Collect concepts
    mentioned = []
    missing = []
    for se in semevals:
        mentioned.extend(se.matching_concepts)
        missing.extend(se.missing_concepts)

    # Build details breakdown list for frontend accordion
    details = []
    for ans in answers:
        sem = ans.semantic_evaluations.first()
        voice = ans.voice_evaluations.first()
        
        details.append({
            "question_text": ans.question.question_text if ans.question else "General Question",
            "transcript_text": ans.transcript_text,
            "semantic_score": float(sem.score) if sem else 0.0,
            "pace_wpm": voice.pace_wpm if voice else 0,
            "filler_words_count": voice.filler_words_count if voice else 0,
            "strengths": sem.strengths if sem else "",
            "weaknesses": sem.weaknesses if sem else ""
        })

    return Response({
        # Original keys
        "semantic_score": int(avg_sem * 10),
        "voice_score": int(avg_voice) if avg_voice is not None else None,
        "readiness_score": int(readiness),
        
        # Frontend expected keys (aligns with Gauge metrics)
        "readiness_index": int(readiness),
        "average_semantic_score": float(avg_sem),
        "average_voice_score": int(avg_voice) if avg_voice is not None else None,
        
        "mentioned_concepts": list(set(mentioned)),
        "missing_concepts": list(set(missing)),
        "strengths": strengths[:3],
        "weaknesses": weaknesses[:3],
        "confidence": round(sum([float(se.confidence) for se in semevals]) / semevals.count(), 2) if semevals.exists() else 0.90,
        "recommended_topics": [session.company_pack.company_name],
        "details": details
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_question_evaluation(request, session_id, qid):
    """
    GET /api/v1/interview/session/{id}/question/{qid}/evaluation/
    """
    session = get_object_or_404(TutorInterviewSession, id=session_id)

    if session.student.user != request.user:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    answer = get_object_or_404(Answer, session=session, question_id=qid)
    
    semeval = get_object_or_404(SemanticEvaluation, answer=answer)
    voiceval = get_object_or_404(VoiceEvaluation, answer=answer)

    return Response({
        "semantic_score": int(float(semeval.score) * 10),
        "voice_score": int(float(voiceval.clarity_score) * 100) if voiceval.clarity_score is not None else None,
        "pace_wpm": voiceval.pace_wpm,
        "filler_words_count": voiceval.filler_words_count,
        "transcript_text": answer.transcript_text,
        "strengths": [s.strip() for s in semeval.strengths.split(';') if s.strip()] if semeval.strengths else [],
        "weaknesses": [w.strip() for w in semeval.weaknesses.split(';') if w.strip()] if semeval.weaknesses else [],
        "missing_concepts": semeval.missing_concepts
    }, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_student_dashboard(request, student_id):
    """
    GET /api/v1/dashboard/student/{student_id}/
    """
    user = request.user
    
    is_staff_or_admin = user.is_staff or user.is_superuser
    
    student = get_object_or_404(Student, id=student_id)
        
    if not is_staff_or_admin:
        try:
            current_student = Student.objects.get(user=user)
            if current_student.id != student.id:
                return Response(
                    {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
                    status=status.HTTP_403_FORBIDDEN
                )
        except Student.DoesNotExist:
            return Response(
                {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
                status=status.HTTP_403_FORBIDDEN
            )
            
    profile = StudentProfile.objects.filter(student=student).order_by('-updated_at').first()
    if not profile:
        return Response({
            "student_id": student.id,
            "roll_number": student.roll_number,
            "readiness_score": 0,
            "improvement_trend": 0.00,
            "interviews_completed": 0,
            "weak_concepts": [],
            "strong_concepts": [],
            "profile_summary": "",
            "recurring_mistakes": {},
            "stale_concepts": {},
            "recommended_topics": [],
            "improvement_since_first": 0.00
        })
        
    improvement = float(profile.latest_pri - profile.first_pri) if (profile.latest_pri is not None and profile.first_pri is not None) else 0.00
        
    # Collect recommended topics from recent semantic evaluations
    semevals = SemanticEvaluation.objects.filter(
        answer__session__student=student
    ).order_by('-answer__session__created_at')[:10]
    rec_topics = []
    for se in semevals:
        if se.recommended_topics:
            rec_topics.extend(se.recommended_topics)
    # Deduplicate and limit to 5
    rec_topics = list(dict.fromkeys(rec_topics))[:5]
        
    return Response({
        "student_id": student.id,
        "roll_number": student.roll_number,
        "readiness_score": int(profile.readiness_index),
        "improvement_trend": float(profile.improvement_trend),
        "interviews_completed": profile.completed_sessions,
        "weak_concepts": profile.weak_concepts or [],
        "strong_concepts": profile.strong_concepts or [],
        "profile_summary": profile.profile_summary or "",
        "recurring_mistakes": profile.recurring_mistakes or {},
        "stale_concepts": profile.stale_concepts or {},
        "recommended_topics": rec_topics,
        "improvement_since_first": round(improvement, 2)
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_cohort_readiness(request):
    """
    GET /api/v1/dashboard/cohort-readiness/
    Only accessible by Placement Officers / Instructors / Admins
    """
    from rest_framework.pagination import PageNumberPagination
    user = request.user
    if not (user.is_staff or user.is_superuser):
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    students = Student.objects.all().select_related('user').order_by('id')

    paginator = PageNumberPagination()
    paginator.page_size = 10
    page = paginator.paginate_queryset(students, request)

    # Bulk query StudentProfiles and TutorInterviewSessions to prevent N+1 queries
    student_ids = [student.id for student in page]
    
    profiles_dict = {}
    profiles = StudentProfile.objects.filter(student_id__in=student_ids)
    for p in profiles:
        if p.student_id not in profiles_dict or p.updated_at > profiles_dict[p.student_id].updated_at:
            profiles_dict[p.student_id] = p

    sessions_dict = {}
    sessions = TutorInterviewSession.objects.filter(student_id__in=student_ids).order_by('student_id', '-created_at')
    for s in sessions:
        if s.student_id not in sessions_dict:
            sessions_dict[s.student_id] = s

    results = []
    for student in page:
        profile = profiles_dict.get(student.id)
        last_session = sessions_dict.get(student.id)
        last_active = last_session.created_at.isoformat() if last_session else (profile.updated_at.isoformat() if profile else None)

        results.append({
            "student_id": student.id,
            "student_name": student.user.name or student.user.email,
            "readiness_score": int(profile.readiness_index) if profile else 0,
            "interviews_completed": profile.completed_sessions if profile else 0,
            "last_active": last_active
        })

    return paginator.get_paginated_response(results)


from django.core.cache import cache
from django.db.models import Avg, Sum, Count, Q, F
from django.conf import settings
from tutor.models import (
    PlacementCell, Student, StudentProfile, StudentProfileSnapshot,
    CohortAnalyticsSnapshot, SurveyRecord, TutorInterviewSession,
    CompanyPack, TutorQuestion, SemanticEvaluation, StaffProfile
)


def get_user_college(user):
    """
    Helper to safely retrieve the college for a student or staff member.
    """
    if hasattr(user, 'staff_profile') and user.staff_profile:
        return user.staff_profile.college
    if hasattr(user, 'student') and user.student:
        return user.student.college
    return None


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_dashboard_summary(request):
    """
    GET /api/v1/dashboard/summary/
    Only accessible by Placement Officers / Instructors / Admins
    """
    user = request.user
    if not (user.is_staff or user.is_superuser):
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    college = get_user_college(user)
    if not college:
        return Response(
            {"success": False, "error": {"code": "NO_COLLEGE", "message": "No college associated with this staff user."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    # 1. Attempt to fetch cached summary metrics
    cache_key = f"dashboard_summary_{college.id}"
    cached_data = cache.get(cache_key)
    if cached_data:
        return Response(cached_data, status=status.HTTP_200_OK)

    # 2. Get latest snapshot or generate one live
    snapshot = CohortAnalyticsSnapshot.objects.filter(college=college).first()
    if not snapshot:
        # Generate live snapshot
        from tutor.services.memory_service import memory_service
        memory_service.generate_cohort_snapshot(college.id)
        snapshot = CohortAnalyticsSnapshot.objects.filter(college=college).first()

    # 3. Calculate additional cohort metrics (Drives, Adoption, Survey, Risks)
    cohort_size = Student.objects.filter(college=college).count()
    
    # Drives & Eligibility
    drive_data = []
    packs = CompanyPack.objects.filter(college=college)
    for pack in packs:
        # Count students eligible (PRI >= 60)
        eligible_count = StudentProfile.objects.filter(
            college=college,
            readiness_index__gte=60.0
        ).count()

        # Find most common missing concepts for this company pack
        missing_concepts_counts = {}
        evals = SemanticEvaluation.objects.filter(
            answer__question__company_pack=pack
        )
        for ev in evals:
            for c in (ev.missing_concepts or []):
                missing_concepts_counts[c] = missing_concepts_counts.get(c, 0) + 1
        
        # Sort and take top 3
        sorted_missing = sorted(missing_concepts_counts.items(), key=lambda x: x[1], reverse=True)[:3]
        common_missing = [item[0] for item in sorted_missing]

        drive_data.append({
            "company": pack.company_name,
            "eligible_students_count": eligible_count,
            "common_missing_concepts": common_missing
        })

    # Adoption KPIs
    profiles = StudentProfile.objects.filter(college=college)
    sum_sessions = profiles.aggregate(sum_sess=Sum('completed_sessions'))['sum_sess'] or 0
    students_with_profiles = profiles.count()
    interviews_per_student = round(sum_sessions / students_with_profiles, 1) if students_with_profiles > 0 else 0.0

    # Repeat usage rate
    students_with_completed = profiles.filter(completed_sessions__gte=1).count()
    repeat_students = profiles.filter(completed_sessions__gte=2).count()
    repeat_usage_rate = round((repeat_students / students_with_completed) * 100.0, 1) if students_with_completed > 0 else 0.0

    # Survey KPI (average score trust)
    score_trust_avg = SurveyRecord.objects.filter(
        student__college=college
    ).aggregate(avg_trust=Avg('score_trust_rating'))['avg_trust'] or 0.0
    score_trust = round(float(score_trust_avg), 1)

    # Risk KPIs (PRI < 50, completion < 40%, or inactive > 14 days)
    from django.utils import timezone
    from datetime import timedelta
    active_cutoff = timezone.now() - timedelta(days=14)
    
    inactive_student_ids = Student.objects.filter(college=college).exclude(
        sessions__created_at__gte=active_cutoff
    ).values_list('id', flat=True)

    risk_students_count = profiles.filter(
        Q(readiness_index__lt=50.0) |
        Q(completed_sessions__lt=1) |
        Q(total_sessions__gt=0, completed_sessions__lt=F('total_sessions') * 0.40) |
        Q(student_id__in=inactive_student_ids)
    ).distinct().count()

    response_payload = {
        "cohort_size": cohort_size,
        "average_pri": float(snapshot.avg_pri) if snapshot else 0.0,
        "completion_rate": float(snapshot.completion_rate) if snapshot else 0.0,
        "weak_concepts": snapshot.weak_concepts if snapshot else [],
        "upcoming_drives": drive_data,
        "interviews_per_student": interviews_per_student,
        "repeat_usage_rate": repeat_usage_rate,
        "average_score_trust": score_trust,
        "at_risk_students_count": risk_students_count
    }

    cache.set(cache_key, response_payload, 3600)
    return Response(response_payload, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_student_recommendations(request, student_id):
    """
    GET /api/v1/dashboard/student/{id}/recommendations/
    """
    student = get_object_or_404(Student, id=student_id)
    user = request.user

    # Strict Security Enforcements
    is_staff = hasattr(user, 'staff_profile') and user.staff_profile and user.staff_profile.college == student.college
    is_student_self = student.user == user
    if not (is_student_self or is_staff or user.is_superuser):
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    profile = StudentProfile.objects.filter(student=student).first()
    if not profile:
        return Response({"recommendations": []}, status=status.HTTP_200_OK)

    # 1. Retrieve config thresholds from settings
    p1_threshold = getattr(settings, 'RECOMMENDATION_P1_THRESHOLD', 5.0)
    p2_threshold = getattr(settings, 'RECOMMENDATION_P2_THRESHOLD', 2.0)

    # 2. Collect variables
    concept_mastery = profile.concept_mastery or {}
    recurring_mistakes = profile.recurring_mistakes or {}
    stale_concepts = profile.stale_concepts or {}
    concept_last_tested = profile.concept_last_tested or {}
    now = timezone.now()

    recommendations_list = []
    for concept in concept_mastery.keys():
        weakness_frequency = recurring_mistakes.get(concept, 0)
        stale_val = 1 if stale_concepts.get(concept, False) else 0

        # Recency val: days inactive
        last_tested_str = concept_last_tested.get(concept)
        if last_tested_str:
            try:
                from datetime import datetime
                last_tested_dt = datetime.fromisoformat(last_tested_str)
                if timezone.is_naive(last_tested_dt):
                    last_tested_dt = timezone.make_aware(last_tested_dt)
                days_inactive = (now - last_tested_dt).days
            except Exception:
                days_inactive = 30
        else:
            days_inactive = 30
        recency_val = min(days_inactive, 30)

        # Concept Importance: number of questions in system
        concept_importance = TutorQuestion.objects.filter(company_pack__company_name=concept).count()

        # Normalize inputs on a 0-10 scale
        weakness_frequency_score = min(float(weakness_frequency) * 3.5, 10.0)
        concept_importance_score = min(float(concept_importance), 10.0)
        stale_score = float(stale_val) * 10.0

        # Formula: 0.6 * weakness_frequency_score + 0.3 * concept_importance_score + 0.1 * stale_score
        rec_score = (weakness_frequency_score * 0.6) + (concept_importance_score * 0.3) + (stale_score * 0.1)

        # Map Priority and Impact Tiers
        if rec_score >= p1_threshold:
            priority = "P1"
            impact = "HIGH"
        elif rec_score >= p2_threshold:
            priority = "P2"
            impact = "MEDIUM"
        else:
            priority = "P3"
            impact = "LOW"

        # Formulate reason
        reasons = []
        if weakness_frequency > 1:
            reasons.append("Frequently answered incorrectly")
        if concept in (profile.weak_concepts or []):
            reasons.append("Recently identified as a weakness")
        if stale_val == 1:
            reasons.append("Not practiced recently")
        if concept_importance > 0:
            reasons.append("Appears in company interview packs")
        if not reasons:
            reasons.append("General practice recommended")

        recommendations_list.append({
            "concept": concept,
            "priority": priority,
            "impact": impact,
            "reasons": reasons
        })

    # Sort descending by priority score (high to low priority)
    recommendations_list = sorted(recommendations_list, key=lambda x: x["priority"])[:3]
    return Response({"recommendations": recommendations_list}, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_student_timeline(request, student_id):
    """
    GET /api/v1/dashboard/student/{id}/timeline/
    """
    student = get_object_or_404(Student, id=student_id)
    user = request.user

    # Strict Security Enforcements
    is_staff = hasattr(user, 'staff_profile') and user.staff_profile and user.staff_profile.college == student.college
    is_student_self = student.user == user
    if not (is_student_self or is_staff or user.is_superuser):
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    snapshots = StudentProfileSnapshot.objects.filter(student=student).order_by('generated_at')
    timeline_data = []
    for snap in snapshots:
        timeline_data.append({
            "date": snap.generated_at.date().isoformat(),
            "pri": int(snap.readiness_index)
        })

    return Response(timeline_data, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_cohort_recommendations(request):
    """
    GET /api/v1/dashboard/cohort/recommendations/
    """
    user = request.user
    if not (user.is_staff or user.is_superuser):
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    college = get_user_college(user)
    if not college:
        return Response(
            {"success": False, "error": {"code": "NO_COLLEGE", "message": "No college associated with this staff user."}},
            status=status.HTTP_400_BAD_REQUEST
        )

    # Aggregate recurring mistakes across the college
    profiles = StudentProfile.objects.filter(college=college)
    concept_failures = {}
    
    for p in profiles:
        recurring_mistakes = p.recurring_mistakes or {}
        for concept, count in recurring_mistakes.items():
            if count > 0:
                concept_failures[concept] = concept_failures.get(concept, 0) + 1

    sorted_cohort_mistakes = sorted(concept_failures.items(), key=lambda x: x[1], reverse=True)[:3]
    
    recommended_topics = []
    for concept, count in sorted_cohort_mistakes:
        recommended_topics.append({
            "concept": concept,
            "affected_students": count
        })

    return Response({"top_training_topics": recommended_topics}, status=status.HTTP_200_OK)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_admin_dashboard(request):
    """
    GET /api/v1/dashboard/admin/
    """
    if not request.user.is_superuser:
        return Response(
            {"success": False, "error": {"code": "UNAUTHORIZED", "message": "Access Denied."}},
            status=status.HTTP_403_FORBIDDEN
        )

    from django.db import connection
    from tutor.models import AsyncJob
    
    import time
    
    # Measure database health & latency
    start_db = time.perf_counter()
    try:
        connection.ensure_connection()
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        db_status = "healthy"
        db_latency = round((time.perf_counter() - start_db) * 1000.0, 1)
    except Exception:
        db_status = "unhealthy"
        db_latency = -1.0

    # Measure Redis health & latency
    start_redis = time.perf_counter()
    try:
        from django_redis import get_redis_connection
        redis_conn = get_redis_connection("default")
        redis_conn.ping()
        redis_status = "healthy"
        redis_latency = round((time.perf_counter() - start_redis) * 1000.0, 1)
    except Exception:
        redis_status = "unhealthy"
        redis_latency = -1.0

    # Fetch Celery Queue Depth
    celery_queue_depth = 0
    try:
        from django_redis import get_redis_connection
        redis_conn = get_redis_connection("default")
        for queue in ["evaluation_queue", "tts_queue", "celery"]:
            celery_queue_depth += redis_conn.llen(queue)
    except Exception:
        pass

    total_students = Student.objects.count()
    from django.utils import timezone
    from datetime import timedelta
    active_students = Student.objects.filter(
        sessions__created_at__gte=timezone.now() - timedelta(days=7)
    ).distinct().count()

    completed_jobs = AsyncJob.objects.filter(status='completed', duration_ms__isnull=False)
    if completed_jobs.exists():
        avg_duration = completed_jobs.aggregate(avg_dur=Avg('duration_ms'))['avg_dur'] / 1000.0
    else:
        jobs = AsyncJob.objects.filter(status='completed')
        durations = []
        for job in jobs:
            durations.append((job.updated_at - job.created_at).total_seconds())
        avg_duration = sum(durations) / len(durations) if durations else 2.5
    
    stt_latency = round(avg_duration * 0.40, 2)
    evaluation_latency = round(avg_duration * 0.60, 2)

    return Response({
        "active_students": active_students,
        "interviews_completed": TutorInterviewSession.objects.filter(status='completed').count(),
        "average_pri": round(float(StudentProfile.objects.aggregate(avg_pri=Avg('readiness_index'))['avg_pri'] or 0.0), 1),
        "system_health": {
            "database": db_status,
            "database_latency_ms": db_latency,
            "redis": redis_status,
            "redis_latency_ms": redis_latency,
            "celery_queue_depth": celery_queue_depth
        },
        "stt_latency_seconds": stt_latency,
        "evaluation_latency_seconds": evaluation_latency
    }, status=status.HTTP_200_OK)

from django.http import JsonResponse

@api_view(['GET'])
@permission_classes([AllowAny])
def health_live(request):
    """
    GET /health/live/
    Liveness probe: returns 200 OK as long as the Django process is alive.
    """
    return JsonResponse({"status": "ok"}, status=200)

@api_view(['GET'])
@permission_classes([AllowAny])
def health_ready(request):
    """
    GET /health/ready/
    Readiness probe: checks database and Redis connectivity.
    """
    # 1. Check database
    try:
        from django.db import connection
        connection.ensure_connection()
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        db_status = "healthy"
    except Exception:
        db_status = "unhealthy"

    # 2. Check Redis
    try:
        from django_redis import get_redis_connection
        redis_conn = get_redis_connection("default")
        redis_conn.ping()
        redis_status = "healthy"
    except Exception:
        redis_status = "unhealthy"

    overall_healthy = (db_status == "healthy" and redis_status == "healthy")
    status_code = 200 if overall_healthy else 503

    return JsonResponse({
        "status": "ready" if overall_healthy else "service_unavailable",
        "database": db_status,
        "redis": redis_status
    }, status=status_code)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_company_packs(request):
    """
    GET /api/v1/interview/packs/
    Returns deduplicated active CompanyPacks with real DB question counts & category breakdowns.
    """
    from django.db.models import Count
    student = _get_or_create_student(request.user)

    packs = (
        CompanyPack.objects
        .filter(college=student.college, is_active=True)
        .order_by('company_name', '-version', '-id')
    )

    seen_names = {}
    for p in packs:
        key = p.company_name.strip().lower()
        q_count = TutorQuestion.objects.filter(company_pack=p, is_active=True).count()
        # Prefer pack with questions (or latest version if tied)
        if key not in seen_names or (seen_names[key]["question_count"] == 0 and q_count > 0):
            cats = dict(
                TutorQuestion.objects
                .filter(company_pack=p, is_active=True)
                .values_list('category')
                .annotate(c=Count('id'))
            )
            seen_names[key] = {
                "id": p.id,
                "company_name": p.company_name,
                "description": p.description or f"Interview questions for {p.company_name}.",
                "version": p.version,
                "refresh_date": p.refresh_date.isoformat() if p.refresh_date else None,
                "question_count": q_count,
                "estimated_minutes": max(5, q_count * 4),
                "categories": cats,
            }

    return Response(list(seen_names.values()), status=status.HTTP_200_OK)
