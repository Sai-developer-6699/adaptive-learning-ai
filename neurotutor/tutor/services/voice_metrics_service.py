import logging
import re

logger = logging.getLogger(__name__)

class VoiceMetricsService:
    VERSION = "v2"
    FILLER_WORDS = {"um", "uh", "like", "er", "ah", "you know"}

    def analyze(self, transcript_data: dict, duration_seconds: float) -> dict:
        """
        Analyzes the transcribed text and segments to produce voice metrics.
        """
        text = transcript_data.get("text", "")
        segments = transcript_data.get("segments", [])
        transcription_confidence = transcript_data.get("transcription_confidence", 1.0)
        
        # 1. Pace WPM
        word_list = re.findall(r"\b\w+\b", text.lower())
        word_count = len(word_list)
        duration_minutes = (duration_seconds / 60.0) if duration_seconds > 0 else 0.0
        pace_wpm = int(word_count / duration_minutes) if duration_minutes > 0 else 0
        
        # 2. Filler words
        filler_detected = []
        for word in word_list:
            if word in self.FILLER_WORDS:
                filler_detected.append(word)
        
        # Match "you know" separately as it is two words
        text_lower = text.lower()
        you_know_count = len(re.findall(r"\byou know\b", text_lower))
        for _ in range(you_know_count):
            filler_detected.append("you know")
            
        filler_words_count = len(filler_detected)
        
        # 3. Pauses detection using Whisper segment gaps
        pauses = []
        for i in range(len(segments) - 1):
            gap = segments[i+1]["start"] - segments[i]["end"]
            if gap > 1.0: # Pause threshold of 1 second
                pauses.append(gap)
                
        total_pause_duration = sum(pauses)
        
        # 4. Clarity Score (derived from segment probabilities)
        segment_probs = [s["probability"] for s in segments if "probability" in s]
        clarity_score = (sum(segment_probs) / len(segment_probs)) if segment_probs else 1.0
        
        metrics = {
            "voice_metrics_version": self.VERSION,
            "pace_wpm": pace_wpm,
            "filler_words_count": filler_words_count,
            "filler_words_detected": list(set(filler_detected)),
            "pause_duration_seconds": round(total_pause_duration, 2),
            "clarity_score": round(clarity_score, 2),
            "transcription_confidence": round(transcription_confidence, 2)
        }
        logger.info(f"Voice Metrics analyzed (version: {self.VERSION}): {metrics}")
        return metrics

    def compute_voice_score(self, metrics: dict) -> int:
        """
        Communication Score (0-100) per TASK-009 formula.

        Starts at 100, then applies deductions:
        - 5 points per filler word above 3
        - 10 points if average pause duration > 2.0s
        - Pace outside 110-150 WPM target range
        """
        score = 100

        # Filler word deduction: -5 per filler above 3
        filler_count = metrics.get("filler_words_count", 0)
        if filler_count > 3:
            score -= (filler_count - 3) * 5

        # Pause deduction: -10 if avg pause > 2.0s
        pause_duration = float(metrics.get("pause_duration_seconds", 0))
        if pause_duration > 2.0:
            score -= 10

        # Pace deduction: penalize outside 110-150 WPM
        pace = metrics.get("pace_wpm", 130)
        if pace < 90:
            score -= 15
        elif pace < 110:
            score -= 5
        elif pace > 180:
            score -= 15
        elif pace > 150:
            score -= 5

        return max(0, min(100, score))

    def is_low_quality(self, metrics: dict) -> bool:
        """
        Flag audio as low quality if transcription confidence is very low
        or no words were detected (pace = 0).

        When True, voice_score should be set to None (unavailable),
        NOT zero (which would unfairly penalize students with bad mics).
        """
        return (
            metrics.get("transcription_confidence", 1.0) < 0.3
            or metrics.get("pace_wpm", 0) == 0
        )

# Module-level singleton instance
voice_metrics_service = VoiceMetricsService()

