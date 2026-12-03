
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { auth } from "../firebaseConfig";
import { uploadImageToCloudinary } from "../lib/cloudinary";

export default function EditProfileScreen() {
  const user = auth.currentUser;

  const [name, setName] = useState(
    user?.displayName || user?.email?.split("@")[0] || "User",
  );
  const [profession, setProfession] = useState("Software Developer");

  // The image currently saved for this user.
  const [profileImage, setProfileImage] = useState<string | null>(null);

  // A new local image is uploaded only when the user selects a new picture.
  const [pendingImageUri, setPendingImageUri] = useState<string | null>(null);

  // Removal is applied only when the user presses Save Changes.
  const [removePhotoRequested, setRemovePhotoRequested] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    const loadProfileData = async () => {
      if (!user) return;

      try {
        const [savedImage, savedName, savedProfession] =
          await Promise.all([
            AsyncStorage.getItem(`profileImage_${user.uid}`),
            AsyncStorage.getItem(`profileName_${user.uid}`),
            AsyncStorage.getItem(`profileProfession_${user.uid}`),
          ]);

        if (!active) return;

        if (savedImage) setProfileImage(savedImage);
        if (savedName) setName(savedName);
        if (savedProfession) setProfession(savedProfession);
      } catch (error) {
        console.error("Failed to load profile:", error);
        Alert.alert("Error", "Failed to load your profile information.");
      }
    };

    loadProfileData();

    return () => {
      active = false;
    };
  }, [user?.uid]);

  const chooseImage = async (source: "camera" | "gallery") => {
    try {
      let result: ImagePicker.ImagePickerResult;

      if (source === "gallery") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
          Alert.alert(
            "Permission Required",
            "Please allow photo library access to choose a profile picture.",
          );
          return;
        }

        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.8,
        });
      } else {
        const permission =
          await ImagePicker.requestCameraPermissionsAsync();

        if (!permission.granted) {
          Alert.alert(
            "Permission Required",
            "Camera permission is needed to take a profile picture.",
          );
          return;
        }

        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.8,
        });
      }

      if (result.canceled || !result.assets?.[0]) return;

      // Keep the selected local URI temporarily.
      // Upload happens later, only when Save Changes is pressed.
      setPendingImageUri(result.assets[0].uri);
      setRemovePhotoRequested(false);
    } catch (error) {
      console.error("Image selection failed:", error);
      Alert.alert("Error", "Unable to select the profile picture.");
    }
  };

  const handleRemovePhoto = () => {
    Alert.alert(
      "Remove Profile Photo",
      "Remove your profile picture when you save these changes?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setPendingImageUri(null);
            setRemovePhotoRequested(true);
          },
        },
      ],
    );
  };

  const handleSave = async () => {
    if (!user) {
      Alert.alert("Error", "Please log in again before saving your profile.");
      return;
    }

    if (saving) return;

    setSaving(true);

    try {
      const imageKey = `profileImage_${user.uid}`;

      // Upload a new image only if the user selected one.
      if (pendingImageUri) {
        const base64Image = await FileSystem.readAsStringAsync(
          pendingImageUri,
          {
            encoding: FileSystem.EncodingType.Base64,
          },
        );

        if (!base64Image) {
          throw new Error("The selected profile picture is empty.");
        }

        const extension = pendingImageUri
          .split("?")[0]
          .split(".")
          .pop()
          ?.toLowerCase();

        const mimeType =
          extension === "png"
            ? "image/png"
            : extension === "webp"
              ? "image/webp"
              : extension === "heic"
                ? "image/heic"
                : "image/jpeg";

        const cloudinaryUrl = await uploadImageToCloudinary(
          base64Image,
          mimeType,
        );
        console.log("Profile Cloudinary URL:", cloudinaryUrl);
console.log("Profile URL starts correctly:", cloudinaryUrl.startsWith("https://res.cloudinary.com/"));

        // Save the permanent URL, not the temporary local file URI.
        await AsyncStorage.setItem(imageKey, cloudinaryUrl);
        setProfileImage(cloudinaryUrl);
      } else if (removePhotoRequested) {
        // Delete only when the user explicitly requested removal.
        await AsyncStorage.removeItem(imageKey);
        setProfileImage(null);
      }

      // Preserve the existing name and profession storage mechanism.
      await AsyncStorage.setItem(`profileName_${user.uid}`, name);
      await AsyncStorage.setItem(
        `profileProfession_${user.uid}`,
        profession,
      );

      setPendingImageUri(null);
      setRemovePhotoRequested(false);
      setModalVisible(true);
    } catch (error) {
      console.error("Failed to save profile:", error);

      Alert.alert(
        "Save Failed",
        error instanceof Error
          ? error.message
          : "Your profile could not be saved. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  // Preview a newly selected image before saving it.
  const displayedImage = removePhotoRequested
    ? null
    : pendingImageUri || profileImage;

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <StatusBar barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            disabled={saving}
          >
            <Ionicons name="arrow-back" size={22} color="#111827" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Edit Profile</Text>

          <View style={{ width: 46 }} />
        </View>

        <View style={styles.profileCard}>
          <TouchableOpacity
            style={styles.avatarContainer}
            disabled={saving}
            onPress={() =>
              Alert.alert("Profile Photo", "Choose an option", [
                {
                  text: "Camera",
                  onPress: () => {
                    void chooseImage("camera");
                  },
                },
                {
                  text: "Gallery",
                  onPress: () => {
                    void chooseImage("gallery");
                  },
                },
                {
                  text: "Remove Photo",
                  style: "destructive",
                  onPress: handleRemovePhoto,
                },
                {
                  text: "Cancel",
                  style: "cancel",
                },
              ])
            }
          >
            {displayedImage ? (
              <Image
                source={{ uri: displayedImage }}
                style={styles.avatar}
                onError={() => {
                  console.warn("Unable to display the profile picture.");
                }}
              />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {name.charAt(0).toUpperCase() || "U"}
                </Text>
              </View>
            )}

            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={16} color="#fff" />
            </View>
          </TouchableOpacity>

          <Text style={styles.changePhoto}>Change Profile Photo</Text>

          {pendingImageUri && (
            <Text style={styles.pendingText}>
              New photo selected. Save Changes to upload it.
            </Text>
          )}

          {removePhotoRequested && (
            <Text style={styles.pendingText}>
              Photo will be removed when you save.
            </Text>
          )}
        </View>

        <View style={styles.formCard}>
          <Text style={styles.label}>Full Name</Text>

          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Enter full name"
            editable={!saving}
          />

          <Text style={styles.label}>Profession</Text>

          <TextInput
            style={styles.input}
            value={profession}
            onChangeText={setProfession}
            placeholder="Enter profession"
            editable={!saving}
          />

          <Text style={styles.label}>Email Address</Text>

          <View style={styles.readOnlyBox}>
            <Text style={styles.readOnlyText}>
              {user?.email || "No Email"}
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, saving && styles.disabledButton]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <View style={styles.savingRow}>
                <ActivityIndicator color="#FFFFFF" />
                <Text style={styles.saveText}>Saving...</Text>
              </View>
            ) : (
              <Text style={styles.saveText}>Save Changes</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal
        transparent
        visible={modalVisible}
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.premiumModal}>
            <Text style={styles.modalEmoji}>✅</Text>

            <Text style={styles.modalTitle}>Profile Updated</Text>

            <Text style={styles.modalMessage}>
              Your profile has been updated successfully.
            </Text>

            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => {
                setModalVisible(false);
                router.back();
              }}
            >
              <Text style={styles.modalButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7FAF8",
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 24,
  },
  backBtn: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#111827",
  },
  profileCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    marginBottom: 24,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    elevation: 3,
  },
  avatarContainer: {
    position: "relative",
  },
  avatar: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: "#2D6A4F",
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontSize: 42,
    fontWeight: "700",
  },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#111827",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  changePhoto: {
    marginTop: 14,
    color: "#2D6A4F",
    fontWeight: "600",
  },
  pendingText: {
    marginTop: 10,
    color: "#6B7280",
    textAlign: "center",
    fontSize: 12,
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    elevation: 3,
  },
  label: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
    marginBottom: 8,
    marginTop: 10,
  },
  input: {
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 8,
  },
  readOnlyBox: {
    backgroundColor: "#F3F4F6",
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  readOnlyText: {
    color: "#6B7280",
  },
  saveBtn: {
    backgroundColor: "#2D6A4F",
    padding: 18,
    borderRadius: 18,
    alignItems: "center",
    marginTop: 10,
  },
  disabledButton: {
    opacity: 0.7,
  },
  savingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  saveText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  premiumModal: {
    width: "85%",
    backgroundColor: "#FFFFFF",
    borderRadius: 30,
    padding: 25,
    alignItems: "center",
  },
  modalEmoji: {
    fontSize: 55,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
    marginTop: 10,
  },
  modalMessage: {
    textAlign: "center",
    color: "#6B7280",
    marginTop: 10,
    lineHeight: 22,
  },
  modalButton: {
    backgroundColor: "#2D6A4F",
    width: "100%",
    padding: 15,
    borderRadius: 16,
    marginTop: 20,
    alignItems: "center",
  },
  modalButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
});
