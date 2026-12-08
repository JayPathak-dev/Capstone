from typing import Any, Callable, Dict, List, Optional
import numpy as np
import pandas as pd


def compute_shap_attributions(
    pipeline: Any,
    df_row: pd.DataFrame,
    background_df: Optional[pd.DataFrame],
    predict_fn: Optional[Callable[[pd.DataFrame], np.ndarray]] = None,
    n_permutations: int = 16,
    random_state: int = 42,
) -> Dict[str, Any]:
    """
    Compute Shapley additive feature attributions (SHAP values) for a trained
    scikit-learn pipeline on a single feature row.

    Uses `shap.TreeExplainer` when the `shap` library is installed and compatible,
    and otherwise executes vectorized interventional antithetic permutation
    Shapley sampling over the model's exact prediction function.
    """
    feature_names = list(df_row.columns)

    # Attempt native `shap` library first if installed in runtime
    try:
        import shap  # type: ignore

        if hasattr(pipeline, "named_steps") and "preprocessor" in pipeline.named_steps:
            pre = pipeline.named_steps["preprocessor"]
            estimator = list(pipeline.named_steps.values())[-1]
            X_trans = pre.transform(df_row)
            explainer = shap.TreeExplainer(estimator)
            raw_vals = explainer.shap_values(X_trans)
            if isinstance(raw_vals, list):
                raw_vals = raw_vals[1] if len(raw_vals) > 1 else raw_vals[0]
            trans_names = list(pre.get_feature_names_out())
            grouped: Dict[str, float] = {f: 0.0 for f in feature_names}
            for t_name, val in zip(trans_names, np.asarray(raw_vals)[0]):
                clean_name = t_name.split("__", 1)[-1]
                matched = next((f for f in feature_names if clean_name == f or clean_name.startswith(f + "_")), None)
                if matched:
                    grouped[matched] += float(val)
            base_val = float(np.atleast_1d(explainer.expected_value)[-1])
            return {
                "method": "TreeSHAP",
                "base_value": round(base_val, 4),
                "attributions": {k: round(v, 4) for k, v in grouped.items()},
            }
    except Exception:
        pass

    # Vectorized Interventional Antithetic Permutation Shapley
    if predict_fn is None:
        if hasattr(pipeline, "predict_proba"):
            predict_fn = lambda df: pipeline.predict_proba(df)[:, 1]
        else:
            predict_fn = lambda df: pipeline.predict(df)

    if background_df is None or len(background_df) == 0:
        bg = df_row.copy()
    else:
        bg = background_df[feature_names].copy()

    # Use representative background baseline rows (up to 24 evenly spaced across distribution)
    rng = np.random.default_rng(random_state)
    n_bg = min(24, len(bg))
    if len(bg) > n_bg:
        bg_indices = np.linspace(0, len(bg) - 1, num=n_bg, dtype=int)
    else:
        bg_indices = np.arange(len(bg))
    bg_rows = bg.iloc[bg_indices].reset_index(drop=True)

    target_vals = df_row.iloc[0].to_dict()
    n_features = len(feature_names)

    # Build batch of coalitions for M permutations across sampled background rows
    # For each permutation pi and each step j, evaluate f(S union {j}) - f(S)
    total_shap = np.zeros(n_features, dtype=float)
    base_preds = predict_fn(bg_rows)
    base_value = float(np.mean(base_preds))
    target_pred = float(predict_fn(df_row)[0])

    # Generate antithetic permutations
    perms: List[np.ndarray] = []
    for _ in range(max(4, n_permutations // 2)):
        p = rng.permutation(n_features)
        perms.append(p)
        perms.append(p[::-1])

    # Construct all evaluation rows in a single batch for speed
    batch_records: List[Dict[str, Any]] = []
    meta_steps: List[tuple[int, int, int]] = []  # (perm_idx, bg_idx, feat_idx)

    # Precompute baseline records
    bg_dicts = bg_rows.to_dict(orient="records")

    for p_idx, perm in enumerate(perms):
        for b_idx, b_dict in enumerate(bg_dicts):
            current = dict(b_dict)
            # Initial state matches bg row
            for step_pos, feat_idx in enumerate(perm):
                f_name = feature_names[feat_idx]
                current = dict(current)
                current[f_name] = target_vals[f_name]
                batch_records.append(current)
                meta_steps.append((p_idx, b_idx, int(feat_idx)))

    batch_df = pd.DataFrame(batch_records, columns=feature_names)
    batch_preds = np.asarray(predict_fn(batch_df), dtype=float)

    # Accumulate marginal contributions
    counts = np.zeros(n_features, dtype=float)
    idx_cursor = 0
    for p_idx, perm in enumerate(perms):
        for b_idx in range(len(bg_dicts)):
            prev_pred = float(base_preds[b_idx])
            for feat_idx in perm:
                curr_pred = float(batch_preds[idx_cursor])
                total_shap[feat_idx] += curr_pred - prev_pred
                counts[feat_idx] += 1.0
                prev_pred = curr_pred
                idx_cursor += 1

    shap_values = total_shap / np.maximum(1.0, counts)

    # Exact efficiency rescaling if small sampling variance exists
    diff = target_pred - base_value
    shap_sum = float(np.sum(shap_values))
    if abs(shap_sum) > 1e-6 and abs(diff) > 1e-6:
        shap_values = shap_values * (diff / shap_sum)

    attributions = {
        feature_names[i]: round(float(shap_values[i]), 4)
        for i in range(n_features)
    }

    return {
        "method": "Interventional Permutation SHAP",
        "base_value": round(base_value, 4),
        "prediction": round(target_pred, 4),
        "attributions": attributions,
    }
