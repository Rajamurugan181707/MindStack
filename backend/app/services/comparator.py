import re
from collections import Counter

from app.models import SavedKnowledge
from app.services.ai_provider import ai_provider
from app.services.embeddings import extract_key_terms, stem_token, tokenize
from app.services.rag import split_sentences

VERIFICATION_NOTICE = (
    "Transparency Notice: The accuracy indicators, completeness scores, and contradiction checks below "
    "are AI/algorithmic assessments derived solely by comparing the saved texts against each other. "
    "They are NOT independently fact-checked or externally verified truths."
)

NEGATION_WORDS = {"not", "never", "no", "cannot", "can't", "don't", "doesn't", "avoid", "false", "incorrect", "unlikely", "impossible", "without"}
HEDGING_WORDS = {"may", "might", "could", "often", "typically", "generally", "usually", "depends", "approximately", "around", "estimate"}
ABSOLUTE_WORDS = {"always", "never", "guaranteed", "100%", "definitely", "certainly", "impossible", "only", "proven"}


def compare_knowledge_entries(entries: list[SavedKnowledge], allow_external: bool = True) -> dict:
    can_use_external = allow_external and all(not e.is_private for e in entries)

    if can_use_external:
        blocks = []
        for idx, e in enumerate(entries, start=1):
            plat = e.platform.name if e.platform else "Other AI"
            blocks.append(
                f"Entry {idx} (id={e.id}, platform={plat}, title={e.title}):\n{e.original_response[:2400]}"
            )

        llm_json, mode = ai_provider.generate_json(
            system_prompt=(
                "You are MindStack's Cross-AI Response Comparator. Analyse the provided saved AI responses "
                "objectively. Distinguish AI-generated assessment indicators from independently verified facts.\n"
                "Return strict JSON with keys:\n"
                "- summary: string (2-3 sentence synthesis)\n"
                "- similarities: list of concise strings\n"
                "- differences: list of concise strings\n"
                "- completeness: list of {entry_id: int, platform: string, title: string, score: int (0-100), assessment: string}\n"
                "- missing_information: list of {entry_id: int, platform: string, missing_points: list[string]}\n"
                "- contradictions: list of strings (empty list if none found)\n"
                "- accuracy_indicators: list of {entry_id: int, platform: string, indicator_level: 'high'|'moderate'|'caution', signals: list[string], disclaimer: string}"
            ),
            user_prompt="\n\n===\n\n".join(blocks),
            allow_external=can_use_external,
            max_tokens=1600,
        )
        if isinstance(llm_json, dict) and "similarities" in llm_json and "differences" in llm_json:
            return {
                "ai_mode": mode,
                "verification_notice": VERIFICATION_NOTICE,
                "summary": str(llm_json.get("summary", "")),
                "similarities": [str(x) for x in llm_json.get("similarities", [])][:8],
                "differences": [str(x) for x in llm_json.get("differences", [])][:8],
                "completeness": llm_json.get("completeness", []),
                "missing_information": llm_json.get("missing_information", []),
                "contradictions": [str(x) for x in llm_json.get("contradictions", [])][:6],
                "accuracy_indicators": llm_json.get("accuracy_indicators", []),
            }

    # Deterministic Local Cross-AI Analytical Comparator
    per_entry_terms: list[set[str]] = []
    per_entry_sentences: list[list[str]] = []
    for e in entries:
        per_entry_terms.append(set(extract_key_terms(e.original_response, top_n=22)))
        per_entry_sentences.append(split_sentences(e.original_response))

    all_terms_counter = Counter(t for s in per_entry_terms for t in s)
    shared_terms = [t for t, c in all_terms_counter.most_common(15) if c >= 2]
    universal_terms = [t for t, c in all_terms_counter.most_common(15) if c == len(entries)]

    # 1. Similarities
    similarities: list[str] = []
    if universal_terms:
        similarities.append(
            f"All {len(entries)} responses converge on core concepts: {', '.join(universal_terms[:8])}."
        )
    elif shared_terms:
        similarities.append(
            f"Multiple responses share key domain terminology: {', '.join(shared_terms[:8])}."
        )

    # Find closely overlapping sentences between entries
    for i in range(len(entries)):
        for j in range(i + 1, len(entries)):
            s_i = per_entry_sentences[i]
            s_j = per_entry_sentences[j]
            best_pair = None
            best_overlap = 0.0
            for a in s_i[:15]:
                ta = {stem_token(t) for t in tokenize(a)}
                if len(ta) < 4:
                    continue
                for b in s_j[:15]:
                    tb = {stem_token(t) for t in tokenize(b)}
                    if len(tb) < 4:
                        continue
                    jaccard = len(ta & tb) / max(1, len(ta | tb))
                    if jaccard > best_overlap:
                        best_overlap = jaccard
                        best_pair = (a, b)
            if best_pair and best_overlap >= 0.22:
                p_i = entries[i].platform.name if entries[i].platform else "AI 1"
                p_j = entries[j].platform.name if entries[j].platform else "AI 2"
                similarities.append(
                    f"{p_i} and {p_j} make closely aligned points on: \"{best_pair[0][:150]}\""
                )

    if not similarities:
        similarities.append("Responses address a related high-level topic using largely distinct phrasing and structure.")

    # 2. Differences & 3. Missing Information
    differences: list[str] = []
    missing_information: list[dict] = []
    all_concept_pool = set().union(*per_entry_terms) if per_entry_terms else set()

    for idx, e in enumerate(entries):
        plat = e.platform.name if e.platform else "Other AI"
        others_union = set().union(*(s for j, s in enumerate(per_entry_terms) if j != idx))
        unique_terms = sorted(per_entry_terms[idx] - others_union)
        missing_terms = sorted((others_union - per_entry_terms[idx]) & set(shared_terms + list(others_union)))

        if unique_terms:
            differences.append(
                f"{plat} ('{e.title}') uniquely highlights: {', '.join(unique_terms[:6])}."
            )
        else:
            differences.append(
                f"{plat} ('{e.title}') focuses primarily on concepts already covered by peer responses."
            )

        missing_points = []
        if missing_terms:
            missing_points.append(f"Concepts covered by other AI responses but absent here: {', '.join(missing_terms[:7])}")
        if "```" not in e.original_response and any("```" in o.original_response for o in entries):
            missing_points.append("Lacks code snippets or technical implementation examples included in peer responses.")
        if not re.search(r"https?://", e.original_response) and any(re.search(r"https?://", o.original_response) for o in entries):
            missing_points.append("Does not include reference links/citations present in another response.")
        if not missing_points:
            missing_points.append("No major concept gaps detected relative to the other selected responses.")

        missing_information.append(
            {
                "entry_id": e.id,
                "platform": plat,
                "title": e.title,
                "missing_points": missing_points,
            }
        )

    # Length / formatting style difference
    word_counts = [len(e.original_response.split()) for e in entries]
    if max(word_counts) > min(word_counts) * 1.6:
        longest = entries[word_counts.index(max(word_counts))]
        shortest = entries[word_counts.index(min(word_counts))]
        differences.append(
            f"Depth contrast: {longest.platform.name if longest.platform else 'Other'} provides a significantly "
            f"more detailed response ({max(word_counts)} words) than "
            f"{shortest.platform.name if shortest.platform else 'Other'} ({min(word_counts)} words)."
        )

    # 4. Completeness Scoring (transparent rubric)
    completeness: list[dict] = []
    max_words = max(word_counts) or 1
    for idx, e in enumerate(entries):
        plat = e.platform.name if e.platform else "Other AI"
        wc = word_counts[idx]
        coverage_ratio = len(per_entry_terms[idx]) / max(1, len(all_concept_pool))
        has_structure = bool(re.search(r"(^|\n)\s*([-*•]|\d+\.|#)", e.original_response))
        has_examples = any(w in e.original_response.lower() for w in ("example", "for instance", "e.g.", "```", "such as"))

        raw_score = (
            min(40, int((wc / max_words) * 40))
            + min(35, int(coverage_ratio * 55))
            + (13 if has_structure else 4)
            + (12 if has_examples else 3)
        )
        score = max(25, min(98, raw_score))
        traits = []
        if has_structure:
            traits.append("structured formatting")
        if has_examples:
            traits.append("concrete examples")
        traits.append(f"{wc} words")
        traits.append(f"{int(coverage_ratio * 100)}% combined-concept coverage")
        completeness.append(
            {
                "entry_id": e.id,
                "platform": plat,
                "title": e.title,
                "score": score,
                "assessment": "Includes " + ", ".join(traits) + ".",
            }
        )

    # 5. Contradiction Detection (polarity / opposing numeric claims on shared topic sentences)
    contradictions: list[str] = []
    for i in range(len(entries)):
        for j in range(i + 1, len(entries)):
            p_i = entries[i].platform.name if entries[i].platform else "AI 1"
            p_j = entries[j].platform.name if entries[j].platform else "AI 2"
            for sa in per_entry_sentences[i][:18]:
                wa = set(tokenize(sa))
                if len(wa) < 4:
                    continue
                neg_a = bool(set(re.findall(r"[a-z']+", sa.lower())) & NEGATION_WORDS)
                nums_a = set(re.findall(r"\b\d+(?:\.\d+)?%?\b", sa))
                for sb in per_entry_sentences[j][:18]:
                    wb = set(tokenize(sb))
                    overlap = len(wa & wb)
                    if overlap < 3:
                        continue
                    neg_b = bool(set(re.findall(r"[a-z']+", sb.lower())) & NEGATION_WORDS)
                    nums_b = set(re.findall(r"\b\d+(?:\.\d+)?%?\b", sb))
                    if neg_a != neg_b and overlap >= 4:
                        contradictions.append(
                            f"Potential polarity conflict between {p_i} and {p_j} on shared topic "
                            f"({', '.join(sorted(wa & wb)[:4])}): \"{sa[:110]}\" vs \"{sb[:110]}\""
                        )
                        break
                    if nums_a and nums_b and nums_a != nums_b and overlap >= 4:
                        contradictions.append(
                            f"Divergent quantitative figures between {p_i} ({', '.join(sorted(nums_a)[:2])}) "
                            f"and {p_j} ({', '.join(sorted(nums_b)[:2])}) regarding {', '.join(sorted(wa & wb)[:3])}."
                        )
                        break
                if len(contradictions) >= 4:
                    break

    # 6. Accuracy Indicators (strictly heuristic signals, never claiming external verification)
    accuracy_indicators: list[dict] = []
    for idx, e in enumerate(entries):
        plat = e.platform.name if e.platform else "Other AI"
        lower_words = set(re.findall(r"[a-z0-9%']+", e.original_response.lower()))
        has_urls = bool(re.search(r"https?://", e.original_response)) or bool(e.source_url.strip())
        hedges = len(lower_words & HEDGING_WORDS)
        absolutes = len(lower_words & ABSOLUTE_WORDS)
        consensus_ratio = len(per_entry_terms[idx] & set(shared_terms)) / max(1, len(shared_terms)) if shared_terms else 0.5

        signals = []
        if has_urls:
            signals.append("Includes explicit reference link or source URL")
        else:
            signals.append("No inline citations or external source URLs provided")
        if consensus_ratio >= 0.6:
            signals.append(f"High conceptual alignment ({int(consensus_ratio * 100)}%) with peer AI responses")
        else:
            signals.append(f"Moderate alignment ({int(consensus_ratio * 100)}%) — contains distinct claims to verify")
        if absolutes > hedges + 2:
            signals.append("Uses strong absolute phrasing; independently verify edge cases")
        elif hedges >= 1:
            signals.append("Uses appropriately nuanced/qualified language")

        if has_urls and consensus_ratio >= 0.55 and absolutes <= hedges + 2:
            level = "high"
        elif consensus_ratio < 0.35 or absolutes > hedges + 3:
            level = "caution"
        else:
            level = "moderate"

        accuracy_indicators.append(
            {
                "entry_id": e.id,
                "platform": plat,
                "title": e.title,
                "indicator_level": level,
                "signals": signals,
                "disclaimer": "Algorithmic consistency indicator only — not independently fact-checked.",
            }
        )

    best_complete = max(completeness, key=lambda c: c["score"])
    summary = (
        f"Compared {len(entries)} saved AI responses across "
        f"{', '.join(e.platform.name if e.platform else 'Other' for e in entries)}. "
        f"{best_complete['platform']} achieved the highest completeness indicator ({best_complete['score']}/100). "
        f"Shared {len(shared_terms)} overlapping key concepts"
        + (f" and flagged {len(contradictions)} potential conflict(s) for review." if contradictions else " with no direct textual contradictions detected.")
    )

    return {
        "ai_mode": "local-analytical-comparator",
        "verification_notice": VERIFICATION_NOTICE,
        "summary": summary,
        "similarities": similarities[:6],
        "differences": differences[:6],
        "completeness": completeness,
        "missing_information": missing_information,
        "contradictions": contradictions[:5],
        "accuracy_indicators": accuracy_indicators,
    }
