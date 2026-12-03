"""
FungiX multimodal mushroom prediction module.

Expected model files (adjust paths if your project layout differs):
    ViT/model.weights.h5
    XG_Boost/XGBoost_Mushroom_Model.json
    XG_Boost/Feature_Encoders.pkl
    XG_Boost/Target_Encoder.pkl

Important:
- The ViT architecture below must exactly match the architecture used to
  create model.weights.h5.
- The model outputs are assumed to use [Edible, Poisonous] class order.
- Fusion weights are configured as 70% ViT and 30% XGBoost.
"""

from pathlib import Path
from typing import Mapping, Any

import joblib
import numpy as np
import pandas as pd
import tensorflow as tf
import xgboost as xgb
from tensorflow import keras
from tensorflow.keras import layers
from tensorflow.keras.utils import load_img, img_to_array


# ============================================================
# CONFIGURATION
# ============================================================

IMG_SIZE = 224
PATCH_SIZE = 16
NUM_PATCHES = (IMG_SIZE // PATCH_SIZE) ** 2

PROJECTION_DIM = 128
NUM_HEADS = 8
TRANSFORMER_LAYERS = 6
MLP_DIM = 256
DROPOUT = 0.1

CLASS_NAMES = ["Edible", "Poisonous"]

VIT_WEIGHT = 0.70
XGB_WEIGHT = 0.30

# Resolve paths from this file and its parent folders so the module works
# when launched from either the project root or a backend/ subfolder.
MODULE_DIR = Path(__file__).resolve().parent
PROJECT_DIR = MODULE_DIR.parent

def _find_file(relative_path: str) -> Path:
    candidates = [
        MODULE_DIR / relative_path,
        PROJECT_DIR / relative_path,
        Path.cwd() / relative_path,
    ]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    # Return the expected project-root location for a useful error message.
    return PROJECT_DIR / relative_path


VIT_WEIGHTS = _find_file("ViT/model.weights.h5")
XGB_MODEL = _find_file("XG_Boost/XGBoost_Mushroom_Model.json")
FEATURE_ENCODERS = _find_file("XG_Boost/Feature_Encoders.pkl")
TARGET_ENCODER = _find_file("XG_Boost/Target_Encoder.pkl")


# ============================================================
# IMAGE PREPROCESSING
# ============================================================

# The ViT model performs resize/rescale internally. Supply RGB pixel values
# in the 0..255 range to avoid accidentally rescaling twice.
resize_and_rescale = keras.Sequential(
    [
        layers.Resizing(IMG_SIZE, IMG_SIZE),
        layers.Rescaling(1.0 / 255.0),
    ],
    name="resize_and_rescale",
)


# ============================================================
# PATCH EMBEDDING
# ============================================================

@keras.utils.register_keras_serializable(package="FungiX")
class PatchEmbedding(layers.Layer):
    def __init__(self, num_patches, projection_dim, **kwargs):
        super().__init__(**kwargs)
        self.num_patches = int(num_patches)
        self.projection_dim = int(projection_dim)
        self.projection = layers.Dense(self.projection_dim, name="projection")
        self.cls_token = self.add_weight(
            name="cls_token",
            shape=(1, 1, self.projection_dim),
            initializer="zeros",
            trainable=True,
        )
        self.position_embedding = layers.Embedding(
            input_dim=self.num_patches + 1,
            output_dim=self.projection_dim,
            name="position_embedding",
        )

    def call(self, images):
        batch_size = tf.shape(images)[0]
        grid_size = int(self.num_patches ** 0.5)
        if grid_size * grid_size != self.num_patches:
            raise ValueError("num_patches must be a perfect square")
        patch_size = IMG_SIZE // grid_size

        patches = tf.image.extract_patches(
            images=images,
            sizes=[1, patch_size, patch_size, 1],
            strides=[1, patch_size, patch_size, 1],
            rates=[1, 1, 1, 1],
            padding="VALID",
        )
        patch_dims = tf.shape(patches)[-1]
        patches = tf.reshape(patches, [batch_size, -1, patch_dims])
        patch_embeddings = self.projection(patches)

        cls_tokens = tf.broadcast_to(
            self.cls_token,
            [batch_size, 1, self.projection_dim],
        )
        patch_embeddings = tf.concat([cls_tokens, patch_embeddings], axis=1)

        positions = tf.range(start=0, limit=self.num_patches + 1, delta=1)
        return patch_embeddings + self.position_embedding(positions)

    def get_config(self):
        config = super().get_config()
        config.update(
            {
                "num_patches": self.num_patches,
                "projection_dim": self.projection_dim,
            }
        )
        return config


# ============================================================
# TRANSFORMER BLOCK
# ============================================================

@keras.utils.register_keras_serializable(package="FungiX")
class TransformerBlock(layers.Layer):
    def __init__(
        self,
        projection_dim,
        num_heads,
        mlp_dim,
        dropout_rate=0.1,
        **kwargs,
    ):
        super().__init__(**kwargs)
        self.projection_dim = int(projection_dim)
        self.num_heads = int(num_heads)
        self.mlp_dim = int(mlp_dim)
        self.dropout_rate = float(dropout_rate)

        self.norm1 = layers.LayerNormalization(epsilon=1e-6, name="norm1")
        self.attn = layers.MultiHeadAttention(
            num_heads=self.num_heads,
            key_dim=self.projection_dim // self.num_heads,
            dropout=self.dropout_rate,
            name="attention",
        )
        self.drop1 = layers.Dropout(self.dropout_rate, name="drop1")
        self.norm2 = layers.LayerNormalization(epsilon=1e-6, name="norm2")
        self.mlp = keras.Sequential(
            [
                layers.Dense(self.mlp_dim, activation=tf.nn.gelu),
                layers.Dropout(self.dropout_rate),
                layers.Dense(self.projection_dim),
                layers.Dropout(self.dropout_rate),
            ],
            name="mlp",
        )

    def call(self, x, training=False, return_attention_scores=False):
        normalized = self.norm1(x)

        if return_attention_scores:
            attention_output, attention_scores = self.attn(
                normalized,
                normalized,
                training=training,
                return_attention_scores=True,
            )
        else:
            attention_output = self.attn(
                normalized,
                normalized,
                training=training,
            )
            attention_scores = None

        x = x + self.drop1(attention_output, training=training)
        x = x + self.mlp(self.norm2(x), training=training)

        if return_attention_scores:
            return x, attention_scores
        return x

    def get_config(self):
        config = super().get_config()
        config.update(
            {
                "projection_dim": self.projection_dim,
                "num_heads": self.num_heads,
                "mlp_dim": self.mlp_dim,
                "dropout_rate": self.dropout_rate,
            }
        )
        return config


# ============================================================
# BUILD VIT MODEL
# ============================================================

def build_vit_model():
    inputs = keras.Input(shape=(IMG_SIZE, IMG_SIZE, 3), name="image")

    # This layer expects 0..255 RGB values and rescales to 0..1.
    x = resize_and_rescale(inputs)
    x = PatchEmbedding(
        num_patches=NUM_PATCHES,
        projection_dim=PROJECTION_DIM,
        name="patch_embedding",
    )(x)

    for i in range(TRANSFORMER_LAYERS):
        x = TransformerBlock(
            projection_dim=PROJECTION_DIM,
            num_heads=NUM_HEADS,
            mlp_dim=MLP_DIM,
            dropout_rate=DROPOUT,
            name=f"transformer_block_{i}",
        )(x)

    x = layers.LayerNormalization(epsilon=1e-6, name="final_norm")(x)
    cls_output = x[:, 0, :]
    x = layers.Dropout(DROPOUT, name="head_dropout_1")(cls_output)
    x = layers.Dense(128, activation=tf.nn.gelu, name="head_dense")(x)
    x = layers.Dropout(DROPOUT, name="head_dropout_2")(x)
    outputs = layers.Dense(2, activation="softmax", name="classifier")(x)

    return keras.Model(inputs=inputs, outputs=outputs, name="ViT_Mushroom")


# ============================================================
# MODEL LOADING HELPERS
# ============================================================

def load_feature_encoders(path=FEATURE_ENCODERS):
    path = Path(path)
    if not path.is_file():
        raise FileNotFoundError(f"Feature encoder file not found: {path}")
    encoders = joblib.load(path)
    if not isinstance(encoders, Mapping):
        raise TypeError("Feature encoders must be a mapping of feature to categories")
    return encoders


def load_target_encoder(path=TARGET_ENCODER):
    path = Path(path)
    if not path.is_file():
        raise FileNotFoundError(f"Target encoder file not found: {path}")
    return joblib.load(path)


def load_vit_model(weights_path=VIT_WEIGHTS):
    weights_path = Path(weights_path)
    if not weights_path.is_file():
        raise FileNotFoundError(f"ViT weights file not found: {weights_path}")
    model = build_vit_model()
    # Fails clearly if the architecture does not match the saved weights.
    model.load_weights(str(weights_path))
    return model


def load_xgboost_model(model_path=XGB_MODEL):
    model_path = Path(model_path)
    if not model_path.is_file():
        raise FileNotFoundError(f"XGBoost model file not found: {model_path}")
    model = xgb.XGBClassifier()
    model.load_model(str(model_path))
    return model


# ============================================================
# IMAGE PREDICTION
# ============================================================

def _validate_probabilities(probabilities, expected_length=2, model_name="model"):
    probabilities = np.asarray(probabilities, dtype=np.float64).reshape(-1)
    if probabilities.shape != (expected_length,):
        raise ValueError(
            f"{model_name} must return {expected_length} probabilities; "
            f"received shape {probabilities.shape}"
        )
    if not np.isfinite(probabilities).all():
        raise ValueError(f"{model_name} returned non-finite probabilities")
    if np.any(probabilities < 0):
        raise ValueError(f"{model_name} returned negative probabilities")

    total = float(probabilities.sum())
    if total <= 0:
        raise ValueError(f"{model_name} probabilities sum to zero")
    return probabilities / total


def predict_with_vit(image_path, model=None, weights_path=VIT_WEIGHTS):
    """Predict Edible/Poisonous from an image path."""
    if model is None:
        model = load_vit_model(weights_path)

    image = load_img(
        image_path,
        color_mode="rgb",
        target_size=(IMG_SIZE, IMG_SIZE),
    )
    image_array = img_to_array(image).astype(np.float32)
    batch = np.expand_dims(image_array, axis=0)

    probabilities = model.predict(batch, verbose=0)[0]
    probabilities = _validate_probabilities(
        probabilities, model_name="ViT"
    )
    predicted_class = CLASS_NAMES[int(np.argmax(probabilities))]
    return predicted_class, probabilities


def predict_with_vit_bytes(image_bytes, model):
    """Predict directly from uploaded image bytes without a temporary file."""
    from io import BytesIO
    from PIL import Image

    with Image.open(BytesIO(image_bytes)) as source:
        image = source.convert("RGB").resize((IMG_SIZE, IMG_SIZE))

    image_array = img_to_array(image).astype(np.float32)
    batch = np.expand_dims(image_array, axis=0)
    probabilities = model.predict(batch, verbose=0)[0]
    probabilities = _validate_probabilities(
        probabilities, model_name="ViT"
    )
    return CLASS_NAMES[int(np.argmax(probabilities))], probabilities


# ============================================================
# MORPHOLOGICAL INPUT VALIDATION AND XGBOOST PREDICTION
# ============================================================

def validate_morphological_input(morphological_data, feature_encoders):
    if not isinstance(morphological_data, dict):
        raise ValueError("Morphology must be a dictionary/object")

    missing = [feature for feature in feature_encoders if feature not in morphological_data]
    if missing:
        raise ValueError(f"Missing morphology features: {missing}")

    normalized = {}
    for feature, categories in feature_encoders.items():
        value = morphological_data[feature]
        if not isinstance(value, str):
            raise ValueError(f"Value for {feature} must be a string")

        value = value.strip().lower()
        allowed = [str(category).strip().lower() for category in categories]
        if value not in allowed:
            raise ValueError(
                f"Invalid value for {feature}: {value!r}. "
                f"Allowed values: {list(categories)}"
            )

        # Keep the exact category representation from the saved encoder.
        original_by_normalized = {
            str(category).strip().lower(): category for category in categories
        }
        normalized[feature] = original_by_normalized[value]

    return normalized


def predict_with_xgboost(
    morphological_data,
    feature_encoders=None,
    target_encoder=None,
    model=None,
    model_path=XGB_MODEL,
):
    """Predict from the saved categorical morphology model."""
    if feature_encoders is None:
        feature_encoders = load_feature_encoders()
    if target_encoder is None:
        target_encoder = load_target_encoder()
    if model is None:
        model = load_xgboost_model(model_path)

    normalized_data = validate_morphological_input(
        morphological_data, feature_encoders
    )
    feature_order = list(feature_encoders.keys())
    frame = pd.DataFrame(
        [[normalized_data[name] for name in feature_order]],
        columns=feature_order,
    )

    for feature in feature_order:
        frame[feature] = pd.Categorical(
            frame[feature],
            categories=feature_encoders[feature],
        )

    raw_probabilities = model.predict_proba(frame)[0]
    class_probabilities = np.zeros(len(CLASS_NAMES), dtype=np.float64)

    # Align XGBoost output columns to CLASS_NAMES, not an assumed encoder order.
    for probability, encoded_class in zip(raw_probabilities, model.classes_):
        decoded = target_encoder.inverse_transform([int(encoded_class)])[0]
        decoded = str(decoded).strip().lower()

        if decoded in ("e", "edible"):
            class_name = "Edible"
        elif decoded in ("p", "poisonous"):
            class_name = "Poisonous"
        else:
            raise ValueError(f"Unknown XGBoost target label: {decoded!r}")

        class_probabilities[CLASS_NAMES.index(class_name)] = float(probability)

    class_probabilities = _validate_probabilities(
        class_probabilities, model_name="XGBoost"
    )
    predicted_class = CLASS_NAMES[int(np.argmax(class_probabilities))]
    return predicted_class, class_probabilities


# ============================================================
# 70:30 PROBABILITY FUSION
# ============================================================

def perform_fusion(vit_probabilities, xgb_probabilities):
    """
    Combine model probabilities:
        P_fusion = 0.70 * P_ViT + 0.30 * P_XGBoost

    Both input arrays must follow CLASS_NAMES order:
        [Edible, Poisonous]
    """
    vit_probabilities = _validate_probabilities(
        vit_probabilities, model_name="ViT"
    )
    xgb_probabilities = _validate_probabilities(
        xgb_probabilities, model_name="XGBoost"
    )

    fused = (
        VIT_WEIGHT * vit_probabilities
        + XGB_WEIGHT * xgb_probabilities
    )
    fused = _validate_probabilities(fused, model_name="fusion")

    final_class = CLASS_NAMES[int(np.argmax(fused))]
    return final_class, fused


# ============================================================
# OPTIONAL COMMAND-LINE TEST
# ============================================================

def main():
    """Run a local test with test_images/mushroom1.jfif."""
    image_path = PROJECT_DIR / "test_images" / "mushroom1.jfif"
    if not image_path.is_file():
        image_path = MODULE_DIR / "test_images" / "mushroom1.jfif"

    if not image_path.is_file():
        raise FileNotFoundError(
            "Test image not found. Expected test_images/mushroom1.jfif"
        )

    print("Loading models and encoders...")
    vit_model = load_vit_model()
    xgb_model = load_xgboost_model()
    feature_encoders = load_feature_encoders()
    target_encoder = load_target_encoder()

    print(f"\nImage: {image_path}")
    vit_class, vit_probs = predict_with_vit(image_path, model=vit_model)

    morphology = {}
    print("\nEnter characteristics for the SAME mushroom.")
    for feature, categories in feature_encoders.items():
        allowed = ", ".join(str(value) for value in categories)
        while True:
            value = input(f"{feature} ({allowed}): ").strip().lower()
            allowed_map = {
                str(category).strip().lower(): category
                for category in categories
            }
            if value in allowed_map:
                morphology[feature] = allowed_map[value]
                break
            print("Invalid value. Select one of the listed categories.")

    xgb_class, xgb_probs = predict_with_xgboost(
        morphology,
        feature_encoders=feature_encoders,
        target_encoder=target_encoder,
        model=xgb_model,
    )
    final_class, fused = perform_fusion(vit_probs, xgb_probs)

    print("\n--- ViT ---")
    print(f"Prediction: {vit_class}")
    print(f"Edible: {vit_probs[0] * 100:.2f}%")
    print(f"Poisonous: {vit_probs[1] * 100:.2f}%")

    print("\n--- XGBoost ---")
    print(f"Prediction: {xgb_class}")
    print(f"Edible: {xgb_probs[0] * 100:.2f}%")
    print(f"Poisonous: {xgb_probs[1] * 100:.2f}%")

    print("\n--- Fusion (70% ViT + 30% XGBoost) ---")
    print(f"Edible: {fused[0] * 100:.2f}%")
    print(f"Poisonous: {fused[1] * 100:.2f}%")
    print(f"Final prediction: {final_class}")
    print(
        "\nSafety note: educational prediction only. "
        "Never use this result alone to decide whether a mushroom is safe to eat."
    )


if __name__ == "__main__":
    main()
