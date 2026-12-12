import assert from "node:assert/strict";
import test from "node:test";
import {
  documentSpecsFromConfiguration,
  findDocumentSpec,
  specAccept,
  specFileProblem,
  specLimits,
} from "./document-spec";

const configuration = {
  documents: [
    {
      documentType: "GST_CERTIFICATE",
      required: true,
      scope: "APPLICATION",
      upload: { maxFiles: 1, minFiles: 0, maxFileSizeMB: 5, allowedExtensions: ["pdf"] },
      ui: {
        label: "GST Registration Certificate",
        description: "Upload the GST registration certificate.",
        uploadHint: "PDF, up to {maxFileSizeMB} MB per file",
        errors: { fileSize: "File exceeds {maxFileSizeMB} MB", fileType: "Unsupported file type" },
      },
    },
  ],
};

test("reads label, description and hint, matching codes without case", () => {
  const spec = findDocumentSpec(documentSpecsFromConfiguration(configuration), "gst_certificate");
  assert.equal(spec?.label, "GST Registration Certificate");
  assert.equal(spec?.description, "Upload the GST registration certificate.");
  assert.equal(specLimits(spec), "Max 5 MB per file · Up to 1 file");
  assert.equal(specAccept(spec, ".png"), ".pdf");
});

test("checks the file against the spec's type and size", () => {
  const spec = findDocumentSpec(documentSpecsFromConfiguration(configuration), "GST_CERTIFICATE");
  assert.equal(specFileProblem(spec, { name: "a.png", size: 10 }), "Unsupported file type");
  assert.equal(specFileProblem(spec, { name: "a.pdf", size: 6 * 1024 * 1024 }), "File exceeds 5 MB");
  assert.equal(specFileProblem(spec, { name: "a.pdf", size: 1024 }), null);
});

test("returns nothing for a configuration without documents", () => {
  assert.deepEqual(documentSpecsFromConfiguration({}), {});
  assert.deepEqual(documentSpecsFromConfiguration(null), {});
});

test("reads specs from a mapped product when there is no lead configuration", async () => {
  const { mapNewTemplateToOld } = await import("@/utils/template-mapper");
  const { documentSpecsFromTemplates } = await import("./document-spec");
  const product = mapNewTemplateToOld({
    programCode: "P",
    name: "P",
    forms: [],
    documents: configuration.documents,
  } as never);
  const spec = findDocumentSpec(documentSpecsFromTemplates(product.templates), "GST_CERTIFICATE");
  assert.equal(spec?.label, "GST Registration Certificate");
  assert.equal(spec?.maxFileSizeMB, 5);
  assert.deepEqual(spec?.allowedExtensions, ["pdf"]);
});
