class LLMError(Exception):
    """Base exception for all LLM-related failures."""
    pass

class LLMRateLimitError(LLMError):
    """Raised when token limits, request rate limits (HTTP 429) are encountered."""
    pass

class LLMModelError(LLMError):
    """Raised when an invalid model name is used or a bad model configuration request is sent (HTTP 400)."""
    pass

class LLMResponseParsingError(LLMError):
    """Raised when LLM outputs invalid JSON or lacks required key/value pairs in the response."""
    pass
