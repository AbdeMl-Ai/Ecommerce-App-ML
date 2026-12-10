from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity

BASE_DIR = Path(__file__).resolve().parent.parent
PREPARED_DIR = BASE_DIR / "data" / "prepared"
ARTIFACTS_DIR = BASE_DIR / "artifacts"


def load_prepared_data():
    interactions_df = pd.read_csv(PREPARED_DIR / "interactions_clean.csv")
    products_df = pd.read_csv(PREPARED_DIR / "product_features.csv")
    matrix_df = pd.read_csv(PREPARED_DIR / "user_item_matrix.csv", index_col=0)
    matrix_df.index = matrix_df.index.astype(str)
    matrix_df.columns = matrix_df.columns.astype(str)
    return interactions_df, products_df, matrix_df


def compute_user_similarity(matrix_df):
    confidence_matrix = np.log1p(matrix_df.values.astype(float))
    sim_matrix = cosine_similarity(confidence_matrix)
    np.fill_diagonal(sim_matrix, 0.0)
    sim_df = pd.DataFrame(sim_matrix, index=matrix_df.index, columns=matrix_df.index)
    return confidence_matrix, sim_df


def predict_user_scores(user_id, matrix_df, confidence_matrix, sim_df):
    uid = str(user_id)
    if uid not in sim_df.index:
        return pd.Series(dtype=float)

    user_idx = sim_df.index.get_loc(uid)
    sim_weights = sim_df.iloc[user_idx].values.astype(float)

    denom = np.abs(sim_weights).sum()
    if denom == 0:
        predicted = np.zeros(matrix_df.shape[1], dtype=float)
    else:
        predicted = (sim_weights @ confidence_matrix) / denom

    scores = pd.Series(predicted, index=matrix_df.columns, dtype=float)
    seen_mask = matrix_df.loc[uid] > 0
    scores[seen_mask] = -1.0
    return scores


def recommend_for_user(user_id, matrix_df, confidence_matrix, sim_df, products_df, top_n=5):
    scores = predict_user_scores(user_id, matrix_df, confidence_matrix, sim_df)
    if scores.empty:
        return pd.DataFrame()

    top_items = scores.sort_values(ascending=False).head(top_n)
    recs_df = pd.DataFrame({"product_id": top_items.index.astype(str), "cf_score": top_items.values})

    product_cols = [c for c in ["product_id", "name", "category", "brand", "price"] if c in products_df.columns]
    prod_lookup = products_df[product_cols].copy()
    prod_lookup["product_id"] = prod_lookup["product_id"].astype(str)

    merged = recs_df.merge(prod_lookup, on="product_id", how="left")
    return merged[[c for c in ["product_id", "name", "category", "brand", "price", "cf_score"] if c in merged.columns]]


def main():
    interactions_df, products_df, matrix_df = load_prepared_data()
    if matrix_df.empty:
        print("User-Item matrix is empty.")
        return

    confidence_matrix, sim_df = compute_user_similarity(matrix_df)

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    sim_df.to_csv(ARTIFACTS_DIR / "user_similarity.csv", index=True)

    sample_user = str(interactions_df["user_id"].iloc[0])
    if sample_user not in matrix_df.index:
        sample_user = matrix_df.index[0]

    recs = recommend_for_user(sample_user, matrix_df, confidence_matrix, sim_df, products_df, top_n=5)
    print(f"Collaborative filtering (implicit) recommendations for user {sample_user}:")
    print(recs.to_string(index=False))


if __name__ == "__main__":
    main()