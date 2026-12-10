from pathlib import Path
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = BASE_DIR / "data" / "raw"
PREPARED_DIR = BASE_DIR / "data" / "prepared"

EVENT_WEIGHTS = {
    "view": 1.0,
    "add_to_cart": 3.0,
    "purchase": 5.0,
}


def load_raw_data():
    users_df = pd.read_csv(RAW_DIR / "users_raw.csv")
    products_df = pd.read_csv(RAW_DIR / "products_raw.csv")
    interactions_df = pd.read_csv(RAW_DIR / "interactions_raw.csv")
    return users_df, products_df, interactions_df


def prepare_interactions(interactions_df, valid_user_ids, valid_product_ids):
    df = interactions_df.copy()
    df = df.dropna(subset=["user_id", "product_id", "eventType"])
    df = df[df["eventType"].isin(EVENT_WEIGHTS.keys())]
    df = df[df["user_id"].isin(valid_user_ids) & df["product_id"].isin(valid_product_ids)]

    if "_id" in df.columns:
        df = df.drop_duplicates(subset=["_id"])
    else:
        df = df.drop_duplicates(subset=["user_id", "product_id", "eventType", "createdAt"])

    df["weight"] = df["eventType"].map(EVENT_WEIGHTS).astype(float)
    df["createdAt"] = pd.to_datetime(df["createdAt"], errors="coerce")
    df["is_synthetic"] = df.get("is_synthetic", False).fillna(False).astype(bool)

    cols = [
        c
        for c in ["interaction_id", "user_id", "product_id", "eventType", "weight", "sessionId", "createdAt", "is_synthetic"]
        if c in df.columns
    ]
    return df[cols].reset_index(drop=True)


def prepare_product_features(products_df):
    df = products_df.copy()
    df = df.dropna(subset=["product_id", "name", "category", "brand"])
    df = df.drop_duplicates(subset=["product_id"])

    df["price"] = pd.to_numeric(df.get("price", 0), errors="coerce").fillna(0.0)
    df["rating"] = pd.to_numeric(df.get("rating", 0), errors="coerce").fillna(0.0)
    df["numReviews"] = pd.to_numeric(df.get("numReviews", 0), errors="coerce").fillna(0)
    df["countInStock"] = pd.to_numeric(df.get("countInStock", 0), errors="coerce").fillna(0)
    df["price_norm"] = np.log1p(np.maximum(df["price"], 0))
    df["is_synthetic"] = df.get("is_synthetic", False).fillna(False).astype(bool)

    category_dummies = pd.get_dummies(df["category"].astype(str).str.strip(), prefix="cat", dtype=int)
    brand_dummies = pd.get_dummies(df["brand"].astype(str).str.strip(), prefix="brand", dtype=int)

    base_cols = [
        c
        for c in ["product_id", "name", "category", "brand", "price", "price_norm", "rating", "numReviews", "countInStock", "is_synthetic"]
        if c in df.columns
    ]
    features_df = pd.concat([df[base_cols], category_dummies, brand_dummies], axis=1)
    return features_df.reset_index(drop=True)


def build_user_item_matrix(interactions_clean_df):
    if interactions_clean_df.empty:
        return pd.DataFrame()

    user_item = pd.pivot_table(
        interactions_clean_df,
        values="weight",
        index="user_id",
        columns="product_id",
        aggfunc="sum",
        fill_value=0.0,
    )
    return user_item


def save_prepared_datasets(interactions_clean, product_features, user_item_matrix):
    PREPARED_DIR.mkdir(parents=True, exist_ok=True)
    interactions_clean.to_csv(PREPARED_DIR / "interactions_clean.csv", index=False)
    product_features.to_csv(PREPARED_DIR / "product_features.csv", index=False)
    user_item_matrix.to_csv(PREPARED_DIR / "user_item_matrix.csv", index=True)


def main():
    users_df, products_df, interactions_df = load_raw_data()

    valid_user_ids = set(users_df["user_id"].dropna().astype(str)) if "user_id" in users_df.columns else set()
    valid_product_ids = (
        set(products_df["product_id"].dropna().astype(str)) if "product_id" in products_df.columns else set()
    )

    interactions_clean = prepare_interactions(interactions_df, valid_user_ids, valid_product_ids)
    product_features = prepare_product_features(products_df)
    user_item_matrix = build_user_item_matrix(interactions_clean)

    save_prepared_datasets(interactions_clean, product_features, user_item_matrix)

    print(f"Prepared interactions: {len(interactions_clean)}")
    print(f"Prepared product features: {product_features.shape}")
    print(f"User-Item matrix shape: {user_item_matrix.shape}")
    print(f"Saved prepared files to: {PREPARED_DIR}")


if __name__ == "__main__":
    main()