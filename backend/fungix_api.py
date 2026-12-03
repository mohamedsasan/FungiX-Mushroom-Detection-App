
import base64
import binascii
import io
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import xgboost as xgb

from fastapi import FastAPI, HTTPException, Request
from PIL import Image, UnidentifiedImageError

from tensorflow.keras.utils import img_to_array
from tensorflow.keras.applications import MobileNetV2
from tensorflow.keras.applications.mobilenet_v2 import (
    preprocess_input,
    decode_predictions,
)

from multimodal_mushroom import (
    build_vit_model,
    perform_fusion,
    IMG_SIZE,
    CLASS_NAMES,
)


# ============================================================
# PATHS AND CONFIGURATION
# ============================================================

BASE_DIR = Path(__file__).resolve().parent.parent

VIT_WEIGHTS = BASE_DIR / "ViT" / "model.weights.h5"
XGB_PATH = BASE_DIR / "XG_Boost" / "XGBoost_Mushroom_Model.json"
FEATURE_ENCODERS_PATH = BASE_DIR / "XG_Boost" / "Feature_Encoders.pkl"
TARGET_ENCODER_PATH = BASE_DIR / "XG_Boost" / "Target_Encoder.pkl"

IMAGE_SIZE = IMG_SIZE

# Maximum actual image size: 10 MB
MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024

# Base64 increases image size by approximately 33%.
# Therefore, allow 14 MB for multipart text fields.
MAX_FORM_PART_SIZE_BYTES = 14 * 1024 * 1024

IMAGE_TOO_LARGE_MESSAGE = (
    "Image must not exceed 10 MB. Please select a smaller image."
)

app = FastAPI(
    title="FungiX TensorFlow Mushroom API",
    version="1.2.0",
)

vit_model = None
xgb_model = None
feature_encoders = None
target_encoder = None
screen_model = None


# ============================================================
# COMMON IMAGE VALIDATION
# ============================================================

def validate_image_size(raw: bytes):
    """
    Validate the actual decoded image size.

    Images up to and including 10 MB are accepted.
    Images larger than 10 MB are rejected.
    """

    if len(raw) > MAX_IMAGE_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=IMAGE_TOO_LARGE_MESSAGE,
        )


# ============================================================
# LOAD MODELS
# ============================================================

@app.on_event("startup")
def load_models():
    global vit_model
    global xgb_model
    global feature_encoders
    global target_encoder
    global screen_model

    required_files = [
        VIT_WEIGHTS,
        XGB_PATH,
        FEATURE_ENCODERS_PATH,
        TARGET_ENCODER_PATH,
    ]

    missing_files = [
        str(path)
        for path in required_files
        if not path.is_file()
    ]

    if missing_files:
        raise RuntimeError(
            "Missing model files: " + ", ".join(missing_files)
        )

    try:
        # Load TensorFlow Vision Transformer
        vit_model = build_vit_model()
        vit_model.load_weights(str(VIT_WEIGHTS))

        # Load XGBoost classifier
        xgb_model = xgb.XGBClassifier()
        xgb_model.load_model(str(XGB_PATH))

        # Load feature encoders
        feature_encoders = joblib.load(FEATURE_ENCODERS_PATH)

        # Load target encoder
        target_encoder = joblib.load(TARGET_ENCODER_PATH)

        if not isinstance(feature_encoders, dict):
            raise TypeError(
                "Feature_Encoders.pkl must contain a dictionary."
            )

        if not feature_encoders:
            raise ValueError(
                "No morphology feature encoders were loaded."
            )

        if len(CLASS_NAMES) != 2:
            raise ValueError(
                "This API expects exactly two classes: "
                "Edible and Poisonous."
            )

        print("FungiX models loaded successfully.")
        print(f"Image size: {IMAGE_SIZE}")
        print(f"Feature order: {list(feature_encoders.keys())}")

        # Preliminary ImageNet-based screening model.
        # This does not alter the /predict model.
        screen_model = MobileNetV2(
            weights="imagenet",
            include_top=True,
        )

        print(f"Classes: {list(CLASS_NAMES)}")
        print("MobileNetV2 screening model loaded.")

        print("Maximum image size: 10 MB")
        print("Maximum multipart text part size: 14 MB")

    except Exception as exc:
        raise RuntimeError(
            f"Failed to load FungiX models: {exc}"
        ) from exc


# ============================================================
# HEALTH CHECK
# ============================================================

@app.get("/")
def health():
    models_loaded = all(
        item is not None
        for item in (
            vit_model,
            xgb_model,
            feature_encoders,
            target_encoder,
            screen_model,
        )
    )

    return {
        "service": "FungiX TensorFlow + XGBoost API",
        "status": "running" if models_loaded else "models_not_loaded",
        "models_loaded": models_loaded,
        "max_image_size_mb": 10,
    }


# ============================================================
# MORPHOLOGY FEATURES
# ============================================================

@app.get("/features")
def features():
    if feature_encoders is None:
        raise HTTPException(
            status_code=503,
            detail="Feature encoders are not loaded.",
        )

    return {
        "feature_order": list(feature_encoders.keys()),
        "categories": {
            key: [str(value) for value in values]
            for key, values in feature_encoders.items()
        },
    }


# ============================================================
# IMAGE VALIDATION / SCREENING
# ============================================================

@app.post("/screen")
async def screen(request: Request):
    """
    Preliminary mushroom-image screening using ImageNet MobileNetV2.

    Maximum actual image size: 10 MB.
    Maximum Base64 multipart field size: 14 MB.

    This is a heuristic, not a dedicated mushroom detector.
    """

    if screen_model is None:
        raise HTTPException(
            status_code=503,
            detail="The image screening model is not loaded.",
        )

    # Manually parse multipart data with an increased part-size limit.
    form = await request.form(
        max_part_size=MAX_FORM_PART_SIZE_BYTES
    )

    try:
        image_base64 = form.get("image_base64")
        image_mime_type = form.get(
            "image_mime_type",
            "image/jpeg",
        )

        if not isinstance(image_base64, str) or not image_base64.strip():
            raise HTTPException(
                status_code=400,
                detail="No image provided. Please select an image.",
            )

        encoded = image_base64.strip()

        # Accept raw Base64 or a data URI.
        if encoded.startswith("data:"):
            if "," not in encoded:
                raise HTTPException(
                    status_code=400,
                    detail="Malformed image data URI.",
                )

            encoded = encoded.split(",", 1)[1]

        encoded = "".join(encoded.split())

        try:
            raw = base64.b64decode(
                encoded,
                validate=True,
            )

        except (binascii.Error, ValueError) as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid Base64 image data: {exc}",
            ) from exc

        if not raw:
            raise HTTPException(
                status_code=400,
                detail="The supplied image is empty.",
            )

        # Enforce the actual 10 MB image limit.
        validate_image_size(raw)

        # Decode image
        try:
            with Image.open(io.BytesIO(raw)) as img:
                pil_image = img.convert("RGB")

        except (
            UnidentifiedImageError,
            OSError,
            ValueError,
        ) as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Could not decode the supplied image: {exc}",
            ) from exc

        # Prepare MobileNetV2 input
        pil_image = pil_image.resize((224, 224))

        image_array = np.expand_dims(
            img_to_array(pil_image),
            axis=0,
        )

        image_array = preprocess_input(image_array)

        # MobileNetV2 screening prediction
        predictions = screen_model.predict(
            image_array,
            verbose=0,
        )

        decoded = decode_predictions(
            predictions,
            top=5,
        )[0]

        mushroom_keywords = (
            "mushroom",
            "agaric",
            "bolete",
            "toadstool",
            "fungus",
        )

        matched_predictions = []

        for _, label, confidence in decoded:
            if any(
                word in label.lower()
                for word in mushroom_keywords
            ):
                matched_predictions.append({
                    "label": label,
                    "confidence": float(confidence),
                })

        is_mushroom = bool(matched_predictions)

        return {
            "success": True,
            "is_mushroom": is_mushroom,
            "screening_performed": True,
            "matched_predictions": matched_predictions,
            "message": (
                "Mushroom-like image detected."
                if is_mushroom
                else "This image was not recognized as a mushroom."
            ),
            "warning": (
                "This is only a preliminary ImageNet-based screening result. "
                "It may incorrectly accept or reject images. It does not "
                "identify mushroom species or determine whether a mushroom "
                "is safe to eat."
            ),
        }

    except HTTPException:
        raise

    except Exception as exc:
        import traceback
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail=f"Image screening failed: {exc}",
        ) from exc

    finally:
        # Release multipart form resources.
        await form.close()


# ============================================================
# PREDICTION
#
# Supports:
#   1. image_base64 + morphology (React Native frontend)
#   2. image file + morphology (multipart file upload)
#
# Maximum actual image size: 10 MB.
# ============================================================

@app.post("/predict")
async def predict(request: Request):

    # Parse multipart form with increased Base64 part limit.
    form = await request.form(
        max_part_size=MAX_FORM_PART_SIZE_BYTES
    )

    image = form.get("image")

    try:

        # ----------------------------------------------------
        # Read form fields
        # ----------------------------------------------------

        morphology = form.get("morphology")
        image_base64 = form.get("image_base64")
        image_mime_type = form.get(
            "image_mime_type",
            "image/jpeg",
        )

        # ----------------------------------------------------
        # Check model availability
        # ----------------------------------------------------

        if any(
            item is None
            for item in (
                vit_model,
                xgb_model,
                feature_encoders,
                target_encoder,
            )
        ):
            raise HTTPException(
                status_code=503,
                detail=(
                    "Models are not loaded. "
                    "Check the backend startup logs."
                ),
            )

        # ----------------------------------------------------
        # Parse morphology JSON
        # ----------------------------------------------------

        try:
            morphology_data = json.loads(morphology)

        except (json.JSONDecodeError, TypeError) as exc:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Invalid morphology JSON. "
                    "Send a valid JSON object."
                ),
            ) from exc

        if not isinstance(morphology_data, dict):
            raise HTTPException(
                status_code=400,
                detail="Morphology must be a JSON object.",
            )

        # ----------------------------------------------------
        # Validate required morphology fields
        # ----------------------------------------------------

        expected_features = list(feature_encoders.keys())

        missing_features = [
            feature
            for feature in expected_features
            if feature not in morphology_data
        ]

        if missing_features:
            raise HTTPException(
                status_code=400,
                detail=f"Missing morphology features: {missing_features}",
            )

        # Reject unexpected keys.
        unexpected_features = [
            feature
            for feature in morphology_data
            if feature not in feature_encoders
        ]

        if unexpected_features:
            raise HTTPException(
                status_code=400,
                detail=f"Unexpected morphology features: {unexpected_features}",
            )

        # Normalize and validate each category.
        normalized_morphology = {}

        for feature, categories in feature_encoders.items():

            value = morphology_data[feature]

            if not isinstance(value, str):
                raise HTTPException(
                    status_code=400,
                    detail=f"Value for '{feature}' must be a string.",
                )

            value = value.strip().lower()

            allowed_categories = [
                str(category).strip().lower()
                for category in categories
            ]

            if value not in allowed_categories:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Invalid value for '{feature}': '{value}'. "
                        f"Allowed values: {allowed_categories}"
                    ),
                )

            normalized_morphology[feature] = value

        # ----------------------------------------------------
        # Read image from Base64 or uploaded file
        # ----------------------------------------------------

        raw = b""

        if isinstance(image_base64, str) and image_base64.strip():

            encoded = image_base64.strip()

            # Accept raw Base64 or a data URI.
            if encoded.startswith("data:"):

                if "," not in encoded:
                    raise HTTPException(
                        status_code=400,
                        detail="Malformed image data URI.",
                    )

                encoded = encoded.split(",", 1)[1]

            encoded = "".join(encoded.split())

            try:
                raw = base64.b64decode(
                    encoded,
                    validate=True,
                )

            except (binascii.Error, ValueError) as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid Base64 image data: {exc}",
                ) from exc

        elif image is not None and hasattr(image, "read"):

            raw = await image.read()

        else:

            raise HTTPException(
                status_code=400,
                detail=(
                    "No image provided. Send either 'image_base64' "
                    "or an uploaded file named 'image'."
                ),
            )

        if not raw:
            raise HTTPException(
                status_code=400,
                detail="The supplied image is empty.",
            )

        # ----------------------------------------------------
        # Enforce actual 10 MB image limit
        # ----------------------------------------------------

        validate_image_size(raw)

        # ----------------------------------------------------
        # Decode image and prepare ViT input
        # ----------------------------------------------------

        try:
            with Image.open(io.BytesIO(raw)) as img:
                pil_image = img.convert("RGB")

        except (
            UnidentifiedImageError,
            OSError,
            ValueError,
        ) as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Could not decode the supplied image: {exc}",
            ) from exc

        pil_image = pil_image.resize(
            (IMAGE_SIZE, IMAGE_SIZE)
        )

        image_array = np.expand_dims(
            img_to_array(pil_image),
            axis=0,
        )

        # ----------------------------------------------------
        # TensorFlow ViT prediction
        # ----------------------------------------------------

        vit_probabilities = np.asarray(
            vit_model.predict(
                image_array,
                verbose=0,
            )[0],
            dtype=float,
        ).reshape(-1)

        if len(vit_probabilities) != len(CLASS_NAMES):
            raise ValueError(
                "ViT output size does not match CLASS_NAMES. "
                f"Received {len(vit_probabilities)} values; "
                f"expected {len(CLASS_NAMES)}."
            )

        if not np.all(np.isfinite(vit_probabilities)):
            raise ValueError(
                "ViT returned non-finite probabilities."
            )

        # ----------------------------------------------------
        # Prepare XGBoost morphology input
        # ----------------------------------------------------

        frame = pd.DataFrame(
            [
                [
                    normalized_morphology[key]
                    for key in expected_features
                ]
            ],
            columns=expected_features,
        )

        # Match categorical feature schema used during training.
        for feature, categories in feature_encoders.items():

            frame[feature] = frame[feature].astype(
                pd.CategoricalDtype(categories=categories)
            )

        # ----------------------------------------------------
        # XGBoost prediction
        # ----------------------------------------------------

        raw_xgb = np.asarray(
            xgb_model.predict_proba(frame)[0],
            dtype=float,
        ).reshape(-1)

        xgb_probabilities = np.zeros(
            len(CLASS_NAMES),
            dtype=float,
        )

        for index, numeric_class in enumerate(xgb_model.classes_):

            encoded_class = int(numeric_class)

            decoded_label = str(
                target_encoder.inverse_transform(
                    [encoded_class]
                )[0]
            ).strip().lower()

            class_name = {
                "e": "Edible",
                "p": "Poisonous",
                "edible": "Edible",
                "poisonous": "Poisonous",
            }.get(decoded_label)

            if class_name not in CLASS_NAMES:
                raise ValueError(
                    "Unknown XGBoost target label: "
                    f"{decoded_label!r}. Expected labels that map to "
                    "'Edible' or 'Poisonous'."
                )

            if index >= len(raw_xgb):
                raise ValueError(
                    "XGBoost probability output does not match its classes."
                )

            class_index = list(CLASS_NAMES).index(class_name)

            xgb_probabilities[class_index] = raw_xgb[index]

        if not np.all(np.isfinite(xgb_probabilities)):
            raise ValueError(
                "XGBoost returned non-finite probabilities."
            )

        # ----------------------------------------------------
        # Fuse the two models
        # ----------------------------------------------------

        final_class, fused = perform_fusion(
            vit_probabilities,
            xgb_probabilities,
        )

        fused = np.asarray(
            fused,
            dtype=float,
        ).reshape(-1)

        if len(fused) != len(CLASS_NAMES):
            raise ValueError(
                "Fusion output size does not match CLASS_NAMES."
            )

        if not np.all(np.isfinite(fused)):
            raise ValueError(
                "Fusion returned non-finite probabilities."
            )

        if np.any(fused < 0) or np.any(fused > 1):
            raise ValueError(
                "Fusion probabilities must be between 0 and 1."
            )

        final_index = int(np.argmax(fused))

        # Use fused probabilities to keep prediction and confidence consistent.
        final_class = str(CLASS_NAMES[final_index])
        confidence = float(fused[final_index])

        # ----------------------------------------------------
        # Return prediction response
        # ----------------------------------------------------

        return {
            "success": True,
            "prediction": final_class,
            "class_id": final_index,
            "confidence": confidence,
            "probabilities": {
                str(CLASS_NAMES[0]): float(fused[0]),
                str(CLASS_NAMES[1]): float(fused[1]),
            },
            "models": {
                "image": {
                    "name": "TensorFlow ViT",
                    "probabilities": {
                        str(CLASS_NAMES[0]): float(vit_probabilities[0]),
                        str(CLASS_NAMES[1]): float(vit_probabilities[1]),
                    },
                },
                "morphology": {
                    "name": "XGBoost",
                    "probabilities": {
                        str(CLASS_NAMES[0]): float(xgb_probabilities[0]),
                        str(CLASS_NAMES[1]): float(xgb_probabilities[1]),
                    },
                },
                "fusion": {
                    "method": "70:30 probability fusion",
                    "weights": {
                        "ViT": 0.70,
                        "XGBoost": 0.30,
                    },
                    "probabilities": {
                        str(CLASS_NAMES[0]): float(fused[0]),
                        str(CLASS_NAMES[1]): float(fused[1]),
                    },
                },
            },
            "model_version": "TensorFlow ViT + XGBoost + 70:30 fusion",
            "safety_note": (
                "Educational prediction only. Never use this result to "
                "decide whether a mushroom is safe to eat."
            ),
        }

    except HTTPException:
        raise

    except Exception as exc:

        # Keep traceback in the backend terminal for debugging.
        import traceback
        traceback.print_exc()

        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {exc}",
        ) from exc

    finally:

        # Close multipart form and uploaded files.
        await form.close()
