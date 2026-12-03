import { router, useLocalSearchParams } from "expo-router";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import { Alert, Animated, Image, StyleSheet, Text, View } from "react-native";

import { auth, db } from "../firebaseConfig";
import { uploadImageToCloudinary } from "../lib/cloudinary";
import {
  getScanImageBase64,
  getScanImageMimeType,
} from "../lib/scanImageStore";

const API_URL = "http://10.111.236.238:8000/predict"; 

type MorphologyData = Record<string, string>;

type ModelResult = {
  name?: string;
  probabilities?: Record<string, number>;
};

type PredictionResponse = {
  success?: boolean;
  prediction?: string;
  class_id?: number;
  confidence?: number;
  probabilities?: Record<string, number>;
  models?: {
    image?: ModelResult;
    morphology?: ModelResult;
    fusion?: {
      method?: string;
      weights?: Record<string, number>;
      probabilities?: Record<string, number>;
    };
  };
  model_version?: string;
  safety_note?: string;
  detail?: string;
};

function getParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : value?.[0];
}

export default function Scanning() {
  const params = useLocalSearchParams();

  const image = getParam(params.image);
  const featureDataRaw = getParam(params.featureData);

  const scanAnim = useRef(new Animated.Value(0)).current;

  const [statusText, setStatusText] = useState("Preparing image...");

  const [detailText, setDetailText] = useState(
    "Getting your photo ready for checking.",
  );

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(scanAnim, {
        toValue: 1,
        duration: 2000,
        useNativeDriver: true,
      }),
    );

    animation.start();

    let cancelled = false;

    const runPrediction = async () => {
      try {
        // 1. Validate navigation parameters.
        if (!image) {
          throw new Error(
            "Image preview is missing. Return to the main screen and select the image again.",
          );
        }

        if (!featureDataRaw) {
          throw new Error(
            "Morphology data is missing. Return to the feature form and complete it again.",
          );
        }

        // 2. Parse morphology data.
        let featureData: MorphologyData;

        try {
          featureData = JSON.parse(featureDataRaw) as MorphologyData;
        } catch {
          throw new Error(
            "Morphology data is not valid JSON. Please complete the feature form again.",
          );
        }

        if (
          !featureData ||
          typeof featureData !== "object" ||
          Array.isArray(featureData)
        ) {
          throw new Error("Invalid morphology data was received.");
        }

        const requiredFeatures = [
          "cap-shape",
          "cap-color",
          "cap-surface",
          "gill-attachment",
          "ring-number",
          "stalk-root",
          "gill-color",
          "stalk-shape",
        ];

        const missingFeatures = requiredFeatures.filter(
          (key) =>
            typeof featureData[key] !== "string" ||
            featureData[key].trim().length === 0,
        );

        if (missingFeatures.length > 0) {
          throw new Error(`Missing features: ${missingFeatures.join(", ")}`);
        }

        // 3. Retrieve the image from the shared in-memory store.
        const imageBase64 = getScanImageBase64();

        if (
          typeof imageBase64 !== "string" ||
          imageBase64.trim().length === 0
        ) {
          throw new Error(
            "Image data is unavailable. Return to the main screen, select a new image, complete the morphology form, and scan again.",
          );
        }

        const mimeType = getScanImageMimeType() || "image/jpeg";

        console.log("FungiX image URI:", image);
        console.log("FungiX Base64 length:", imageBase64.length);
        console.log("FungiX MIME type:", mimeType);
        console.log("FungiX morphology:", JSON.stringify(featureData));

        if (cancelled) return;

        // 4. Send Base64 image and morphology to FastAPI.
        setStatusText("Checking your mushroom photo...");
        setDetailText("Checking the photo and the details you provided.");

        const formData = new FormData();

        formData.append("image_base64", imageBase64);
        formData.append("image_mime_type", mimeType);
        formData.append("morphology", JSON.stringify(featureData));

        const response = await fetch(API_URL, {
          method: "POST",
          headers: {
            Accept: "application/json",
          },
          body: formData,
        });

        const responseBody = await response.text();

        console.log("FungiX API HTTP status:", response.status);
        console.log("FungiX API response:", responseBody);

        if (!response.ok) {
          let errorMessage = responseBody;

          try {
            const errorData = JSON.parse(responseBody);
            errorMessage =
              typeof errorData.detail === "string"
                ? errorData.detail
                : responseBody;
          } catch {
            // Keep the response text if it is not JSON.
          }

          throw new Error(
            `Prediction API failed (HTTP ${response.status}): ${errorMessage}`,
          );
        }

        // 5. Validate the prediction response.
        let result: PredictionResponse;

        try {
          result = JSON.parse(responseBody) as PredictionResponse;
        } catch {
          throw new Error("The backend returned an invalid JSON response.");
        }

        if (result.success !== true) {
          throw new Error(
            result.detail ||
              "The backend did not confirm a successful prediction.",
          );
        }

        if (
          result.prediction !== "Edible" &&
          result.prediction !== "Poisonous"
        ) {
          throw new Error(
            `Unexpected prediction label: ${String(result.prediction)}`,
          );
        }

        if (
          typeof result.confidence !== "number" ||
          !Number.isFinite(result.confidence) ||
          result.confidence < 0 ||
          result.confidence > 1
        ) {
          throw new Error(
            "The backend returned an invalid confidence value. Expected a number between 0 and 1.",
          );
        }

        if (cancelled) return;

        setStatusText("Check complete");
        setDetailText("Preparing your result.");

        const prediction = result.prediction;
        const predictionCode = prediction === "Poisonous" ? "p" : "e";

        let detectionId = "";

        // 6. Save prediction to Firebase.
        try {
          setStatusText("Saving your photo...");
          setDetailText("Your photo is being saved.");

          const cloudImageUrl = await uploadImageToCloudinary(
            imageBase64,
            mimeType,
          );
          const detectionResult = {
            mushroomName:
              prediction === "Edible"
                ? "Edible Mushroom"
                : "Poisonous Mushroom",

            scientificName: "Species not identified by this binary classifier",

            type: prediction,
            confidence: result.confidence,

            // This is a local preview URI, not a permanent cloud image URL.
            imageUrl: cloudImageUrl,

            description: `The model classified this specimen as ${prediction}.`,

            habitat: "Not determined",
            season: "Not determined",
            conditions: "Not determined",

            notes:
              "Educational classification using ViT image analysis, XGBoost morphology analysis, and probability fusion. This is not a food-safety guarantee.",

            morphologicalFeatures: featureData,

            modelStatus: "success",
            modelName: "TensorFlow ViT + XGBoost + probability fusion",

            prediction,
            predictionCode,

            probabilities: result.probabilities || {},
            imageModel: result.models?.image || null,
            morphologyModel: result.models?.morphology || null,
            fusionModel: result.models?.fusion || null,

            modelVersion: result.model_version || "",

            safetyNote:
              result.safety_note ||
              "Educational prediction only. Never use this result alone to decide whether a mushroom is safe to eat.",

            scanDate: serverTimestamp(),
            userId: auth.currentUser?.uid || null,
          };

          const documentRef = await addDoc(
            collection(db, "detections"),
            detectionResult,
          );

          detectionId = documentRef.id;

          try {
            await addDoc(collection(db, "notifications"), {
              title: "Mushroom Analysis Completed",
              message: `The model classified the specimen as ${prediction}.`,
              type: "info",
              userId: auth.currentUser?.uid || null,
              createdAt: serverTimestamp(),
            });
          } catch (notificationError) {
            console.error("Failed to save notification:", notificationError);
          }
        } catch (firebaseError) {
          console.error(
            "Failed to save prediction to Firebase:",
            firebaseError,
          );

          Alert.alert(
            "History Not Saved",
            "The prediction completed, but the scan could not be saved to Firebase. The result will still be displayed.",
          );
        }

        if (cancelled) return;

        // 7. Navigate to the result screen.
        router.replace({
          pathname: "/analysis-complete",
          params: {
            id: detectionId || "not-saved",
            image,
            prediction: predictionCode,
            confidence: String(result.confidence),
            edibleProbability: String(result.probabilities?.Edible ?? 0),
            poisonousProbability: String(result.probabilities?.Poisonous ?? 0),
            modelStatus: "success",
            modelVersion: result.model_version || "",
            safetyNote:
              result.safety_note ||
              "Educational prediction only. Do not use this result to decide whether a mushroom is safe to eat.",
          },
        });
      } catch (error) {
        console.error("FungiX prediction error:", error);

        if (cancelled) return;

        const message =
          error instanceof Error
            ? error.message
            : "An unexpected error occurred.";

        setStatusText("Analysis failed");
        setDetailText(message);

        Alert.alert(
          "Mushroom Analysis Failed",
          `${message}\n\nCheck that the FastAPI backend is running at ${API_URL} and that your phone can access your computer on the same network.`,
          [
            {
              text: "Go Back",
              onPress: () => router.back(),
            },
          ],
        );
      }
    };

    void runPrediction();

    return () => {
      cancelled = true;
      animation.stop();
    };
  }, [image, featureDataRaw, scanAnim]);

  const translateY = scanAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, 120],
  });

  return (
    <View style={styles.container}>
      <Text style={styles.title}>AI Mushroom Analysis</Text>

      <View style={styles.imageWrapper}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={styles.image}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Text style={styles.placeholderText}>Mushroom Image</Text>
          </View>
        )}

        <Animated.View
          style={[
            styles.scanLine,
            {
              transform: [{ translateY }],
            },
          ]}
        />
      </View>

      <Text style={styles.statusText}>{statusText}</Text>

      <Text style={styles.detailText}>{detailText}</Text>

      <View style={styles.featureStatus}>
        <View style={styles.statusDot} />

        <Text style={styles.featureStatusText}>8 Morphological Features</Text>
      </View>

      <Text style={styles.safetyNote}>
        This is an educational result only. Do not eat a mushroom based on this
        result.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#081C15",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },

  title: {
    color: "#F1FAEE",
    fontSize: 26,
    fontWeight: "700",
    marginBottom: 8,
    textAlign: "center",
  },

  modelStatus: {
    color: "#74C69D",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 28,
    textAlign: "center",
  },

  imageWrapper: {
    position: "relative",
    width: 280,
    height: 280,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#123D31",
  },

  image: {
    width: 280,
    height: 280,
    borderRadius: 24,
  },

  imagePlaceholder: {
    width: 280,
    height: 280,
    borderRadius: 24,
    backgroundColor: "#123D31",
    justifyContent: "center",
    alignItems: "center",
  },

  placeholderText: {
    color: "#74C69D",
    fontSize: 15,
    fontWeight: "600",
  },

  scanLine: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 280,
    height: 5,
    backgroundColor: "#52B788",
    shadowColor: "#52B788",
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 8,
  },

  statusText: {
    marginTop: 30,
    fontWeight: "700",
    fontSize: 20,
    color: "#F1FAEE",
    textAlign: "center",
  },

  detailText: {
    marginTop: 8,
    color: "#B7C9B2",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
  },

  featureStatus: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#123D31",
    borderWidth: 1,
    borderColor: "#245A47",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 30,
  },

  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#74C69D",
    marginRight: 8,
  },

  featureStatusText: {
    color: "#D8E9E2",
    fontSize: 12,
    fontWeight: "600",
  },

  modelCard: {
    marginTop: 16,
    width: "100%",
    maxWidth: 320,
    backgroundColor: "#0F3025",
    borderWidth: 1,
    borderColor: "#245A47",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
  },

  modelTitle: {
    color: "#74C69D",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 4,
  },

  modelText: {
    color: "#B7C9B2",
    fontSize: 12,
    marginTop: 4,
    textAlign: "center",
  },

  safetyNote: {
    color: "#B7C9B2",
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 18,
    paddingHorizontal: 8,
  },
});
