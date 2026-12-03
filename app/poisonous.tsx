import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { collection, getDocs } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db } from "../firebaseConfig";

const formatConfidence = (confidence: number | string | undefined) => {
  const value = Number(confidence);
  if (!Number.isFinite(value)) return "0%";
  return `${Math.round(value <= 1 ? value * 100 : value)}%`;
};

export default function PoisonousScreen() {
  const [edibleData, setEdibleData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadEdibleData();
  }, []);

  const loadEdibleData = async () => {
    try {
      const snapshot = await getDocs(collection(db, "detections"));
      const filtered = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((item: any) => item.type === "Poisonous");
      setEdibleData(filtered);
    } catch (error) {
      console.log(error);
    } finally {
      setLoading(false);
    }
  };

  const renderItem = ({ item }: any) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.86}
      onPress={() =>
        router.push({
          pathname: "/details",
          params: {
            image: item.imageUrl,
            mushroomName: item.mushroomName,
            scientificName: item.scientificName,
            confidence: item.confidence,
            description: item.description,
            habitat: item.habitat,
            type: item.type,
            season: item.season,
            conditions: item.conditions,
            notes: item.notes,
          },
        })
      }
      accessibilityRole="button"
      accessibilityLabel={`View details for ${item.mushroomName || "mushroom"}`}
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
            <Ionicons name="image-outline" size={28} color="#86A091" />
          </View>
        )}
        <View style={styles.imageAccent} />
      </View>

      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>
          {item.mushroomName || "Unknown mushroom"}
        </Text>
        {!!item.scientificName && (
          <Text style={styles.scientific} numberOfLines={1}>
            {item.scientificName}
          </Text>
        )}
        <View style={styles.metaRow}>
          <View style={styles.badge}>
            <Ionicons name="analytics-outline" size={13} color="#246744" />
            <Text style={styles.badgeText}>
              {formatConfidence(item.confidence)} confidence
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.arrowButton}>
        <Ionicons name="chevron-forward" size={19} color="#2D6A4F" />
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={edibleData}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.listContent,
          edibleData.length === 0 && !loading && styles.emptyListContent,
        ]}
        ListHeaderComponent={
          <View>
            <LinearGradient
              colors={["#641D24", "#8E2830", "#B84445"]}
              style={styles.hero}
            >
              <View style={styles.topRow}>
                <TouchableOpacity
                  onPress={() => router.back()}
                  style={styles.backBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                >
                  <Ionicons name="arrow-back" size={21} color="#FFFFFF" />
                </TouchableOpacity>
                <View style={styles.heroIcon}>
                  <Ionicons name="warning-outline" size={25} color="#FFFFFF" />
                </View>
              </View>
              <Text style={styles.eyebrow}>FUNGI LIBRARY</Text>
              <Text style={styles.heroTitle}>Poisonous{"\n"}Mushrooms</Text>
              <Text style={styles.heroSubtitle}>
                Review your saved poisonous mushroom scan records.
              </Text>
              <View style={styles.heroFooter}>
                <View style={styles.heroCountPill}>
                  <Ionicons name="albums-outline" size={16} color="#FFE8E7" />
                  <Text style={styles.heroCountText}>
                    {edibleData.length}{" "}
                    {edibleData.length === 1 ? "record" : "records"}
                  </Text>
                </View>
                <Text style={styles.heroFootnote}>Saved scans</Text>
              </View>
            </LinearGradient>

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Your collection</Text>
                <Text style={styles.sectionSubtitle}>
                  Tap any record to view its details.
                </Text>
              </View>
              <View style={styles.sectionIcon}>
                <Ionicons name="grid-outline" size={18} color="#2D6A4F" />
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#2D6A4F" />
              <Text style={styles.loadingText}>Loading your collection…</Text>
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons name="warning-outline" size={33} color="#2D6A4F" />
              </View>
              <Text style={styles.emptyTitle}>No poisonous scans yet</Text>
              <Text style={styles.emptyText}>
                Poisonous scan records you save will appear here.
              </Text>
            </View>
          )
        }
      />
      {loading && edibleData.length > 0 && (
        <View style={styles.refreshOverlay}>
          <ActivityIndicator color="#2D6A4F" size="small" />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F4F8F5" },
  listContent: { paddingBottom: 28 },
  emptyListContent: { flexGrow: 1 },
  hero: {
    paddingTop: 18,
    paddingHorizontal: 22,
    paddingBottom: 23,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    marginBottom: 25,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 19,
  },
  backBtn: {
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    color: "#B9E4C7",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.8,
    marginBottom: 8,
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    color: "#E0F0E5",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
    maxWidth: 280,
  },
  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 20,
    gap: 10,
  },
  heroCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  heroCountText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  heroFootnote: { color: "#CBE6D3", fontSize: 11 },
  sectionHeader: {
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 15,
  },
  sectionTitle: { color: "#1D3929", fontSize: 19, fontWeight: "900" },
  sectionSubtitle: { color: "#7A8A80", fontSize: 12, marginTop: 4 },
  sectionIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    backgroundColor: "#F9E8E7",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 18,
    marginBottom: 12,
    padding: 11,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5EDE7",
    shadowColor: "#183D29",
    shadowOpacity: 0.045,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  imageWrap: {
    width: 82,
    height: 88,
    borderRadius: 15,
    overflow: "hidden",
    backgroundColor: "#E6EEE8",
  },
  image: { width: "100%", height: "100%" },
  imagePlaceholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  imageAccent: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: "#B84445",
  },
  info: { flex: 1, marginLeft: 13, paddingVertical: 3 },
  name: { color: "#20372A", fontSize: 15, fontWeight: "800", lineHeight: 20 },
  scientific: {
    color: "#78897E",
    fontSize: 11,
    fontStyle: "italic",
    marginTop: 4,
  },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 9 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FCE9E8",
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 9,
  },
  badgeText: { color: "#A52B31", fontSize: 10, fontWeight: "800" },
  arrowButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "#F0F6F1",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  loadingBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 45,
  },
  loadingText: { color: "#6F8175", fontSize: 12, marginTop: 12 },
  emptyCard: {
    alignItems: "center",
    marginHorizontal: 20,
    marginTop: 20,
    paddingHorizontal: 25,
    paddingVertical: 30,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E5EDE7",
  },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 23,
    backgroundColor: "#F9E8E7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },
  emptyTitle: { color: "#203D2B", fontSize: 17, fontWeight: "900" },
  emptyText: {
    color: "#7B8B81",
    fontSize: 12,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 7,
  },
  refreshOverlay: {
    position: "absolute",
    top: 8,
    right: 12,
    padding: 8,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    elevation: 3,
  },
});
