import type { NavItemMeta } from "../types";

export const APP_CONFIG = {
  brandName: "NorthTracks",
  version: "0.1.0-beta",
  tagline: "Windows Fluent Desktop Music Player",
  searchPlaceholder: "Search songs, singers, albums, or Spotify / YouTube link...",
} as const;

export const NAV_ITEMS: NavItemMeta[] = [
  {
    id: "home",
    label: "Home",
    subtitle: "Made For You, Today's Best Picks, and Jump Back In.",
    icon: "home",
    keywords: "home overview picks fresh releases resume",
  },
  {
    id: "search",
    label: "Search",
    subtitle: "Search songs, artists, albums, singles, and moods.",
    icon: "search",
    keywords: "search browse artist discography singles moods genres",
  },
  {
    id: "library",
    label: "Library",
    subtitle: "Saved albums, playlists, artists, and downloaded music.",
    icon: "library",
    keywords: "library albums playlists artists downloaded offline",
  },
  {
    id: "playlists",
    label: "Playlists",
    subtitle: "Stacked playlists and expanded track indices.",
    icon: "playlists",
    keywords: "playlists stacks index tracks collection",
  },
];
