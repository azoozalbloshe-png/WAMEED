export type ColorThemeId = "ocean";

type SurfaceColors = {
  bg: string;
  surface: string;
  text: string;
  border: string;
  muted: string;
  soft: string;
  inset: string;
  link: string;
  finance: string;
};

export type ColorPreset = {
  id: ColorThemeId;
  name: string;
  description: string;
  nav: string;
  primary: string;
  highlight: string;
  onDark: string;
  glow: string;
  light: SurfaceColors;
  dark: SurfaceColors;
};

export const colorThemes: readonly ColorPreset[] = [
  {
    id: "ocean",
    name: "Ocean",
    description: "Deep blue & sky blue",
    nav: "#102D4E",
    primary: "#1B5795",
    highlight: "#8CD8EB",
    onDark: "#D9F4FF",
    glow: "#246486",
    light: {
      bg: "#F3F7FC",
      surface: "#FFFFFF",
      text: "#23334A",
      border: "#DCE6F1",
      muted: "#5F728A",
      soft: "#EAF3FC",
      inset: "#F0F5FB",
      link: "#1C5E9F",
      finance: "#164471",
    },
    dark: {
      bg: "#101B2A",
      surface: "#192A3E",
      text: "#E8F1FB",
      border: "#30455C",
      muted: "#A8BCD2",
      soft: "#213F59",
      inset: "#203449",
      link: "#91D2F5",
      finance: "#8CD8EB",
    },
  },
];

export function resolveColorTheme(_value: string | null): ColorPreset {
  return colorThemes[0];
}

export function presetVariables(
  preset: ColorPreset,
  mode: "light" | "dark",
): Record<string, string> {
  const surface = preset[mode];

  return {
    "--brand-nav": preset.nav,
    "--brand-primary": mode === "dark" ? preset.highlight : preset.primary,
    "--brand-highlight": preset.highlight,
    "--brand-on-dark": mode === "dark" ? preset[mode].bg : preset.onDark,
    "--brand-glow": preset.glow,
    "--brand-muted": surface.muted,
    "--brand-soft": surface.soft,
    "--brand-inset": surface.inset,
    "--brand-link": surface.link,
    "--brand-finance": surface.finance,
    "--wameed-bg": surface.bg,
    "--wameed-surface": surface.surface,
    "--wameed-text": surface.text,
    "--wameed-border": surface.border,
  };
}
