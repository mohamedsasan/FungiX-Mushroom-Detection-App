import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import {
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getScanImageDisplayUri, getScanImageUri } from "../lib/scanImageStore";

function getParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : value?.[0];
}

function toPercent(value: string | undefined): number | null {
  if (value === undefined || value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.min(100, parsed * 100));
}

// ---------------------------------------------------------------------------
// COLOR THEMES (only colors – no logic)
// ---------------------------------------------------------------------------
const EDIBLE_THEME = {
  background: "#081C15",
  headerButton: "#1B4332",
  imagePlaceholder: "#123D31",
  placeholderText: "#B7C9B2",
  checkCircle: "#A8D5BA",
  checkBorder: "#081C15",
  subtitle: "#B7C9B2",
  card: "#1B4332",
  label: "#D8F3DC",
  progressBg: "#355E4A",
  progressFill: "#52B788",
  divider: "#71917E",
  button: "#52B788",
  buttonText: "#081C15",
  buttonDisabled: "#2F6B52",
  warningBox: "#12362A",
  warningTitle: "#FFD166",
  warningText: "#D8F3DC",
};

const POISONOUS_THEME = {
  background: "#2B0B0E",
  headerButton: "#5C1A20",
  imagePlaceholder: "#4A1A1D",
  placeholderText: "#F3B8B8",
  checkCircle: "#FCA5A5",
  checkBorder: "#2B0B0E",
  subtitle: "#F3B8B8",
  card: "#8B1E24",
  label: "#FAD4D4",
  progressBg: "#5C2A2E",
  progressFill: "#FCA5A5",
  divider: "#C98A8A",
  button: "#E5484D",
  buttonText: "#FFFFFF",
  buttonDisabled: "#7A2E32",
  warningBox: "#4A1519",
  warningTitle: "#FFD166",
  warningText: "#FAD4D4",
};

const ERROR_THEME = {
  ...EDIBLE_THEME,
  background: "#243047",
  headerButton: "#334155",
  imagePlaceholder: "#334155",
  checkCircle: "#CBD5E1",
  checkBorder: "#243047",
  card: "#334155",
  warningBox: "#2F3B52",
};

export default function AnalysisComplete() {
  const params = useLocalSearchParams();
  const prediction = getParam(params.prediction);
  const image =
    getScanImageDisplayUri() || getParam(params.image) || getScanImageUri();
  const id = getParam(params.id);
  const modelStatus = getParam(params.modelStatus);
  const safetyNote = getParam(params.safetyNote);

  const isError = modelStatus === "error" || prediction === "error";
  const isPoisonous = prediction === "p";
  const confidence = toPercent(getParam(params.confidence));
  const edibleProbability = toPercent(getParam(params.edibleProbability));
  const poisonousProbability = toPercent(getParam(params.poisonousProbability));

  const theme = isError
    ? ERROR_THEME
    : isPoisonous
      ? POISONOUS_THEME
      : EDIBLE_THEME;

  const title = isError
    ? "Analysis Unavailable"
    : isPoisonous
      ? "Edibility Check - Potentially Harmful"
      : "Edibility Check - Edible";

  const detailsDisabled = !isError && (!id || id === "not-saved");

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
      edges={["top"]}
    >
      <StatusBar barStyle="light-content" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={[
              styles.headerButton,
              { backgroundColor: theme.headerButton },
            ]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.logo}>FungiX</Text>

          <View
            style={[
              styles.headerButton,
              { backgroundColor: theme.headerButton },
            ]}
          >
            <Ionicons
              name="information-circle-outline"
              size={24}
              color="#FFFFFF"
            />
          </View>
        </View>
        {image ? (
          <Image
            source={{ uri: image }}
            style={styles.heroImage}
            resizeMode="cover"
            onLoad={() => console.log("Analysis image loaded successfully")}
            onError={(event) =>
              console.log("Analysis image error:", event.nativeEvent.error)
            }
          />
        ) : (
          <View
            style={[
              styles.heroImage,
              styles.imagePlaceholder,
              { backgroundColor: theme.imagePlaceholder },
            ]}
          >
            <Ionicons
              name="image-outline"
              size={48}
              color={theme.placeholderText}
            />
            <Text
              style={[styles.placeholderText, { color: theme.placeholderText }]}
            >
              Image unavailable
            </Text>
          </View>
        )}

        <View
          style={[
            styles.checkCircle,
            {
              backgroundColor: theme.checkCircle,
              borderColor: theme.checkBorder,
            },
          ]}
        >
          <Ionicons
            name={
              isError ? "alert-circle" : isPoisonous ? "warning" : "checkmark"
            }
            size={38}
            color={isPoisonous && !isError ? "#7F1D1D" : "#081C15"}
          />
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={[styles.subtitle, { color: theme.subtitle }]}>
          {isError
            ? "No valid prediction was received. Please try again."
            : "Mushroom scan complete. Here’s what we found."}
        </Text>

        {!isError && (
          <View style={[styles.analysisCard, { backgroundColor: theme.card }]}>
            <View style={styles.row}>
              <Text style={[styles.label, { color: theme.label }]}>
                Results
              </Text>
              <Text style={[styles.label, { color: theme.label }]}>
                Confidence
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.status}>
                {isPoisonous ? "Poisonous" : "Edible"}
              </Text>
              <Text style={styles.percent}>
                {confidence === null ? "—" : `${confidence.toFixed(1)}%`}
              </Text>
            </View>

            <View
              style={[styles.progressBg, { backgroundColor: theme.progressBg }]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${confidence ?? 0}%`,
                    backgroundColor: theme.progressFill,
                  },
                ]}
              />
            </View>

            <Text style={styles.sectionTitle}>Edibility estimate</Text>
            <ProbabilityRow
              label="Edible"
              value={edibleProbability}
              labelColor={theme.label}
              lineColor={theme.divider}
            />
            <ProbabilityRow
              label="Poisonous"
              value={poisonousProbability}
              labelColor={theme.label}
              lineColor={theme.divider}
            />
          </View>
        )}

        {isError && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              The app did not receive a valid prediction. Check the backend
              connection and try scanning again.
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.primaryBtn,
            {
              backgroundColor: detailsDisabled
                ? theme.buttonDisabled
                : theme.button,
            },
          ]}
          onPress={() => {
            if (isError) {
              router.back();
              return;
            }
            if (!id || id === "not-saved") {
              return;
            }
            router.push({
              pathname: "/details",
              params: {
                id: id || "",
                image: image || "",
                prediction: prediction || "",
                // Details screen needs these fields to show the classification and percentage.
                type: isPoisonous ? "Poisonous" : "Edible",
                confidence: getParam(params.confidence) || "",
                edibleProbability: getParam(params.edibleProbability) || "",
                poisonousProbability:
                  getParam(params.poisonousProbability) || "",
                modelVersion: getParam(params.modelVersion) || "",
                mushroomName: getParam(params.mushroomName) || "Mushroom",
                scientificName: getParam(params.scientificName) || "",
              },
            });
          }}
          disabled={detailsDisabled}
          accessibilityRole="button"
        >
          <Text style={[styles.primaryText, { color: theme.buttonText }]}>
            {isError
              ? "Try Again"
              : id && id !== "not-saved"
                ? "View Details →"
                : "History Save Unavailable"}
          </Text>
        </TouchableOpacity>

        <View
          style={[styles.warningBox, { backgroundColor: theme.warningBox }]}
        >
          <Text style={[styles.warningTitle, { color: theme.warningTitle }]}>
            ⚠ Important Safety Notice
          </Text>
          <Text style={[styles.warningText, { color: theme.warningText }]}>
            {safetyNote ||
              "This is an educational AI prediction only. Do not eat a wild mushroom based on this result. AI confidence does not establish that a mushroom is safe to consume."}
          </Text>
          <Text style={[styles.warningText, { color: theme.warningText }]}>
            Mushroom species identification and edibility require reliable
            expert verification.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function ProbabilityRow({
  label,
  value,
  labelColor,
  lineColor,
}: {
  label: string;
  value: number | null;
  labelColor: string;
  lineColor: string;
}) {
  return (
    <View style={[styles.probabilityRow, { borderBottomColor: lineColor }]}>
      <Text style={[styles.probabilityLabel, { color: labelColor }]}>
        {label}
      </Text>
      <Text style={styles.probabilityValue}>
        {value === null ? "—" : `${value.toFixed(2)}%`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    marginBottom: 24,
  },
  headerButton: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#1B4332",
    justifyContent: "center",
    alignItems: "center",
  },
  logo: {
    color: "#F1FAEE",
    fontSize: 28,
    fontWeight: "700",
  },
  heroImage: {
    width: "100%",
    height: 250,
    borderRadius: 28,
    overflow: "hidden",
  },
  imagePlaceholder: {
    backgroundColor: "#123D31",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  placeholderText: {
    color: "#B7C9B2",
    fontSize: 14,
  },
  checkCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "center",
    marginTop: -38,
    borderWidth: 5,
    borderColor: "#081C15",
  },
  title: {
    color: "#F1FAEE",
    fontSize: 28,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 18,
  },
  subtitle: {
    color: "#B7C9B2",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 22,
    fontSize: 14,
    lineHeight: 20,
  },
  analysisCard: {
    borderRadius: 24,
    padding: 20,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    gap: 10,
  },
  label: {
    color: "#D8F3DC",
    fontSize: 14,
  },
  status: {
    color: "#FFFFFF",
    fontWeight: "700",
    flexShrink: 1,
  },
  percent: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 17,
  },
  progressBg: {
    height: 12,
    backgroundColor: "#355E4A",
    borderRadius: 10,
    marginVertical: 14,
    overflow: "hidden",
  },
  progressFill: {
    height: 12,
    borderRadius: 10,
  },
  sectionTitle: {
    color: "#F1FAEE",
    fontWeight: "700",
    fontSize: 15,
    marginTop: 10,
    marginBottom: 8,
  },
  probabilityRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#71917E",
  },
  probabilityLabel: {
    color: "#D8F3DC",
    fontSize: 14,
  },
  probabilityValue: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  modelVersion: {
    color: "#D8F3DC",
    fontSize: 11,
    lineHeight: 16,
    marginTop: 14,
  },
  errorCard: {
    backgroundColor: "#334155",
    padding: 18,
    borderRadius: 18,
  },
  errorText: {
    color: "#F8FAFC",
    lineHeight: 22,
    textAlign: "center",
  },
  primaryBtn: {
    backgroundColor: "#52B788",
    padding: 18,
    borderRadius: 20,
    marginTop: 24,
    alignItems: "center",
  },
  primaryText: {
    color: "#081C15",
    fontWeight: "700",
    fontSize: 16,
    textAlign: "center",
  },
  warningBox: {
    backgroundColor: "#2B3A2F",
    padding: 18,
    borderRadius: 20,
    marginTop: 24,
    gap: 8,
  },
  warningTitle: {
    color: "#FFD166",
    fontWeight: "700",
    marginBottom: 2,
    fontSize: 16,
  },
  warningText: {
    color: "#D8F3DC",
    lineHeight: 22,
  },
});
