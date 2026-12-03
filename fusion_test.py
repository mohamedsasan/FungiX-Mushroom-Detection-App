import os
import numpy as np
import pandas as pd
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers
from tensorflow.keras.utils import load_img, img_to_array
import joblib
import xgboost as xgb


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

# Baseline fusion weights
VIT_WEIGHT = 0.50
XGB_WEIGHT = 0.50


# ============================================================
# VIT ARCHITECTURE
# ============================================================

resize_and_rescale = tf.keras.Sequential([
    layers.Resizing(IMG_SIZE, IMG_SIZE),
    layers.Rescaling(1.0 / 255)
])


class PatchEmbedding(layers.Layer):

    def __init__(self, num_patches, projection_dim, **kwargs):
        super().__init__(**kwargs)

        self.num_patches = num_patches
        self.projection_dim = projection_dim

        self.projection = layers.Dense(projection_dim)

        self.cls_token = self.add_weight(
            name="cls_token",
            shape=(1, 1, projection_dim),
            initializer="zeros",
            trainable=True
        )

        self.position_embedding = layers.Embedding(
            input_dim=num_patches + 1,
            output_dim=projection_dim
        )

    def call(self, images):

        batch_size = tf.shape(images)[0]

        patch_size = IMG_SIZE // int(
            self.num_patches ** 0.5
        )

        patches = tf.image.extract_patches(
            images=images,
            sizes=[1, patch_size, patch_size, 1],
            strides=[1, patch_size, patch_size, 1],
            rates=[1, 1, 1, 1],
            padding="VALID"
        )

        patch_dims = patches.shape[-1]

        patches = tf.reshape(
            patches,
            (batch_size, -1, patch_dims)
        )

        patch_embeddings = self.projection(patches)

        cls_tokens = tf.broadcast_to(
            self.cls_token,
            (batch_size, 1, self.projection_dim)
        )

        patch_embeddings = tf.concat(
            [cls_tokens, patch_embeddings],
            axis=1
        )

        positions = tf.range(
            start=0,
            limit=self.num_patches + 1
        )

        patch_embeddings += self.position_embedding(
            positions
        )

        return patch_embeddings


class TransformerBlock(layers.Layer):

    def __init__(
        self,
        projection_dim,
        num_heads,
        mlp_dim,
        dropout_rate,
        **kwargs
    ):
        super().__init__(**kwargs)

        self.norm1 = layers.LayerNormalization(
            epsilon=1e-6
        )

        self.attn = layers.MultiHeadAttention(
            num_heads=num_heads,
            key_dim=projection_dim // num_heads,
            dropout=dropout_rate
        )

        self.drop1 = layers.Dropout(
            dropout_rate
        )

        self.norm2 = layers.LayerNormalization(
            epsilon=1e-6
        )

        self.mlp = keras.Sequential([
            layers.Dense(
                mlp_dim,
                activation=tf.nn.gelu
            ),

            layers.Dropout(dropout_rate),

            layers.Dense(
                projection_dim
            ),

            layers.Dropout(dropout_rate)
        ])

    def call(
        self,
        x,
        training=False,
        return_attention_scores=False
    ):

        x1 = self.norm1(x)

        if return_attention_scores:

            attn_output, attn_scores = self.attn(
                x1,
                x1,
                training=training,
                return_attention_scores=True
            )

        else:

            attn_output = self.attn(
                x1,
                x1,
                training=training
            )

            attn_scores = None

        x = x + self.drop1(
            attn_output,
            training=training
        )

        x2 = self.norm2(x)

        x = x + self.mlp(
            x2,
            training=training
        )

        if return_attention_scores:
            return x, attn_scores

        return x


def build_vit_model():

    inputs = keras.Input(
        shape=(IMG_SIZE, IMG_SIZE, 3)
    )

    x = resize_and_rescale(inputs)

    data_augmentation = tf.keras.Sequential([
        layers.RandomFlip("horizontal"),
        layers.RandomRotation(0.15),
        layers.RandomZoom(0.1),
        layers.RandomContrast(0.1)
    ])

    x = data_augmentation(x)

    x = PatchEmbedding(
        num_patches=NUM_PATCHES,
        projection_dim=PROJECTION_DIM,
        name="patch_embedding"
    )(x)

    for i in range(TRANSFORMER_LAYERS):

        x = TransformerBlock(
            projection_dim=PROJECTION_DIM,
            num_heads=NUM_HEADS,
            mlp_dim=MLP_DIM,
            dropout_rate=DROPOUT,
            name=f"transformer_block_{i}"
        )(x)

    x = layers.LayerNormalization(
        epsilon=1e-6
    )(x)

    cls_output = x[:, 0, :]

    x = layers.Dropout(DROPOUT)(cls_output)

    x = layers.Dense(
        128,
        activation=tf.nn.gelu
    )(x)

    x = layers.Dropout(DROPOUT)(x)

    outputs = layers.Dense(
        2,
        activation="softmax"
    )(x)

    return keras.Model(
        inputs,
        outputs,
        name="ViT_Mushroom"
    )


# ============================================================
# VIT PREDICTION
# ============================================================

def run_vit(image_path):

    print("\n[1/2] Loading ViT...")

    model = build_vit_model()

    model.load_weights(
        "ViT/model.weights.h5"
    )

    print("      ViT loaded.")

    image = load_img(
        image_path,
        target_size=(IMG_SIZE, IMG_SIZE)
    )

    image_array = img_to_array(image)

    image_array = np.expand_dims(
        image_array,
        axis=0
    )

    print("      Running image prediction...")

    predictions = model.predict(
        image_array,
        verbose=0
    )

    probabilities = predictions[0]

    predicted_index = np.argmax(
        probabilities
    )

    predicted_class = CLASS_NAMES[
        predicted_index
    ]

    return predicted_class, probabilities


# ============================================================
# XGBOOST PREDICTION
# ============================================================

def run_xgboost():

    print("\n[2/2] Loading XGBoost...")

    model = xgb.XGBClassifier()

    model.load_model(
        "XG_Boost/XGBoost_Mushroom_Model.json"
    )

    print("      XGBoost loaded.")

    feature_encoders = joblib.load(
        "XG_Boost/Feature_Encoders.pkl"
    )

    target_encoder = joblib.load(
        "XG_Boost/Target_Encoder.pkl"
    )

    # --------------------------------------------------------
    # Temporary test morphology
    # --------------------------------------------------------

    test_data = {
        "cap-shape": "x",
        "cap-color": "n",
        "cap-surface": "s",
        "gill-attachment": "f",
        "ring-number": "o",
        "stalk-root": "b",
        "gill-color": "p",
        "stalk-shape": "t"
    }

    X_test = pd.DataFrame(
        [test_data]
    )

    for feature in X_test.columns:

        categories = feature_encoders[feature]

        X_test[feature] = pd.Categorical(
            X_test[feature],
            categories=categories
        )

    print("      Running morphology prediction...")

    probabilities = model.predict_proba(
        X_test
    )[0]

    prediction = model.predict(
        X_test
    )[0]

    predicted_label = target_encoder.inverse_transform(
        [int(prediction)]
    )[0]

    if predicted_label == "e":
        predicted_class = "Edible"

    elif predicted_label == "p":
        predicted_class = "Poisonous"

    else:
        predicted_class = predicted_label

    return predicted_class, probabilities


# ============================================================
# MAIN
# ============================================================

print("\n")
print("==============================================")
print("       MULTIMODAL MUSHROOM FUSION")
print("==============================================")


image_path = os.path.join(
    "test_images",
    "mushroom1.jfif"
)


if not os.path.exists(image_path):

    raise FileNotFoundError(
        f"Image not found: {image_path}"
    )


# ------------------------------------------------------------
# Run both models
# ------------------------------------------------------------

vit_class, vit_probabilities = run_vit(
    image_path
)

xgb_class, xgb_probabilities = run_xgboost()


# ============================================================
# DISPLAY INDIVIDUAL RESULTS
# ============================================================

print("\n==============================================")
print("             INDIVIDUAL RESULTS")
print("==============================================")


print("\nViT — Image Model")
print("----------------------------------------------")

print(
    f"Prediction : {vit_class}"
)

print(
    f"Edible     : "
    f"{vit_probabilities[0] * 100:.2f}%"
)

print(
    f"Poisonous  : "
    f"{vit_probabilities[1] * 100:.2f}%"
)


print("\nXGBoost — Morphological Model")
print("----------------------------------------------")

print(
    f"Prediction : {xgb_class}"
)

print(
    f"Edible     : "
    f"{xgb_probabilities[0] * 100:.2f}%"
)

print(
    f"Poisonous  : "
    f"{xgb_probabilities[1] * 100:.2f}%"
)


# ============================================================
# PROBABILITY-LEVEL FUSION
# ============================================================

print("\n==============================================")
print("          PROBABILITY-LEVEL FUSION")
print("==============================================")


fused_probabilities = (
    VIT_WEIGHT * vit_probabilities
    +
    XGB_WEIGHT * xgb_probabilities
)


# Normalize to make sure probabilities sum to 1

fused_probabilities = (
    fused_probabilities
    /
    np.sum(fused_probabilities)
)


final_index = np.argmax(
    fused_probabilities
)

final_class = CLASS_NAMES[
    final_index
]


# ============================================================
# FINAL RESULT
# ============================================================

print(
    f"\nViT weight     : {VIT_WEIGHT:.2f}"
)

print(
    f"XGBoost weight : {XGB_WEIGHT:.2f}"
)

print("\nFused probabilities")
print("----------------------------------------------")

print(
    f"Edible         : "
    f"{fused_probabilities[0] * 100:.2f}%"
)

print(
    f"Poisonous      : "
    f"{fused_probabilities[1] * 100:.2f}%"
)

print("\n==============================================")
print("             FINAL PREDICTION")
print("==============================================")

print(
    f"\nPrediction: {final_class}"
)

print(
    f"Confidence: "
    f"{fused_probabilities[final_index] * 100:.2f}%"
)

print("\n==============================================")
print("        MULTIMODAL FUSION COMPLETED")
print("==============================================")