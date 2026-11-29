"""Pedagogical profiles are passed only by the authorized main backend."""
from typing import Literal

Profile = Literal["GUIDED", "ACADEMIC"]
PROFILE_LIMITS = {
    "GUIDED": {"key_points": 3, "flashcards": 5},
    "ACADEMIC": {"key_points": 5, "flashcards": 8},
}
