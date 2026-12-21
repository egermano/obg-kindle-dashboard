import { OperationError } from "./log.ts";

const encoder = new TextEncoder();
export function randomSecret() {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function bytesToBase64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}
function base64ToBytes(value: string) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}
export async function digest(value: string) {
  return bytesToBase64(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function keyFrom(value: string | undefined) {
  try {
    if (!value) throw new Error();
    const raw = base64ToBytes(value);
    if (raw.length !== 32) throw new Error();
    return await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  } catch {
    throw new OperationError("OAUTH_ENCRYPTION_NOT_CONFIGURED");
  }
}
export async function seal(data: unknown, key: string | undefined, context: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    await keyFrom(key), encoder.encode(JSON.stringify(data)),
  );
  return JSON.stringify({ v: 1, iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(encrypted)) });
}
export async function unseal<T>(value: string, key: string | undefined, context: string): Promise<T> {
  try {
    const envelope = JSON.parse(value);
    if (envelope.v !== 1) throw new Error();
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(envelope.iv), additionalData: encoder.encode(context) },
      await keyFrom(key), base64ToBytes(envelope.data),
    );
    return JSON.parse(new TextDecoder().decode(plaintext)) as T;
  } catch (error) {
    throw new OperationError("OAUTH_SECRET_UNREADABLE", 503, false, error);
  }
}
