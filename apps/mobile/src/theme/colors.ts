export const lightColors = {
  hero: "#243F36", onHero: "#F1F7EE", heroMuted: "#C4D7CB", heroShape: "#38574B",
  accent: "#83552F", accentSoft: "#F5EBDF", shadow: "#17392C",
  background: "#F7F8F5", surface: "#FFFFFF", surfaceMuted: "#EFF3EF",
  primary: "#89AFA5", primaryDark: "#3D675E", primarySoft: "#E5EFEB", onPrimaryDark: "#F1F7EE",
  textPrimary: "#293B36", textSecondary: "#6B7B74", textMuted: "#627168",
  textOnPrimary: "#293B36", border: "#DCE4DE", divider: "#E8EDE8",
  danger: "#A43E3E", dangerSurface: "#FAECEA", textOnDanger: "#FFFFFF",
  success: "#326A4D", warning: "#805B22", info: "#406878",
  inputComplete: "#E0F2E4", inputIncomplete: "#FFF0CC",
  disabled: "#E1E7E2", disabledText: "#67766D", overlay: "#16251ECC",
  skeleton: "#E1E7E2", like: "#A43E3E", love: "#A43E3E", wow: "#805B22",
};
export type AppColors = { [K in keyof typeof lightColors]: string };
export const darkColors: AppColors = {
  hero: "#263E35", onHero: "#F1F7EE", heroMuted: "#C4D7CB", heroShape: "#3B564A",
  accent: "#DFB98F", accentSoft: "#3D3229", shadow: "#000000",
  background: "#17191D", surface: "#252A30", surfaceMuted: "#2D343B",
  primary: "#89AFA5", primaryDark: "#A9CDC1", primarySoft: "#293F39", onPrimaryDark: "#1B2A26",
  textPrimary: "#E6E9ED", textSecondary: "#82919B", textMuted: "#9CAAB3",
  textOnPrimary: "#293B36", border: "#424D57", divider: "#35404A",
  danger: "#F0A5A5", dangerSurface: "#402C30", textOnDanger: "#291618",
  success: "#99C2A1", warning: "#DDC18C", info: "#A0C5D1",
  inputComplete: "#294638", inputIncomplete: "#4C3C24",
  disabled: "#354048", disabledText: "#9AA7B0", overlay: "#000000B8",
  skeleton: "#354048", like: "#F0A5A5", love: "#F0A5A5", wow: "#DDC18C",
};
// Compatibility for code outside React. Screens use useAppTheme instead.
export const colors = lightColors;
