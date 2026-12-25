// Übergabe zwischen Fehlerliste und Quiz: Welche Einträge gezielt geübt werden sollen. Nach dem Neuladen gilt wieder „was dran ist“.
let chosen: string[] | null = null;
export const practise = (keys: string[] | null) => void (chosen = keys);
export const practised = () => chosen;
