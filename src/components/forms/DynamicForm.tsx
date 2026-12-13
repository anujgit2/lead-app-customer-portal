"use client";

import React from "react";
import { FormProvider, useForm } from "react-hook-form";
import type { FormTemplate } from "@/types";
import { buildTemplateSchema } from "@/utils/schema-builder";
import { createFieldLevelResolver } from "@/utils/form-resolver";
import { DynamicSection } from "./DynamicSection";
import { FormChromeProvider, type FormChrome } from "./form-chrome";
import { PanSearchScopeProvider, PanVerificationProvider } from "@/features/loan-application/pan-search-context";

interface DynamicFormProps {
  template: FormTemplate;
  defaultValues?: Record<string, unknown>;
  onSubmit: (data: Record<string, unknown>) => void;
  /** Called with the code of the first section (in template order) that has an error. */
  onInvalid?: (sectionCode?: string) => void;
  formRef?: React.Ref<HTMLFormElement | null>;
  chrome?: FormChrome;
  /**
   * When set, only this section is shown. The others stay mounted (hidden), so their
   * values and validation still count on submit.
   */
  activeSection?: string;
}

export function DynamicForm({
  template,
  defaultValues,
  onSubmit,
  onInvalid,
  formRef,
  chrome = "default",
  activeSection,
}: DynamicFormProps) {
  const schema = buildTemplateSchema(template);
  const resolver = createFieldLevelResolver(schema);

  const methods = useForm({
    resolver,
    defaultValues: defaultValues ?? {},
    mode: "onBlur",
    shouldUnregister: true,
  });
  return (
    <FormChromeProvider value={chrome}>
      <PanVerificationProvider>
        <PanSearchScopeProvider scopeId={template.code}>
          <FormProvider {...methods}>
            <form
              ref={formRef}
              onSubmit={methods.handleSubmit(onSubmit, (errors) =>
                onInvalid?.(template.sections.find((section) => errors[section.code])?.code)
              )}
              className={chrome === "profile" ? "profile-fields flex flex-col gap-4" : "flex flex-col gap-6"}
              noValidate
            >
              {template.sections.map((section) => (
                // Always wrapped, so switching sections never remounts one (and, with
                // shouldUnregister, never drops what was typed in it).
                <div key={section.code} hidden={activeSection !== undefined && section.code !== activeSection}>
                  <DynamicSection section={section} />
                </div>
              ))}
            </form>
          </FormProvider>
        </PanSearchScopeProvider>
      </PanVerificationProvider>
    </FormChromeProvider>
  );
}
