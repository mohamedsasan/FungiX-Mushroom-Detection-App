import { Ionicons } from "@expo/vector-icons";
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MORPHOLOGY_IMAGES } from "../lib/morphologyImages";
import { getScanImageDisplayUri, getScanImageUri } from "../lib/scanImageStore";

import {
  ComponentRef,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type Language = "en" | "ta" | "si";

type FeatureOption = {
  value: string;
  en: string;
  ta: string;
  si: string;
  description?: string;
};

type Feature = {
  key:
    | "capShape"
    | "capColor"
    | "capSurfaceTexture"
    | "undersideType"
    | "ringPresence"
    | "volvaPresence"
    | "gillColor"
    | "stalkShape";
  title: {
    en: string;
    ta: string;
    si: string;
  };
  subtitle: {
    en: string;
    ta: string;
    si: string;
  };
  options: FeatureOption[];
};

const FEATURES: Feature[] = [
  {
    key: "capShape",
    title: {
      en: "Cap Shape",
      ta: "தொப்பி வடிவம்",
      si: "තොප්පියේ හැඩය",
    },
    subtitle: {
      en: "Identify the overall shape of the mushroom cap.",
      ta: "කாளானின் தொப்பியின் ஒட்டுமொத்த வடிவத்தைத் தேர்ந்தெடுக்கவும்.",
      si: "බිම්මලේ තොප්පියේ සමස්ත හැඩය හඳුනා ගන්න.",
    },
    options: [
      {
        value: "b",
        en: "Bell",
        ta: "மணி வடிவம்",
        si: "සීනු හැඩය",
      },
      {
        value: "c",
        en: "Conical",
        ta: "கூம்பு வடிவம்",
        si: "කේතු හැඩය",
      },
      {
        value: "x",
        en: "Convex",
        ta: "குவிந்த",
        si: "උත්තල / ගෝලාකාර",
        description: "Rounded dome",
      },
      {
        value: "f",
        en: "Flat",
        ta: "தட்டையான",
        si: "සමතලා",
      },
      {
        value: "k",
        en: "Knobbed",
        ta: "குமிழ் வடிவம்",
        si: "ගැටිති සහිත",
      },
      {
        value: "s",
        en: "Sunken",
        ta: "உள்ளிழிந்த",
        si: "ඇතුළට ගිලුණු",
      },
    ],
  },

  {
    key: "capColor",
    title: {
      en: "Cap Color",
      ta: "தொப்பியின் நிறம்",
      si: "තොප්පියේ වර්ණය",
    },
    subtitle: {
      en: "Select the dominant visible color of the cap.",
      ta: "தொப்பியில் காணப்படும் முக்கிய நிறத்தைத் தேர்ந்தெடுக்கவும்.",
      si: "තොප්පියේ ප්‍රධාන පෙනෙන වර්ණය තෝරන්න.",
    },
    options: [
      {
        value: "n",
        en: "Brown",
        ta: "பழுப்பு",
        si: "දුඹුරු",
      },
      {
        value: "b",
        en: "Buff",
        ta: "மங்கலான மஞ்சள்-பழுப்பு",
        si: "ලා කහ-දුඹුරු",
      },
      {
        value: "c",
        en: "Cinnamon",
        ta: "இலவங்கப்பட்டை நிறம்",
        si: "කුරුඳු වර්ණය",
      },
      {
        value: "g",
        en: "Gray",
        ta: "சாம்பல்",
        si: "අළු",
      },
      {
        value: "r",
        en: "Green",
        ta: "பச்சை",
        si: "කොළ",
      },
      {
        value: "p",
        en: "Pink",
        ta: "இளஞ்சிவப்பு",
        si: "රෝස",
      },
      {
        value: "u",
        en: "Purple",
        ta: "ஊதா",
        si: "දම්",
      },
      {
        value: "e",
        en: "Red",
        ta: "சிவப்பு",
        si: "රතු",
      },
      {
        value: "w",
        en: "White",
        ta: "வெள்ளை",
        si: "සුදු",
      },
      {
        value: "y",
        en: "Yellow",
        ta: "மஞ்சள்",
        si: "කහ",
      },
    ],
  },

  {
    key: "capSurfaceTexture",
    title: {
      en: "Cap Surface",
      ta: "தொப்பியின் மேற்பரப்பு",
      si: "තොප්පියේ මතුපිට",
    },
    subtitle: {
      en: "Observe the surface characteristics of the mushroom cap.",
      ta: "காளானின் தொப்பியின் மேற்பரப்பு தன்மையைத் தேர்ந்தெடுக்கவும்.",
      si: "බිම්මලේ තොප්පියේ මතුපිට ස්වභාවය නිරීක්ෂණය කරන්න.",
    },
    options: [
      {
        value: "f",
        en: "Fibrous",
        ta: "நார்ச்சத்து கொண்ட",
        si: "තන්තුමය",
      },
      {
        value: "g",
        en: "Grooves",
        ta: "வரிகள் / பள்ளங்கள்",
        si: "රේඛා / කට්ට",
      },
      {
        value: "y",
        en: "Scaly",
        ta: "செதில் போன்ற",
        si: "පොතු සහිත",
      },
      {
        value: "s",
        en: "Smooth",
        ta: "மென்மையான",
        si: "සිනිඳු",
      },
    ],
  },

  {
    key: "undersideType",
    title: {
      en: "Gill Attachment",
      ta: "கில்களின் இணைப்பு",
      si: "ගිල්ස් කඳට සම්බන්ධ වන ආකාරය",
    },
    subtitle: {
      en: "Observe how the gills attach to the mushroom stalk.",
      ta: "கில்கள் காளானின் தண்டுடன் எவ்வாறு இணைகின்றன என்பதைத் தேர்ந்தெடுக்கவும்.",
      si: "ගිල්ස් බිම්මලේ දණ්ඩට සම්බන්ධ වන ආකාරය නිරීක්ෂණය කරන්න.",
    },
    options: [
      {
        value: "a",
        en: "Attached",
        ta: "இணைந்த",
        si: "සම්බන්ධිත",
        description: "Adnate",
      },
      {
        value: "d",
        en: "Descending",
        ta: "கீழ்நோக்கி இறங்கும்",
        si: "පහළට බැසෙන",
        description: "Decurrent",
      },
      {
        value: "f",
        en: "Free",
        ta: "சுதந்திரமான",
        si: "නිදහස්",
      },
      {
        value: "n",
        en: "Notched",
        ta: "வெட்டுப்பள்ளம் கொண்ட",
        si: "කැපුම් සහිත",
        description: "Emarginate",
      },
    ],
  },

  {
    key: "ringPresence",
    title: {
      en: "Ring Number",
      ta: "வளையங்களின் எண்ணிக்கை",
      si: "මුදු ගණන",
    },
    subtitle: {
      en: "Identify the number of visible ring structures on the stalk.",
      ta: "தண்டில் காணப்படும் வளையங்களின் எண்ணிக்கையைத் தேர்ந்தெடுக்கவும்.",
      si: "දණ්ඩේ පෙනෙන මුදු ව්‍යුහයන්ගේ ගණන තෝරන්න.",
    },
    options: [
      {
        value: "n",
        en: "None",
        ta: "இல்லை",
        si: "නැත",
      },
      {
        value: "o",
        en: "One",
        ta: "ஒன்று",
        si: "එකක්",
      },
      {
        value: "t",
        en: "Two",
        ta: "இரண்டு",
        si: "දෙකක්",
      },
    ],
  },

  {
    key: "volvaPresence",
    title: {
      en: "Stalk Root Type",
      ta: "தண்டின் அடிப்பகுதி வகை",
      si: "දණ්ඩේ මුල් වර්ගය",
    },
    subtitle: {
      en: "Observe the structure and form of the stalk root.",
      ta: "காளானின் தண்டின் அடிப்பகுதி அமைப்பைத் தேர்ந்தெடுக்கவும்.",
      si: "බිම්මලේ දණ්ඩේ මුල් කොටසේ ව්‍යුහය නිරීක්ෂණය කරන්න.",
    },
    options: [
      {
        value: "b",
        en: "Bulbous",
        ta: "குமிழ் போன்ற",
        si: "බල්බාකාර",
      },
      {
        value: "c",
        en: "Club",
        ta: "கிளப் வடிவம்",
        si: "මුගුරු හැඩය",
      },
      {
        value: "e",
        en: "Equal",
        ta: "சமமான",
        si: "සමාන",
      },
      {
        value: "r",
        en: "Rooted",
        ta: "வேர் கொண்ட",
        si: "මුල් සහිත",
      },
      {
        value: "z",
        en: "Rhizomorphs",
        ta: "வேர் போன்ற நார்கள்",
        si: "රයිසෝමෝර්ෆ්",
      },
    ],
  },

  {
    key: "gillColor",
    title: {
      en: "Gill Color",
      ta: "கில்களின் நிறம்",
      si: "ගිල්ස් වල වර්ණය",
    },
    subtitle: {
      en: "Select the visible color of the mushroom gills.",
      ta: "கில்களில் காணப்படும் நிறத்தைத் தேர்ந்தெடுக்கவும்.",
      si: "බිම්මලේ ගිල්ස් වල පෙනෙන වර්ණය තෝරන්න.",
    },
    options: [
      {
        value: "k",
        en: "Black",
        ta: "கருப்பு",
        si: "කළු",
      },
      {
        value: "n",
        en: "Brown",
        ta: "பழுப்பு",
        si: "දුඹුරු",
      },
      {
        value: "b",
        en: "Buff",
        ta: "மங்கலான மஞ்சள்-பழுப்பு",
        si: "ලා කහ-දුඹුරු",
      },
      {
        value: "g",
        en: "Gray",
        ta: "சாம்பல்",
        si: "අළු",
      },
      {
        value: "r",
        en: "Green",
        ta: "பச்சை",
        si: "කොළ",
      },
      {
        value: "o",
        en: "Orange",
        ta: "செம்மஞ்சள்",
        si: "තැඹිලි",
      },
      {
        value: "p",
        en: "Pink",
        ta: "இளஞ்சிவப்பு",
        si: "රෝස",
      },
      {
        value: "u",
        en: "Purple",
        ta: "ஊதா",
        si: "දම්",
      },
      {
        value: "e",
        en: "Red",
        ta: "சிவப்பு",
        si: "රතු",
      },
      {
        value: "w",
        en: "White",
        ta: "வெள்ளை",
        si: "සුදු",
      },
      {
        value: "y",
        en: "Yellow",
        ta: "மஞ்சள்",
        si: "කහ",
      },
    ],
  },

  {
    key: "stalkShape",
    title: {
      en: "Stalk Shape",
      ta: "தண்டின் வடிவம்",
      si: "දණ්ඩේ හැඩය",
    },
    subtitle: {
      en: "Identify the overall shape of the mushroom stalk.",
      ta: "காளானின் தண்டின் ஒட்டுமொத்த வடிவத்தைத் தேர்ந்தெடுக்கவும்.",
      si: "බිම්මලේ දණ්ඩේ සමස්ත හැඩය හඳුනා ගන්න.",
    },
    options: [
      {
        value: "e",
        en: "Enlarging",
        ta: "அடிப்பகுதியில் அகலமான",
        si: "පහළට පුළුල් වන",
      },
      {
        value: "t",
        en: "Tapering",
        ta: "அடிப்பகுதியில் குறுகும்",
        si: "පහළට සිහින් වන",
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// PHOTO LOADING HELPERS (online photos, nothing stored in the project)
// ---------------------------------------------------------------------------

// Wikimedia blocks requests without a proper User-Agent. React Native lets us
// set it for both fetch() and <Image source={{ uri, headers }} />.
const PHOTO_HEADERS: Record<string, string> = {
  "User-Agent": "FungiX/1.0 (student mushroom identification app)",
  "Api-User-Agent": "FungiX/1.0 (student mushroom identification app)",
  Accept: "application/json,image/*,*/*",
};

const THUMB_WIDTH = "500";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const fetchJson = async (url: string, tries = 3): Promise<any> => {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < tries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, {
        headers: PHOTO_HEADERS,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (response.ok) return await response.json();
      if (response.status === 429 || response.status >= 500) {
        await sleep(700 * (attempt + 1));
        continue;
      }
      throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      await sleep(500 * (attempt + 1));
    }
  }
  throw lastError || new Error("Request failed");
};

const queryCache: Record<string, string[]> = {};

// Source 1: Wikimedia Commons
const searchCommonsPhotos = async (phrase: string): Promise<string[]> => {
  const cacheKey = `commons:${phrase}`;
  if (queryCache[cacheKey]) return queryCache[cacheKey];

  const query = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `filetype:bitmap ${phrase}`,
    gsrnamespace: "6",
    gsrlimit: "10",
    prop: "imageinfo",
    iiprop: "url|mime",
    iiurlwidth: THUMB_WIDTH,
    format: "json",
    origin: "*",
  });

  const json = await fetchJson(
    `https://commons.wikimedia.org/w/api.php?${query.toString()}`,
  );

  const pages = Object.values(json?.query?.pages || {}) as Array<{
    imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
  }>;

  const urls = pages.flatMap((page) =>
    (page.imageinfo || [])
      .filter(
        (item) =>
          item.mime === "image/jpeg" ||
          item.mime === "image/png" ||
          item.mime === "image/webp",
      )
      .map((item) => item.thumburl || item.url)
      .filter((url): url is string => Boolean(url)),
  );

  queryCache[cacheKey] = urls;
  return urls;
};

// Source 2: Openverse (open-licensed photos)
const searchOpenversePhotos = async (phrase: string): Promise<string[]> => {
  const cacheKey = `openverse:${phrase}`;
  if (queryCache[cacheKey]) return queryCache[cacheKey];

  const query = new URLSearchParams({
    q: phrase,
    page_size: "10",
    category: "photograph",
  });

  const json = await fetchJson(
    `https://api.openverse.org/v1/images/?${query.toString()}`,
  );

  const urls = (
    (json?.results || []) as Array<{
      thumbnail?: string;
      url?: string;
    }>
  )
    .map((item) => item.thumbnail || item.url)
    .filter((url): url is string => Boolean(url));

  queryCache[cacheKey] = urls;
  return urls;
};

// Source 3 (safety net): iNaturalist real fungi photos. These are open data
// and load reliably, so a real photo is always shown.
const fetchFungiPool = async (): Promise<string[]> => {
  if (queryCache["inat:pool"]) return queryCache["inat:pool"];

  const json = await fetchJson(
    "https://api.inaturalist.org/v1/taxa?taxon_id=47169&rank=species&order_by=observations_count&per_page=60",
  );

  const urls = (
    (json?.results || []) as Array<{
      default_photo?: { medium_url?: string; square_url?: string };
    }>
  )
    .map((item) => item.default_photo?.medium_url)
    .filter((url): url is string => Boolean(url));

  queryCache["inat:pool"] = urls;
  return urls;
};

const rotate = (list: string[], offset: number) => {
  if (list.length === 0) return list;
  const shift = offset % list.length;
  return [...list.slice(shift), ...list.slice(0, shift)];
};

// Remembers remote fallback photos so returning to this screen is instant.
const photoStore: Record<string, string[]> = {};
let photosFullyLoaded = false;

type OptionCardProps = {
  featureKey: string;
  featureTitleEn: string;
  option: FeatureOption;
  isSelected: boolean;
  candidates?: string[];
  onSelect: (featureKey: string, value: string) => void;
};

// Only re-renders when its own selection or photos change.
// Uses the bundled local photo when it exists (instant, works offline).
// Remote photos are used only for options that have no local photo yet.
const OptionCard = memo(function OptionCard({
  featureKey,
  featureTitleEn,
  option,
  isSelected,
  candidates,
  onSelect,
}: OptionCardProps) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setIndex(0);
    setFailed(false);
  }, [candidates]);

  // Local photos are bundled with require(...), which gives a number.
  const local = MORPHOLOGY_IMAGES[`${featureKey}:${option.value}`] as
    | number
    | undefined;
  const remote = candidates?.[index];
  const source:
    | number
    | { uri: string; headers: Record<string, string> }
    | null = local
    ? local
    : remote && !failed
      ? { uri: remote, headers: PHOTO_HEADERS }
      : null;

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      accessibilityRole="button"
      accessibilityLabel={`${featureTitleEn}: ${option.en}`}
      accessibilityState={{ selected: isSelected }}
      style={[styles.optionCard, isSelected && styles.optionCardSelected]}
      onPress={() => onSelect(featureKey, option.value)}
    >
      <View style={styles.optionImageWrap}>
        {source ? (
          <ExpoImage
            source={source}
            style={styles.optionImage}
            contentFit="cover"
            transition={local ? 0 : 200}
            cachePolicy="memory-disk"
            recyclingKey={`${featureKey}:${option.value}`}
            onError={() => {
              if (local) return;
              const next = index + 1;
              if (next >= (candidates?.length || 0)) setFailed(true);
              else setIndex(next);
            }}
          />
        ) : (
          <View style={styles.optionImageFallback}>
            <Ionicons name="image-outline" size={26} color="#A3F35A" />
          </View>
        )}
        {isSelected && (
          <View style={styles.optionSelectedBadge}>
            <Ionicons name="checkmark" size={15} color="#092016" />
          </View>
        )}
      </View>

      <View style={styles.optionContent}>
        <Text
          numberOfLines={2}
          style={[
            styles.optionEnglish,
            isSelected && styles.optionEnglishSelected,
          ]}
        >
          {option.en}
        </Text>
        <Text
          numberOfLines={2}
          style={[
            styles.optionTamil,
            isSelected && styles.optionSecondarySelected,
          ]}
        >
          {option.ta}
        </Text>
        <Text
          numberOfLines={2}
          style={[
            styles.optionSinhala,
            isSelected && styles.optionSecondarySelected,
          ]}
        >
          {option.si}
        </Text>
        {option.description && (
          <Text
            style={[
              styles.optionDescription,
              isSelected && styles.optionDescriptionSelected,
            ]}
          >
            {option.description}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
});

export default function MorphologicalFeaturesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  const imageParam =
    typeof params.image === "string" ? params.image : params.image?.[0];

  const image: string | null =
    getScanImageDisplayUri() || imageParam || getScanImageUri() || null;

  const [language, setLanguage] = useState<Language>("en");
 const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const featureOffsets = useRef<Record<string, number>>({});
  const [optionPhotos, setOptionPhotos] = useState<Record<string, string[]>>(
    () => ({ ...photoStore }),
  );

  // Remote photos are fetched ONLY for options that have no bundled local
  // photo. When every option has a local photo, no image request is made.
  useEffect(() => {
    if (photosFullyLoaded) return;
    let cancelled = false;
    const jobs = FEATURES.flatMap((feature) =>
      feature.options.map((option) => ({ feature, option })),
    ).filter(
      ({ feature, option }) =>
        !MORPHOLOGY_IMAGES[`${feature.key}:${option.value}`],
    );
    if (jobs.length === 0) {
      photosFullyLoaded = true;
      return;
    }

    const searchPhrase = (featureKey: string, name: string) => {
      const terms: Record<string, string> = {
        capShape: `mushroom ${name} cap`,
        capColor: `${name} mushroom cap`,
        capSurfaceTexture: `${name} mushroom cap surface`,
        undersideType: `mushroom ${name} gills`,
        ringPresence: `mushroom ${name} ring stem`,
        volvaPresence: `mushroom ${name} stalk base`,
        gillColor: `${name} mushroom gills`,
        stalkShape: `mushroom ${name} stalk`,
      };
      return terms[featureKey] || `mushroom ${name}`;
    };

    // Update the screen in batches instead of after every single result.
    const flush = () => {
      if (!cancelled) setOptionPhotos({ ...photoStore });
    };
    let finished = 0;

    const loadOne = async (
      featureKey: string,
      value: string,
      name: string,
      pool: string[],
      jobIndex: number,
    ) => {
      const key = `${featureKey}:${value}`;
      const phrase = searchPhrase(featureKey, name);
      let urls: string[] = [];

      const addUrls = (found: string[]) => {
        urls = [...urls, ...found.filter((u) => !urls.includes(u))];
      };

      try {
        addUrls(await searchCommonsPhotos(phrase));
      } catch (error) {
        console.log(`Commons search failed: ${key}`, String(error));
      }

      if (urls.length < 3) {
        try {
          addUrls(await searchOpenversePhotos(phrase));
        } catch (error) {
          console.log(`Openverse search failed: ${key}`, String(error));
        }
      }

      const backup = rotate(pool, jobIndex * 3).filter(
        (u) => !urls.includes(u),
      );
      const finalUrls = [...urls, ...backup];

      if (finalUrls.length > 0) {
        photoStore[key] = finalUrls;
        finished += 1;
        if (finished % 8 === 0) flush();
      }
    };

    const run = async () => {
      let pool: string[] = [];
      try {
        pool = await fetchFungiPool();
      } catch (error) {
        console.log("Fungi pool failed", String(error));
      }

      if (cancelled) return;

      if (pool.length > 0) {
        jobs.forEach((job, index) => {
          photoStore[`${job.feature.key}:${job.option.value}`] = rotate(
            pool,
            index * 3,
          );
        });
        flush();
      }

      let next = 0;
      const worker = async () => {
        while (!cancelled && next < jobs.length) {
          const jobIndex = next++;
          const job = jobs[jobIndex];
          await loadOne(
            job.feature.key,
            job.option.value,
            job.option.en,
            pool,
            jobIndex,
          );
          await sleep(120);
        }
      };
      await Promise.all(Array.from({ length: 2 }, () => worker()));

      if (!cancelled) {
        flush();
        photosFullyLoaded = true;
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const [selectedFeatures, setSelectedFeatures] = useState<
    Record<string, string>
  >({});

  const completedCount = FEATURES.filter(
    (feature) => selectedFeatures[feature.key],
  ).length;

  const progressPercentage = (completedCount / FEATURES.length) * 100;

  const languageNames = {
    en: "English",
    ta: "தமிழ்",
    si: "සිංහල",
  };

  const getLanguageText = (text: { en: string; ta: string; si: string }) => {
    return text[language];
  };

  const selectFeature = useCallback((featureKey: string, value: string) => {
    setSelectedFeatures((previous) => ({
      ...previous,
      [featureKey]: value,
    }));

    // After selecting an option, move to the next feature automatically.
    const currentIndex = FEATURES.findIndex(
      (feature) => feature.key === featureKey,
    );
    const nextFeature = FEATURES[currentIndex + 1];
    if (nextFeature) {
      requestAnimationFrame(() => {
        const nextY = featureOffsets.current[nextFeature.key];
        if (typeof nextY === "number") {
          scrollViewRef.current?.scrollTo({
            y: Math.max(0, nextY - 12),
            animated: true,
          });
        }
      });
    }
  }, []);

  const handleContinue = () => {
    if (completedCount !== FEATURES.length) {
      Alert.alert(
        "Incomplete Information",
        "Please select an option for all 8 morphological features.",
      );
      return;
    }

    /*
     * FINAL XGBOOST MORPHOLOGY DATA
     *
     * The values stored in selectedFeatures are already
     * the categorical codes expected by the final XGBoost model.
     *
     * Feature order:
     * 1. cap-shape
     * 2. cap-color
     * 3. cap-surface
     * 4. gill-attachment
     * 5. ring-number
     * 6. stalk-root
     * 7. gill-color
     * 8. stalk-shape
     */
    const featureData = {
      "cap-shape": selectedFeatures.capShape,
      "cap-color": selectedFeatures.capColor,
      "cap-surface": selectedFeatures.capSurfaceTexture,
      "gill-attachment": selectedFeatures.undersideType,
      "ring-number": selectedFeatures.ringPresence,
      "stalk-root": selectedFeatures.volvaPresence,
      "gill-color": selectedFeatures.gillColor,
      "stalk-shape": selectedFeatures.stalkShape,
    };

    console.log("FINAL XGBOOST MORPHOLOGY DATA:");
    console.log(JSON.stringify(featureData, null, 2));

    router.push({
      pathname: "/scanning",
      params: {
        image: image || "",
        featureData: JSON.stringify(featureData),
        mode: "multimodal",
      },
    });
  };

  const selectedLanguage = useMemo(() => languageNames[language], [language]);

  return (
    <LinearGradient
      colors={["#061A14", "#0B2E22", "#123F31"]}
      style={styles.container}
    >
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={23} color="#F1FAEE" />
          </TouchableOpacity>

          <View style={styles.logoContainer}>
            <Text style={styles.logo}>FungiX</Text>
            <Text style={styles.logoSub}>MORPHOLOGY</Text>
          </View>

          <View style={styles.headerSpacer} />
        </View>

        {/* INTRO */}
        <View style={styles.introSection}>
          <View style={styles.badge}>
            <View style={styles.badgeDot} />
            <Text style={styles.badgeText}>8 MORPHOLOGICAL FEATURES</Text>
          </View>

          <Text style={styles.title}>
            {language === "en"
              ? "Mushroom Features"
              : language === "ta"
                ? "காளான் பண்புகள்"
                : "බිම්මල් ලක්ෂණ"}
          </Text>

          <Text style={styles.subtitle}>
            {language === "en"
              ? "Select the visible characteristics of the mushroom to prepare the morphological analysis."
              : language === "ta"
                ? "மார்பாலஜிக்கல் பகுப்பாய்விற்காக காளானில் காணப்படும் பண்புகளைத் தேர்ந்தெடுக்கவும்."
                : "රූප විද්‍යාත්මක විශ්ලේෂණය සඳහා බිම්මලේ පෙනෙන ලක්ෂණ තෝරන්න."}
          </Text>
        </View>

        {/* LANGUAGE SELECTOR */}
        <View style={styles.languageCard}>
          <View style={styles.languageHeader}>
            <View>
              <Text style={styles.languageTitle}>Language / மொழி / භාෂාව</Text>

              <Text style={styles.languageSubtitle}>{selectedLanguage}</Text>
            </View>

            <Ionicons name="language-outline" size={24} color="#74C69D" />
          </View>

          <View style={styles.languageOptions}>
            {(["en", "ta", "si"] as Language[]).map((item) => (
              <TouchableOpacity
                key={item}
                style={[
                  styles.languageButton,
                  language === item && styles.languageButtonSelected,
                ]}
                onPress={() => setLanguage(item)}
              >
                <Text
                  style={[
                    styles.languageButtonText,
                    language === item && styles.languageButtonTextSelected,
                  ]}
                >
                  {languageNames[item]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* IMAGE PREVIEW */}
        <View style={styles.imageCard}>
          {image ? (
            <Image
              source={{ uri: image }}
              style={styles.image}
              resizeMode="cover"
              onLoad={() => console.log("Morphology image loaded successfully")}
              onError={(event) =>
                console.log("Morphology image error:", event.nativeEvent.error)
              }
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="image-outline" size={42} color="#74C69D" />
              <Text style={styles.placeholderText}>Mushroom Image</Text>
            </View>
          )}

          <View style={styles.imageFooter}>
            <View>
              <Text style={styles.imageLabel}>
                {language === "en"
                  ? "Selected Mushroom"
                  : language === "ta"
                    ? "தேர்ந்தெடுக்கப்பட்ட காளான்"
                    : "තෝරාගත් බිම්මල"}
              </Text>

              <Text style={styles.imageSubLabel}>
                Morphological observation
              </Text>
            </View>

            <View style={styles.imageStatus}>
              <Ionicons name="checkmark-circle" size={20} color="#74C69D" />
            </View>
          </View>
        </View>

        {/* FEATURE LIST */}
        {FEATURES.map((feature, index) => {
          const selectedValue = selectedFeatures[feature.key];

          return (
            <View
              key={feature.key}
              style={styles.featureCard}
              onLayout={(event) => {
                featureOffsets.current[feature.key] =
                  event.nativeEvent.layout.y;
              }}
            >
              {/* FEATURE HEADER */}
              <View style={styles.featureHeader}>
                <View style={styles.featureNumber}>
                  <Text style={styles.featureNumberText}>
                    {String(index + 1).padStart(2, "0")}
                  </Text>
                </View>

                <View style={styles.featureTitleContainer}>
                  <Text style={styles.featureTitle}>
                    {getLanguageText(feature.title)}
                  </Text>

                  <Text style={styles.featureEnglishTitle}>
                    {feature.title.en}
                  </Text>
                </View>

                {selectedValue ? (
                  <Ionicons name="checkmark-circle" size={24} color="#74C69D" />
                ) : (
                  <Ionicons name="ellipse-outline" size={23} color="#527568" />
                )}
              </View>

              {/* THREE-LANGUAGE IDENTIFICATION */}
              <View style={styles.translationBox}>
                <Text style={styles.translationEnglish}>
                  EN: {feature.title.en}
                </Text>

                <Text style={styles.translationTamil}>
                  TA: {feature.title.ta}
                </Text>

                <Text style={styles.translationSinhala}>
                  SI: {feature.title.si}
                </Text>
              </View>

              <Text style={styles.featureSubtitle}>
                {getLanguageText(feature.subtitle)}
              </Text>

              {/* IMAGE-BASED OPTION GRID */}
              <View style={styles.optionGrid}>
                {feature.options.map((option) => (
                  <OptionCard
                    key={option.value}
                    featureKey={feature.key}
                    featureTitleEn={feature.title.en}
                    option={option}
                    isSelected={selectedValue === option.value}
                    candidates={optionPhotos[`${feature.key}:${option.value}`]}
                    onSelect={selectFeature}
                  />
                ))}
              </View>
            </View>
          );
        })}

        {/* PROGRESS */}
        <View style={styles.progressCard}>
          <View style={styles.progressHeader}>
            <View>
              <Text style={styles.progressTitle}>
                {language === "en"
                  ? "Morphological Progress"
                  : language === "ta"
                    ? "மார்பாலஜிக்கல் முன்னேற்றம்"
                    : "රූප විද්‍යාත්මක ප්‍රගතිය"}
              </Text>

              <Text style={styles.progressSubtitle}>
                {completedCount} of {FEATURES.length} features completed
              </Text>
            </View>

            <Text style={styles.progressPercentage}>
              {Math.round(progressPercentage)}%
            </Text>
          </View>

          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progressPercentage}%`,
                },
              ]}
            />
          </View>
        </View>

        {/* DEMO NOTICE (hidden)
        <View style={styles.demoNotice}>
          <Ionicons
            name="information-circle-outline"
            size={24}
            color="#74C69D"
          />

          <View style={styles.demoContent}>
            <Text style={styles.demoTitle}>
              Morphological Model — Demo Mode
            </Text>

            <Text style={styles.demoText}>
              The morphological features are used as input to the XGBoost model
              for multimodal classification.
            </Text>
          </View>
        </View>
        */}

        {/* CONTINUE */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleContinue}
          style={styles.continueWrapper}
        >
          <LinearGradient
            colors={["#52B788", "#95D5B2"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.continueButton}
          >
            <View>
              <Text style={styles.continueTitle}>
                {language === "en"
                  ? "Continue Analysis"
                  : language === "ta"
                    ? "பகுப்பாய்வைத் தொடரவும்"
                    : "විශ්ලේෂණය ඉදිරියට ගෙන යන්න"}
              </Text>

              <Text style={styles.continueSubtitle}>
                {completedCount}/{FEATURES.length} features selected
              </Text>
            </View>

            <Ionicons name="arrow-forward" size={25} color="#081C15" />
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ height: 45 }} />
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  scrollContent: {
    paddingBottom: 20,
  },

  header: {
    marginTop: 55,
    marginHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#123D31",
    borderWidth: 1,
    borderColor: "#245A47",
    alignItems: "center",
    justifyContent: "center",
  },

  logoContainer: {
    alignItems: "center",
  },

  logo: {
    color: "#F1FAEE",
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: 0.5,
  },

  logoSub: {
    color: "#74C69D",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 2,
    marginTop: 2,
  },

  headerSpacer: {
    width: 44,
  },

  introSection: {
    paddingHorizontal: 20,
    marginTop: 28,
  },

  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#123D31",
    borderWidth: 1,
    borderColor: "#2D6A4F",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 30,
  },

  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#74C69D",
    marginRight: 7,
  },

  badgeText: {
    color: "#74C69D",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },

  title: {
    color: "#F1FAEE",
    fontSize: 30,
    fontWeight: "800",
    marginTop: 15,
  },

  subtitle: {
    color: "#B7C9C0",
    fontSize: 15,
    lineHeight: 23,
    marginTop: 8,
  },

  languageCard: {
    marginHorizontal: 20,
    marginTop: 20,
    backgroundColor: "#0F3529",
    borderWidth: 1,
    borderColor: "#245A47",
    borderRadius: 20,
    padding: 15,
  },

  languageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  languageTitle: {
    color: "#F1FAEE",
    fontSize: 14,
    fontWeight: "700",
  },

  languageSubtitle: {
    color: "#74C69D",
    fontSize: 12,
    marginTop: 3,
  },

  languageOptions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 13,
  },

  languageButton: {
    flex: 1,
    backgroundColor: "#184737",
    borderWidth: 1,
    borderColor: "#2D6A4F",
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: "center",
  },

  languageButtonSelected: {
    backgroundColor: "#74C69D",
    borderColor: "#95D5B2",
  },

  languageButtonText: {
    color: "#C7D0CC",
    fontSize: 12,
    fontWeight: "700",
  },

  languageButtonTextSelected: {
    color: "#081C15",
  },

  imageCard: {
    marginHorizontal: 20,
    marginTop: 18,
    backgroundColor: "#123D31",
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#245A47",
  },

  image: {
    width: "100%",
    height: 190,
  },

  imagePlaceholder: {
    height: 190,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0E3025",
  },

  placeholderText: {
    color: "#74C69D",
    marginTop: 8,
    fontWeight: "600",
  },

  imageFooter: {
    paddingHorizontal: 15,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  imageLabel: {
    color: "#F1FAEE",
    fontWeight: "700",
    fontSize: 14,
  },

  imageSubLabel: {
    color: "#82A79A",
    fontSize: 11,
    marginTop: 3,
  },

  imageStatus: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#184737",
    alignItems: "center",
    justifyContent: "center",
  },

  featureCard: {
    marginHorizontal: 20,
    marginTop: 18,
    backgroundColor: "#123D31",
    borderRadius: 21,
    padding: 15,
    borderWidth: 1,
    borderColor: "#245A47",
  },

  featureHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  featureNumber: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#184737",
    borderWidth: 1,
    borderColor: "#2D6A4F",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },

  featureNumberText: {
    color: "#74C69D",
    fontSize: 13,
    fontWeight: "800",
  },

  featureTitleContainer: {
    flex: 1,
  },

  featureTitle: {
    color: "#F1FAEE",
    fontSize: 17,
    fontWeight: "800",
  },

  featureEnglishTitle: {
    color: "#6F9989",
    fontSize: 10,
    marginTop: 3,
  },

  translationBox: {
    marginTop: 13,
    backgroundColor: "#0D2C22",
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderLeftWidth: 3,
    borderLeftColor: "#52B788",
  },

  translationEnglish: {
    color: "#D8E9E2",
    fontSize: 10,
    fontWeight: "700",
  },

  translationTamil: {
    color: "#A9CBBE",
    fontSize: 10,
    marginTop: 3,
  },

  translationSinhala: {
    color: "#A9CBBE",
    fontSize: 10,
    marginTop: 3,
  },

  featureSubtitle: {
    color: "#AFC5BD",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },

  optionGrid: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },

  optionCard: {
    width: "48.5%",
    marginTop: 10,
    backgroundColor: "#0D2D22",
    borderWidth: 1,
    borderColor: "#285A45",
    borderRadius: 17,
    padding: 7,
    overflow: "hidden",
  },

  optionCardSelected: {
    backgroundColor: "#143E2C",
    borderColor: "#A3F35A",
    borderWidth: 2,
    padding: 6,
  },

  optionImageWrap: {
    width: "100%",
    height: 112,
    borderRadius: 11,
    overflow: "hidden",
    backgroundColor: "#173E2D",
    position: "relative",
  },

  optionImage: {
    width: "100%",
    height: "100%",
    backgroundColor: "#173E2D",
  },

  optionImageFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    backgroundColor: "#173E2D",
  },

  optionImageFallbackText: {
    color: "#C7E8D5",
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 5,
  },

  optionSelectedBadge: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#A3F35A",
    borderWidth: 1,
    borderColor: "#E1FFC4",
  },

  optionContent: {
    alignItems: "center",
    paddingHorizontal: 3,
    paddingTop: 8,
    paddingBottom: 5,
    minHeight: 92,
  },

  optionEnglish: {
    color: "#F1FAEE",
    fontSize: 14,
    fontWeight: "800",
    textAlign: "center",
  },

  optionEnglishSelected: {
    color: "#081C15",
  },

  optionTamil: {
    color: "#A9CBBE",
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    marginTop: 4,
  },

  optionSinhala: {
    color: "#A9CBBE",
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    marginTop: 2,
  },

  optionSecondarySelected: {
    color: "#173D30",
  },

  optionDescription: {
    color: "#6F9989",
    fontSize: 10,
    textAlign: "center",
    marginTop: 4,
    fontStyle: "italic",
  },

  optionDescriptionSelected: {
    color: "#285746",
  },

  progressCard: {
    marginHorizontal: 20,
    marginTop: 20,
    backgroundColor: "#0F3529",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#245A47",
  },

  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  progressTitle: {
    color: "#F1FAEE",
    fontSize: 14,
    fontWeight: "800",
  },

  progressSubtitle: {
    color: "#82A79A",
    fontSize: 11,
    marginTop: 4,
  },

  progressPercentage: {
    color: "#74C69D",
    fontSize: 22,
    fontWeight: "800",
  },

  progressBar: {
    height: 9,
    backgroundColor: "#1B4332",
    borderRadius: 10,
    overflow: "hidden",
    marginTop: 14,
  },

  progressFill: {
    height: "100%",
    backgroundColor: "#52B788",
    borderRadius: 10,
  },

  demoNotice: {
    marginHorizontal: 20,
    marginTop: 16,
    backgroundColor: "#102F25",
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#245A47",
    padding: 14,
    flexDirection: "row",
  },

  demoContent: {
    flex: 1,
    marginLeft: 11,
  },

  demoTitle: {
    color: "#74C69D",
    fontSize: 13,
    fontWeight: "800",
  },

  demoText: {
    color: "#9FB9AF",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },

  continueWrapper: {
    marginHorizontal: 20,
    marginTop: 22,
    borderRadius: 18,
    overflow: "hidden",
  },

  continueButton: {
    minHeight: 70,
    paddingHorizontal: 18,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  continueTitle: {
    color: "#081C15",
    fontSize: 17,
    fontWeight: "900",
  },

  continueSubtitle: {
    color: "#285746",
    fontSize: 11,
    marginTop: 3,
    fontWeight: "600",
  },
});
