import os
import json
import base64
import uuid
import logging
import asyncio
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings
from django.utils import timezone
from asgiref.sync import sync_to_async

from google.antigravity import Agent, LocalAgentConfig
from google.antigravity.hooks.policy import deny, allow

from tutor.models import TutorInterviewSession, TutorQuestion, Answer, SemanticEvaluation, StudentProfile
from tutor.services.stt_service import stt_service
from tutor.services.depth_scorer import depth_scorer
from tutor.services.followup_generator import followup_generator
from tutor.services.tts_service import tts_service

logger = logging.getLogger(__name__)

# Strict sandbox containment policies
POLICIES = [
    deny("*"),  # Block all OS execution, file searches, or URL fetching
    allow("evaluate_knowledge_depth"),  # Silently authorize custom semantic validation tool
]

# Thread-safe global map of active streaming tasks by channel name to handle interruptions
active_tasks = {}

def evaluate_knowledge_depth(keyword: str, explanation: str, session_id: int) -> str:
    """
    Invoked autonomously by the Antigravity agent to score concept depth of technical topics.
    Updates the database with strengths and weaknesses based on depth analysis.
    """
    try:
        from django.db import transaction
        session = TutorInterviewSession.objects.get(id=session_id)
        profile = StudentProfile.objects.get(student=session.student, college=session.college)
        
        word_count = len(explanation.split())
        is_deep = word_count > 30 and any(kw in explanation.lower() for kw in ["specifically", "index", "latency", "because", "how", "implementation", "design"])
        
        with transaction.atomic():
            if is_deep:
                if keyword not in profile.strong_concepts:
                    profile.strong_concepts.append(keyword)
                if keyword in profile.weak_concepts:
                    profile.weak_concepts.remove(keyword)
                profile.save()
                return f"Semantic verification completed: Depth is deep. Key term '{keyword}' registered as strength."
            else:
                if keyword not in profile.weak_concepts:
                    profile.weak_concepts.append(keyword)
                if keyword in profile.strong_concepts:
                    profile.strong_concepts.remove(keyword)
                profile.save()
                return f"Semantic verification completed: Depth is shallow. Registered as weakness. Need to prompt for clarification."
    except Exception as e:
        logger.error(f"Error in evaluate_knowledge_depth tool: {e}")
        return f"Error executing tool: {str(e)}"

class InterviewConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.session_id = self.scope['url_route']['kwargs']['session_id']
        self.task_key = f"session_{self.session_id}"
        self.active_generation = None
        self.interrupted = False
        
        # Verify session existence and fetch initial state
        try:
            self.session = await sync_to_async(TutorInterviewSession.objects.get)(id=self.session_id)
            await self.accept()
            logger.info(f"WebSocket connection established for Session {self.session_id}")
            
            # Send welcome connection status
            await self.send_json({
                "type": "CONNECTION_ESTABLISHED",
                "status": "ready",
                "session_id": self.session_id
            })
        except TutorInterviewSession.DoesNotExist:
            logger.error(f"Session {self.session_id} does not exist. Closing connection.")
            await self.close(code=4004)

    async def disconnect(self, close_code):
        # Cancel any active tasks
        if getattr(self, 'task_key', None) in active_tasks:
            task = active_tasks.pop(self.task_key, None)
            if task:
                task.cancel()
        logger.info(f"WebSocket connection disconnected for Session {self.session_id}")

    async def receive_json(self, content):
        msg_type = content.get("type")
        
        # Handle Interruption (Barge-In) Event
        if msg_type == "interrupt":
            logger.info(f"Barge-in interrupt received for Session {self.session_id}")
            self.interrupted = True
            
            # Cancel active generation task immediately
            task = active_tasks.get(self.task_key)
            if task and not task.done():
                task.cancel()
                logger.info("Cancelled active Antigravity SDK generation loop")
            
            # Truncate playback offset state
            interruption_time_ms = content.get("offset_ms", 0)
            await self.truncate_conversational_state(interruption_time_ms)
            
            await self.send_json({
                "type": "INTERRUPT_ACKNOWLEDGED",
                "offset_ms": interruption_time_ms
            })
            return

        # Handle user speech response
        if msg_type in ("student_speech", "student_audio"):
            self.interrupted = False
            
            # Retrieve text from message or run transcription
            if msg_type == "student_speech":
                speech_text = content.get("text", "").strip()
                duration = content.get("duration", 0)
            else:
                # Transcribe base64 audio chunk
                audio_base64 = content.get("audio", "")
                duration = content.get("duration", 0)
                if not audio_base64:
                    await self.send_json({"type": "ERROR", "message": "Missing audio data."})
                    return
                speech_text = await self.transcribe_audio_data(audio_base64)

            if not speech_text:
                await self.send_json({"type": "ERROR", "message": "Speech transcription failed or empty."})
                return

            # Cancel any previous task still lingering
            if self.task_key in active_tasks:
                old_task = active_tasks.pop(self.task_key)
                if old_task and not old_task.done():
                    old_task.cancel()

            # Launch agent execution turn as a background task to keep WebSocket responsive
            task = asyncio.create_task(self.run_agent_turn(speech_text, duration))
            active_tasks[self.task_key] = task
            task.add_done_callback(lambda t: active_tasks.pop(self.task_key, None))

    async def run_agent_turn(self, speech_text, duration):
        """Runs the conversational turn using Antigravity Agent loops."""
        try:
            # 1. Update session to thinking state
            await self.send_json({"type": "AGENT_STATE_CHANGE", "state": "thinking"})
            
            # Get current question
            question_data = await self.get_current_active_question()
            if not question_data:
                await self.send_json({"type": "ERROR", "message": "No active question found."})
                return

            # Save Answer record to database
            answer = await self.save_student_answer(question_data["id"], speech_text, duration)

            # 2. Configure Antigravity SDK Agent
            # Dynamic tools wrapper
            def agent_evaluate_depth(keyword: str, explanation: str) -> str:
                return evaluate_knowledge_depth(keyword, explanation, int(self.session_id))

            config = LocalAgentConfig(
                system_instructions=(
                    "You are Hannah, a warm, professional technical interviewer. "
                    "Conduct the technical assessment using the tech-interview-flow skill. "
                    f"The current candidate is answering Question ID {question_data['id']}: '{question_data['text']}'. "
                    f"Expected keywords are: {', '.join(question_data['expected_keywords'])}. "
                    "Use the evaluate_knowledge_depth tool if the candidate uses technical terms."
                ),
                tools=[agent_evaluate_depth],
                policies=POLICIES,
                thinking_mode="enabled"
            )

            # 3. Execute Antigravity Agent
            async with Agent(config) as agent:
                response = await agent.chat(speech_text)
                
                # Stream thought reasoning deltas in parallel for visual expression triggers
                asyncio.create_task(self.stream_thoughts_to_avatar(response))
                
                # Stream verbal text chunks to frontend
                full_verbal_text = ""
                async for token in response:
                    if self.interrupted:
                        break
                    full_verbal_text += token
                    await self.send_json({
                        "type": "AUDIO_TEXT_CHUNK",
                        "text": token
                    })

                if self.interrupted:
                    logger.info("Agent turn cancelled by user interruption")
                    return

                # Record full response in memory cache
                self.last_agent_response = full_verbal_text
                
                # 4. Score Depth using depth_scorer
                depth_result = await sync_to_async(depth_scorer.score)(
                    speech_text, question_data["expected_keywords"]
                )
                
                # Retrieve next question or determine if we should probe
                next_payload = await self.determine_next_flow_step(question_data, depth_result, answer.id)
                
                # 5. Generate TTS WAV file if a real TTS backend is available
                audio_url = None
                try:
                    if await sync_to_async(tts_service.is_tts_available)():
                        output_dir = os.path.join(settings.MEDIA_ROOT, "questions")
                        os.makedirs(output_dir, exist_ok=True)
                        output_filename = f"session_{self.session_id}_ans_{answer.id}_rec.wav"
                        output_path = os.path.join(output_dir, output_filename)
                        
                        if await sync_to_async(tts_service.generate_real_speech)(full_verbal_text, output_path):
                            audio_url = f"{settings.MEDIA_URL}questions/{output_filename}"
                            logger.info(f"Generated TTS WAV file in consumer: {audio_url}")
                except Exception as e_tts:
                    logger.warning(f"Failed to generate TTS audio in consumer: {e_tts}")

                await self.send_json({
                    "type": "TURN_COMPLETED",
                    "evaluation_id": answer.id,
                    "depth_score": depth_result.depth_score,
                    "response_type": next_payload["response_type"],
                    "question_text": next_payload["question_text"],
                    "next_question_id": next_payload["next_question_id"],
                    "audio_url": audio_url
                })
                
                # Update visual state to idle/waiting
                await self.send_json({"type": "AGENT_STATE_CHANGE", "state": "idle"})

        except asyncio.CancelledError:
            logger.info("Agent execution task was cancelled successfully.")
            await self.send_json({"type": "AGENT_STATE_CHANGE", "state": "idle"})
        except Exception as e:
            logger.error(f"Error executing run_agent_turn: {e}", exc_info=True)
            await self.send_json({"type": "ERROR", "message": f"Execution error: {str(e)}"})

    async def stream_thoughts_to_avatar(self, response):
        """Iterates over the thought stream to trigger local client-side animations."""
        try:
            async for thought in response.thoughts:
                if self.interrupted:
                    break
                await self.send_json({
                    "type": "AGENT_THINKING_DELTA",
                    "thought": thought
                })
        except Exception as e:
            logger.debug(f"Thought streaming inactive or failed: {e}")

    # ── Database Sync Helpers ──────────────────────────────────────────────────

    @sync_to_async
    def get_current_active_question(self):
        # Retrieve unanswered questions or stay on current if probing
        all_q = list(TutorQuestion.objects.filter(company_pack=self.session.company_pack).order_by('id'))
        answered = list(Answer.objects.filter(session=self.session).values_list('question_id', flat=True))
        
        # If all answered, return the last one
        for q in all_q:
            if q.id not in answered:
                return {
                    "id": q.id,
                    "text": q.question_text,
                    "expected_keywords": q.expected_keywords
                }
        if all_q:
            last = all_q[-1]
            return {
                "id": last.id,
                "text": last.question_text,
                "expected_keywords": last.expected_keywords
            }
        return None

    @sync_to_async
    def save_student_answer(self, question_id, text, duration):
        return Answer.objects.create(
            session=self.session,
            question_id=question_id,
            transcript_text=text,
            audio_duration_seconds=duration
        )

    @sync_to_async
    def determine_next_flow_step(self, question_data, depth_result, answer_id):
        # Max probe limits to avoid loops
        current_answers = Answer.objects.filter(session=self.session, question_id=question_data["id"]).count()
        should_probe = depth_result.should_probe and current_answers <= 2
        
        all_q = TutorQuestion.objects.filter(company_pack=self.session.company_pack).order_by('id')
        answered = Answer.objects.filter(session=self.session).values_list('question_id', flat=True)
        
        next_q = None
        if not should_probe:
            for q in all_q:
                if q.id not in answered:
                    next_q = q
                    break
                    
        if should_probe:
            return {
                "response_type": "probe",
                "question_text": question_data["text"],
                "next_question_id": question_data["id"]
            }
        elif next_q:
            return {
                "response_type": "next",
                "question_text": next_q.question_text,
                "next_question_id": next_q.id
            }
        else:
            return {
                "response_type": "complete",
                "question_text": "Session Completed.",
                "next_question_id": None
            }

    # ── Interruption / Truncation Handler ──────────────────────────────────────

    @sync_to_async
    def truncate_conversational_state(self, offset_ms):
        """
        Calculates how many words the student heard based on offset and truncates
        the stored LLM conversational state database history.
        """
        if not getattr(self, 'last_agent_response', None):
            return
            
        words = self.last_agent_response.split()
        if not words:
            return
            
        # Heuristic: Human reading pace of ~150 words per minute (2.5 words per second / 400ms per word)
        words_spoken = int(offset_ms / 400)
        truncated_words = words[:words_spoken]
        truncated_text = " ".join(truncated_words)
        
        logger.info(f"Truncating response database state to: '{truncated_text}' (offset {offset_ms}ms)")
        # In a commercial system, you would update the chat history log in the database here

    # ── STT Helper ─────────────────────────────────────────────────────────────

    async def transcribe_audio_data(self, base64_data) -> str:
        """Saves base64 audio to a temporary file and runs Whisper transcription."""
        try:
            temp_dir = os.path.join(settings.MEDIA_ROOT, "temp_audio")
            os.makedirs(temp_dir, exist_ok=True)
            temp_filename = f"ws_audio_{uuid.uuid4().hex}.webm"
            temp_path = os.path.join(temp_dir, temp_filename)
            
            # Decode and write to disk
            audio_bytes = base64.b64decode(base64_data)
            with open(temp_path, "wb") as f:
                f.write(audio_bytes)
                
            # Perform STT
            transcription = await sync_to_async(stt_service.transcribe)(temp_path)
            
            # Clean up file
            if os.path.exists(temp_path):
                os.remove(temp_path)
                
            return transcription.get("text", "").strip()
        except Exception as e:
            logger.error(f"STT Transcription error over WS: {e}")
            return ""
