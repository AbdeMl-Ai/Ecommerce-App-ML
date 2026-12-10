from pathlib import Path
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
PREPARED_DIR = BASE_DIR / "data" / "prepared"
ARTIFACTS_DIR = BASE_DIR / "artifacts"


def load_prepared_data():
    interactions_df = pd.read_csv(PREPARED_DIR / "interactions_clean.csv")
    products_df = pd.read_csv(PREPARED_DIR / "product_features.csv")
    return interactions_df, products_df


def compute_popularity_scores(interactions_df, products_df):
    stats = (
        interactions_df.groupby("product_id", as_index=False)
        .agg(
            popularity_score=("weight", "sum"),
            interaction_count=("eventType", "count"),
            unique_users=("user_id", "nunique"),
        )
    )

    product_cols = [c for c in ["product_id", "name", "category", "brand", "price", "is_synthetic"] if c in products_df.columns]
    ranked = products_df[product_cols].merge(stats, on="product_id", how="left")

    ranked["popularity_score"] = ranked["popularity_score"].fillna(0.0)
    ranked["interaction_count"] = ranked["interaction_count"].fillna(0).astype(int)
    ranked["unique_users"] = ranked["unique_users"].fillna(0).astype(int)

    ranked = ranked.sort_values(
        by=["popularity_score", "interaction_count", "unique_users"],
        ascending=[False, False, False],
    ).reset_index(drop=True)

    return ranked


def recommend_for_user(user_id, interactions_df, ranked_products_df, top_n=5, exclude_seen=True):
    candidates = ranked_products_df.copy()

    if exclude_seen and not interactions_df.empty:
        seen_products = set(
            interactions_df.loc[interactions_df["user_id"] == user_id, "product_id"].astype(str)
        )
        candidates = candidates[~candidates["product_id"].astype(str).isin(seen_products)]

    return candidates.head(top_n).reset_index(drop=True)


def main():
    interactions_df, products_df = load_prepared_data()
    ranked_products = compute_popularity_scores(interactions_df, products_df)

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    ranked_products.to_csv(ARTIFACTS_DIR / "popularity_ranking.csv", index=False)

    print("Top 5 popular products:")
    print(ranked_products[["product_id", "name", "category", "popularity_score", "interaction_count"]].head(5).to_string(index=False))

    sample_user = interactions_df["user_id"].iloc[0]
    recs = recommend_for_user(sample_user, interactions_df, ranked_products, top_n=5)
    print(f"\nSample recommendations for user {sample_user}:")
    print(recs[["product_id", "name", "category", "popularity_score"]].to_string(index=False))


if __name__ == "__main__":
    main()