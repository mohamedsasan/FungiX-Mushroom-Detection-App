import os
import numpy as np
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers
from tensorflow.keras.utils import load_img, img_to_array

IMG_SIZE = 224
PATCH_SIZE = 16
NUM_PATCHES = (IMG_SIZE // PATCH_SIZE) ** 2
PROJECTION_DIM = 128
NUM_HEADS = 8
TRANSFORMER_LAYERS = 6
MLP_DIM = 256
DROPOUT = 0.1

CLASS_NAMES = ["Edible", "Poisonous"]

resize_and_rescale = tf.keras.Sequential([
    layers.Resizing(IMG_SIZE, IMG_SIZE),
    layers.Rescaling(1.0 / 255)
])

class PatchEmbedding(layers.Layer):      def __init__(self, num_patches, projection_dim, **kwargs):         super().__init__(**kwargs)          self.num_patches = num_patches         self.projection_dim = projection_dim          self.projection = layers.Dense(projection_dim)          self.cls_token = self.add_weight(             name="cls_token",             shape=(1, 1, projection_dim),             initializer="zeros",             trainable=True         )          self.position_embedding = layers.Embedding(             input_dim=num_patches + 1,             output_dim=projection_dim         )      def call(self, images):          batch_size = tf.shape(images)[0]          patch_size = IMG_SIZE // int(             self.num_patches ** 0.5         )          patches = tf.image.extract_patches(             images=images,             sizes=[1, patch_size, patch_size, 1],             strides=[1, patch_size, patch_size, 1],             rates=[1, 1, 1, 1],             padding="VALID"         )          patch_dims = patches.shape[-1]          patches = tf.reshape(             patches,             (batch_size, -1, patch_dims)         )          patch_embeddings = self.projection(patches)          cls_tokens = tf.broadcast_to(             self.cls_token,             (batch_size, 1, self.projection_dim)         )          patch_embeddings = tf.concat(             [cls_tokens, patch_embeddings],             axis=1         )          positions = tf.range(             start=0,             limit=self.num_patches + 1         )          patch_embeddings += self.position_embedding(             positions         )          return patch_embeddings   class TransformerBlock(layers.Layer):      def __init__(         self,         projection_dim,         num_heads,         mlp_dim,         dropout_rate,         **kwargs     ):         super().__init__(**kwargs)          self.norm1 = layers.LayerNormalization(             epsilon=1e-6         )          self.attn = layers.MultiHeadAttention(             num_heads=num_heads,             key_dim=projection_dim // num_heads,             dropout=dropout_rate         )          self.drop1 = layers.Dropout(             dropout_rate         )          self.norm2 = layers.LayerNormalization(             epsilon=1e-6         )          self.mlp = keras.Sequential([             layers.Dense(                 mlp_dim,                 activation=tf.nn.gelu             ),              layers.Dropout(dropout_rate),              layers.Dense(                 projection_dim             ),              layers.Dropout(dropout_rate)         ])      def call(         self,         x,         training=False,         return_attention_scores=False     ):          x1 = self.norm1(x)          if return_attention_scores:              attn_output, attn_scores = self.attn(                 x1,                 x1,                 training=training,                 return_attention_scores=True             )          else:              attn_output = self.attn(                 x1,                 x1,                 training=training             )              attn_scores = None          x = x + self.drop1(             attn_output,             training=training         )          x2 = self.norm2(x)          x = x + self.mlp(             x2,             training=training         )          if return_attention_scores:             return x, attn_scores          return x   def build_vit_model():      inputs = keras.Input(         shape=(IMG_SIZE, IMG_SIZE, 3)     )      x = resize_and_rescale(inputs)      data_augmentation = tf.keras.Sequential([         layers.RandomFlip("horizontal"),         layers.RandomRotation(0.15),         layers.RandomZoom(0.1),         layers.RandomContrast(0.1)     ])      x = data_augmentation(x)      x = PatchEmbedding(         num_patches=NUM_PATCHES,         projection_dim=PROJECTION_DIM,         name="patch_embedding"     )(x)      for i in range(TRANSFORMER_LAYERS):          x = TransformerBlock(             projection_dim=PROJECTION_DIM,             num_heads=NUM_HEADS,             mlp_dim=MLP_DIM,             dropout_rate=DROPOUT,             name=f"transformer_block_{i}"         )(x)      x = layers.LayerNormalization(         epsilon=1e-6     )(x)      cls_output = x[:, 0, :]      x = layers.Dropout(DROPOUT)(cls_output)      x = layers.Dense(         128,         activation=tf.nn.gelu     )(x)      x = layers.Dropout(DROPOUT)(x)      outputs = layers.Dense(         2,         activation="softmax"     )(x)      return keras.Model(         inputs,         outputs,         name="ViT_Mushroom"     )  
image_path = "assets/images/chanterelle.jpg"
weights_path = "ViT/model.weights.h5"

if not os.path.isfile(image_path):
    raise FileNotFoundError(f"Image not found: {image_path}")

if not os.path.isfile(weights_path):
    raise FileNotFoundError(f"Weights not found: {weights_path}")

print("Building ViT model...")
model = build_vit_model()

print("Loading trained weights...")
model.load_weights(weights_path)

print("Loading image...")
image = load_img(image_path, target_size=(IMG_SIZE, IMG_SIZE))
image_array = np.expand_dims(img_to_array(image), axis=0)

print("Running prediction...")
probabilities = model.predict(image_array, verbose=0)[0]

print("\n--- ViT Test Result ---")
print("Edible probability:", float(probabilities[0]))
print("Poisonous probability:", float(probabilities[1]))
print("Predicted class:", CLASS_NAMES[int(np.argmax(probabilities))])
