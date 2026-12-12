import { File, FileImage, FileSpreadsheet, FileText } from "lucide-react";

function extensionOf(fileName: string): string {
  return fileName.includes(".") ? (fileName.split(".").pop() ?? "").toLowerCase() : "";
}

/** The icon for a file, chosen from its extension. */
export function FileTypeIcon({ fileName }: { fileName: string }) {
  switch (extensionOf(fileName)) {
    case "pdf":
    case "doc":
    case "docx":
      return <FileText aria-hidden="true" />;
    case "jpg":
    case "jpeg":
    case "png":
    case "webp":
    case "gif":
      return <FileImage aria-hidden="true" />;
    case "xls":
    case "xlsx":
    case "csv":
      return <FileSpreadsheet aria-hidden="true" />;
    default:
      return <File aria-hidden="true" />;
  }
}

/** The uploaded file's name, highlighted, with an icon for its type. */
export function FileNameChip({ fileName }: { fileName: string }) {
  return (
    <span className="ap-file" data-testid="document-file-name">
      <FileTypeIcon fileName={fileName} />
      <span className="truncate">{fileName}</span>
    </span>
  );
}
