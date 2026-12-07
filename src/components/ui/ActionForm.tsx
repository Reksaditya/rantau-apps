"use client";

import { useActionState, type ReactNode } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";

export type FormResult = { error?: string; message?: string };

export function ActionForm({ action, label, children }: {
  action: (state: FormResult, data: FormData) => Promise<FormResult>;
  label: string;
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3">
      {children}
      <Button type="submit" isLoading={pending}>{label}</Button>
      {state.error && <AlertBanner variant="error" message={state.error} />}
      {state.message && <AlertBanner variant="success" message={state.message} />}
    </form>
  );
}
