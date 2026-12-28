import type { Server, WeatherData, Appointment } from "../../../packages/dashboard/src/domain/types.ts";

export type Env = {
  OBG_KD_DO_API_KEY?: string;
  OBG_KD_DASHBOARD_ID?: string;
  OBG_KD_GOOGLE_CLIENT_ID?: string;
  OBG_KD_GOOGLE_CLIENT_SECRET?: string;
  OBG_KD_GOOGLE_WORKSPACE_DOMAIN?: string;
  OBG_KD_GOOGLE_REDIRECT_URI?: string;
  OBG_KD_OAUTH_ENCRYPTION_KEY?: string;
  OBG_KD_WEATHER_ENABLED?: string;
  OBG_KD_WEATHER_LOCATION?: string;
};
export interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<boolean>;
  list<T>(options: { prefix: string }): Promise<Map<string, T>>;
  transaction<T>(callback: (storage: Storage) => Promise<T>): Promise<T>;
  getAlarm(): Promise<number | null>;
  setAlarm(time: number): Promise<void>;
}
export type ProviderState<T> = {
  data?: T; updatedAt?: string; attemptedAt?: string;
  error?: string; partial?: boolean; failedCalendars?: number;
};
export type AgendaData = { day: string; events: Appointment[] };
export type Snapshot = {
  weather: ProviderState<WeatherData>;
  agenda: ProviderState<AgendaData>;
  connection: { connected: boolean; needsAuthorization: boolean };
  nextAlarm: number | null;
};
export type TokenSet = {
  accessToken: string; refreshToken: string; expiresAt: number; subject: string;
};
export type StoredServer = Server & { serverId: string; receivedAt: string; sampledAt: string };
