"use client";

import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import type { AnyFormApi } from "@tanstack/react-form";
import { useId, useLayoutEffect, useRef } from "react";
import type { ComponentProps, FormEvent, ReactNode } from "react";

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

type AuthFieldProps = Omit<ComponentProps<"input">, "id" | "name" | "value" | "onChange"> & { label: ReactNode; hint?: string };

// The larger fields on the sign-in and sign-up pages. A button given as children sits inside the box.
function AuthField({ label, hint, children, ...props }: AuthFieldProps) {
  const { error, inputProps } = useField();
  const id = inputProps.name;
  const input = <input {...props} {...inputProps} id={id} className={error ? "invalid" : undefined} aria-describedby={inputProps["aria-describedby"] ?? (hint && `${id}-hint`)} />;
  return (
    <div className="authFieldGroup">
      <label htmlFor={id}>{label}</label>
      {children ? <div className={`passwordField${error ? " invalid" : ""}`}>{input}{children}</div> : input}
      {error || (hint && <span className="fieldHint" id={`${id}-hint`}>{hint}</span>)}
    </div>
  );
}

// Only the error, for fields that draw their own inputs.
function FieldError() {
  return useField().error || null;
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, TextAreaField, SelectField, AuthField, FieldError },
  formComponents: {},
});

// After a failed submit, move to the first problem so keyboard and screen reader users find it.
export function focusFirstError(form: HTMLFormElement | null) {
  window.requestAnimationFrame(() => form?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
}

// What every <form> element needs: send it through TanStack Form, then show the first problem.
export function useFormProps(form: AnyFormApi) {
  const ref = useRef<HTMLFormElement>(null);
  // People and password managers can fill in a page before its JavaScript starts.
  // Copy that text into the form, so nothing they entered is lost.
  useLayoutEffect(() => {
    for (const box of ref.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[name]:not([type=radio]), textarea[name]") ?? []) {
      if (box.value !== form.getFieldValue(box.name)) form.setFieldValue(box.name, box.value);
    }
  }, [form]);
  return {
    ref,
    method: "post" as const,
    noValidate: true,
    onSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const element = event.currentTarget;
      void form.handleSubmit().then(() => focusFirstError(element));
    },
  };
}
