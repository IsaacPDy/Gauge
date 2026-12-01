"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/form-controls";
import { Input, Label, Notice, Textarea } from "@/components/ui";
import { MAX_CREDENTIAL_FIELD_LENGTH, MAX_JSON_KEY_LENGTH, MAX_TOKEN_LENGTH } from "@/lib/providers/credential-form";
import type { TokenConnectInfo } from "@/lib/providers/types";
import type { FormState } from "./actions";

export function TokenForm({
  action,
  connectionId,
  withLabel,
  submit,
  defaultLabel = "Supabase",
  tokenLabel = "Personal access token",
  tokenHint = "(starts with sbp_)",
  placeholder = "sbp_…",
  fields,
  tokenMultiline,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  connectionId?: string;
  withLabel?: boolean;
  submit: string;
  defaultLabel?: string;
  tokenLabel?: string;
  tokenHint?: string;
  placeholder?: string;
  fields?: TokenConnectInfo["fields"];
  tokenMultiline?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-3" autoComplete="off">
      {state?.error ? <Notice tone="crit">{state.error}</Notice> : null}
      {connectionId ? <input type="hidden" name="connectionId" value={connectionId} /> : null}
      {withLabel ? (
        <div>
          <Label htmlFor="label">Connection name</Label>
          <Input id="label" name="label" defaultValue={defaultLabel} maxLength={80} required />
        </div>
      ) : null}
      {fields?.map(({ name, label, secret, optional }) => (
        <div key={name}>
          <Label htmlFor={name} hint={optional ? "Optional" : undefined}>{label}</Label>
          <Input id={name} name={name} type={secret ? "password" : "text"} spellCheck={false}
            autoComplete="off" maxLength={MAX_CREDENTIAL_FIELD_LENGTH} required={!optional} />
        </div>
      ))}
      <div>
        <Label htmlFor="token" hint={tokenHint || undefined}>
          {tokenLabel}
        </Label>
        {tokenMultiline ? (
          <Textarea id="token" name="token" rows={6} autoComplete="off" spellCheck={false} maxLength={MAX_JSON_KEY_LENGTH} required />
        ) : (
          <Input id="token" name="token" type="password" autoComplete="off" spellCheck={false}
            placeholder={placeholder} maxLength={MAX_TOKEN_LENGTH} required />
        )}
      </div>
      <SubmitButton pendingText="Validating and discovering…">{submit}</SubmitButton>
    </form>
  );
}
