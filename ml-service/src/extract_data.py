import os
from pathlib import Path
from dotenv import load_dotenv
import pandas as pd
from pymongo import MongoClient

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env", override=False)

OUTPUT_DIR = BASE_DIR / "data" / "raw"


def get_database():
    mongo_uri = os.getenv("MONGO_URI") or "mongodb://127.0.0.1:27017/ecomdb"
    client = MongoClient(mongo_uri)
    try:
        db = client.get_default_database()
    except Exception:
        db = client["ecomdb"]
    return client, db


def extract_collections(db):
    users = list(db.users.find({}, {"password": 0}))
    products = list(db.products.find({}))
    interactions = list(db.interactions.find({}))

    users_df = pd.DataFrame(users)
    products_df = pd.DataFrame(products)
    interactions_df = pd.DataFrame(interactions)

    if not users_df.empty and "_id" in users_df.columns:
        users_df["user_id"] = users_df["_id"].astype(str)
        users_df["is_synthetic"] = users_df.get("email", pd.Series(dtype=str)).astype(str).str.endswith("@synth-ecom.local")

    if not products_df.empty and "_id" in products_df.columns:
        products_df["product_id"] = products_df["_id"].astype(str)
        products_df["is_synthetic"] = products_df.get("name", pd.Series(dtype=str)).astype(str).str.startswith("[SYNTH]")

    if not interactions_df.empty and "_id" in interactions_df.columns:
        interactions_df["interaction_id"] = interactions_df["_id"].astype(str)
        interactions_df["user_id"] = interactions_df["user"].astype(str)
        interactions_df["product_id"] = interactions_df["product"].astype(str)
        interactions_df["is_synthetic"] = (
            interactions_df.get("sessionId", pd.Series(dtype=str)).astype(str).str.startswith("synth_sess_")
        )

    return users_df, products_df, interactions_df


def save_raw_datasets(users_df, products_df, interactions_df):
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    users_df.to_csv(OUTPUT_DIR / "users_raw.csv", index=False)
    products_df.to_csv(OUTPUT_DIR / "products_raw.csv", index=False)
    interactions_df.to_csv(OUTPUT_DIR / "interactions_raw.csv", index=False)


def main():
    client, db = get_database()
    try:
        users_df, products_df, interactions_df = extract_collections(db)
        save_raw_datasets(users_df, products_df, interactions_df)
        print(f"Extracted users: {len(users_df)}")
        print(f"Extracted products: {len(products_df)}")
        print(f"Extracted interactions: {len(interactions_df)}")
        print(f"Saved raw files to: {OUTPUT_DIR}")
    finally:
        client.close()


if __name__ == "__main__":
    main()