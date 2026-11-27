import { ImageSourcePropType } from "react-native";
import { resolveColorTheme } from "../theme/tokens";
import { ColorTheme, UserGender } from "../types";

export type AvatarId =
  | "male_1"
  | "male_2"
  | "male_3"
  | "male_4"
  | "male_5"
  | "female_1"
  | "female_2"
  | "female_3"
  | "female_4"
  | "female_5";

export type GreetingPeriod = "morning" | "afternoon" | "evening" | "night";

export interface PresetAvatarOption {
  id: AvatarId;
  gender: UserGender;
  label: string;
  assets: Record<ColorTheme, ImageSourcePropType>;
}

export const HOME_CAT_ASSETS: Record<
  GreetingPeriod,
  Record<ColorTheme, ImageSourcePropType>
> = {
  morning: {
    coral: require("../../assets/illustrations/home/home-cat-morning-coral.webp"),
    ocean: require("../../assets/illustrations/home/home-cat-morning-ocean.webp"),
    glacier: require("../../assets/illustrations/home/home-cat-morning-glacier.webp"),
    mint: require("../../assets/illustrations/home/home-cat-morning-mint.webp"),
    apricot: require("../../assets/illustrations/home/home-cat-morning-apricot.webp"),
  },
  afternoon: {
    coral: require("../../assets/illustrations/home/home-cat-afternoon-coral.webp"),
    ocean: require("../../assets/illustrations/home/home-cat-afternoon-ocean.webp"),
    glacier: require("../../assets/illustrations/home/home-cat-afternoon-glacier.webp"),
    mint: require("../../assets/illustrations/home/home-cat-afternoon-mint.webp"),
    apricot: require("../../assets/illustrations/home/home-cat-afternoon-apricot.webp"),
  },
  evening: {
    coral: require("../../assets/illustrations/home/home-cat-evening-coral.webp"),
    ocean: require("../../assets/illustrations/home/home-cat-evening-ocean.webp"),
    glacier: require("../../assets/illustrations/home/home-cat-evening-glacier.webp"),
    mint: require("../../assets/illustrations/home/home-cat-evening-mint.webp"),
    apricot: require("../../assets/illustrations/home/home-cat-evening-apricot.webp"),
  },
    night: {
      coral: require("../../assets/illustrations/home/home-cat-night-coral.webp"),
      ocean: require("../../assets/illustrations/home/home-cat-night-ocean.webp"),
      glacier: require("../../assets/illustrations/home/home-cat-night-glacier.webp"),
      mint: require("../../assets/illustrations/home/home-cat-night-mint.webp"),
      apricot: require("../../assets/illustrations/home/home-cat-night-apricot.webp"),
    },
};

export const ADD_LIMIT_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/limits/add-limit-hero-coral.webp"),
  ocean: require("../../assets/illustrations/limits/add-limit-hero-ocean.webp"),
  glacier: require("../../assets/illustrations/limits/add-limit-hero-glacier.webp"),
  mint: require("../../assets/illustrations/limits/add-limit-hero-mint.webp"),
  apricot: require("../../assets/illustrations/limits/add-limit-hero-apricot.webp"),
};

export const STATS_HERO_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/stats/stats-hero-coral.webp"),
  ocean: require("../../assets/illustrations/stats/stats-hero-ocean.webp"),
  glacier: require("../../assets/illustrations/stats/stats-hero-glacier.webp"),
  mint: require("../../assets/illustrations/stats/stats-hero-mint.webp"),
  apricot: require("../../assets/illustrations/stats/stats-hero-apricot.webp"),
};

export const STATS_CALENDAR_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/stats/stats-calendar-coral.webp"),
  ocean: require("../../assets/illustrations/stats/stats-calendar-ocean.webp"),
  glacier: require("../../assets/illustrations/stats/stats-calendar-glacier.webp"),
  mint: require("../../assets/illustrations/stats/stats-calendar-mint.webp"),
  apricot: require("../../assets/illustrations/stats/stats-calendar-apricot.webp"),
};

export const LIMIT_LOCKED_CAT_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/limits/limit-locked-cat-coral.webp"),
  ocean: require("../../assets/illustrations/limits/limit-locked-cat-ocean.webp"),
  glacier: require("../../assets/illustrations/limits/limit-locked-cat-glacier.webp"),
  mint: require("../../assets/illustrations/limits/limit-locked-cat-mint.webp"),
  apricot: require("../../assets/illustrations/limits/limit-locked-cat-apricot.webp"),
};

export const PDF_REPORT_CAT_ASSETS: Record<ColorTheme, ImageSourcePropType> = {
  coral: require("../../assets/illustrations/pdf/pdf-report-cat-coral.png"),
  ocean: require("../../assets/illustrations/pdf/pdf-report-cat-ocean.png"),
  glacier: require("../../assets/illustrations/pdf/pdf-report-cat-glacier.png"),
  mint: require("../../assets/illustrations/pdf/pdf-report-cat-mint.png"),
  apricot: require("../../assets/illustrations/pdf/pdf-report-cat-apricot.png"),
};

export const PRESET_AVATARS: PresetAvatarOption[] = [
  {
    id: "male_1",
    gender: "male",
    label: "Bearded Sweater",
    assets: {
      coral: require("../../assets/avatars/male/male_1-coral.webp"),
      ocean: require("../../assets/avatars/male/male_1-ocean.webp"),
      glacier: require("../../assets/avatars/male/male_1-glacier.webp"),
      mint: require("../../assets/avatars/male/male_1-mint.webp"),
      apricot: require("../../assets/avatars/male/male_1-apricot.webp"),
    },
  },
  {
    id: "male_2",
    gender: "male",
    label: "Cozy Hoodie",
    assets: {
      coral: require("../../assets/avatars/male/male_2-coral.webp"),
      ocean: require("../../assets/avatars/male/male_2-ocean.webp"),
      glacier: require("../../assets/avatars/male/male_2-glacier.webp"),
      mint: require("../../assets/avatars/male/male_2-mint.webp"),
      apricot: require("../../assets/avatars/male/male_2-apricot.webp"),
    },
  },
  {
    id: "male_3",
    gender: "male",
    label: "Charcoal Overshirt",
    assets: {
      coral: require("../../assets/avatars/male/male_3-coral.webp"),
      ocean: require("../../assets/avatars/male/male_3-ocean.webp"),
      glacier: require("../../assets/avatars/male/male_3-glacier.webp"),
      mint: require("../../assets/avatars/male/male_3-mint.webp"),
      apricot: require("../../assets/avatars/male/male_3-apricot.webp"),
    },
  },
  {
    id: "male_4",
    gender: "male",
    label: "Layered Beard",
    assets: {
      coral: require("../../assets/avatars/male/male_4-coral.webp"),
      ocean: require("../../assets/avatars/male/male_4-ocean.webp"),
      glacier: require("../../assets/avatars/male/male_4-glacier.webp"),
      mint: require("../../assets/avatars/male/male_4-mint.webp"),
      apricot: require("../../assets/avatars/male/male_4-apricot.webp"),
    },
  },
  {
    id: "male_5",
    gender: "male",
    label: "Zip Jacket",
    assets: {
      coral: require("../../assets/avatars/male/male_5-coral.webp"),
      ocean: require("../../assets/avatars/male/male_5-ocean.webp"),
      glacier: require("../../assets/avatars/male/male_5-glacier.webp"),
      mint: require("../../assets/avatars/male/male_5-mint.webp"),
      apricot: require("../../assets/avatars/male/male_5-apricot.webp"),
    },
  },
  {
    id: "female_1",
    gender: "female",
    label: "Warm Smile",
    assets: {
      coral: require("../../assets/avatars/female/female_1-coral.webp"),
      ocean: require("../../assets/avatars/female/female_1-ocean.webp"),
      glacier: require("../../assets/avatars/female/female_1-glacier.webp"),
      mint: require("../../assets/avatars/female/female_1-mint.webp"),
      apricot: require("../../assets/avatars/female/female_1-apricot.webp"),
    },
  },
  {
    id: "female_2",
    gender: "female",
    label: "Soft Cardigan",
    assets: {
      coral: require("../../assets/avatars/female/female_2-coral.webp"),
      ocean: require("../../assets/avatars/female/female_2-ocean.webp"),
      glacier: require("../../assets/avatars/female/female_2-glacier.webp"),
      mint: require("../../assets/avatars/female/female_2-mint.webp"),
      apricot: require("../../assets/avatars/female/female_2-apricot.webp"),
    },
  },
  {
    id: "female_3",
    gender: "female",
    label: "Twin Puffs",
    assets: {
      coral: require("../../assets/avatars/female/female_3-coral.webp"),
      ocean: require("../../assets/avatars/female/female_3-ocean.webp"),
      glacier: require("../../assets/avatars/female/female_3-glacier.webp"),
      mint: require("../../assets/avatars/female/female_3-mint.webp"),
      apricot: require("../../assets/avatars/female/female_3-apricot.webp"),
    },
  },
  {
    id: "female_4",
    gender: "female",
    label: "Tailored Blazer",
    assets: {
      coral: require("../../assets/avatars/female/female_4-coral.webp"),
      ocean: require("../../assets/avatars/female/female_4-ocean.webp"),
      glacier: require("../../assets/avatars/female/female_4-glacier.webp"),
      mint: require("../../assets/avatars/female/female_4-mint.webp"),
      apricot: require("../../assets/avatars/female/female_4-apricot.webp"),
    },
  },
  {
    id: "female_5",
    gender: "female",
    label: "Draped Hijab",
    assets: {
      coral: require("../../assets/avatars/female/female_5-coral.webp"),
      ocean: require("../../assets/avatars/female/female_5-ocean.webp"),
      glacier: require("../../assets/avatars/female/female_5-glacier.webp"),
      mint: require("../../assets/avatars/female/female_5-mint.webp"),
      apricot: require("../../assets/avatars/female/female_5-apricot.webp"),
    },
  },
];

const AVATAR_ASSET_BY_ID: Record<AvatarId, Record<ColorTheme, ImageSourcePropType>> =
  PRESET_AVATARS.reduce(
    (acc, preset) => {
      acc[preset.id] = preset.assets;
      return acc;
    },
    {} as Record<AvatarId, Record<ColorTheme, ImageSourcePropType>>
  );

function resolveHour(dateOrHour?: Date | number): number {
  if (typeof dateOrHour === "number" && Number.isFinite(dateOrHour)) {
    const floored = Math.floor(dateOrHour);
    return ((floored % 24) + 24) % 24;
  }
  if (dateOrHour instanceof Date && !Number.isNaN(dateOrHour.getTime())) {
    return dateOrHour.getHours();
  }
  return new Date().getHours();
}

export function getGreetingMeta(dateOrHour?: Date | number): {
  period: GreetingPeriod;
  greeting: string;
  accessibilityLabel: string;
} {
  const hour = resolveHour(dateOrHour);
  if (hour >= 5 && hour < 12) {
    return {
      period: "morning",
      greeting: "Good Morning",
      accessibilityLabel: "Good Morning",
    };
  }
  if (hour >= 12 && hour < 16) {
    return {
      period: "afternoon",
      greeting: "Good Afternoon",
      accessibilityLabel: "Good Afternoon",
    };
  }
  if (hour >= 16 && hour < 20) {
    return {
      period: "evening",
      greeting: "Good Evening",
      accessibilityLabel: "Good Evening",
    };
  }
  return {
    period: "night",
    greeting: "Good Night",
    accessibilityLabel: "Good Night",
  };
}

export const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

export function getDefaultAvatarId(gender?: UserGender): AvatarId {
  return gender === "female" ? "female_1" : "male_1";
}

export function inferInitialGender(userGender?: UserGender, avatarId?: string): UserGender {
  if (userGender === "female" || userGender === "male") {
    return userGender;
  }
  if (avatarId?.startsWith("female_")) {
    return "female";
  }
  return "male";
}

export function resolvePresetForGender(candidateId: string | undefined, gender: UserGender): AvatarId {
  const match = PRESET_AVATARS.find(
    (preset) => preset.id === candidateId && preset.gender === gender
  );
  return match ? match.id : getDefaultAvatarId(gender);
}

export function getAvatarImageSource(
  avatarId?: string,
  colorTheme?: ColorTheme,
  gender?: UserGender
): ImageSourcePropType {
  const resolvedTheme = resolveColorTheme(colorTheme);
  if (avatarId && Object.prototype.hasOwnProperty.call(AVATAR_ASSET_BY_ID, avatarId)) {
    return AVATAR_ASSET_BY_ID[avatarId as AvatarId][resolvedTheme];
  }
  const fallbackId = getDefaultAvatarId(gender);
  return AVATAR_ASSET_BY_ID[fallbackId][resolvedTheme];
}
