import numpy as np
import pandas as pd
import joblib
import xgboost as xgb

from tensorflow.keras.utils import load_img, img_to_array
from multimodal_mushroom import build_vit_model

IMG_SIZE = 224
CLASS_NAMES = ["Edible", "Poisonous"]

IMAGE_PATH = "assets/images/chanterelle.jpg"
VIT_WEIGHTS = "ViT/model.weights.h5"
XGB_MODEL = "XG_Boost/XGBoost_Mushroom_Model.json"
FEATURE_ENCODERS = "XG_Boost/Feature_Encoders.pkl"
TARGET_ENCODER = "XG_Boost/Target_Encoder.pkl"

# Temporary test values only; these are not extracted from the image.
morphological_data = {
    "cap-shape": "x",
    "cap-color": "n",
    "cap-surface": "s",
    "gill-attachment": "f",
    "ring-number": "o",
    "stalk-root": "b",
    "gill-color": "p",
    "stalk-shape": "t"
}

print("1. Loading ViT...")
vit_model = build_vit_model()
vit_model.load_weights(VIT_WEIGHTS)

image = load_img(IMAGE_PATH, target_size=(IMG_SIZE, IMG_SIZE))
image_array = np.expand_dims(img_to_array(image), axis=0)
vit_probabilities = vit_model.predict(image_array, verbose=0)[0]

print("ViT probabilities:")
print("  Edible:", float(vit_probabilities[0]))
print("  Poisonous:", float(vit_probabilities[1]))

print("\n2. Loading XGBoost and encoders...")
xgb_model = xgb.XGBClassifier()
xgb_model.load_model(XGB_MODEL)

feature_encoders = joblib.load(FEATURE_ENCODERS)
target_encoder = joblib.load(TARGET_ENCODER)

X_test = pd.DataFrame([morphological_data])

# Keep the same feature order as the trained encoders.
X_test = X_test[list(feature_encoders.keys())]

for feature, categories in feature_encoders.items():
    X_test[feature] = pd.Categorical(
        X_test[feature],
        categories=categories
    )

raw_xgb_probabilities = xgb_model.predict_proba(X_test)[0]

# Explicitly align XGBoost probabilities to Edible, Poisonous.
xgb_probabilities = np.zeros(2, dtype=float)

for i, numeric_class in enumerate(xgb_model.classes_):
    label = target_encoder.inverse_transform([int(numeric_class)])[0]
    class_name = {"e": "Edible", "p": "Poisonous"}.get(label)

    if class_name not in CLASS_NAMES:
        raise ValueError(f"Unknown XGBoost target label: {label}")

    xgb_probabilities[CLASS_NAMES.index(class_name)] = raw_xgb_probabilities[i]

print("XGBoost probabilities (aligned):")
print("  Edible:", float(xgb_probabilities[0]))
print("  Poisonous:", float(xgb_probabilities[1]))

print("\n3. Performing 50:50 fusion...")
fused = 0.5 * vit_probabilities + 0.5 * xgb_probabilities
fused = fused / fused.sum()

print("\n--- FUSION TEST RESULT ---")
print(f"Edible: {fused[0] * 100:.2f}%")
print(f"Poisonous: {fused[1] * 100:.2f}%")
print("Predicted class:", CLASS_NAMES[int(np.argmax(fused))])
print("\nFunctional test completed.")
