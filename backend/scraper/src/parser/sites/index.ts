import { SiteProfile } from "../../types";
import { hmProfile, hmWomenProfile } from "./hm";
import { trendyolProfile } from "./trendyol";
import { asosProfile, asosWomenProfile } from "./asos";
import {
  representProfile,
  kithProfile,
  taylorStitchProfile,
  untuckitProfile,
  stussyProfile,
  outerknownProfile,
  noahProfile,
  princessPollyProfile,
  meshkiProfile,
  ediktedProfile,
  motelProfile,
} from "./shopify";

/**
 * Site registry.
 *
 * Adding a new retailer (Zara, Trendyol, ...) is trivial: implement a new
 * SiteProfile in this folder and register it in the map below. No changes to
 * the fetcher, downloader, db, or orchestration code are required.
 */
const profiles: Record<string, SiteProfile> = {
  [hmProfile.key]: hmProfile,
  [asosProfile.key]: asosProfile,
  [representProfile.key]: representProfile,
  [kithProfile.key]: kithProfile,
  [taylorStitchProfile.key]: taylorStitchProfile,
  [untuckitProfile.key]: untuckitProfile,
  [stussyProfile.key]: stussyProfile,
  [outerknownProfile.key]: outerknownProfile,
  [noahProfile.key]: noahProfile,
  // Women's
  [hmWomenProfile.key]: hmWomenProfile,
  [asosWomenProfile.key]: asosWomenProfile,
  [princessPollyProfile.key]: princessPollyProfile,
  [meshkiProfile.key]: meshkiProfile,
  [ediktedProfile.key]: ediktedProfile,
  [motelProfile.key]: motelProfile,
  [trendyolProfile.key]: trendyolProfile,
};

export function getSiteProfile(key: string): SiteProfile {
  const profile = profiles[key.toLowerCase()];
  if (!profile) {
    const available = Object.keys(profiles).join(", ") || "(none)";
    throw new Error(
      `Unknown site "${key}". Available sites: ${available}.`
    );
  }
  return profile;
}

export function listSiteKeys(): string[] {
  return Object.keys(profiles);
}
