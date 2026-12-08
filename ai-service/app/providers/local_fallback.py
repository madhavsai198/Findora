import math
import re
from collections import Counter
from io import BytesIO

import numpy as np
from PIL import Image

from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.schemas.matching import (
    MatchCandidateInput,
    MatchSignalBreakdown,
    MatchTargetInput,
    RankedMatchResult,
)
from app.utils.image_loader import LoadedImage

KNOWN_COLORS = {
    "black", "white", "gray", "grey", "silver", "blue", "navy", "red", "maroon",
    "green", "olive", "yellow", "gold", "orange", "purple", "violet", "pink",
    "brown", "tan", "beige", "teal", "rose", "space gray", "matte black",
}

COMMON_BRANDS = {
    "apple", "sony", "samsung", "dell", "hp", "lenovo", "asus", "acer", "bose",
    "jbl", "sennheiser", "logitech", "anker", "herschel", "nike", "adidas", "puma",
    "janport", "jansport", "wildcraft", "fastrack", "casio", "fossil", "boat",
    "oneplus", "xiaomi", "realme", "nothing", "hydro flask", "stanley", "milton",
}

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "near", "into", "inside",
    "around", "about", "found", "lost", "item", "left", "kept", "very", "have",
    "has", "was", "were", "are", "been", "being", "some", "there", "their",
}

CATEGORY_COMPATIBILITY = {
    ("BAG", "ACCESSORIES"): 0.45,
    ("ACCESSORIES", "BAG"): 0.45,
    ("WALLET_ID", "DOCUMENTS"): 0.55,
    ("DOCUMENTS", "WALLET_ID"): 0.55,
    ("ELECTRONICS", "ACCESSORIES"): 0.35,
    ("ACCESSORIES", "ELECTRONICS"): 0.35,
}


def tokenize(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]{2,}", (text or "").lower())
    return [w for w in words if w not in STOPWORDS]


def cosine_text_similarity(text_a: str, text_b: str) -> float:
    tokens_a = tokenize(text_a)
    tokens_b = tokenize(text_b)
    if not tokens_a or not tokens_b:
        return 0.0

    # Combine unigrams + character 3-grams for robust lexical & typo-resilient similarity
    def vectorize(tokens: list[str], raw: str) -> Counter[str]:
        vec: Counter[str] = Counter(tokens)
        cleaned = re.sub(r"[^a-z0-9]+", " ", raw.lower()).strip()
        for i in range(max(0, len(cleaned) - 2)):
            vec[f"#{cleaned[i:i+3]}"] += 0.35
        return vec

    va = vectorize(tokens_a, text_a)
    vb = vectorize(tokens_b, text_b)
    common = set(va.keys()) & set(vb.keys())
    dot = sum(va[k] * vb[k] for k in common)
    norm_a = math.sqrt(sum(v * v for v in va.values()))
    norm_b = math.sqrt(sum(v * v for v in vb.values()))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return round(min(1.0, max(0.0, dot / (norm_a * norm_b))), 4)


def compute_image_histogram_similarity(
    images_a: list[LoadedImage],
    images_b: list[LoadedImage],
) -> float | None:
    """Compute lightweight Pillow RGB color-histogram cosine similarity across image pairs."""
    if not images_a or not images_b:
        return None

    def to_hist(img_obj: LoadedImage) -> np.ndarray:
        with Image.open(BytesIO(img_obj.bytes_data)) as pil_img:
            rgb = pil_img.convert("RGB").resize((64, 64))
            hist = np.array(rgb.histogram(), dtype=np.float32)
            norm = np.linalg.norm(hist)
            return hist / norm if norm > 0 else hist

    vecs_a = [to_hist(im) for im in images_a]
    vecs_b = [to_hist(im) for im in images_b]

    best = 0.0
    for va in vecs_a:
        for vb in vecs_b:
            sim = float(np.dot(va, vb))
            if sim > best:
                best = sim
    return round(min(1.0, max(0.0, best)), 4)


def extract_color_from_text(text: str) -> str | None:
    lowered = text.lower()
    for color in sorted(KNOWN_COLORS, key=len, reverse=True):
        if re.search(rf"\b{re.escape(color)}\b", lowered):
            return color.title()
    return None


def extract_brand_from_text(text: str) -> str | None:
    lowered = text.lower()
    for brand in sorted(COMMON_BRANDS, key=len, reverse=True):
        if re.search(rf"\b{re.escape(brand)}\b", lowered):
            return brand.upper() if brand in {"hp", "jbl"} else brand.title()
    return None


def analyze_with_local_fallback(
    request: AnalyzeRequest,
    loaded_images: list[LoadedImage],
    reason: str,
) -> AnalyzeResponse:
    combined_text = " ".join(filter(None, [request.title, request.description]))
    tokens = tokenize(combined_text)
    freq = Counter(tokens)
    keywords = [word for word, _ in freq.most_common(8)]

    detected_color = extract_color_from_text(combined_text)
    detected_brand = extract_brand_from_text(combined_text)

    # Identify distinctive clues only when explicitly stated in the text
    feature_candidates: list[str] = []
    clue_patterns = [
        r"(sticker[^.,;]*)",
        r"(scratch[^.,;]*)",
        r"(scuff[^.,;]*)",
        r"(engrav[^.,;]*)",
        r"(keychain[^.,;]*)",
        r"(case[^.,;]*)",
        r"(pouch[^.,;]*)",
        r"(tag[^.,;]*)",
    ]
    for pattern in clue_patterns:
        for match in re.findall(pattern, combined_text, flags=re.IGNORECASE):
            cleaned = match.strip()
            if cleaned and cleaned not in feature_candidates:
                feature_candidates.append(cleaned[:120])

    item_type = request.title.strip() if request.title else f"{request.category.replace('_', ' ').title()} Item"
    summary_parts = [f"Fallback keyword analysis for {request.reportType.lower()} {request.category.lower()} report"]
    if detected_brand:
        summary_parts.append(f"brand '{detected_brand}'")
    if detected_color:
        summary_parts.append(f"color '{detected_color}'")
    if loaded_images:
        summary_parts.append(f"{len(loaded_images)} validated image(s) inspected locally without VLM")

    return AnalyzeResponse(
        identifiedItemType=item_type,
        mainColor=detected_color,
        brand=detected_brand,
        distinctiveVisualFeatures=feature_candidates[:5],
        relevantKeywords=keywords,
        summary="; ".join(summary_parts) + ".",
        analysisStatus="DEGRADED",
        degradedMode=True,
        degradedReason=reason,
        provider="local-heuristic-fallback",
        modelUsed="tfidf-regex-pillow-fallback",
        imagesProcessed=len(loaded_images),
    )


def compute_category_score(cat_a: str, cat_b: str) -> float:
    if cat_a == cat_b:
        return 1.0
    return CATEGORY_COMPATIBILITY.get((cat_a, cat_b), 0.1)


def compute_color_score(target: MatchTargetInput, candidate: MatchCandidateInput) -> float:
    c1 = (target.primaryColor or extract_color_from_text(target.description) or "").strip().lower()
    c2 = (candidate.primaryColor or extract_color_from_text(candidate.description) or "").strip().lower()
    if not c1 or not c2:
        return 0.4  # Neutral when color is unspecified
    if c1 == c2 or c1 in c2 or c2 in c1:
        return 1.0
    t1 = set(tokenize(c1))
    t2 = set(tokenize(c2))
    if t1 & t2:
        return 0.75
    return 0.05


def compute_brand_score(target: MatchTargetInput, candidate: MatchCandidateInput) -> float:
    b1 = (target.brand or extract_brand_from_text(target.description) or "").strip().lower()
    b2 = (candidate.brand or extract_brand_from_text(candidate.description) or "").strip().lower()
    if not b1 or not b2:
        return 0.45  # Neutral when brand not provided on one side
    if b1 == b2:
        return 1.0
    if b1 in b2 or b2 in b1:
        return 0.85
    return 0.05


def compute_spatio_temporal_score(target: MatchTargetInput, candidate: MatchCandidateInput) -> float:
    loc_score = 0.5
    if (
        target.latitude is not None
        and target.longitude is not None
        and candidate.latitude is not None
        and candidate.longitude is not None
    ):
        # Haversine distance in km
        r_km = 6371.0
        lat1, lon1, lat2, lon2 = map(
            math.radians,
            [target.latitude, target.longitude, candidate.latitude, candidate.longitude],
        )
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
        dist_km = 2 * r_km * math.asin(math.sqrt(a))
        loc_score = math.exp(-dist_km / 1.5)
    elif target.locationLabel and candidate.locationLabel:
        loc_score = max(
            0.25,
            cosine_text_similarity(target.locationLabel, candidate.locationLabel),
        )

    time_score = 0.65
    if target.timestamp and candidate.timestamp:
        diff_hours = abs((candidate.timestamp - target.timestamp).total_seconds()) / 3600.0
        # Soft temporal plausibility supporting both found>=lost and reverse-order found<lost
        time_score = math.exp(-diff_hours / 96.0)

    if target.eventId and candidate.eventId and target.eventId == candidate.eventId:
        loc_score = min(1.0, loc_score + 0.2)

    return round(0.6 * loc_score + 0.4 * time_score, 4)


def score_candidate_locally(
    target: MatchTargetInput,
    candidate: MatchCandidateInput,
    target_images: list[LoadedImage],
    candidate_images: list[LoadedImage],
) -> RankedMatchResult:
    cat_score = compute_category_score(target.category, candidate.category)
    desc_a = " ".join(filter(None, [target.title, target.description]))
    desc_b = " ".join(filter(None, [candidate.title, candidate.description]))
    desc_score = cosine_text_similarity(desc_a, desc_b)
    color_score = compute_color_score(target, candidate)
    brand_score = compute_brand_score(target, candidate)

    feat_a = target.distinctiveFeatures or target.description
    feat_b = candidate.distinctiveFeatures or candidate.description
    feat_score = cosine_text_similarity(feat_a, feat_b)

    img_score = compute_image_histogram_similarity(target_images, candidate_images)
    st_score = compute_spatio_temporal_score(target, candidate)

    weights = {
        "cat": 0.16,
        "desc": 0.28,
        "color": 0.15,
        "brand": 0.12,
        "feat": 0.15,
        "st": 0.14,
    }
    if img_score is not None:
        # Include visual similarity weight and re-normalize to sum 1.0
        raw_total = (
            0.14 * cat_score
            + 0.24 * desc_score
            + 0.13 * color_score
            + 0.10 * brand_score
            + 0.13 * feat_score
            + 0.14 * img_score
            + 0.12 * st_score
        )
    else:
        raw_total = (
            weights["cat"] * cat_score
            + weights["desc"] * desc_score
            + weights["color"] * color_score
            + weights["brand"] * brand_score
            + weights["feat"] * feat_score
            + weights["st"] * st_score
        )

    overall = round(min(1.0, max(0.0, raw_total)), 4)

    explanations: list[str] = []
    if cat_score >= 0.9:
        explanations.append(f"Category matches ({target.category}).")
    elif cat_score >= 0.4:
        explanations.append(f"Compatible categories ({target.category} / {candidate.category}).")
    else:
        explanations.append(f"Different categories ({target.category} vs {candidate.category}).")

    if brand_score >= 0.85:
        explanations.append("Brand alignment detected.")
    if color_score >= 0.75:
        explanations.append("Primary colors align.")
    if desc_score >= 0.35:
        explanations.append(f"Description similarity score: {round(desc_score * 100)}%.")
    if img_score is not None:
        explanations.append(f"Local visual color-histogram similarity: {round(img_score * 100)}%.")
    if target.eventId and candidate.eventId and target.eventId == candidate.eventId:
        explanations.append("Both reports are associated with the same event.")
    elif st_score >= 0.55:
        explanations.append("Location and timestamp context are plausible.")

    explanations.append("Potential match only — ownership verification is required before claiming.")

    return RankedMatchResult(
        candidateId=candidate.id,
        candidateReportType=candidate.reportType,
        overallScore=overall,
        signalBreakdown=MatchSignalBreakdown(
            categoryScore=round(cat_score, 4),
            descriptionScore=round(desc_score, 4),
            colorScore=round(color_score, 4),
            brandScore=round(brand_score, 4),
            distinctiveFeaturesScore=round(feat_score, 4),
            imageScore=img_score,
            spatioTemporalScore=round(st_score, 4),
        ),
        explanation=explanations,
        summary=f"Potential match ({round(overall * 100)}% heuristic similarity); requires ownership verification.",
    )
