import { privateHeaders } from "./access";
import { OperationError } from "../../durable/src/log.ts";

export const OAUTH_COOKIE = "obg-kd-oauth";
export function publicOrigin() {
  const value = process.env.OBG_KD_PUBLIC_ORIGIN;
  if (!value) throw new OperationError("PUBLIC_ORIGIN_NOT_CONFIGURED");
  const url = new URL(value);
  if (url.origin !== value || (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
    throw new OperationError("PUBLIC_ORIGIN_INVALID");
  }
  return url;
}
export function oauthCookie(value: string, clear = false) {
  return `${OAUTH_COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/api/oauth/google; Max-Age=${clear ? 0 : 600}${publicOrigin().protocol === "https:" ? "; Secure" : ""}`;
}
export const oauthHeaders = {
  ...privateHeaders, "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
};
