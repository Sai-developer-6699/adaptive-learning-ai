import os
import subprocess
import logging
import wave
import struct
import math
import requests

logger = logging.getLogger(__name__)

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
            # Use the fast, low-cost eleven_monolingual_v1 model
            payload = {
                "text": text,
                "model_id": "eleven_monolingual_v1",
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

    def generate_speech(self, text: str, output_path: str) -> str:
        """
        Synthesizes the given text to an audio file.
        Order of priority:
          1. ElevenLabs API (if ELEVENLABS_API_KEY is configured).
          2. Local Piper binary (fallback).
          3. Sine-wave placeholder (offline fallback).
        """
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        
        # ── 1. ElevenLabs TTS Path ──
        api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
        voice_id = os.getenv("ELEVENLABS_VOICE_ID", "ookcfIYgQDpBT5ueX6gr").strip()
        
        if api_key:
            success = self.generate_speech_elevenlabs(text, voice_id, api_key, output_path)
            if success:
                return output_path
            logger.warning("ElevenLabs TTS failed. Falling back to local synthesis...")

        # ── 2. Local Piper Fallback Path ──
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
                    return output_path
                else:
                    logger.error(f"Piper failed with code {process.returncode}: {stderr}")
            except Exception as e:
                logger.error(f"Failed to execute Piper subprocess: {e}")
        else:
            logger.warning(f"Piper binary or model not found. Using placeholder WAV fallback.")

        # ── 3. Sine Wave Offline Fallback Path ──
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
