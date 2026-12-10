from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity

from collaborative_recommender import compute_user_similarity, predict_user_scores
from content_recommender import build_tfidf_similarity

BASE_DIR = Path(__file__).resolve().parent.parent
PREPARED_DIR = BASE_DIR / "data" / "prepared"
ARTIFACTS_DIR = BASE_DIR / "artifacts"


def load_prepared_data():
    interactions_df = pd.read_csv(PREPARED_DIR / "interactions_clean.csv")
    products_raw = pd.read_csv(PREPARED_DIR / "product_features.csv")
    matrix_df = pd.read_csv(PREPARED_DIR / "user_item_matrix.csv", index_col=0)
    matrix_df.index = matrix_df.index.astype(str)
    matrix_df.columns = matrix_df.columns.astype(str)
    return interactions_df, products_raw, matrix_df


def compute_content_scores_for_user(user_id, interactions_df, products_df, tfidf_matrix):
    all_pids = products_df["product_id"].astype(str).tolist()
    base_series = pd.Series(0.0, index=all_pids, dtype=float)

    user_inter = interactions_df[interactions_df["user_id"].astype(str) == str(user_id)]
    if user_inter.empty:
        return base_series

    pid_to_idx = {pid: idx for idx, pid in enumerate(all_pids)}
    agg_weights = user_inter.groupby(user_inter["product_id"].astype(str))["weight"].sum()

    indices = []
    weights = []
    for pid, w in agg_weights.items():
        if pid in pid_to_idx:
            indices.append(pid_to_idx[pid])
            weights.append(float(w))

    if not indices:
        return base_series

    w_arr = np.array(weights, dtype=float)
    if w_arr.sum() > 0:
        w_arr = w_arr / w_arr.sum()

    user_profile = tfidf_matrix[indices].T @ w_arr
    user_vec = np.asarray(user_profile).reshape(1, -1)
    scores = cosine_similarity(user_vec, tfidf_matrix).ravel()
    return pd.Series(scores, index=all_pids, dtype=float)


def minmax_normalize(series):
    if series.empty:
        return series
    s_min = series.min()
    s_max = series.max()
    if s_max - s_min == 0:
        return pd.Series(0.0, index=series.index, dtype=float)
    return (series - s_min) / (s_max - s_min)


def recommend_hybrid_for_user(
    user_id,
    interactions_df,
    products_df,
    tfidf_matrix,
    matrix_df,
    confidence_matrix,
    sim_df,
    alpha=0.5,
    top_n=5,
    exclude_seen=True,
):
    uid = str(user_id)
    content_raw = compute_content_scores_for_user(uid, interactions_df, products_df, tfidf_matrix)

    cf_raw = predict_user_scores(uid, matrix_df, confidence_matrix, sim_df)
    if cf_raw.empty:
        cf_aligned = pd.Series(0.0, index=content_raw.index, dtype=float)
    else:
        cf_aligned = cf_raw.reindex(content_raw.index).fillna(0.0)

    content_norm = minmax_normalize(content_raw)
    cf_norm = minmax_normalize(cf_aligned)
    hybrid_score = alpha * content_norm + (1.0 - alpha) * cf_norm

    if exclude_seen:
        seen_pids = set(
            interactions_df.loc[interactions_df["user_id"].astype(str) == uid, "product_id"].astype(str)
        )
        hybrid_score = hybrid_score.drop(labels=[p for p in seen_pids if p in hybrid_score.index], errors="ignore")

    top_items = hybrid_score.sort_values(ascending=False).head(top_n)

    recs_df = pd.DataFrame({
        "product_id": top_items.index.astype(str),
        "content_norm": content_norm.reindex(top_items.index).values,
        "cf_norm": cf_norm.reindex(top_items.index).values,
        "hybrid_score": top_items.values,
    })

    product_cols = [c for c in ["product_id", "name", "category", "brand", "price"] if c in products_df.columns]
    prod_lookup = products_df[product_cols].copy()
    prod_lookup["product_id"] = prod_lookup["product_id"].astype(str)

    merged = recs_df.merge(prod_lookup, on="product_id", how="left")
    return merged[[c for c in ["product_id", "name", "category", "brand", "price", "content_norm", "cf_norm", "hybrid_score"] if c in merged.columns]]


def main():
    interactions_df, products_raw, matrix_df = load_prepared_data()
    products_df, tfidf_matrix, _ = build_tfidf_similarity(products_raw)
    confidence_matrix, sim_df = compute_user_similarity(matrix_df)

    sample_user = str(interactions_df["user_id"].iloc[0])
    recs = recommend_hybrid_for_user(
        sample_user,
        interactions_df,
        products_df,
        tfidf_matrix,
        matrix_df,
        confidence_matrix,
        sim_df,
        alpha=0.5,
        top_n=5,
    )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    recs.to_csv(ARTIFACTS_DIR / "hybrid_sample_recommendations.csv", index=False)

    print(f"Hybrid recommendations (alpha=0.5) for user {sample_user}:")
    print(recs.to_string(index=False))


if __name__ == "__main__":
    main()