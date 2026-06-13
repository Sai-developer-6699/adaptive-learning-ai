import os
import torch
import logging
import math
from faster_whisper import WhisperModel

logger = logging.getLogger(__name__)

class STTService:
    _instance = None
    _model = None

    def __new__(cls, *args, **kwargs):
        if not cls._instance:
            cls._instance = super(STTService, cls).__new__(cls, *args, **kwargs)
        return cls._instance

    def __init__(self):
        if self._model is None:
            self._initialize_model()

    def _initialize_model(self):
        model_size = "small.en"
        device = "cuda" if torch.cuda.is_available() else "cpu"
        
        # int8_float16 is supported on CUDA, on CPU use int8
        compute_type = "int8_float16" if device == "cuda" else "int8"
        
        logger.info(f"Initializing STTService with faster-whisper model '{model_size}' on '{device}' (compute_type: {compute_type})...")
        try:
            self._model = WhisperModel(
                model_size,
                device=device,
                compute_type=compute_type
            )
            logger.info("STTService WhisperModel initialized successfully.")
        except Exception as e:
            logger.error(f"Failed to initialize STTService WhisperModel: {e}. Retrying on CPU with int8.")
            try:
                self._model = WhisperModel(
                    model_size,
                    device="cpu",
                    compute_type="int8"
                )
                logger.info("STTService WhisperModel initialized successfully on CPU.")
            except Exception as e_cpu:
                logger.critical(f"Failed to initialize STTService WhisperModel on CPU: {e_cpu}")
                raise e_cpu

    def transcribe(self, file_path: str) -> dict:
        """
        Transcribes the given audio file using the cached Whisper model.
        Returns:
            {
                "text": str,
                "transcription_confidence": float,
                "segments": list
            }
        """
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"Audio file not found: {file_path}")

        logger.info(f"Transcribing file: {file_path}")
        segments, info = self._model.transcribe(file_path, beam_size=5)
        
        transcript_segments = list(segments)
        full_text = " ".join([segment.text for segment in transcript_segments]).strip()
        
        # Calculate transcription_confidence as the average segment probability/confidence
        confidences = [segment.avg_logprob for segment in transcript_segments if hasattr(segment, 'avg_logprob')]
        # Whisper segment avg_logprob is log probability. We convert to exp(avg_logprob) to get actual probability/confidence.
        probs = []
        for c in confidences:
            try:
                probs.append(min(1.0, math.exp(c)))
            except OverflowError:
                probs.append(0.0)
                
        avg_confidence = (sum(probs) / len(probs)) if probs else 1.0
        
        logger.info(f"Transcription completed. Length: {len(full_text)} chars. Confidence: {avg_confidence:.2f}")
        return {
            "text": full_text,
            "transcription_confidence": avg_confidence,
            "segments": [
                {
                    "start": s.start,
                    "end": s.end,
                    "text": s.text.strip(),
                    "probability": min(1.0, math.exp(s.avg_logprob)) if hasattr(s, 'avg_logprob') else 1.0
                } for s in transcript_segments
            ]
        }

# Module-level singleton instance
stt_service = STTService()
