import re

class BehavioralTimelinePlanner:
    """
    BehavioralTimelinePlanner - Plans recruiter animations and non-verbal gestures
    based on sentence context and speech pacing. Decoupled from the frontend.
    """

    @staticmethod
    def generate_timeline(text):
        """
        Parses text, segments it, detects context-aware emotions,
        and plans a list of chronological gesture events.
        """
        # Split text into speech units (by clauses or sentences)
        segments_raw = re.split(r'(?<=[.,?!;])\s+', text.strip())
        segments = [s for s in segments_raw if s]
        
        events = []
        current_time = 0.0
        # Pacing: ~15 characters per second (approx 66ms per character)
        sec_per_char = 0.066

        for idx, seg in enumerate(segments):
            seg_len = len(seg)
            duration = max(1.5, seg_len * sec_per_char)
            
            # 1. Determine Contextual Emotion
            emotion = "neutral"
            lower_seg = seg.lower()
            
            if any(w in lower_seg for w in ["excellent", "very good", "great", "correct", "perfect"]):
                emotion = "approval"
            elif any(w in lower_seg for w in ["however", "but", "nevertheless", "instead"]):
                emotion = "serious"
            elif any(w in lower_seg for w in ["explain", "how", "what", "why", "describe", "design", "elaborate"]):
                emotion = "curious"
            elif any(w in lower_seg for w in ["take your time", "whenever you're ready", "relax"]):
                emotion = "encouraging"
            elif any(w in lower_seg for w in ["hello", "welcome", "hi", "nice to meet"]):
                emotion = "friendly"
                
            # 2. Plan Gestures and Timeline Events for this segment
            # Smile events
            smile_val = 0.2 # default
            if emotion == "approval":
                smile_val = 0.75
            elif emotion == "friendly":
                smile_val = 0.6
            elif emotion == "encouraging":
                smile_val = 0.4
            elif emotion == "curious":
                smile_val = 0.15
            elif emotion == "serious":
                smile_val = 0.0
                
            events.append({
                "time": round(current_time + 0.1, 2),
                "type": "smile",
                "value": smile_val
            })
            
            # Head Tilt / Posture events
            tilt_val = 0.0
            if emotion == "curious":
                tilt_val = 0.07 # tilt left
            elif emotion == "encouraging":
                tilt_val = -0.05 # tilt right
            elif emotion == "serious":
                tilt_val = 0.02
                
            events.append({
                "time": round(current_time + 0.2, 2),
                "type": "tilt",
                "value": tilt_val
            })
            
            # Eyebrow raising/lowering
            eyebrow_val = 0.0
            if emotion == "curious":
                eyebrow_val = 0.6 # raise eyebrows in curiosity
            elif emotion == "serious":
                eyebrow_val = -0.2 # frown slightly
            elif emotion == "approval":
                eyebrow_val = 0.4
                
            events.append({
                "time": round(current_time + 0.3, 2),
                "type": "eyebrows",
                "value": eyebrow_val
            })
            
            # Head nodding
            if emotion == "approval":
                events.append({
                    "time": round(current_time + 0.15, 2),
                    "type": "nod",
                    "value": 1.0 # strong nod
                })
            elif emotion == "friendly" or emotion == "encouraging":
                events.append({
                    "time": round(current_time + 0.4, 2),
                    "type": "nod",
                    "value": 0.5 # soft nod
                })
                
            # Random eye glance away to feel natural
            if idx > 0 and idx % 2 == 0:
                events.append({
                    "time": round(current_time + (duration * 0.4), 2),
                    "type": "gaze",
                    "value": "look_aside"
                })
                events.append({
                    "time": round(current_time + (duration * 0.8), 2),
                    "type": "gaze",
                    "value": "eye_contact"
                })
                
            current_time += duration

        # Return structured timeline payload
        return {
            "segments_count": len(segments),
            "total_estimated_duration": round(current_time, 2),
            "events": sorted(events, key=lambda e: e["time"])
        }

timeline_planner = BehavioralTimelinePlanner()
