import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
} from "firebase/firestore";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db } from "../../firebaseConfig";

type Detection = {
  id: string;
  mushroomName: string;
  type: string;
  confidence: number;
  imageUrl: string;
  scanDate?: any;
};

const formatConfidence = (confidence: number | string | undefined) => {
  const value = Number(confidence);

  if (!Number.isFinite(value)) return "0%";

  const percentage = value <= 1 ? value * 100 : value;
  return `${Math.round(percentage)}%`;
};

export default function HistoryScreen() {
  const [detections, setDetections] = useState<Detection[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDetections = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const q = query(
        collection(db, "detections"),
        orderBy("scanDate", "desc"),
      );

      const snapshot = await getDocs(q);
      const items = snapshot.docs.map((docItem) => ({
        id: docItem.id,
        ...docItem.data(),
      })) as Detection[];

      setDetections(items);
    } catch (error) {
      console.log("History fetch error:", error);
      Alert.alert(
        "Unable to load history",
        "Please check your connection and try again.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Preserve automatic refresh whenever the History tab receives focus.
  useFocusEffect(
    useCallback(() => {
      fetchDetections();
    }, []),
  );

  const deleteHistory = async (id: string) => {
    Alert.alert(
      "Delete Scan",
      "Are you sure you want to delete this scan record?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteDoc(doc(db, "detections", id));
              setDetections((prev) => prev.filter((item) => item.id !== id));
            } catch (error) {
              console.log("History delete error:", error);
              Alert.alert(
                "Delete failed",
                "This scan could not be deleted. Please try again.",
              );
            }
          },
        },
      ],
    );
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp?.seconds) return "Recent";
    return new Date(timestamp.seconds * 1000).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const renderItem = ({ item }: { item: Detection }) => {
    const isPoisonous = item.type === "Poisonous";
    const badgeBackground = isPoisonous ? "#FDE8E7" : "#E1F5E9";
    const badgeColor = isPoisonous ? "#B42318" : "#17663A";

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.88}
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
        accessibilityRole="button"
        accessibilityLabel={`View scan details for ${item.mushroomName || "mushroom"}`}
      >
        <View style={styles.imageWrap}>
          {item.imageUrl ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.image}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="image-outline" size={30} color="#8AA096" />
            </View>
          )}
          <View
            style={[
              styles.imageAccent,
              { backgroundColor: isPoisonous ? "#D95D52" : "#2D8058" },
            ]}
          />
        </View>

        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={2}>
            {item.mushroomName || "Unknown mushroom"}
          </Text>

          <View style={styles.metaRow}>
            <View style={[styles.badge, { backgroundColor: badgeBackground }]}>
              <View
                style={[styles.badgeDot, { backgroundColor: badgeColor }]}
              />
              <Text style={[styles.badgeText, { color: badgeColor }]}>
                {item.type || "Unknown"}
              </Text>
            </View>
            <Text style={styles.confidence}>
              {formatConfidence(item.confidence)}
            </Text>
          </View>

          <View style={styles.dateRow}>
            <Ionicons name="calendar-outline" size={14} color="#7A8B82" />
            <Text style={styles.date}>{formatDate(item.scanDate)}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => deleteHistory(item.id)}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.mushroomName || "scan"} from history`}
        >
          <Ionicons name="trash-outline" size={18} color="#C2413A" />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <View style={styles.loadingIcon}>
            <Ionicons name="time-outline" size={28} color="#2D6A4F" />
          </View>
          <ActivityIndicator size="large" color="#2D6A4F" />
          <Text style={styles.loadingTitle}>Loading scan history</Text>
          <Text style={styles.loadingSubtitle}>
            Fetching your saved records…
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={detections}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          detections.length === 0 && styles.emptyListContent,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchDetections(true)}
            tintColor="#2D6A4F"
            colors={["#2D6A4F"]}
          />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerTopRow}>
              <View style={styles.headerIcon}>
                <Ionicons name="time-outline" size={23} color="#FFFFFF" />
              </View>
              <View style={styles.headerTextWrap}>
                <Text style={styles.eyebrow}>YOUR PERSONAL LIBRARY</Text>
                <Text style={styles.headerTitle}>Scan History</Text>
                <Text style={styles.headerSubtitle}>
                  Review your previous mushroom scans.
                </Text>
              </View>
              <View style={styles.countPill}>
                <Text style={styles.countNumber}>{detections.length}</Text>
                <Text style={styles.countLabel}>SCANS</Text>
              </View>
            </View>

            <View style={styles.summaryCard}>
              <View style={styles.summaryIcon}>
                <Ionicons name="images-outline" size={21} color="#2D6A4F" />
              </View>
              <View style={styles.summaryText}>
                <Text style={styles.summaryTitle}>Your scan records</Text>
                <Text style={styles.summarySubtitle}>
                  Select a record to review its result. Pull down to refresh.
                </Text>
              </View>
              <Ionicons name="chevron-down" size={18} color="#7B8A81" />
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent activity</Text>
              <Text style={styles.sectionCount}>
                {detections.length}{" "}
                {detections.length === 1 ? "record" : "records"}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="leaf-outline" size={34} color="#2D6A4F" />
            </View>
            <Text style={styles.emptyTitle}>No scan history yet</Text>
            <Text style={styles.emptyDescription}>
              Your mushroom scans will appear here after you scan and save a
              result.
            </Text>
            <TouchableOpacity
              style={styles.emptyButton}
              onPress={() => router.push("/(tabs)/main")}
              activeOpacity={0.85}
            >
              <Ionicons name="scan-outline" size={18} color="#FFFFFF" />
              <Text style={styles.emptyButtonText}>Start a scan</Text>
            </TouchableOpacity>
          </View>
        }
        ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F5F8F6",
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 32,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  header: {
    marginBottom: 8,
  },
  headerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 22,
  },
  headerIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: "#2D6A4F",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  eyebrow: {
    color: "#6A8A78",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  headerTitle: {
    color: "#173D2A",
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: "#738279",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  countPill: {
    minWidth: 58,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 15,
    backgroundColor: "#E5F0E8",
    alignItems: "center",
    marginLeft: 8,
  },
  countNumber: {
    color: "#245D3B",
    fontSize: 19,
    fontWeight: "900",
  },
  countLabel: {
    color: "#66816F",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginTop: 1,
  },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EAF2EC",
    borderRadius: 18,
    padding: 14,
    marginBottom: 25,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  summaryText: {
    flex: 1,
  },
  summaryTitle: {
    color: "#254C35",
    fontSize: 13,
    fontWeight: "800",
  },
  summarySubtitle: {
    color: "#6C8072",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 13,
  },
  sectionTitle: {
    color: "#203D2B",
    fontSize: 18,
    fontWeight: "800",
  },
  sectionCount: {
    color: "#829087",
    fontSize: 11,
    fontWeight: "600",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    padding: 11,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E8EEE9",
    shadowColor: "#173D2A",
    shadowOpacity: 0.045,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  imageWrap: {
    width: 86,
    height: 92,
    borderRadius: 15,
    overflow: "hidden",
    backgroundColor: "#E9F0EB",
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  imageAccent: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
  },
  info: {
    flex: 1,
    marginLeft: 13,
    paddingVertical: 2,
  },
  name: {
    color: "#1E3327",
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "800",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  confidence: {
    color: "#2D6A4F",
    fontSize: 11,
    fontWeight: "800",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 5,
  },
  date: {
    color: "#7A8B82",
    fontSize: 11,
    fontWeight: "500",
  },
  deleteButton: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: "#FFF1F0",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  itemSeparator: {
    height: 12,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  loadingIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: "#E5F0E8",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  loadingTitle: {
    color: "#203D2B",
    fontSize: 16,
    fontWeight: "800",
    marginTop: 15,
  },
  loadingSubtitle: {
    color: "#829087",
    fontSize: 12,
    marginTop: 5,
  },
  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingHorizontal: 25,
    paddingVertical: 32,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#E8EEE9",
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: "#EAF3EC",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 17,
  },
  emptyTitle: {
    color: "#203D2B",
    fontSize: 18,
    fontWeight: "800",
  },
  emptyDescription: {
    color: "#7A8B82",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 20,
  },
  emptyButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#2D6A4F",
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  emptyButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
});
