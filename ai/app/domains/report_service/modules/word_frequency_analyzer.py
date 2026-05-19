from collections import Counter

from kiwipiepy import Kiwi
from pydantic import BaseModel

from app.core.executors import run_cpu_io

kiwi = Kiwi()

_VALID_POS = {"NNG", "NNP"}


class TopWord(BaseModel):
    word: str
    count: int


class WordFrequencyResult(BaseModel):
    total_words_spoken: int
    top_words: list[TopWord]


def _compute_word_frequency(utterances: list[str]) -> WordFrequencyResult:
    counter: Counter = Counter()

    for utterance in utterances:
        if len(utterance) < 2:
            continue
        tokens = kiwi.tokenize(utterance)
        words = [token.form for token in tokens if token.tag in _VALID_POS]
        counter.update(words)

    total = sum(counter.values())
    top_words = [
        TopWord(word=word, count=count)
        for word, count in counter.most_common(10)
    ]

    return WordFrequencyResult(total_words_spoken=total, top_words=top_words)


async def analyze_word_frequency(utterances: list[str]) -> WordFrequencyResult:
    return await run_cpu_io(_compute_word_frequency, utterances)
