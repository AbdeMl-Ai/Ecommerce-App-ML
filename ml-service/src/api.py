from pathlib import Path
from pathlib import Path
import sys
import threading
import logging
from typing import Optional
from fastapi import FastAPI, HTTPException, Query
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.events import EVENT_JOB_ERROR

BASE_DIR = Path(__file__).resolve().parent.parent
PREPARED_DIR = BASE_DIR / "data" / "prepared"
TRAINING_DIR = BASE_DIR / "training"
SRC_DIR = BASE_DIR / "src"

if str(TRAINING_DIR) not in sys.path:
    sys.path.insert(0, str(TRAINING_DIR))
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

import collaborative_recommender as collaborative_mod
import content_recommender as content_mod
import hybrid_recommender as hybrid_mod
import popularity_recommender as popularity_mod
import extract_data as extract_mod
import prepare_data as prepare_mod

logger = logging.getLogger("uvicorn.error")

app = FastAPI(title="Ecommerce Recommendation API", version="1.0.0")

BASE_DIR = Path(__file__).resolve().parent.parent
PREPARED_DIR = BASE_DIR / "data" / "prepared"
TRAINING_DIR = BASE_DIR / "training"

if str(TRAINING_DIR) not in sys.path:
    sys.path.insert(0, str(TRAINING_DIR))

import collaborative_recommender as collaborative_mod
import content_recommender as content_mod
import hybrid_recommender as hybrid_mod
import popularity_recommender as popularity_mod

app = FastAPI(title="Ecommerce Recommendation API", version="1.0.0")

_state_lock = threading.Lock()
interactions_df = None
products_df = None
matrix_df = None
ranked_popularity_df = None
tfidf_matrix = None
similarity_matrix = None
confidence_matrix = None
user_sim_df = None


def _load_and_build_state() -> dict:
    global interactions_df, products_df, matrix_df
    global ranked_popularity_df, tfidf_matrix, similarity_matrix
    global confidence_matrix, user_sim_df

    with _state_lock:
        loaded_interactions, loaded_products_raw, loaded_matrix = hybrid_mod.load_prepared_data()
        built_popularity = popularity_mod.compute_popularity_scores(
            loaded_interactions, loaded_products_raw
        )
        built_products, built_tfidf, built_similarity = content_mod.build_tfidf_similarity(
            loaded_products_raw
        )
        built_confidence, built_user_sim = collaborative_mod.compute_user_similarity(
            loaded_matrix
        )

        interactions_df = loaded_interactions
        products_df = built_products
        matrix_df = loaded_matrix
        ranked_popularity_df = built_popularity
        tfidf_matrix = built_tfidf
        similarity_matrix = built_similarity
        confidence_matrix = built_confidence
        user_sim_df = built_user_sim

        return {
            "total_interactions": len(interactions_df),
            "total_products": len(products_df),
            "total_users_in_matrix": len(matrix_df.index),
        }


_load_and_build_state()

def full_retrain_job():
    try:
        logger.info("Scheduled retrain: extracting from MongoDB...")
        extract_mod.main()
        logger.info("Scheduled retrain: preparing data...")
        prepare_mod.main()
        logger.info("Scheduled retrain: rebuilding models...")
        stats = _load_and_build_state()
        logger.info(f"Scheduled retrain complete: {stats}")
    except Exception:
        logger.exception("Scheduled retrain failed — keeping previous models in memory")

def _df_to_records(df):
    if df is None or df.empty:
        return []
    return df.to_dict(orient="records")


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "prepared_dir_exists": PREPARED_DIR.exists(),
        "total_products": len(products_df),
        "total_users_in_matrix": len(matrix_df.index),
    }


@app.post("/reload")
def reload_models_and_data():
    stats = _load_and_build_state()
    return {
        "status": "reloaded",
        **stats,
    }


@app.get("/recommendations/popularity")
def get_popularity_recommendations(
    user_id: Optional[str] = Query(default=None),
    top_n: int = Query(default=5, ge=1, le=50),
):
    if user_id:
        recs = popularity_mod.recommend_for_user(
            user_id, interactions_df, ranked_popularity_df, top_n=top_n, exclude_seen=True
        )
    else:
        recs = ranked_popularity_df.head(top_n)
    return {"model": "popularity", "user_id": user_id, "recommendations": _df_to_records(recs)}


@app.get("/recommendations/similar/{product_id}")
def get_similar_products(
    product_id: str,
    top_n: int = Query(default=5, ge=1, le=50),
):
    recs = content_mod.recommend_similar_products(
        product_id, products_df, similarity_matrix, top_n=top_n
    )
    if recs.empty:
        raise HTTPException(status_code=404, detail=f"Product '{product_id}' not found")
    return {"model": "content_similar", "product_id": product_id, "recommendations": _df_to_records(recs)}


@app.get("/recommendations/content/{user_id}")
def get_content_recommendations(
    user_id: str,
    top_n: int = Query(default=5, ge=1, le=50),
):
    recs = content_mod.recommend_for_user(
        user_id, interactions_df, products_df, tfidf_matrix, top_n=top_n, exclude_seen=True
    )
    return {"model": "content_based", "user_id": user_id, "recommendations": _df_to_records(recs)}


@app.get("/recommendations/collaborative/{user_id}")
def get_collaborative_recommendations(
    user_id: str,
    top_n: int = Query(default=5, ge=1, le=50),
):
    recs = collaborative_mod.recommend_for_user(
        user_id, matrix_df, confidence_matrix, user_sim_df, products_df, top_n=top_n
    )
    return {"model": "collaborative_filtering", "user_id": user_id, "recommendations": _df_to_records(recs)}


@app.get("/recommendations/hybrid/{user_id}")
def get_hybrid_recommendations(
    user_id: str,
    top_n: int = Query(default=5, ge=1, le=50),
    alpha: float = Query(default=0.5, ge=0.0, le=1.0),
):
    recs = hybrid_mod.recommend_hybrid_for_user(
        user_id,
        interactions_df,
        products_df,
        tfidf_matrix,
        matrix_df,
        confidence_matrix,
        user_sim_df,
        alpha=alpha,
        top_n=top_n,
        exclude_seen=True,
    )
    return {
        "model": "hybrid",
        "user_id": user_id,
        "alpha": alpha,
        "recommendations": _df_to_records(recs),
    }

scheduler = BackgroundScheduler()
scheduler.add_job(full_retrain_job, "interval", minutes=15, id="full_retrain")
scheduler.start()

@app.on_event("shutdown")
def shutdown_scheduler():
    scheduler.shutdown(wait=False)


@app.post("/retrain-now")
def trigger_full_retrain():
    full_retrain_job()
    return {"status": "retrain triggered manually"}