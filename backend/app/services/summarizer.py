import math
from collections import Counter

from app.models import SavedKnowledge
from app.services.ai_provider import ai_provider
from app.services.embeddings import STOPWORDS, tokenize
from app.services.rag import split_sentences


def _score_sentences(sentences: list[str], title: str) -> list[tuple[float, int, str]]:
    if not sentences:
        return []
    all_tokens = []
    for s in sentences:
        all_tokens.extend(tokenize(s))
    tf = Counter(all_tokens)
    title_tokens = set(tokenize(title))

    scored = []
    for idx, sent in enumerate(sentences):
        toks = tokenize(sent)
        if not toks:
            continue
        score = sum(math.log1p(tf[t]) for t in set(toks)) / math.sqrt(len(toks) + 2)
        # Boost sentences overlapping with title & early/concluding sentences
        title_overlap = len(set(toks) & title_tokens)
        score += title_overlap * 0.6
        if idx == 0:
            score *= 1.2
        elif idx == len(sentences) - 1:
            score *= 1.05
        scored.append((score, idx, sent))
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored


def generate_summaries(entry: SavedKnowledge, mode: str = "all", allow_external: bool = True) -> tuple[dict, str]:
    can_use_external = allow_external and not entry.is_private

    if can_use_external:
        llm_json, ai_mode = ai_provider.generate_json(
            system_prompt=(
                "You are MindStack's AI Summarisation Engine. Convert the saved AI response into structured "
                "study & knowledge formats while preserving factual fidelity to the original text.\n"
                "Return strict JSON with keys:\n"
                "- short_summary: string (2-3 crisp sentences)\n"
                "- bullet_notes: list of 4-6 concise bullet strings\n"
                "- key_takeaways: list of 3-5 actionable takeaway strings\n"
                "- important_concepts: list of {term: string, explanation: string} (3-6 items)\n"
                "- revision_notes: list of {question: string, answer: string} (3-5 active-recall study prompts)"
            ),
            user_prompt=f"Title: {entry.title}\n\nOriginal AI Response:\n{entry.original_response[:4500]}",
            allow_external=can_use_external,
            max_tokens=1400,
        )
        if isinstance(llm_json, dict) and "short_summary" in llm_json:
            return {
                "short_summary": str(llm_json.get("short_summary", "")),
                "bullet_notes": [str(x) for x in llm_json.get("bullet_notes", [])][:7],
                "key_takeaways": [str(x) for x in llm_json.get("key_takeaways", [])][:6],
                "important_concepts": llm_json.get("important_concepts", [])[:7],
                "revision_notes": llm_json.get("revision_notes", [])[:6],
                "ai_mode": ai_mode,
            }, ai_mode

    # Local high-quality extractive summarizer
    text = entry.original_response.strip()
    sentences = split_sentences(text)
    if not sentences:
        sentences = [text]

    ranked = _score_sentences(sentences, entry.title)

    # 1. Short Summary (top 2-3 sentences in original order)
    top_summary = sorted(ranked[: min(3, len(ranked))], key=lambda x: x[1])
    short_summary = " ".join(s for _, _, s in top_summary)
    if len(short_summary) > 520:
        short_summary = short_summary[:515].rsplit(" ", 1)[0] + "…"

    # 2. Bullet-point notes (top 5 distinct sentences)
    top_bullets = sorted(ranked[: min(5, len(ranked))], key=lambda x: x[1])
    bullet_notes = [s[:220] for _, _, s in top_bullets]

    # 3. Key takeaways (sentences with strong signal words or top ranked)
    takeaway_signals = ("important", "key", "best", "should", "must", "allows", "enables", "improves", "helps", "prevents", "summary", "therefore", "overall")
    takeaway_candidates = [
        (score + (1.5 if any(w in s.lower() for w in takeaway_signals) else 0.0), idx, s)
        for score, idx, s in ranked
    ]
    takeaway_candidates.sort(key=lambda x: x[0], reverse=True)
    key_takeaways = [s[:210] for _, _, s in sorted(takeaway_candidates[: min(4, len(takeaway_candidates))], key=lambda x: x[1])]

    # 4. Important concepts (top frequent non-stopword terms + the sentence explaining them)
    tokens = [t for t in tokenize(text) if len(t) >= 3 and t not in STOPWORDS and not t.isdigit()]
    term_counts = Counter(tokens)
    important_concepts = []
    for term, _count in term_counts.most_common(12):
        if len(important_concepts) >= 5:
            break
        matching_sent = next((s for s in sentences if term in s.lower()), sentences[0])
        important_concepts.append(
            {
                "term": term.title() if len(term) > 3 else term.upper(),
                "explanation": matching_sent[:190],
            }
        )

    # 5. Revision notes (active-recall question & answer pairs derived from top concepts/sentences)
    revision_notes = []
    for concept in important_concepts[:4]:
        revision_notes.append(
            {
                "question": f"How does {concept['term']} relate to \"{entry.title}\"?",
                "answer": concept["explanation"],
            }
        )
    if not revision_notes:
        revision_notes.append(
            {
                "question": f"What is the core idea of \"{entry.title}\"?",
                "answer": short_summary[:200],
            }
        )

    return {
        "short_summary": short_summary,
        "bullet_notes": bullet_notes,
        "key_takeaways": key_takeaways,
        "important_concepts": important_concepts,
        "revision_notes": revision_notes,
        "ai_mode": "local-extractive-summarizer",
    }, "local-extractive-summarizer"
