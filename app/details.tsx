import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function Details() {
  const params = useLocalSearchParams();

  const getParam = (
    value: string | string[] | undefined,
  ): string | undefined => (typeof value === "string" ? value : value?.[0]);

  const imageUri = getParam(params.image);
  const receivedMushroomName = getParam(params.mushroomName) || "Mushroom";
  const scientificName = getParam(params.scientificName) || "";

  const prediction = getParam(params.prediction);
  const receivedType = getParam(params.type);

  const type =
    receivedType === "Edible" || receivedType === "Poisonous"
      ? receivedType
      : prediction === "p"
        ? "Poisonous"
        : prediction === "e"
          ? "Edible"
          : "Unknown";

  const confidenceRaw = getParam(params.confidence);

  const confidence =
    confidenceRaw !== undefined && confidenceRaw.trim() !== ""
      ? Number(confidenceRaw)
      : NaN;

  const confidencePercent = Number.isFinite(confidence)
    ? Math.round(confidence <= 1 ? confidence * 100 : confidence)
    : null;

  const isEdible = type === "Edible";
  const isPoisonous = type === "Poisonous";

  const mushroomName =
    receivedMushroomName === "Mushroom" && (isEdible || isPoisonous)
      ? `${type} Mushroom`
      : receivedMushroomName;

  // Dynamic premium theme:
  // Edible = Forest Green
  // Poisonous = Muted Burgundy Red
  const theme = isPoisonous
    ? {
        page: "#1A0B0E",
        card: "#35191F",
        cardAlt: "#291217",
        border: "#67313B",
        accent: "#E6A0A8",
        accentStrong: "#C96D79",
        text: "#FFF3F3",
        secondary: "#E0C4C7",
        muted: "#C79BA2",
        badgeBg: "#F8DDE0",
        badgeText: "#852D3B",
        track: "#573039",
        safetyBg: "#301A1D",
        safetyBorder: "#71414A",
        safetyAccentBg: "#4A272E",
        safetyTitle: "#F1C4A0",
        safetyText: "#E7CDD0",
        buttonText: "#1A0B0E",
      }
    : {
        page: "#061A14",
        card: "#123D31",
        cardAlt: "#0D3025",
        border: "#245A47",
        accent: "#74C69D",
        accentStrong: "#52B788",
        text: "#F1FAEE",
        secondary: "#B7C9C0",
        muted: "#82A79A",
        badgeBg: "#DDF5E7",
        badgeText: "#17643A",
        track: "#244A3B",
        safetyBg: "#172E23",
        safetyBorder: "#42644C",
        safetyAccentBg: "#294532",
        safetyTitle: "#D7E9B8",
        safetyText: "#D0DFD4",
        buttonText: "#061A14",
      };

  const goHome = () => router.replace("/(tabs)/main");

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.page }]}
      edges={["top"]}
    >
      <ScrollView
        style={[styles.container, { backgroundColor: theme.page }]}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            style={[
              styles.backButton,
              {
                backgroundColor: theme.card,
                borderColor: theme.border,
              },
            ]}
            onPress={goHome}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Go to Home"
          >
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>

          <Text style={[styles.headerTitle, { color: theme.text }]}>
            Mushroom Details
          </Text>

          <View style={styles.headerSpacer} />
        </View>

        {/* MUSHROOM IMAGE */}
        <View
          style={[
            styles.imageCard,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
            },
          ]}
        >
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              style={[styles.heroImage, { backgroundColor: theme.cardAlt }]}
              resizeMode="cover"
            />
          ) : (
            <View
              style={[
                styles.heroImage,
                styles.imagePlaceholder,
                { backgroundColor: theme.cardAlt },
              ]}
            >
              <Ionicons name="image-outline" size={54} color={theme.accent} />

              <Text
                style={[styles.placeholderText, { color: theme.secondary }]}
              >
                Image unavailable
              </Text>
            </View>
          )}

          {/* RESULT BADGE */}
          <View style={[styles.typeBadge, { backgroundColor: theme.badgeBg }]}>
            <Ionicons
              name={isEdible ? "leaf" : "warning"}
              size={16}
              color={theme.badgeText}
            />

            <Text style={[styles.typeBadgeText, { color: theme.badgeText }]}>
              {type}
            </Text>
          </View>
        </View>

        {/* MUSHROOM NAME */}
        <View style={styles.nameSection}>
          <Text style={[styles.mushroomName, { color: theme.text }]}>
            {mushroomName}
          </Text>

          {scientificName ? (
            <Text style={[styles.scientificName, { color: theme.muted }]}>
              {scientificName}
            </Text>
          ) : null}
        </View>

        {/* CONFIDENCE */}
        <View
          style={[
            styles.confidenceCard,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.confidenceTopRow}>
            <View
              style={[
                styles.confidenceIcon,
                { backgroundColor: theme.cardAlt },
              ]}
            >
              <Ionicons
                name="analytics-outline"
                size={22}
                color={theme.accent}
              />
            </View>

            <View style={styles.confidenceInfo}>
              <Text style={[styles.confidenceTitle, { color: theme.text }]}>
                Confidence
              </Text>

              <Text
                style={[styles.confidenceSubtitle, { color: theme.secondary }]}
              >
                How closely the result matches your photo
              </Text>
            </View>

            <Text style={[styles.confidenceValue, { color: theme.accent }]}>
              {confidencePercent !== null ? `${confidencePercent}%` : "N/A"}
            </Text>
          </View>

          {confidencePercent !== null ? (
            <View
              style={[styles.progressTrack, { backgroundColor: theme.track }]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.max(0, Math.min(100, confidencePercent))}%`,
                    backgroundColor: theme.accentStrong,
                  },
                ]}
              />
            </View>
          ) : null}
        </View>

        {/* SAFETY NOTICE */}
        <View
          style={[
            styles.safetyCard,
            {
              backgroundColor: theme.safetyBg,
              borderColor: theme.safetyBorder,
            },
          ]}
        >
          <View style={styles.safetyHeader}>
            <View
              style={[
                styles.safetyIcon,
                { backgroundColor: theme.safetyAccentBg },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={23}
                color={theme.safetyTitle}
              />
            </View>

            <Text style={[styles.safetyTitle, { color: theme.safetyTitle }]}>
              Important Safety Notice
            </Text>
          </View>

          <Text style={[styles.safetyText, { color: theme.safetyText }]}>
            This prediction is for educational purposes only. It may be
            incorrect and does not confirm whether a mushroom is safe to eat.
            Never consume a mushroom based only on this result. Consult a
            qualified mushroom identification expert.
          </Text>
        </View>

        {/* FOOTER NOTE */}
        <View style={styles.footer}>
          <Ionicons
            name="information-circle-outline"
            size={17}
            color={theme.muted}
          />

          <Text style={[styles.footerText, { color: theme.muted }]}>
            Always prioritise safety over an prediction.
          </Text>
        </View>

        {/* HOME BUTTON */}
        <TouchableOpacity
          style={[
            styles.homeButton,
            {
              backgroundColor: theme.accentStrong,
              shadowColor: theme.accentStrong,
            },
          ]}
          onPress={goHome}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
        >
          <Ionicons name="home-outline" size={20} color={theme.buttonText} />

          <Text style={[styles.homeButtonText, { color: theme.buttonText }]}>
            Back to Home
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#061A14",
  },

  container: {
    flex: 1,
  },

  contentContainer: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    paddingBottom: 22,
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: "#123D31",
    borderWidth: 1,
    borderColor: "#245A47",
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#F1FAEE",
  },

  headerSpacer: {
    width: 44,
  },

  imageCard: {
    position: "relative",
    backgroundColor: "#123D31",
    borderRadius: 26,
    padding: 8,
    borderWidth: 1,
    borderColor: "#245A47",
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },

  heroImage: {
    width: "100%",
    height: 265,
    borderRadius: 20,
    backgroundColor: "#0D3025",
  },

  imagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },

  placeholderText: {
    marginTop: 10,
    color: "#B7C9C0",
    fontSize: 14,
    fontWeight: "600",
  },

  typeBadge: {
    position: "absolute",
    left: 20,
    bottom: 20,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
  },

  typeBadgeText: {
    marginLeft: 7,
    fontSize: 14,
    fontWeight: "800",
  },

  nameSection: {
    paddingTop: 22,
    paddingBottom: 20,
  },

  mushroomName: {
    fontSize: 28,
    fontWeight: "900",
    color: "#F1FAEE",
    lineHeight: 35,
  },

  scientificName: {
    fontSize: 15,
    fontStyle: "italic",
    color: "#82A79A",
    marginTop: 6,
  },

  confidenceCard: {
    backgroundColor: "#123D31",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#245A47",
    marginBottom: 18,
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },

  confidenceTopRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  confidenceIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "#0D3025",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  confidenceInfo: {
    flex: 1,
  },

  confidenceTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#F1FAEE",
  },

  confidenceSubtitle: {
    fontSize: 12,
    color: "#B7C9C0",
    marginTop: 4,
    lineHeight: 17,
  },

  confidenceValue: {
    fontSize: 25,
    fontWeight: "900",
    color: "#74C69D",
    marginLeft: 8,
  },

  progressTrack: {
    height: 7,
    backgroundColor: "#244A3B",
    borderRadius: 10,
    overflow: "hidden",
    marginTop: 18,
  },

  progressFill: {
    height: "100%",
    backgroundColor: "#52B788",
    borderRadius: 10,
  },

  safetyCard: {
    backgroundColor: "#172E23",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#42644C",
  },

  safetyHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },

  safetyIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#294532",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },

  safetyTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
    color: "#D7E9B8",
  },

  safetyText: {
    color: "#D0DFD4",
    fontSize: 14,
    lineHeight: 23,
  },

  footer: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    marginTop: 20,
    marginBottom: 18,
    paddingHorizontal: 4,
  },

  footerText: {
    flex: 1,
    textAlign: "center",
    color: "#82A79A",
    fontSize: 12,
    lineHeight: 19,
    marginLeft: 7,
  },

  homeButton: {
    height: 54,
    borderRadius: 18,
    backgroundColor: "#52B788",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#52B788",
    shadowOpacity: 0.17,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },

  homeButtonText: {
    color: "#061A14",
    fontSize: 16,
    fontWeight: "800",
    marginLeft: 10,
  },
});
