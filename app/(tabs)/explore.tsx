import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

type Mushroom = {
  id: number;
  name: string;
  preferred_common_name?: string;
  default_photo?: {
    medium_url?: string;
    square_url?: string;
    attribution?: string;
  };
  observations_count?: number;
  wikipedia_url?: string;
};

type Category = "All" | "Edible" | "Poison";

const API = "https://api.inaturalist.org/v1";

// Educational starter lists only — not a Sri Lankan safety determination.
const EDIBLE_NAMES = [
  "agaricus bisporus",
  "pleurotus ostreatus",
  "hericium erinaceus",
  "lentinula edodes",
  "volvariella volvacea",
  "cantharellus cibarius",
];

const POISON_NAMES = [
  "amanita phalloides",
  "amanita muscaria",
  "galerina marginata",
  "cortinarius rubellus",
  "gyromitra esculenta",
  "lepiota brunneoincarnata",
];

function getCategory(item: Mushroom): "Edible" | "Poison" | "Unverified" {
  const scientificName = item.name.toLowerCase().trim();

  if (EDIBLE_NAMES.includes(scientificName)) return "Edible";
  if (POISON_NAMES.includes(scientificName)) return "Poison";

  return "Unverified";
}

export default function ExploreScreen() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category>("All");
  const [sriLankanOnly, setSriLankanOnly] = useState(false);
  const [mushrooms, setMushrooms] = useState<Mushroom[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(
      async () => {
        setLoading(true);
        setError("");

        try {
          const query = search.trim();
          let results: Mushroom[] = [];

          if (query) {
            // Searching is always based on the species name.
            const response = await fetch(
              `${API}/taxa/autocomplete?q=${encodeURIComponent(
                query,
              )}&taxon_id=47170&rank=species&per_page=30&is_active=true`,
            );

            if (!response.ok) throw new Error("Species search failed");
            const data = await response.json();
            results = Array.isArray(data.results) ? data.results : [];

            // When the Sri Lankan filter is active, keep only species with
            // observations recorded in Sri Lanka.
            if (sriLankanOnly && results.length > 0) {
              const placeResponse = await fetch(
                `${API}/places/autocomplete?q=${encodeURIComponent("Sri Lanka")}&per_page=1`,
              );
              if (!placeResponse.ok)
                throw new Error("Could not find Sri Lanka place data");
              const placeData = await placeResponse.json();
              const placeId = placeData?.results?.[0]?.id;

              if (placeId) {
                const checks = await Promise.all(
                  results.slice(0, 30).map(async (item) => {
                    try {
                      const observationResponse = await fetch(
                        `${API}/observations?taxon_id=${item.id}&place_id=${placeId}&per_page=1`,
                      );
                      if (!observationResponse.ok) return null;
                      const observationData = await observationResponse.json();
                      return observationData?.total_results > 0 ? item : null;
                    } catch {
                      return null;
                    }
                  }),
                );
                results = checks.filter(
                  (item): item is Mushroom => item !== null,
                );
              } else {
                results = [];
              }
            }
          } else if (sriLankanOnly) {
            const placeResponse = await fetch(
              `${API}/places/autocomplete?q=${encodeURIComponent("Sri Lanka")}&per_page=1`,
            );
            if (!placeResponse.ok)
              throw new Error("Could not find Sri Lanka place data");
            const placeData = await placeResponse.json();
            const placeId = placeData?.results?.[0]?.id;

            if (!placeId)
              throw new Error("Sri Lanka place data is unavailable");

            const response = await fetch(
              `${API}/observations/species_counts?place_id=${placeId}&taxon_id=47170&per_page=30&page=${page + 1}&order=desc`,
            );
            if (!response.ok)
              throw new Error("Sri Lankan mushroom search failed");
            const data = await response.json();
            results = (Array.isArray(data.results) ? data.results : [])
              .map((entry: any) => {
                const taxon = entry?.taxon;
                if (!taxon?.id || !taxon?.name) return null;
                return {
                  ...taxon,
                  observations_count:
                    entry.count ?? taxon.observations_count ?? 0,
                } as Mushroom;
              })
              .filter(
                (item: Mushroom | null): item is Mushroom => item !== null,
              );
          } else {
            // Move to another API page when Refresh is pressed.
            const offset = page * 6;
            const response = await fetch(
              `${API}/taxa?taxon_id=47170&rank=species&per_page=6&offset=${offset}&order_by=observations_count&order=desc`,
            );
            if (!response.ok) throw new Error("Species search failed");
            const data = await response.json();
            results = Array.isArray(data.results) ? data.results : [];
          }

          if (!cancelled) {
            const uniqueResults = results.filter(
              (item, index, array) =>
                !!item.name &&
                array.findIndex((other) => other.id === item.id) === index,
            );
            setMushrooms(uniqueResults);
          }
        } catch {
          if (!cancelled) {
            setMushrooms([]);
            setError(
              "Could not load mushroom species. Check your internet connection and try again.",
            );
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      },
      search.trim() ? 450 : 100,
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, sriLankanOnly, page, refreshKey]);

  const filteredMushrooms = mushrooms.filter((item) => {
    if (category === "All") return true;
    return getCategory(item) === category;
  });

  const refreshMushrooms = () => {
    if (search.trim()) return;
    setPage((current) => current + 1);
    setRefreshKey((current) => current + 1);
  };

  const openDetails = (item: Mushroom) => {
    const type = getCategory(item);

    router.push({
      pathname: "/library-details",
      params: {
        name: item.preferred_common_name || item.name,
        scientific: item.name,
        type,
        imageUrl:
          item.default_photo?.medium_url ||
          item.default_photo?.square_url ||
          "",
        sourceUrl: `https://www.inaturalist.org/taxa/${item.id}`,
        taxonId: String(item.id),
        observations: String(item.observations_count || 0),
        attribution: item.default_photo?.attribution || "",
        wikipediaUrl: item.wikipedia_url || "",
      },
    });
  };

  const clearSearch = () => {
    setSearch("");
    setCategory("All");
    setError("");
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />

      <FlatList
        data={filteredMushrooms}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        columnWrapperStyle={styles.columns}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.eyebrow}></Text>
                <Text style={styles.eyebrow}></Text>
                <Text style={styles.title}>Mushroom{"\n"}Knowledge Hub</Text>
                <Text style={styles.subtitle}>
                  Search mushroom species and explore real observations.
                </Text>
              </View>
              <Text style={styles.mushroomIcon}>🍄</Text>
            </View>

            <View style={styles.searchBox}>
              <Text style={styles.searchIcon}>⌕</Text>
              <TextInput
                style={styles.input}
                value={search}
                onChangeText={setSearch}
                placeholder="Search mushroom name"
                placeholderTextColor="#8A978E"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel="Search mushroom species"
              />
              {!!search && (
                <TouchableOpacity onPress={() => setSearch("")}>
                  <Text style={styles.clear}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.specialFilters}>
              <TouchableOpacity
                style={[
                  styles.sriLankaButton,
                  sriLankanOnly && styles.sriLankaButtonActive,
                ]}
                onPress={() => {
                  setPage(0);
                  setSriLankanOnly((current) => !current);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: sriLankanOnly }}
              >
                <Text style={styles.sriLankaEmoji}>🇱🇰</Text>
                <Text
                  style={[
                    styles.sriLankaButtonText,
                    sriLankanOnly && styles.sriLankaButtonTextActive,
                  ]}
                >
                  Sri Lankan Mushrooms
                </Text>
                <Text
                  style={[
                    styles.toggleMark,
                    sriLankanOnly && styles.toggleMarkActive,
                  ]}
                >
                  {sriLankanOnly ? "✓" : "+"}
                </Text>
              </TouchableOpacity>

              {!search.trim() && (
                <TouchableOpacity
                  style={styles.refreshButton}
                  onPress={refreshMushrooms}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityLabel="Refresh mushroom species"
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.refreshButtonText}>↻ Refresh</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.filterTitle}>Browse categories</Text>

            <View style={styles.filterRow}>
              {(["All", "Edible", "Poison"] as Category[]).map((item) => {
                const active = category === item;

                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.filterButton, active && styles.filterActive]}
                    onPress={() => setCategory(item)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        active && styles.filterTextActive,
                      ]}
                    >
                      {item === "Poison" ? "Poisonous" : item}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.safetyCard}>
              <Text style={styles.safetyTitle}>SAFETY FIRST</Text>
              <Text style={styles.safetyText}>
                This is an educational library. A name or photo does not prove a
                mushroom is safe to eat. Never eat a wild mushroom based on an
                app result.
              </Text>
            </View>

            <View style={styles.resultsHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>
                  {search.trim()
                    ? "Search results"
                    : sriLankanOnly
                      ? "Mushrooms recorded in Sri Lanka"
                      : "Popular species"}
                </Text>
                <Text style={styles.hint}>
                  {loading
                    ? "Searching online..."
                    : `${filteredMushrooms.length} species shown`}
                </Text>
              </View>

              {loading && <ActivityIndicator color="#245D3B" />}
            </View>

            {!!error && <Text style={styles.error}>{error}</Text>}
          </View>
        }
        renderItem={({ item }) => {
          const type = getCategory(item);
          const imageUrl =
            item.default_photo?.medium_url || item.default_photo?.square_url;

          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => openDetails(item)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`View details for ${item.name}`}
            >
              <View style={styles.imageBox}>
                {imageUrl ? (
                  <Image
                    source={{ uri: imageUrl }}
                    style={styles.image}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.noImage}>
                    <Text style={{ fontSize: 30 }}>🍄</Text>
                    <Text style={styles.noImageText}>No image</Text>
                  </View>
                )}

                {type !== "Unverified" && (
                  <View
                    style={[
                      styles.badge,
                      type === "Edible"
                        ? styles.edibleBadge
                        : styles.poisonBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        type === "Edible"
                          ? styles.edibleText
                          : styles.poisonText,
                      ]}
                    >
                      {type === "Poison" ? "Poisonous" : "Edible"}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.cardBody}>
                <Text style={styles.commonName} numberOfLines={2}>
                  {item.preferred_common_name || item.name}
                </Text>

                <Text style={styles.scientificName} numberOfLines={2}>
                  {item.name}
                </Text>

                <Text style={styles.observations}>
                  {(item.observations_count || 0).toLocaleString()} observations
                </Text>

                <View style={styles.cardFooter}>
                  <Text style={styles.viewDetails}>View Details</Text>
                  <Text style={styles.arrow}>→</Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>🔎</Text>
              <Text style={styles.emptyTitle}>
                {error
                  ? "Unable to load species"
                  : category === "All"
                    ? "No mushrooms found"
                    : `No ${category === "Poison" ? "poisonous" : "edible"} matches`}
              </Text>
              <Text style={styles.emptyText}>
                {error ||
                  (category === "All"
                    ? "Try another mushroom name or refresh the list."
                    : "No results in the current starter classification list. Try All or another search.")}
              </Text>

              {(!!search || category !== "All" || sriLankanOnly) && (
                <TouchableOpacity
                  style={styles.resetButton}
                  onPress={() => {
                    clearSearch();
                    setSriLankanOnly(false);
                    setPage(0);
                  }}
                >
                  <Text style={styles.resetText}>Reset search and filters</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : undefined
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <TouchableOpacity
              onPress={() => Linking.openURL("https://www.inaturalist.org")}
            >
              <Text style={styles.sourceLink}>
                Species data source: iNaturalist ↗
              </Text>
            </TouchableOpacity>
            <Text style={styles.footerText}>
              Educational information only. Verify the original record and photo
              licence. Classification shown here is not a safety guarantee.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F5F8F4" },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 30 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 22,
  },
  eyebrow: {
    color: "#39805A",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  title: {
    color: "#173D2A",
    fontSize: 31,
    lineHeight: 37,
    fontWeight: "800",
  },
  subtitle: {
    color: "#6D7C71",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  mushroomIcon: {
    fontSize: 34,
    backgroundColor: "#E2EEDF",
    overflow: "hidden",
    borderRadius: 20,
    padding: 12,
    marginLeft: 8,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4EAE2",
    borderRadius: 16,
    paddingHorizontal: 13,
    marginBottom: 22,
  },
  searchIcon: {
    fontSize: 26,
    color: "#53765E",
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: "#203C2B",
    fontSize: 13,
    paddingVertical: 15,
  },
  clear: { color: "#6D7C71", fontSize: 17, padding: 5 },
  specialFilters: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: 22,
  },
  sriLankaButton: {
    flex: 1,
    minHeight: 45,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 10,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#C8D8C8",
    backgroundColor: "#FFFFFF",
  },
  sriLankaButtonActive: {
    backgroundColor: "#E2EFDF",
    borderColor: "#245D3B",
  },
  sriLankaEmoji: { fontSize: 16 },
  sriLankaButtonText: {
    color: "#245D3B",
    fontSize: 11,
    fontWeight: "800",
    flexShrink: 1,
  },
  sriLankaButtonTextActive: { color: "#173D2A" },
  toggleMark: {
    color: "#245D3B",
    fontSize: 18,
    fontWeight: "800",
  },
  toggleMarkActive: { color: "#173D2A" },
  refreshButton: {
    minHeight: 45,
    minWidth: 88,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#245D3B",
    borderRadius: 13,
    paddingHorizontal: 12,
  },
  refreshButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  filterTitle: {
    color: "#203D2B",
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 12,
  },
  filterRow: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 22,
  },
  filterButton: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#E3E9E1",
    backgroundColor: "#FFFFFF",
  },
  filterActive: {
    backgroundColor: "#245D3B",
    borderColor: "#245D3B",
  },
  filterText: {
    color: "#607064",
    fontSize: 12,
    fontWeight: "700",
  },
  filterTextActive: { color: "#FFFFFF" },
  safetyCard: {
    backgroundColor: "#E5EFDF",
    borderRadius: 18,
    padding: 16,
    marginBottom: 25,
  },
  safetyTitle: {
    color: "#3D784C",
    fontSize: 10,
    fontWeight: "800",
    marginBottom: 7,
  },
  safetyText: { color: "#49634D", fontSize: 12, lineHeight: 18 },
  resultsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sectionTitle: { color: "#203D2B", fontSize: 19, fontWeight: "800" },
  hint: { color: "#819087", fontSize: 12, marginTop: 5, lineHeight: 17 },
  columns: { justifyContent: "space-between" },
  card: {
    width: "48.3%",
    backgroundColor: "#FFFFFF",
    borderRadius: 17,
    marginBottom: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E9EDE7",
  },
  imageBox: {
    height: 130,
    backgroundColor: "#E8EEE5",
    position: "relative",
  },
  image: { width: "100%", height: "100%" },
  noImage: { flex: 1, alignItems: "center", justifyContent: "center" },
  noImageText: { color: "#6D7C71", fontSize: 10, marginTop: 5 },
  badge: {
    position: "absolute",
    top: 8,
    left: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  edibleBadge: { backgroundColor: "#E0F2E5" },
  poisonBadge: { backgroundColor: "#FCE5E5" },
  badgeText: { fontSize: 9, fontWeight: "800" },
  edibleText: { color: "#24663A" },
  poisonText: { color: "#B42323" },
  cardBody: { padding: 11 },
  commonName: {
    color: "#203D2B",
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 19,
    minHeight: 38,
  },
  scientificName: {
    color: "#839087",
    fontSize: 10,
    fontStyle: "italic",
    lineHeight: 15,
    marginTop: 4,
    minHeight: 30,
  },
  observations: { color: "#77867A", fontSize: 10, marginTop: 5 },
  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: "#EDF0EB",
    marginTop: 10,
    paddingTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  viewDetails: { color: "#36764A", fontSize: 11, fontWeight: "700" },
  arrow: { color: "#36764A", fontSize: 17, fontWeight: "700" },
  empty: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 27,
    marginTop: 6,
  },
  emptyEmoji: { fontSize: 35, marginBottom: 12 },
  emptyTitle: { color: "#203D2B", fontSize: 17, fontWeight: "800" },
  emptyText: {
    color: "#7A887D",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 8,
  },
  resetButton: {
    backgroundColor: "#245D3B",
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 15,
  },
  resetText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  error: {
    color: "#9F2525",
    backgroundColor: "#FDECEC",
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    fontSize: 12,
  },
  footer: { alignItems: "center", paddingTop: 15 },
  sourceLink: {
    color: "#267347",
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 7,
  },
  footerText: {
    color: "#879187",
    textAlign: "center",
    fontSize: 10,
    lineHeight: 16,
    paddingHorizontal: 8,
  },
});
