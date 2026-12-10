from pathlib import Path
import numpy as np
import pandas as pd

from collaborative_recommender import compute_user_similarity, predict_user_scores
from content_recommender import build_tfidf_similarity
from hybrid_recommender import compute_content_scores_for_user, minmax_normalize
from popularity_recommender import compute_popularity_scores

BASE_DIR = Path(__file__).resolve().parent.parent
PREPARED_DIR = BASE_DIR / "data" / "prepared"
ARTIFACTS_DIR = BASE_DIR / "artifacts"


def load_data():
    interactions_df = pd.read_csv(PREPARED_DIR / "interactions_clean.csv")
    products_raw = pd.read_csv(PREPARED_DIR / "product_features.csv")
    return interactions_df, products_raw


def temporal_train_test_split(interactions_df, test_ratio=0.2):
    df = interactions_df.copy()
    df["createdAt_dt"] = pd.to_datetime(df["createdAt"], errors="coerce")
    df = df.sort_values("createdAt_dt", na_position="last").reset_index(drop=True)

    split_idx = max(1, int(len(df) * (1.0 - test_ratio)))
    train_df = df.iloc[:split_idx].copy()
    test_df = df.iloc[split_idx:].copy()
    return train_df, test_df


def build_train_matrix(train_df, user_ids, product_ids):
    piv = pd.pivot_table(
        train_df,
        values="weight",
        index="user_id",
        columns="product_id",
        aggfunc="sum",
        fill_value=0.0,
    )
    piv.index = piv.index.astype(str)
    piv.columns = piv.columns.astype(str)
    return piv.reindex(index=user_ids, columns=product_ids, fill_value=0.0)


def evaluate_recommendations(recs_by_user, test_relevant_by_user, catalog_size, k=5):
    precisions = []
    recalls = []
    recommended_items = set()

    for uid, relevant in test_relevant_by_user.items():
        if not relevant:
            continue
        recs = recs_by_user.get(uid, [])[:k]
        if not recs:
            precisions.append(0.0)
            recalls.append(0.0)
            continue

        recommended_items.update(recs)
        hits = len(set(recs) & relevant)
        precisions.append(hits / float(k))
        recalls.append(hits / float(len(relevant)))

    precision_at_k = float(np.mean(precisions)) if precisions else 0.0
    recall_at_k = float(np.mean(recalls)) if recalls else 0.0
    coverage_at_k = len(recommended_items) / float(catalog_size) if catalog_size > 0 else 0.0

    return {
        f"precision@{k}": round(precision_at_k, 4),
        f"recall@{k}": round(recall_at_k, 4),
        f"coverage@{k}": round(coverage_at_k, 4),
    }


def main(k=5, alpha=0.5):
    interactions_df, products_raw = load_data()
    train_df, test_df = temporal_train_test_split(interactions_df, test_ratio=0.2)

    products_df, tfidf_matrix, _ = build_tfidf_similarity(products_raw)
    all_pids = products_df["product_id"].astype(str).tolist()
    all_uids = sorted(set(interactions_df["user_id"].astype(str)))

    train_matrix = build_train_matrix(train_df, all_uids, all_pids)
    confidence_matrix, sim_df = compute_user_similarity(train_matrix)
    pop_ranked = compute_popularity_scores(train_df, products_df)
    pop_order = pop_ranked["product_id"].astype(str).tolist()

    train_seen = {
        uid: set(grp["product_id"].astype(str))
        for uid, grp in train_df.groupby(train_df["user_id"].astype(str))
    }
    test_relevant = {
        uid: set(grp["product_id"].astype(str))
        for uid, grp in test_df.groupby(test_df["user_id"].astype(str))
    }

    pop_recs, cb_recs, cf_recs, hyb_recs = {}, {}, {}, {}

    for uid in test_relevant:
        seen = train_seen.get(uid, set())

        pop_recs[uid] = [pid for pid in pop_order if pid not in seen][:k]

        cb_scores = compute_content_scores_for_user(uid, train_df, products_df, tfidf_matrix)
        cb_filtered = cb_scores.drop(labels=[p for p in seen if p in cb_scores.index], errors="ignore")
        cb_recs[uid] = cb_filtered.sort_values(ascending=False).head(k).index.astype(str).tolist()

        cf_scores = predict_user_scores(uid, train_matrix, confidence_matrix, sim_df)
        if cf_scores.empty:
            cf_filtered = pd.Series(0.0, index=[p for p in all_pids if p not in seen], dtype=float)
        else:
            cf_filtered = cf_scores.drop(labels=[p for p in seen if p in cf_scores.index], errors="ignore")
        cf_recs[uid] = cf_filtered.sort_values(ascending=False).head(k).index.astype(str).tolist()

        c_norm = minmax_normalize(cb_scores)
        cf_aligned = cf_scores.reindex(cb_scores.index).fillna(0.0) if not cf_scores.empty else pd.Series(0.0, index=cb_scores.index, dtype=float)
        cf_norm = minmax_normalize(cf_aligned)
        hyb_scores = alpha * c_norm + (1.0 - alpha) * cf_norm
        hyb_filtered = hyb_scores.drop(labels=[p for p in seen if p in hyb_scores.index], errors="ignore")
        hyb_recs[uid] = hyb_filtered.sort_values(ascending=False).head(k).index.astype(str).tolist()

    results = [
        {"model": "Popularity-Based", **evaluate_recommendations(pop_recs, test_relevant, len(all_pids), k=k)},
        {"model": "Content-Based", **evaluate_recommendations(cb_recs, test_relevant, len(all_pids), k=k)},
        {"model": "Collaborative Filtering", **evaluate_recommendations(cf_recs, test_relevant, len(all_pids), k=k)},
        {"model": "Hybrid", **evaluate_recommendations(hyb_recs, test_relevant, len(all_pids), k=k)},
    ]

    results_df = pd.DataFrame(results)
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    results_df.to_csv(ARTIFACTS_DIR / "model_comparison.csv", index=False)

    print(results_df.to_string(index=False))


if __name__ == "__main__":
    main()