// WMO weather interpretation codes returned by Open-Meteo.
const descriptions = {
  0: "Céu limpo", 1: "Predominantemente limpo", 2: "Parcialmente nublado", 3: "Encoberto",
  45: "Nevoeiro", 48: "Nevoeiro com geada",
  51: "Garoa leve", 53: "Garoa moderada", 55: "Garoa intensa",
  56: "Garoa congelante leve", 57: "Garoa congelante intensa",
  61: "Chuva leve", 63: "Chuva moderada", 65: "Chuva forte",
  66: "Chuva congelante leve", 67: "Chuva congelante forte",
  71: "Neve leve", 73: "Neve moderada", 75: "Neve forte", 77: "Grãos de neve",
  80: "Pancadas leves", 81: "Pancadas moderadas", 82: "Pancadas violentas",
  85: "Pancadas de neve leves", 86: "Pancadas de neve fortes",
  95: "Tempestade", 96: "Tempestade com granizo", 97: "Tempestade forte", 99: "Tempestade com granizo forte",
} as const;

export function describeWeatherCode(code: number): string {
  return descriptions[code as keyof typeof descriptions] ?? "Condição desconhecida";
}
