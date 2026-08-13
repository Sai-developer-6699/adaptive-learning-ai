import io
import os
import subprocess
import logging
import wave
import struct
import math
import requests

logger = logging.getLogger(__name__)

ORPHEUS_MAX_CHARS = 200


def _chunk_text_for_orpheus(text: str, max_chars: int = ORPHEUS_MAX_CHARS) -> list[str]:
    """Split text into chunks of at most max_chars on word boundaries."""
    cleaned = " ".join((text or "").split())
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks = []
    remaining = cleaned
    while len(remaining) > max_chars:
        split_at = remaining.rfind(" ", 0, max_chars + 1)
        if split_at <= 0:
            split_at = max_chars
        chunks.append(remaining[:split_at].strip())
        remaining = remaining[split_at:].strip()
    if remaining:
        chunks.append(remaining)
    return chunks


class TTSService:
    _instance = None

    def __new__(cls, *args, **kwargs):
        if not cls._instance:
            cls._instance = super(TTSService, cls).__new__(cls, *args, **kwargs)
        return cls._instance

    def is_piper_available(self) -> bool:
        """
        Checks if the Piper binary and model are present on the system.
        """
        piper_bin = os.getenv("PIPER_BINARY_PATH", "bin/piper/piper.exe")
        piper_model = os.getenv("PIPER_MODEL_PATH", "bin/piper/en_US-lessac-medium.onnx")
        
        if not os.path.exists(piper_bin) and not piper_bin.endswith(".exe"):
            piper_bin = "piper"
            
        # If piper is in path or files exist
        if piper_bin == "piper":
            return os.path.exists(piper_model)
        return os.path.exists(piper_bin) and os.path.exists(piper_model)

    def _get_voice_groq_key(self) -> str:
        """Return the Groq API key dedicated to voice generation (GROQ_API_KEY_2 first)."""
        return (
            os.getenv("GROQ_API_KEY_2", "").strip()
            or os.getenv("GROQ_API_KEY", "").strip()
        )

    def is_tts_available(self) -> bool:
        """Return True if any real TTS backend (Groq Orpheus, ElevenLabs, or Piper) is configured."""
        has_groq = bool(self._get_voice_groq_key())
        has_elevenlabs = bool(os.getenv("ELEVENLABS_API_KEY", "").strip())
        return has_groq or has_elevenlabs or self.is_piper_available()

    def generate_speech_groq_orpheus(
        self,
        text: str,
        output_path: str,
        voice: str | None = None,
        api_key: str | None = None,
    ) -> bool:
        """
        Calls Groq Orpheus TTS API (`canopylabs/orpheus-v1-english`) to generate WAV speech.
        Uses GROQ_API_KEY_2 by default so voice generation has a dedicated key.
        Automatically chunks text > 200 characters and concatenates WAV frames.
        """
        api_key = (api_key or self._get_voice_groq_key()).strip()
        if not api_key:
            return False

        voice = (voice or os.getenv("GROQ_TTS_VOICE", "daniel")).strip() or "daniel"
        model = os.getenv("GROQ_TTS_MODEL", "canopylabs/orpheus-v1-english").strip()
        chunks = _chunk_text_for_orpheus(text, ORPHEUS_MAX_CHARS)
        if not chunks:
            return False

        url = "https://api.groq.com/openai/v1/audio/speech"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }

        try:
            os.makedirs(os.path.dirname(output_path), exist_ok=True)
            wav_meta = None
            frames = []
            for chunk in chunks:
                payload = {
                    "model": model,
                    "voice": voice,
                    "input": chunk,
                    "response_format": "wav",
                }
                response = requests.post(url, json=payload, headers=headers, timeout=20)
                if response.status_code != 200:
                    logger.warning(f"Groq Orpheus TTS chunk failed ({response.status_code}): {response.text[:300]}")
                    return False
                with wave.open(io.BytesIO(response.content), "rb") as w:
                    if wav_meta is None:
                        # Orpheus streams WAV with nframes=2147483647; rebuild clean PCM header.
                        wav_meta = (w.getnchannels(), w.getsampwidth(), w.getframerate())
                    frames.append(w.readframes(w.getnframes()))

            with wave.open(output_path, "wb") as out_wav:
                out_wav.setnchannels(wav_meta[0])
                out_wav.setsampwidth(wav_meta[1])
                out_wav.setframerate(wav_meta[2])
                for chunk_frames in frames:
                    out_wav.writeframes(chunk_frames)
            logger.info(f"Groq Orpheus TTS generated successfully ({voice}, {len(chunks)} chunks): {output_path}")
            return True
        except Exception as e:
            logger.warning(f"Groq Orpheus TTS exception: {e}")
            return False

    def generate_speech_elevenlabs(self, text: str, voice_id: str, api_key: str, output_path: str) -> bool:
        """
        Calls ElevenLabs TTS API to generate speech.
        """
        try:
            url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
            headers = {
                "Accept": "audio/mpeg",
                "Content-Type": "application/json",
                "xi-api-key": api_key
            }
            payload = {
                "text": text,
                "model_id": "eleven_flash_v2_5",
                "voice_settings": {
                    "stability": 0.5,
                    "similarity_boost": 0.75
                }
            }
            logger.info(f"Generating TTS using ElevenLabs with voice ID: {voice_id}")
            response = requests.post(url, json=payload, headers=headers, timeout=20)
            
            if response.status_code == 200:
                with open(output_path, "wb") as f:
                    f.write(response.content)
                logger.info(f"ElevenLabs TTS generated successfully: {output_path}")
                return True
            else:
                logger.error(f"ElevenLabs API failed with status {response.status_code}: {response.text}")
                return False
        except Exception as e:
            logger.error(f"ElevenLabs API exception: {e}")
            return False

    def generate_real_speech(self, text: str, output_path: str) -> bool:
        """
        Synthesizes speech using real TTS backends only (no sine-wave placeholder).
        Order of priority:
          1. Groq Orpheus TTS (`canopylabs/orpheus-v1-english`, male voice `daniel` by default).
          2. ElevenLabs API (if ELEVENLABS_API_KEY is configured).
          3. Local Piper binary (fallback).
        """
        os.makedirs(os.path.dirname(output_path), exist_ok=True)

        # ── 1. Groq Orpheus TTS Path (English male voice: daniel, dedicated GROQ_API_KEY_2) ──
        groq_key = self._get_voice_groq_key()
        tts_voice = os.getenv("GROQ_TTS_VOICE", "daniel").strip() or "daniel"
        if groq_key and self.generate_speech_groq_orpheus(text, output_path, voice=tts_voice, api_key=groq_key):
            return True

        # ── 2. ElevenLabs TTS Path ──
        api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
        voice_id = os.getenv("ELEVENLABS_VOICE_ID", "ookcfIYgQDpBT5ueX6gr").strip()

        if api_key:
            success = self.generate_speech_elevenlabs(text, voice_id, api_key, output_path)
            if success:
                return True
            logger.warning("ElevenLabs TTS failed. Falling back to local synthesis...")

        # ── 3. Local Piper Fallback Path ──
        piper_bin = os.getenv("PIPER_BINARY_PATH", "bin/piper/piper.exe")
        piper_model = os.getenv("PIPER_MODEL_PATH", "bin/piper/en_US-lessac-medium.onnx")
        
        if not os.path.exists(piper_bin) and not piper_bin.endswith(".exe"):
            piper_bin = "piper"  # assume in path
            
        if os.path.exists(piper_bin) and os.path.exists(piper_model):
            logger.info(f"Generating TTS using Piper fallback: '{text}' -> {output_path}")
            try:
                process = subprocess.Popen(
                    [piper_bin, "--model", piper_model, "--output_file", output_path],
                    stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True
                )
                stdout, stderr = process.communicate(input=text)
                
                if process.returncode == 0 and os.path.exists(output_path):
                    logger.info("Piper TTS generated successfully.")
                    return True
                else:
                    logger.error(f"Piper failed with code {process.returncode}: {stderr}")
            except Exception as e:
                logger.error(f"Failed to execute Piper subprocess: {e}")
        else:
            logger.warning("Piper binary or model not found.")

        return False

    def generate_speech(self, text: str, output_path: str) -> str:
        """
        Synthesizes the given text to an audio file.
        Order of priority:
          1. Groq Orpheus TTS (`canopylabs/orpheus-v1-english`, voice `hannah`).
          2. ElevenLabs API (if ELEVENLABS_API_KEY is configured).
          3. Local Piper binary (fallback).
          4. Sine-wave placeholder (offline fallback).
        """
        if self.generate_real_speech(text, output_path):
            return output_path

        # ── 4. Sine Wave Offline Fallback Path ──
        try:
            self._generate_placeholder_wav(output_path)
            logger.info(f"Generated placeholder WAV at: {output_path}")
            return output_path
        except Exception as e:
            logger.critical(f"Failed to generate placeholder WAV: {e}")
            raise e

    def _generate_placeholder_wav(self, file_path: str, duration_seconds: float = 2.0):
        sample_rate = 16000
        num_samples = int(sample_rate * duration_seconds)
        
        with wave.open(file_path, "wb") as wav_file:
            # Mono, 2 bytes per sample (16-bit), 16000 Hz
            wav_file.setparams((1, 2, sample_rate, num_samples, "NONE", "not compressed"))
            
            # Write a simple sine wave tone (440 Hz)
            frequency = 440.0
            for i in range(num_samples):
                value = int(16384.0 * math.sin(2.0 * math.pi * frequency * i / sample_rate))
                data = struct.pack("<h", value)
                wav_file.writeframesraw(data)

# Module-level singleton instance
tts_service = TTSService()
