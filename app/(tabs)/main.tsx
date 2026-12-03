import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { auth, db } from "../../firebaseConfig";
import { setScanImageBase64 } from "../../lib/scanImageStore";

// Replace this with the IP address of the computer running your backend.
const API_URL = "http://10.111.236.238:8000";

type Detection = {
  id: string;
  mushroomName: string;
  type: string;
  confidence: number;
  imageUrl: string;
};

const formatConfidence = (confidence: number | string | undefined) => {
  const value = Number(confidence);

  if (!Number.isFinite(value)) return "0%";

  const percentage = value <= 1 ? value * 100 : value;

  return `${Math.round(percentage)}%`;
};

export default function MainScreen() {
  const [edibleCount, setEdibleCount] = useState(0);
  const [poisonousCount, setPoisonousCount] = useState(0);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCounts = async () => {
    try {
      const snapshot = await getDocs(collection(db, "detections"));

      let edible = 0;
      let poisonous = 0;

      snapshot.forEach((document) => {
        const data = document.data();

        if (data.type === "Edible") edible += 1;
        if (data.type === "Poisonous") poisonous += 1;
      });

      setEdibleCount(edible);
      setPoisonousCount(poisonous);
    } catch (error) {
      console.error("Failed to load detection counts:", error);
    }
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const recentQuery = query(
        collection(db, "detections"),
        orderBy("scanDate", "desc"),
        limit(3),
      );

      const snapshot = await getDocs(recentQuery);

      const items = snapshot.docs.map((document) => {
        const data = document.data();

        return {
          id: document.id,
          mushroomName: String(data.mushroomName ?? "Mushroom"),
          type: String(data.type ?? "Unknown"),
          confidence: Number(data.confidence ?? 0),
          imageUrl: String(data.imageUrl ?? ""),
        };
      });

      setDetections(items);
    } catch (error) {
      console.error("Failed to load recent scans:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadProfileImage = async () => {
    try {
      const userId = auth.currentUser?.uid;

      if (!userId) {
        setProfileImage(null);
        return;
      }

      const savedImage = await AsyncStorage.getItem(`profileImage_${userId}`);

      setProfileImage(savedImage || null);
    } catch (error) {
      console.error("Failed to load profile image:", error);
    }
  };

  useFocusEffect(
    useCallback(() => {
      void fetchDashboardData();
      void loadCounts();
      void loadProfileImage();
    }, []),
  );

  /**
   * Send the selected image to the backend for screening.
   * Continue to the morphology screen only if the backend confirms
   * that the image contains a mushroom.
   */
  const openMorphologyScreen = async (
    asset: ImagePicker.ImagePickerAsset,
  ): Promise<void> => {
    const base64 = asset.base64;

    if (!base64 || base64.trim().length === 0) {
      Alert.alert(
        "Image Data Missing",
        "The selected image did not provide image data. Please capture or select it again.",
      );
      return;
    }

    try {
      const formData = new FormData();
      formData.append("image_base64", base64);
      formData.append("image_mime_type", asset.mimeType || "image/jpeg");

      const response = await fetch(`${API_URL}/screen`, {
        method: "POST",
        body: formData,
      });

      let result: {
        is_mushroom?: boolean;
        detail?: string;
        message?: string;
      };

      try {
        result = await response.json();
      } catch {
        throw new Error("The screening server returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          result.detail || result.message || "Image screening failed.",
        );
      }

      if (result.is_mushroom !== true) {
        Alert.alert(
          "Let’s Try Another Photo",
          "We couldn’t find a clear mushroom in this image. Please try another photo showing the mushroom clearly.",
        );
        return;
      }

      setScanImageBase64(base64, asset.mimeType || "image/jpeg", asset.uri);

      router.push({
        pathname: "/morphological-features",
        params: {
          image: asset.uri,
        },
      });
    } catch (error) {
      console.error("Image screening failed:", error);

      Alert.alert(
        "Screening Error",
        error instanceof Error
          ? error.message
          : "Could not check this image. Please try again.",
      );
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Camera Permission",
          "Please allow camera access to take a mushroom photo.",
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      await openMorphologyScreen(result.assets[0]);
    } catch (error) {
      console.error("Camera image selection failed:", error);

      Alert.alert(
        "Camera Error",
        error instanceof Error
          ? error.message
          : "Could not prepare the camera image. Please try again.",
      );
    }
  };

  const uploadImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.7,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      await openMorphologyScreen(result.assets[0]);
    } catch (error) {
      console.error("Gallery image selection failed:", error);

      Alert.alert(
        "Image Selection Error",
        error instanceof Error
          ? error.message
          : "Could not prepare the selected image. Please try again.",
      );
    }
  };

  const renderItem = ({ item }: { item: Detection }) => (
    <TouchableOpacity
      style={styles.recentCard}
      onPress={() =>
        router.push({
          pathname: "/details",
          params: {
            image: item.imageUrl ?? "",
            mushroomName: item.mushroomName ?? "Mushroom",
            scientificName: "",
            type: item.type ?? "Unknown",
            confidence: String(item.confidence ?? ""),
          },
        })
      }
    >
      {item.imageUrl ? (
        <Image
          source={{ uri: item.imageUrl }}
          style={styles.recentImage}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.recentImagePlaceholder}>
          <Ionicons name="image-outline" size={24} color="#2D6A4F" />
        </View>
      )}

      <View style={{ flex: 1 }}>
        <Text style={styles.recentName}>{item.mushroomName}</Text>

        <Text style={styles.recentConfidence}>
          {formatConfidence(item.confidence)} confidence
        </Text>

        <View
          style={[
            styles.badge,
            {
              backgroundColor:
                item.type === "Poisonous"
                  ? "#E76F51"
                  : item.type === "Edible"
                    ? "#52B788"
                    : "#6B7280",
            },
          ]}
        >
          <Text style={styles.badgeText}>{item.type}</Text>
        </View>
      </View>

      <Ionicons name="chevron-forward" size={22} color="#666" />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <StatusBar barStyle="dark-content" />

      <FlatList
        data={detections.slice(0, 2)}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <View>
                <Text style={styles.greeting}>Welcome Back</Text>
                <Text style={styles.subtitle}>FungiX Assistant</Text>
              </View>

              <View style={styles.headerBtns}>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => router.push("/notifications")}
                  accessibilityLabel="Notifications"
                >
                  <Ionicons
                    name="notifications-outline"
                    size={22}
                    color="#222"
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.profileBtn}
                  onPress={() => router.push("/profile")}
                  accessibilityLabel="Profile"
                >
                  {profileImage ? (
                    <Image
                      source={{ uri: profileImage }}
                      style={styles.profileImage}
                    />
                  ) : (
                    <Ionicons name="person" size={28} color="#fff" />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <LinearGradient
              colors={["#1B4332", "#2D6A4F", "#40916C"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroCard}
            >
              <Text style={styles.heroTitle}> Mushroom Detection</Text>

              <Text style={styles.heroSub}>
                Scan or upload a mushroom image for analysis
              </Text>

              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.scanBtn} onPress={takePhoto}>
                  <Ionicons name="camera" size={20} color="#fff" />
                  <Text style={styles.scanText}>Scan</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.uploadBtn}
                  onPress={uploadImage}
                >
                  <Ionicons
                    name="cloud-upload-outline"
                    size={20}
                    color="#2D6A4F"
                  />
                  <Text style={styles.uploadText}>Upload</Text>
                </TouchableOpacity>
              </View>
            </LinearGradient>

            <Text style={styles.sectionTitle}>Categories</Text>

            <View style={styles.categoryRow}>
              <TouchableOpacity
                style={styles.categoryCard}
                onPress={() => router.push("/edible")}
              >
                <Ionicons name="leaf-outline" size={26} color="#2D6A4F" />
                <Text style={styles.categoryName}>Edible Species</Text>
                <Text style={styles.categoryCount}>{edibleCount}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.categoryCard}
                onPress={() => router.push("/poisonous")}
              >
                <Ionicons name="warning-outline" size={26} color="#E76F51" />
                <Text style={styles.categoryName}>Poisonous Species</Text>
                <Text style={styles.categoryCount}>{poisonousCount}</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionTitle}>Recent Scans</Text>

            {loading && (
              <ActivityIndicator
                size="large"
                color="#2D6A4F"
                style={styles.loader}
              />
            )}
          </>
        }
      ListEmptyComponent={
  loading ? (
    <></>
  ) : (
    <Text style={styles.empty}>No recent scans yet</Text>
  )
}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7FAF8",
  },

  listContent: {
    padding: 20,
    paddingBottom: 32,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },

  greeting: {
    fontSize: 28,
    fontWeight: "700",
    color: "#1F2937",
  },

  subtitle: {
    color: "#6B7280",
    marginTop: 4,
  },

  headerBtns: {
    flexDirection: "row",
    alignItems: "center",
  },

  iconBtn: {
    backgroundColor: "#FFFFFF",
    padding: 12,
    borderRadius: 16,
    marginRight: 10,
    borderWidth: 1,
    borderColor: "#E8F0EB",
    elevation: 2,
  },

  profileBtn: {
    width: 55,
    height: 55,
    borderRadius: 28,
    backgroundColor: "#2D6A4F",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },

  profileImage: {
    width: 55,
    height: 55,
    borderRadius: 28,
  },

  heroCard: {
    padding: 18,
    borderRadius: 24,
    marginBottom: 22,
    shadowColor: "#2D6A4F",
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },

  heroTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
  },

  heroSub: {
    color: "#E5F3EB",
    marginTop: 8,
    lineHeight: 21,
  },

  actionRow: {
    flexDirection: "row",
    marginTop: 20,
    justifyContent: "space-between",
    gap: 12,
  },

  scanBtn: {
    backgroundColor: "#1F2937",
    paddingVertical: 16,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    minHeight: 56,
  },

  scanText: {
    color: "#FFFFFF",
    marginLeft: 8,
    fontWeight: "700",
  },

  uploadBtn: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 16,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    minHeight: 56,
    borderWidth: 1,
    borderColor: "#DCE8E0",
  },

  uploadText: {
    color: "#2D6A4F",
    marginLeft: 8,
    fontWeight: "700",
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1F2937",
    marginBottom: 14,
  },

  categoryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 24,
  },

  categoryCard: {
    backgroundColor: "#FFFFFF",
    width: "48%",
    borderRadius: 20,
    padding: 18,
    minHeight: 140,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E8F0EB",
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },

  categoryName: {
    marginTop: 10,
    color: "#374151",
    fontWeight: "600",
    textAlign: "center",
  },

  categoryCount: {
    marginTop: 4,
    fontSize: 22,
    fontWeight: "700",
    color: "#111827",
  },

  recentCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 12,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8F0EB",
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },

  recentImage: {
    width: 55,
    height: 55,
    borderRadius: 14,
    marginRight: 14,
    backgroundColor: "#E8F0EB",
  },

  recentImagePlaceholder: {
    width: 55,
    height: 55,
    borderRadius: 14,
    marginRight: 14,
    backgroundColor: "#E8F0EB",
    alignItems: "center",
    justifyContent: "center",
  },

  recentName: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111827",
  },

  recentConfidence: {
    color: "#6B7280",
    marginTop: 6,
  },

  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
  },

  badgeText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 12,
  },

  loader: {
    marginVertical: 20,
  },

  empty: {
    textAlign: "center",
    color: "#6B7280",
    marginTop: 20,
    marginBottom: 20,
  },
});
