"use client";

import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";

// One set of form fields for the whole app: each shows its own error and connects it for screen readers.
const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

function useField() {
  const field = useFieldContext<string>();
  const errorId = `${useId()}-error`;
  const error = field.state.meta.errors.find((message): message is string => typeof message === "string");
  return {
    error: error && <small className="fieldError" id={errorId} role="alert">{error}</small>,
    inputProps: {
      name: field.name,
      value: field.state.value,
      onBlur: field.handleBlur,
      onChange: (event: { target: { value: string } }) => field.handleChange(event.target.value),
      "aria-invalid": Boolean(error) || undefined,
      "aria-describedby": error ? errorId : undefined,
    },
  };
}

type FieldProps = { label: ReactNode; className?: string };

function TextField({ label, className, ...props }: FieldProps & Omit<ComponentProps<"input">, "name" | "value" | "onChange">) {
  const { error, inputProps } = useField();
  return <label className={className}>{label}<input {...props} {...inputProps} />{error}</label>;
}

function TextAreaField({ label, className, ...props }: FieldProps & Omit<ComponentProps<"textarea">, "name" | "value" | "onChange">) {
  const { error, inputProps } = useField();
  return <label className={className}>{label}<textarea {...props} {...inputProps} />{error}</label>;
}

function SelectField({ label, className, children }: FieldProps & { children: ReactNode }) {
  const { error, inputProps } = useField();
  return <label className={className}>{label}<select {...inputProps}>{children}</select>{error}</label>;
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextAreaField, SelectField },
  formComponents: {},
});

// After a failed submit, move to the first problem so keyboard and screen reader users find it.
export function focusFirstError(form: HTMLFormElement | null) {
  window.requestAnimationFrame(() => form?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
}
