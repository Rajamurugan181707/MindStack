from sqlalchemy.orm import Session

from app.models import SavedKnowledge
from app.services.embeddings import embedding_service, extract_key_terms, stem_token, tokenize
from app.services.rag import split_sentences


def analyze_pair_overlap(entry_a: SavedKnowledge, entry_b: SavedKnowledge) -> tuple[list[str], list[str], list[str]]:
    sents_a = split_sentences(entry_a.original_response)
    sents_b = split_sentences(entry_b.original_response)

    common_info: list[str] = []
    unique_a: list[str] = []
    unique_b: list[str] = []

    matched_b_indices: set[int] = set()

    for sa in sents_a[:20]:
        ta = {stem_token(t) for t in tokenize(sa)}
        if len(ta) < 3:
            continue
        best_j = -1
        best_score = 0.0
        for j, sb in enumerate(sents_b[:20]):
            tb = {stem_token(t) for t in tokenize(sb)}
            if len(tb) < 3:
                continue
            jaccard = len(ta & tb) / max(1, len(ta | tb))
            if jaccard > best_score:
                best_score = jaccard
                best_j = j
        if best_score >= 0.35 and best_j >= 0:
            matched_b_indices.add(best_j)
            if len(common_info) < 4:
                common_info.append(sa[:180])
        elif len(unique_a) < 4:
            unique_a.append(sa[:180])

    for j, sb in enumerate(sents_b[:20]):
        if j not in matched_b_indices and len(unique_b) < 4:
            unique_b.append(sb[:180])

    # Fallback to concept terms if text was short / non-sentence
    terms_a = set(extract_key_terms(entry_a.original_response, top_n=12))
    terms_b = set(extract_key_terms(entry_b.original_response, top_n=12))
    if not common_info and (terms_a & terms_b):
        common_info.append("Shared core concepts: " + ", ".join(sorted(terms_a & terms_b)[:8]))
    if not unique_a and (terms_a - terms_b):
        unique_a.append("Unique terms: " + ", ".join(sorted(terms_a - terms_b)[:6]))
    if not unique_b and (terms_b - terms_a):
        unique_b.append("Unique terms: " + ", ".join(sorted(terms_b - terms_a)[:6]))

    return common_info, unique_a, unique_b


def detect_duplicates(
    db: Session,
    entries: list[SavedKnowledge],
    threshold: float = 0.65,
    allow_external: bool = True,
) -> tuple[list[dict], str]:
    if len(entries) < 2:
        _, provider = embedding_service.active_backend(allow_external=allow_external)
        return [], provider

    sim_matrix, provider = embedding_service.pairwise_similarity_matrix(
        db=db, entries=entries, allow_external=allow_external
    )

    pairs: list[dict] = []
    n = len(entries)
    for i in range(n):
        for j in range(i + 1, n):
            score = float(sim_matrix[i, j])
            if score >= threshold:
                common_info, unique_a, unique_b = analyze_pair_overlap(entries[i], entries[j])
                pairs.append(
                    {
                        "entry_a": entries[i],
                        "entry_b": entries[j],
                        "similarity_score": round(score, 4),
                        "common_information": common_info,
                        "unique_to_a": unique_a,
                        "unique_to_b": unique_b,
                    }
                )

    pairs.sort(key=lambda p: p["similarity_score"], reverse=True)
    return pairs[:25], provider
