from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

BASE_DIR = Path(__file__).resolve().parent.parent
PREPARED_DIR = BASE_DIR / "data" / "prepared"
ARTIFACTS_DIR = BASE_DIR / "artifacts"


def load_prepared_data():
    interactions_df = pd.read_csv(PREPARED_DIR / "interactions_clean.csv")
    products_df = pd.read_csv(PREPARED_DIR / "product_features.csv")
    return interactions_df, products_df


def build_tfidf_similarity(products_df):
    df = products_df.copy().reset_index(drop=True)
    corpus = (
        df["name"].fillna("").astype(str)
        + " "
        + df["category"].fillna("").astype(str)
        + " "
        + df["brand"].fillna("").astype(str)
    )
    vectorizer = TfidfVectorizer(stop_words="english")
    tfidf_matrix = vectorizer.fit_transform(corpus)
    similarity_matrix = cosine_similarity(tfidf_matrix)
    return df, tfidf_matrix, similarity_matrix


def recommend_similar_products(product_id, products_df, similarity_matrix, top_n=5):
    id_to_idx = {str(pid): idx for idx, pid in enumerate(products_df["product_id"].astype(str))}
    key = str(product_id)
    if key not in id_to_idx:
        return pd.DataFrame()

    idx = id_to_idx[key]
    scores = similarity_matrix[idx].copy()
    scores[idx] = -1.0

    top_indices = np.argsort(scores)[::-1][:top_n]
    recs = products_df.iloc[top_indices][["product_id", "name", "category", "brand", "price"]].copy()
    recs["similarity_score"] = scores[top_indices]
    return recs.reset_index(drop=True)


def recommend_for_user(user_id, interactions_df, products_df, tfidf_matrix, top_n=5, exclude_seen=True):
    user_inter = interactions_df[interactions_df["user_id"].astype(str) == str(user_id)]
    if user_inter.empty:
        return pd.DataFrame()

    pid_to_idx = {str(pid): idx for idx, pid in enumerate(products_df["product_id"].astype(str))}
    agg_weights = user_inter.groupby(user_inter["product_id"].astype(str))["weight"].sum()

    indices = []
    weights = []
    for pid, w in agg_weights.items():
        if pid in pid_to_idx:
            indices.append(pid_to_idx[pid])
            weights.append(float(w))

    if not indices:
        return pd.DataFrame()

    w_arr = np.array(weights, dtype=float)
    if w_arr.sum() > 0:
        w_arr = w_arr / w_arr.sum()

    user_profile = tfidf_matrix[indices].T @ w_arr
    user_vec = np.asarray(user_profile).reshape(1, -1)
    scores = cosine_similarity(user_vec, tfidf_matrix).ravel()

    if exclude_seen:
        seen_set = set(agg_weights.index)
        for i, pid in enumerate(products_df["product_id"].astype(str)):
            if pid in seen_set:
                scores[i] = -1.0

    top_indices = np.argsort(scores)[::-1][:top_n]
    recs = products_df.iloc[top_indices][["product_id", "name", "category", "brand", "price"]].copy()
    recs["content_score"] = scores[top_indices]
    return recs.reset_index(drop=True)


def main():
    interactions_df, products_raw = load_prepared_data()
    products_df, tfidf_matrix, similarity_matrix = build_tfidf_similarity(products_raw)

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    sim_df = pd.DataFrame(
        similarity_matrix,
        index=products_df["product_id"].astype(str),
        columns=products_df["product_id"].astype(str),
    )
    sim_df.to_csv(ARTIFACTS_DIR / "content_similarity.csv", index=True)

    sample_pid = products_df["product_id"].iloc[0]
    print(f"Similar products to {sample_pid} ({products_df['name'].iloc[0]}):")
    print(recommend_similar_products(sample_pid, products_df, similarity_matrix, top_n=5).to_string(index=False))

    sample_user = interactions_df["user_id"].iloc[0]
    print(f"\nContent-based recommendations for user {sample_user}:")
    print(recommend_for_user(sample_user, interactions_df, products_df, tfidf_matrix, top_n=5).to_string(index=False))


if __name__ == "__main__":
    main()