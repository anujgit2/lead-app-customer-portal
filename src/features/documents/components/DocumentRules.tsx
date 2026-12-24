import { documentTypeTone } from "@/features/documents/utils/document-type-tone";
import { specLimits, type DocumentSpec } from "@/features/documents/utils/document-spec";

/**
 * What a document accepts: coloured file-type chips, then the size and file-count limits. Uses the lead
 * configuration when it has an entry, otherwise the given defaults.
 */
export function DocumentRules({
  documentType,
  spec,
  fallbackExtensions,
  fallbackLimits,
  label = "Allowed:",
}: {
  /** The document's type code. Its colour comes from document-type-tone.ts. */
  documentType: string;
  spec?: DocumentSpec;
  fallbackExtensions: string[];
  fallbackLimits: string;
  /** Text before the chips. Defaults to "Allowed:". */
  label?: string;
}) {
  const extensions = spec && spec.allowedExtensions.length > 0 ? spec.allowedExtensions : fallbackExtensions;
  const limits = (spec ? specLimits(spec) : "") || fallbackLimits;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground" data-testid="document-upload-rules">
      <span>{label}</span>
      {extensions.map((ext) => (
        <span key={ext} className={`ap-ext ${documentTypeTone(documentType)}`}>
          {ext.toUpperCase()}
        </span>
      ))}
      {limits && <span>· {limits}</span>}
    </p>
  );
}
