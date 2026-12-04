export const editionNames = { minimal: "极简", hachimi: "哈基米" } as const;
export type Edition = keyof typeof editionNames;
export const editionCookie = "hachimi_mode";

export type ThemeMode = "light" | "dark";
export const themeCookie = "hachimi_theme";

export function readEdition(value?: string): Edition {
  return value === "hachimi" ? "hachimi" : "minimal";
}

export function readThemeMode(value?: string): ThemeMode {
  return value === "dark" ? "dark" : "light";
}
