from collections import Counter

import networkx as nx
from sqlalchemy.orm import Session

from app.models import SavedKnowledge
from app.services.embeddings import embedding_service, extract_key_terms


def build_knowledge_connections(
    db: Session,
    entries: list[SavedKnowledge],
    threshold: float = 0.28,
    allow_external: bool = True,
) -> dict:
    if not entries:
        _, provider = embedding_service.active_backend(allow_external=allow_external)
        return {
            "threshold": threshold,
            "embedding_provider": provider,
            "nodes": [],
            "edges": [],
            "clusters": [],
        }

    sim_matrix, provider = embedding_service.pairwise_similarity_matrix(
        db=db, entries=entries, allow_external=allow_external
    )

    graph = nx.Graph()
    entry_map = {e.id: e for e in entries}
    entry_terms = {e.id: set(extract_key_terms(f"{e.title} {e.original_response}", top_n=14)) for e in entries}

    for e in entries:
        graph.add_node(e.id)

    edges: list[dict] = []
    n = len(entries)
    for i in range(n):
        for j in range(i + 1, n):
            score = float(sim_matrix[i, j])
            if score >= threshold:
                id_a, id_b = entries[i].id, entries[j].id
                shared = sorted(entry_terms[id_a] & entry_terms[id_b])
                # Also include shared category/tags
                tags_a = {t.name.lower() for t in entries[i].tags}
                tags_b = {t.name.lower() for t in entries[j].tags}
                shared_concepts = list(dict.fromkeys(sorted(tags_a & tags_b) + shared))[:5]
                graph.add_edge(id_a, id_b, weight=score)
                edges.append(
                    {
                        "source": id_a,
                        "target": id_b,
                        "similarity": round(score, 4),
                        "shared_concepts": shared_concepts,
                    }
                )

    edges.sort(key=lambda e: e["similarity"], reverse=True)

    # Identify connected knowledge clusters
    components = sorted(nx.connected_components(graph), key=len, reverse=True)
    node_cluster: dict[int, int] = {}
    clusters: list[dict] = []

    for cluster_idx, comp in enumerate(components, start=1):
        comp_ids = sorted(comp)
        for nid in comp_ids:
            node_cluster[nid] = cluster_idx

        if len(comp_ids) >= 2:
            cat_counts = Counter(
                entry_map[nid].category.name for nid in comp_ids if entry_map[nid].category
            )
            term_counts = Counter(
                term for nid in comp_ids for term in entry_terms[nid]
            )
            shared_topics = [t for t, c in term_counts.most_common(8) if c >= 2][:5]
            if not shared_topics:
                shared_topics = [t for t, _ in term_counts.most_common(4)]

            primary_cat = cat_counts.most_common(1)[0][0] if cat_counts else None
            if primary_cat and shared_topics:
                label = f"{primary_cat}: {' & '.join(t.title() for t in shared_topics[:2])}"
            elif shared_topics:
                label = " & ".join(t.title() for t in shared_topics[:3])
            else:
                label = f"Connected Knowledge Area #{cluster_idx}"

            comp_edges = [
                e["similarity"] for e in edges if e["source"] in comp and e["target"] in comp
            ]
            avg_sim = round(sum(comp_edges) / max(1, len(comp_edges)), 4)

            titles_preview = ", ".join(f"'{entry_map[nid].title}'" for nid in comp_ids[:3])
            suggestion = (
                f"MindStack detected a strong semantic cluster linking {len(comp_ids)} entries "
                f"({titles_preview}). Consider grouping these into a dedicated Collection for unified review."
            )

            clusters.append(
                {
                    "cluster_id": cluster_idx,
                    "label": label,
                    "entry_ids": comp_ids,
                    "shared_topics": shared_topics,
                    "avg_similarity": avg_sim,
                    "suggestion": suggestion,
                }
            )

    nodes = []
    for e in entries:
        nodes.append(
            {
                "id": e.id,
                "title": e.title,
                "platform_name": e.platform.name if e.platform else "Other AI",
                "platform_color": e.platform.color if e.platform else "#8B5CF6",
                "category_name": e.category.name if e.category else "Uncategorized",
                "tags": [t.name for t in e.tags][:5],
                "word_count": e.word_count,
                "cluster_id": node_cluster.get(e.id, 0),
                "degree": graph.degree(e.id),
            }
        )

    return {
        "threshold": threshold,
        "embedding_provider": provider,
        "nodes": nodes,
        "edges": edges[:80],
        "clusters": clusters,
    }
