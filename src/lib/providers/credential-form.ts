import type { Credentials, TokenConnectInfo } from "./types";

export const MAX_TOKEN_LENGTH = 500;
export const MAX_JSON_KEY_LENGTH = 16_384;
export const MAX_CREDENTIAL_FIELD_LENGTH = 4_096;

export function parseCredentialForm(form: FormData, info?: TokenConnectInfo):
  { credentials: Extract<Credentials, { kind: "token" }> } | { error: string } {
  const value = form.get("token");
  const token = typeof value === "string" ? value.trim() : "";
  if (token.length < 10 || token.length > (info?.tokenMultiline ? MAX_JSON_KEY_LENGTH : MAX_TOKEN_LENGTH)) {
    return { error: info?.tokenLabel ? `Enter a valid ${info.tokenLabel.toLowerCase()}.` : "Paste a valid access token." };
  }
  const fields: Record<string, string> = {};
  for (const { name, label, optional } of info?.fields ?? []) {
    const input = form.get(name);
    const field = typeof input === "string" ? input.trim() : "";
    if (field.length > MAX_CREDENTIAL_FIELD_LENGTH || (!field && !optional)) {
      return { error: `Enter a valid ${label.toLowerCase()}.` };
    }
    if (field) fields[name] = field;
  }
  return { credentials: { kind: "token", token, ...(Object.keys(fields).length ? { fields } : {}) } };
}
