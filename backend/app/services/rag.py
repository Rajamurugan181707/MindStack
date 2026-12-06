import re
from sqlalchemy.orm import Session

from app.models import SavedKnowledge
from app.services.ai_provider import ai_provider
from app.services.embeddings import embedding_service, extract_key_terms, stem_token, tokenize

MIN_RELEVANCE_THRESHOLD = 0.14


def split_sentences(text: str) -> list[str]:
    # Clean markdown bullets while preserving sentence boundaries
    normalized = re.sub(r"\r\n?", "\n", text or "")
    raw_lines = [line.strip(" -*•\t") for line in normalized.split("\n") if line.strip()]
    sentences: list[str] = []
    for line in raw_lines:
        parts = re.split(r"(?<=[.!?])\s+", line)
        for p in parts:
            cleaned = p.strip()
            if len(cleaned) >= 20:
                sentences.append(cleaned)
    return sentences


def best_matching_excerpt(text: str, query: str, max_chars: int = 340) -> str:
    sentences = split_sentences(text)
    if not sentences:
        return (text or "")[:max_chars].strip()

    q_tokens = set(tokenize(query))
    q_stems = {stem_token(t) for t in q_tokens}
    if not q_tokens:
        return sentences[0][:max_chars]

    scored = []
    for idx, sent in enumerate(sentences):
        s_tokens = set(tokenize(sent))
        s_stems = {stem_token(t) for t in s_tokens}
        overlap = len(q_tokens & s_tokens) * 1.5 + len(q_stems & s_stems) * 0.8
        # Slight preference for informative medium-length sentences
        length_bonus = 0.25 if 45 <= len(sent) <= 280 else 0.0
        scored.append((overlap + length_bonus, idx, sent))

    scored.sort(key=lambda x: x[0], reverse=True)
    top = sorted(scored[:2], key=lambda x: x[1])
    excerpt = " ".join(item[2] for item in top)
    if len(excerpt) > max_chars:
        excerpt = excerpt[: max_chars - 1].rsplit(" ", 1)[0] + "…"
    return excerpt


def answer_from_knowledge(
    db: Session,
    entries: list[SavedKnowledge],
    question: str,
    top_k: int = 5,
    allow_external: bool = True,
) -> dict:
    if not entries:
        _, emb_model = embedding_service.active_backend(allow_external=allow_external)
        return {
            "question": question,
            "answer": (
                "Your Knowledge Vault currently has no saved entries matching this scope. "
                "Add AI responses from ChatGPT, Gemini, Claude, or Perplexity first, and I will "
                "synthesise answers strictly grounded in your saved knowledge."
            ),
            "grounded": False,
            "sources": [],
            "ai_mode": "no-sources",
            "embedding_provider": emb_model,
            "transparency_note": "No saved entries were available to answer this query. MindStack never fabricates saved sources.",
        }

    ranked, emb_provider = embedding_service.rank_entries(
        db=db,
        entries=entries,
        query=question,
        allow_external=allow_external,
        limit=top_k,
    )

    relevant = [(e, score, terms) for (e, score, terms) in ranked if score >= MIN_RELEVANCE_THRESHOLD]

    if not relevant:
        return {
            "question": question,
            "answer": (
                f"I searched across your {len(entries)} saved knowledge entries, but none contained "
                f"sufficiently relevant information to answer: \"{question}\".\n\n"
                "To prevent hallucination, MindStack will not invent an answer or cite unrelated notes. "
                "Try rephrasing your query or saving relevant AI responses to your Knowledge Vault."
            ),
            "grounded": False,
            "sources": [],
            "ai_mode": "grounded-refusal",
            "embedding_provider": emb_provider,
            "transparency_note": (
                f"Highest semantic similarity across {len(entries)} entries was below the grounding threshold "
                f"({MIN_RELEVANCE_THRESHOLD:.2f})."
            ),
        }

    sources_payload = []
    context_blocks = []
    can_use_external = allow_external and all(not e.is_private for e, _, _ in relevant)

    for idx, (entry, score, _terms) in enumerate(relevant, start=1):
        platform_name = entry.platform.name if entry.platform else "Other AI"
        platform_color = entry.platform.color if entry.platform else "#8B5CF6"
        category_name = entry.category.name if entry.category else None
        excerpt = best_matching_excerpt(entry.original_response, question)

        sources_payload.append(
            {
                "id": entry.id,
                "title": entry.title,
                "platform_name": platform_name,
                "platform_color": platform_color,
                "category_name": category_name,
                "similarity_score": round(float(score), 4),
                "excerpt": excerpt,
                "created_at": entry.created_at,
            }
        )
        context_blocks.append(
            f"[Source {idx}] Title: {entry.title}\n"
            f"Platform: {platform_name} | Category: {category_name or 'Uncategorized'} | "
            f"Saved: {entry.created_at.strftime('%Y-%m-%d')}\n"
            f"Content:\n{entry.original_response[:2200]}\n"
            + (f"User Notes: {entry.user_notes[:500]}\n" if entry.user_notes else "")
        )

    # Attempt grounded synthesis via external LLM if configured and permitted
    llm_answer, ai_mode = ai_provider.generate_text(
        system_prompt=(
            "You are MindStack's RAG Knowledge Assistant. Answer the user's question using ONLY "
            "the provided saved knowledge sources below.\n"
            "Rules:\n"
            "1. Cite sources inline as [Source 1], [Source 2], etc.\n"
            "2. Never invent facts, quotes, or sources that are not in the provided context.\n"
            "3. If the user asks to compare explanations, clearly contrast what each platform/source says.\n"
            "4. If part of the question is not covered by the saved sources, explicitly state what is missing.\n"
            "5. Use clear, concise markdown formatting."
        ),
        user_prompt=f"User Question: {question}\n\nSaved Knowledge Sources:\n\n" + "\n---\n".join(context_blocks),
        allow_external=can_use_external,
        temperature=0.2,
        max_tokens=1100,
    )

    if llm_answer:
        return {
            "question": question,
            "answer": llm_answer,
            "grounded": True,
            "sources": sources_payload,
            "ai_mode": ai_mode,
            "embedding_provider": emb_provider,
            "transparency_note": f"Synthesized using {ai_mode} grounded strictly in {len(sources_payload)} retrieved vault entries.",
        }

    # Transparent local extractive RAG synthesis
    is_comparison = any(
        kw in question.lower()
        for kw in ("compare", "contrast", "difference", "differences", "versus", " vs ", "across")
    )

    lines: list[str] = []
    if is_comparison and len(relevant) >= 2:
        lines.append(
            f"### Comparison Across {len(relevant)} Saved Knowledge Sources\n"
            f"Based strictly on your saved vault entries relevant to **\"{question}\"**:"
        )
        term_sets = []
        for idx, (entry, score, _terms) in enumerate(relevant, start=1):
            plat = entry.platform.name if entry.platform else "Other AI"
            excerpt = best_matching_excerpt(entry.original_response, question, max_chars=420)
            terms = set(extract_key_terms(entry.original_response, top_n=12))
            term_sets.append(terms)
            lines.append(f"\n**[Source {idx}] {entry.title}** ({plat} · {int(score * 100)}% match)\n> {excerpt}")
            if entry.user_notes.strip():
                lines.append(f"- *Your note:* {entry.user_notes.strip()[:220]}")

        shared = sorted(set.intersection(*term_sets)) if len(term_sets) >= 2 else []
        if shared:
            lines.append(f"\n**Common Concepts Across Sources:** {', '.join(shared[:10])}")
        lines.append(
            "\n**Unique Emphasis by Source:**"
        )
        for idx, ((entry, _, _), tset) in enumerate(zip(relevant, term_sets), start=1):
            others = set().union(*(s for j, s in enumerate(term_sets) if j != idx - 1))
            uniq = sorted(tset - others)[:6]
            plat = entry.platform.name if entry.platform else "Other AI"
            lines.append(
                f"- **[Source {idx}] ({plat})**: " + (", ".join(uniq) if uniq else "Reinforces shared core themes.")
            )
    else:
        lines.append(
            f"### Grounded Knowledge Synthesis ({len(relevant)} matching sources)\n"
            f"Here is what your saved knowledge vault contains regarding **\"{question}\"**:"
        )
        for idx, (entry, score, _terms) in enumerate(relevant, start=1):
            plat = entry.platform.name if entry.platform else "Other AI"
            excerpt = best_matching_excerpt(entry.original_response, question, max_chars=440)
            lines.append(
                f"\n**[Source {idx}] {entry.title}** — *{plat}* ({int(score * 100)}% semantic match)\n"
                f"{excerpt}"
            )
            if entry.user_notes.strip():
                lines.append(f"\n*Your personal note:* {entry.user_notes.strip()[:240]}")

    privacy_reason = (
        "Private entries or Local-Only AI privacy setting prevented sending vault content to an external LLM."
        if not can_use_external and ai_provider.active_provider_info()[0]
        else "External LLM API key not configured; generated via transparent local extractive RAG."
    )

    return {
        "question": question,
        "answer": "\n".join(lines),
        "grounded": True,
        "sources": sources_payload,
        "ai_mode": "local-extractive-rag",
        "embedding_provider": emb_provider,
        "transparency_note": f"{privacy_reason} Every excerpt above comes verbatim from your saved entries.",
    }
