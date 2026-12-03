import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Taxon = {
  id: number;
  name?: string;
  preferred_common_name?: string;
  wikipedia_url?: string;
  observations_count?: number;
  default_photo?: {
    medium_url?: string;
    square_url?: string;
    attribution?: string;
  };
  wikipedia_summary?: string;
  conservation_status?: { status_name?: string } | null;
};

type Category = "Edible" | "Poison" | "Unverified";

const API = "https://api.inaturalist.org/v1";

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : value?.[0] ?? "";
}

function categoryLabel(value: string): Category {
  if (value.toLowerCase() === "edible") return "Edible";
  if (value.toLowerCase() === "poison" || value.toLowerCase() === "poisonous") {
    return "Poison";
  }
  return "Unverified";
}

export default function LibraryDetailsScreen() {
  const params = useLocalSearchParams();
  const taxonId = param(params.taxonId);
  const initialName = param(params.name) || "Mushroom";
  const initialScientific = param(params.scientific);
  const initialImage = param(params.imageUrl);
  const sourceUrl =
    param(params.sourceUrl) ||
    (taxonId ? `https://www.inaturalist.org/taxa/${taxonId}` : "https://www.inaturalist.org");
  const initialAttribution = param(params.attribution);
  const initialObservations = Number(param(params.observations) || "0");
  const initialWikipedia = param(params.wikipediaUrl);
  const type = categoryLabel(param(params.type));

  const [taxon, setTaxon] = useState<Taxon | null>(null);
  const [loading, setLoading] = useState(Boolean(taxonId));
  const [description, setDescription] = useState("");
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadTaxon() {
      if (!taxonId) {
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API}/taxa/${encodeURIComponent(taxonId)}`);
        if (!response.ok) throw new Error("Could not load species details");
        const data = await response.json();
        const result: Taxon | undefined = data?.results?.[0];

        if (!cancelled && result) {
          setTaxon(result);
          const summary =
            typeof result.wikipedia_summary === "string"
              ? result.wikipedia_summary
              : "";
          setDescription(summary.replace(/<[^>]*>/g, "").trim());
        }
      } catch {
        // The screen still shows the species information already passed from Explore.
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadTaxon();
    return () => {
      cancelled = true;
    };
  }, [taxonId]);

  const displayName =
    taxon?.preferred_common_name || initialName || taxon?.name || "Mushroom";
  const scientificName = taxon?.name || initialScientific;
  const imageUrl =
    taxon?.default_photo?.medium_url ||
    taxon?.default_photo?.square_url ||
    initialImage;
  const observations =
    typeof taxon?.observations_count === "number"
      ? taxon.observations_count
      : initialObservations;
  const wikipediaUrl = taxon?.wikipedia_url || initialWikipedia;
  const attribution = taxon?.default_photo?.attribution || initialAttribution;

  const theme =
    type === "Poison"
      ? {
          page: "#1A0B0E",
          card: "#35191F",
          border: "#67313B",
          accent: "#E6A0A8",
          text: "#FFF3F3",
          secondary: "#E0C4C7",
          badgeBg: "#F8DDE0",
          badgeText: "#852D3B",
          safetyBg: "#301A1D",
        }
      : {
          page: "#061A14",
          card: "#123D31",
          border: "#245A47",
          accent: "#74C69D",
          text: "#F1FAEE",
          secondary: "#B7C9C0",
          badgeBg: type === "Edible" ? "#DDF5E7" : "#FFF0CC",
          badgeText: type === "Edible" ? "#17643A" : "#815A00",
          safetyBg: "#172E23",
        };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/explore");
  };

  const openUrl = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      // Keep the library page usable if the device cannot open the link.
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.page }]} edges={["top"]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.page} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={[styles.backButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Back to Explore"
          >
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Mushroom Library</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={[styles.heroCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {imageUrl && !imageFailed ? (
            <Image
              source={{ uri: imageUrl }}
              style={styles.heroImage}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <View style={[styles.heroImage, styles.imagePlaceholder, { backgroundColor: theme.page }]}>
              <Ionicons name="image-outline" size={52} color={theme.accent} />
              <Text style={[styles.mutedText, { color: theme.secondary }]}>Image unavailable</Text>
            </View>
          )}
          <View style={[styles.badge, { backgroundColor: theme.badgeBg }]}>
            <Ionicons
              name={type === "Edible" ? "leaf" : type === "Poison" ? "warning" : "help-circle"}
              size={15}
              color={theme.badgeText}
            />
            <Text style={[styles.badgeText, { color: theme.badgeText }]}>
              {type === "Poison" ? "Poisonous" : type}
            </Text>
          </View>
        </View>

        <View style={styles.nameSection}>
          <Text style={[styles.name, { color: theme.text }]}>{displayName}</Text>
          {!!scientificName && (
            <Text style={[styles.scientificName, { color: theme.accent }]}>{scientificName}</Text>
          )}
          <Text style={[styles.intro, { color: theme.secondary }]}>
            Species information from the online mushroom library.
          </Text>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="eye-outline" size={22} color={theme.accent} />
            <Text style={[styles.statValue, { color: theme.text }]}>
              {observations.toLocaleString()}
            </Text>
            <Text style={[styles.statLabel, { color: theme.secondary }]}>Observations</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="globe-outline" size={22} color={theme.accent} />
            <Text style={[styles.statValue, { color: theme.text }]}>Online</Text>
            <Text style={[styles.statLabel, { color: theme.secondary }]}>Data source</Text>
          </View>
        </View>

        <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.sectionHeading}>
            <Ionicons name="information-circle-outline" size={22} color={theme.accent} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>About this mushroom</Text>
          </View>
          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={theme.accent} />
              <Text style={[styles.bodyText, { color: theme.secondary }]}>Loading species information…</Text>
            </View>
          ) : description ? (
            <Text style={[styles.bodyText, { color: theme.secondary }]}>{description}</Text>
          ) : (
            <Text style={[styles.bodyText, { color: theme.secondary }]}>
              A detailed description is not available from the current online record. Open the original species page for additional identification information.
            </Text>
          )}
        </View>

        <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.sectionHeading}>
            <Ionicons name="leaf-outline" size={22} color={theme.accent} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Identification notes</Text>
          </View>
          <Text style={[styles.bodyText, { color: theme.secondary }]}>
            Use the scientific name and original source record to compare visible features such as cap, gills, stem, and growing environment. These features can vary with age and conditions, so a photo alone may not be enough for reliable identification.
          </Text>
        </View>

        <View style={[styles.safetyCard, { backgroundColor: theme.safetyBg, borderColor: theme.border }]}>
          <View style={styles.sectionHeading}>
            <Ionicons name="shield-checkmark-outline" size={22} color={theme.accent} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Safety first</Text>
          </View>
          <Text style={[styles.bodyText, { color: theme.secondary }]}>
            This is an educational library, not a safety test. A label, online description, or image does not confirm that a mushroom found in the wild is safe to eat. Never consume a wild mushroom based on this app alone.
          </Text>
        </View>

        {!!attribution && (
          <Text style={[styles.attribution, { color: theme.secondary }]}>{attribution}</Text>
        )}

        <TouchableOpacity
          style={[styles.sourceButton, { backgroundColor: theme.accent }]}
          onPress={() => openUrl(sourceUrl)}
          activeOpacity={0.85}
        >
          <Ionicons name="open-outline" size={19} color={theme.page} />
          <Text style={[styles.sourceButtonText, { color: theme.page }]}>View original iNaturalist record</Text>
        </TouchableOpacity>

        {!!wikipediaUrl && (
          <TouchableOpacity
            style={[styles.secondaryButton, { borderColor: theme.border }]}
            onPress={() => openUrl(wikipediaUrl)}
            activeOpacity={0.85}
          >
            <Ionicons name="book-outline" size={18} color={theme.accent} />
            <Text style={[styles.secondaryButtonText, { color: theme.text }]}>Read more on Wikipedia</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.backLink} onPress={goBack} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={18} color={theme.accent} />
          <Text style={[styles.backLinkText, { color: theme.accent }]}>Back to Explore</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 18, paddingBottom: 34 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    paddingBottom: 20,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 18, fontWeight: "800" },
  headerSpacer: { width: 44 },
  heroCard: {
    position: "relative",
    borderRadius: 24,
    padding: 7,
    borderWidth: 1,
    overflow: "hidden",
  },
  heroImage: { width: "100%", height: 270, borderRadius: 18, backgroundColor: "#0D3025" },
  imagePlaceholder: { alignItems: "center", justifyContent: "center" },
  mutedText: { marginTop: 10, fontSize: 13 },
  badge: {
    position: "absolute",
    left: 18,
    bottom: 18,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  badgeText: { fontSize: 13, fontWeight: "800" },
  nameSection: { paddingTop: 22, paddingBottom: 18 },
  name: { fontSize: 28, fontWeight: "900", lineHeight: 35 },
  scientificName: { fontSize: 15, fontStyle: "italic", marginTop: 6 },
  intro: { fontSize: 13, lineHeight: 20, marginTop: 10 },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  statCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    alignItems: "flex-start",
    gap: 5,
  },
  statValue: { fontSize: 18, fontWeight: "800", marginTop: 3 },
  statLabel: { fontSize: 11 },
  infoCard: { borderRadius: 20, borderWidth: 1, padding: 17, marginBottom: 14 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: "800", flex: 1 },
  bodyText: { fontSize: 13, lineHeight: 21 },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  safetyCard: { borderRadius: 20, borderWidth: 1, padding: 17, marginBottom: 14 },
  attribution: { fontSize: 10, lineHeight: 15, marginBottom: 14 },
  sourceButton: {
    minHeight: 52,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingHorizontal: 14,
    marginTop: 3,
  },
  sourceButtonText: { fontSize: 13, fontWeight: "800" },
  secondaryButton: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginTop: 10,
  },
  secondaryButtonText: { fontSize: 13, fontWeight: "700" },
  backLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingTop: 22 },
  backLinkText: { fontSize: 14, fontWeight: "800" },
});
