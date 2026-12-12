"""Pure lesson rules. The caller persists one state per learner and lexical item."""
from dataclasses import dataclass, replace
from enum import IntEnum
from unicodedata import normalize


class Step(IntEnum):
    SEE = 0
    HEAR = 1
    UNDERSTAND = 2
    REPEAT = 3
    USE = 4
    QUIZ = 5


@dataclass(frozen=True)
class Progress:
    next_step: Step = Step.SEE
    misses: int = 0
    mastered: bool = False


def teach(state: Progress, completed: Step) -> Progress:
    if completed == Step.QUIZ or completed != state.next_step:
        raise ValueError("Complete the current teaching step first")
    return replace(state, next_step=Step(completed + 1))


def score(state: Progress, submitted: str, accepted: tuple[str, ...]) -> Progress:
    if state.next_step != Step.QUIZ:
        raise ValueError("Teach the item first")
    if state.mastered:
        return state
    def canonical(value: str) -> str:
        return " ".join(normalize("NFC", value).casefold().split())
    answer = canonical(submitted)
    if answer and any(answer == canonical(key) for key in accepted):
        return replace(state, mastered=True)
    return replace(state, misses=state.misses + 1)
