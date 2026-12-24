"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, FileImage, FileSpreadsheet, FileText, FolderOpen, Upload } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageShell } from "@/components/PageShell";
import { BlockSkeleton } from "@/components/TableSkeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { parseApiError } from "@/lib/api-error";
import { cn, formatFileSize } from "@/lib/utils";
import { useDocument, useDocumentHistory, useDocumentTypes, useDocuments } from "../api/queries";
import type { DocumentDetail, PortalDocument } from "../types";
import { UploadDialog } from "../components/UploadDialog";
import { UPLOAD_RULE_TEXT } from "../utils/constants";
import { ImportDialog } from "../components/ImportDialog";
import { SelectionPanel } from "../components/SelectionPanel";
import { ConsentSharingPanel } from "../components/ConsentSharingPanel";
import { categoryKey, categoryLabel, formatDisplayDateTime, historyEventLabel } from "../utils/format";
import {
  STATUS_NOT_REPORTED,
  buildWorkspaceTiles,
  countByTile,
  documentTypeOptions,
  fileKindOf,
  sortDocuments,
  summarizeCategory,
  tileIdFor,
  type FileKind,
  type WorkspaceSort,
} from "../utils/workspace";

type PanelTab = "details" | "activity" | "operations";

/** The dashboard shows either the document workspace or the consent and sharing list. */
type DashboardView = "documents" | "consent";

const VIEW_OPTIONS: { id: DashboardView; label: string }[] = [
  { id: "documents", label: "Documents" },
  { id: "consent", label: "Consent and sharing" },
];

const PANEL_TABS: { id: PanelTab; label: string }[] = [
  { id: "details", label: "Details" },
  { id: "activity", label: "Activity" },
  { id: "operations", label: "Operations" },
];

const SORT_OPTIONS: { id: WorkspaceSort; label: string }[] = [
  { id: "newest", label: "Newest" },
  { id: "oldest", label: "Oldest" },
  { id: "name", label: "Name" },
];

function displayName(document: PortalDocument): string {
  return document.fileName?.trim() || document.typeName;
}

function profileNames(document: PortalDocument): string {
  const names = (document.linked ?? []).map((item) => item.displayName?.trim() || "Untitled profile");
  return names.length > 0 ? names.join(", ") : "Not linked";
}

function FileIcon({ kind }: { kind: FileKind }) {
  const Icon = kind === "image" ? FileImage : kind === "sheet" ? FileSpreadsheet : FileText;
  return (
    <span
      className={cn(
        "grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border bg-muted text-[10px] font-semibold uppercase text-muted-foreground",
      )}
      aria-hidden="true"
    >
      {kind === "pdf" ? <FileText className="h-4 w-4 text-danger" /> : <Icon className="h-4 w-4" />}
    </span>
  );
}

function CategoryTile({
  label,
  count,
  active,
  onSelect,
}: {
  label: string;
  count: number;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "card flex shrink-0 snap-start items-center gap-2 whitespace-nowrap px-3 py-2 text-left transition-colors duration-150 hover:bg-muted/60",
        active && "border-primary/30 bg-primary-soft",
      )}
    >
      <FolderOpen className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
      <span className="text-[13px] font-semibold text-foreground">{label}</span>
      <span className="text-[12px] text-muted-foreground">{count}</span>
    </button>
  );
}

function DocumentRow({
  document,
  selected,
  onToggle,
}: {
  document: PortalDocument;
  selected: boolean;
  /** Toggles the row's selection. Only the checkbox calls it; the row itself does not select. */
  onToggle: () => void;
}) {
  const name = displayName(document);
  return (
    <tr
      className={cn("border-t border-border transition-colors duration-150 hover:bg-muted/40", selected && "bg-primary-soft hover:bg-primary-soft")}
      aria-selected={selected}
    >
      <td className="w-10 px-3 py-2.5">
        <Checkbox checked={selected} onCheckedChange={() => onToggle()} aria-label={`Select ${name}`} className="h-4 w-4" />
      </td>
      <td className="px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-3 text-left">
          <FileIcon kind={fileKindOf(document.fileName)} />
          <span className="min-w-0">
            <Link
              href={`/documents/${encodeURIComponent(document.id)}`}
              className="block truncate text-[13px] font-semibold text-foreground hover:underline"
            >
              {name}
            </Link>
            <span className="block truncate text-[12px] text-muted-foreground">
              {document.typeName}
              {document.sizeBytes ? ` · ${formatFileSize(document.sizeBytes)}` : ""}
            </span>
          </span>
        </div>
      </td>
      <td className="whitespace-nowrap px-3 py-2.5 text-[13px] tabular-nums text-muted-foreground">
        {formatDisplayDateTime(document.updatedAt)}
      </td>
      <td className="whitespace-nowrap px-3 py-2.5 text-[13px] tabular-nums text-muted-foreground">v{document.latestVersion}</td>
      <td className="px-3 py-2.5">
        <span className="pill neu">{STATUS_NOT_REPORTED}</span>
      </td>
    </tr>
  );
}

function DetailsTab({ document }: { document: PortalDocument }) {
  const rows: [string, string][] = [
    ["Category", categoryLabel(document.category, document.categoryLabel)],
    ["Subcategory", document.typeName],
    ["Label", document.label || "—"],
    ["Source", document.source === "DIGILOCKER" ? "DigiLocker" : "Uploaded"],
    ["Version", `v${document.latestVersion}`],
    ["File size", document.sizeBytes ? formatFileSize(document.sizeBytes) : "—"],
    ["Updated", formatDisplayDateTime(document.updatedAt)],
    ["Linked to", profileNames(document)],
    ["Review status", STATUS_NOT_REPORTED],
  ];
  return (
    <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActivityTab({ detail, loading, failed }: { detail?: DocumentDetail | null; loading: boolean; failed: boolean }) {
  if (loading) return <p className="text-[13px] text-muted-foreground">Loading history…</p>;
  if (failed) return <p className="text-[13px] text-danger-strong">We could not load this document&rsquo;s history.</p>;
  const versions = [...(detail?.versions ?? [])].sort((left, right) => right.version - left.version);
  if (versions.length === 0) return <p className="text-[13px] text-muted-foreground">No history for this document yet.</p>;
  return (
    <ol className="flex flex-col gap-3" aria-label="Document history">
      {versions.map((version) => (
        <li key={version.version} className="flex flex-col gap-0.5 border-l-2 border-border pl-3">
          <span className="text-[13px] font-semibold text-foreground">
            {version.source === "DIGILOCKER" ? "Imported from DigiLocker" : "Uploaded"} · v{version.version}
          </span>
          <span className="text-[12px] text-muted-foreground">
            {formatDisplayDateTime(version.createdAt)}
            {version.createdBy ? ` · ${version.createdBy}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Who the file was added to or shared with, from the document's own audit log. */
function SharingHistory({ documentId }: { documentId: string }) {
  const history = useDocumentHistory(documentId);
  const events = history.data ?? [];
  return (
    <section className="mt-5 flex flex-col gap-2" aria-labelledby="sharing-history-title">
      <h3 id="sharing-history-title" className="text-[12px] font-semibold text-muted-foreground">
        Sharing history
      </h3>
      {history.isLoading ? (
        <p className="text-[13px] text-muted-foreground">Loading sharing history…</p>
      ) : history.isError ? (
        <p className="text-[13px] text-danger-strong">We could not load the sharing history.</p>
      ) : events.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Not shared with a lead or application yet.</p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Sharing history">
          {events.map((event) => (
            <li key={event.id} className="flex flex-col gap-0.5 border-l-2 border-border pl-3">
              <span className="text-[13px] font-semibold text-foreground">{historyEventLabel(event)}</span>
              <span className="text-[12px] text-muted-foreground">{formatDisplayDateTime(event.occurredAt)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Shown in the right panel when nothing is selected: totals for the active category. */
function CategorySummary({ label, documents }: { label: string; documents: PortalDocument[] }) {
  const summary = useMemo(() => summarizeCategory(documents), [documents]);
  if (summary.totalFiles === 0) {
    return <p className="text-[13px] text-muted-foreground">No files in {label} yet. Upload a document to see a summary here.</p>;
  }
  const rows: [string, string][] = [
    ["Category", label],
    ["Files", String(summary.totalFiles)],
    ["Total size", formatFileSize(summary.totalBytes)],
    ["Last uploaded", summary.lastUploadedAt ? formatDisplayDateTime(summary.lastUploadedAt) : "—"],
    ["Latest file", summary.lastUploadedFileName ?? "—"],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-[14px] font-semibold text-foreground">{label} summary</p>
        <p className="text-[12px] text-muted-foreground">Select a document to see its details.</p>
      </div>
      <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
        {rows.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="min-w-0 break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="mb-2 text-[12px] font-semibold text-muted-foreground">By document type</p>
        <ul className="flex flex-col divide-y divide-border rounded-md border border-border" aria-label="Files by document type">
          {summary.types.map((type) => (
            <li key={type.id} className="flex items-center justify-between gap-3 px-3 py-2 text-[13px]">
              <span className="min-w-0 truncate font-semibold text-foreground">{type.name}</span>
              <span className="shrink-0 text-right tabular-nums text-muted-foreground">
                {type.count} {type.count === 1 ? "file" : "files"}
                {type.bytes > 0 ? ` · ${formatFileSize(type.bytes)}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function OperationsTab() {
  return (
    <p className="text-[13px] text-muted-foreground">
      Bulk operations such as multi-file downloads and sharing will appear here once the backend supports them.
    </p>
  );
}

/**
 * Horizontal row with no visible scrollbar. Arrows appear when the pointer is over the row, and the
 * mouse wheel scrolls it sideways (the page keeps scrolling once the row reaches either end).
 */
function TileScroller({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    update();
  }, [update, count]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const atStart = el.scrollLeft <= 0 && event.deltaY < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && event.deltaY > 0;
      if (atStart || atEnd) return;
      event.preventDefault();
      el.scrollLeft += event.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [update]);

  const scrollByPage = (direction: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(el.clientWidth * 0.8, 160), behavior: "smooth" });
  };

  const arrowClass =
    "absolute top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-muted";

  return (
    <div className="group relative -mx-4 sm:mx-0">
      <div
        ref={ref}
        className="flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label={label}
      >
        {children}
      </div>
      {canScrollLeft && (
        <button
          type="button"
          aria-label="Scroll categories left"
          onClick={() => scrollByPage(-1)}
          className={cn(arrowClass, "left-1")}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {canScrollRight && (
        <button
          type="button"
          aria-label="Scroll categories right"
          onClick={() => scrollByPage(1)}
          className={cn(arrowClass, "right-1")}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Rows per page in the document list. */
const DOCUMENT_PAGE_SIZE = 10;

export function DocumentDashboardPage() {
  const documents = useDocuments({});
  const all = useMemo(() => documents.data ?? [], [documents.data]);
  const loading = documents.isLoading && !documents.data;

  const [tileOverride, setTileOverride] = useState<string | null>(null);
  const documentTypes = useDocumentTypes();
  const tiles = useMemo(() => buildWorkspaceTiles(documentTypes.data ?? [], all), [documentTypes.data, all]);
  // null means no category is picked: the list shows every document.
  const activeTile = tileOverride;
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<WorkspaceSort>("newest");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [panelTab, setPanelTab] = useState<PanelTab>("details");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [view, setView] = useState<DashboardView>("documents");
  const router = useRouter();
  const searchParams = useSearchParams();
  // DigiLocker returns here with ?import=digilocker; open the import dialog once, then clear the flag from the URL.
  const importRequested = searchParams.get("import") === "digilocker";
  const [importOpen, setImportOpen] = useState(importRequested);

  useEffect(() => {
    if (!importRequested) return;
    router.replace("/documents/dashboard/");
  }, [importRequested, router]);

  if (importRequested && !importOpen) setImportOpen(true);

  const counts = useMemo(() => countByTile(all, tiles), [all, tiles]);
  const tileDocuments = useMemo(
    () => (activeTile === null ? all : all.filter((document) => tileIdFor(document) === activeTile)),
    [all, activeTile]
  );
  // Sub categories are the document types of the active category. Include types already seen on documents too,
  // so a type that is only in the document list still shows.
  const typeOptions = useMemo(() => {
    const options = new Map<string, { id: string; name: string }>();
    for (const type of documentTypes.data ?? []) {
      if (categoryKey(type.category) === activeTile) options.set(type.id, { id: type.id, name: type.name });
    }
    for (const option of documentTypeOptions(tileDocuments)) {
      if (!options.has(option.id)) options.set(option.id, option);
    }
    return [...options.values()].sort((left, right) => left.name.localeCompare(right.name));
  }, [documentTypes.data, activeTile, tileDocuments]);
  const visible = useMemo(() => {
    const filtered = typeFilter === "ALL" ? tileDocuments : tileDocuments.filter((document) => document.typeId === typeFilter);
    return sortDocuments(filtered, sort);
  }, [tileDocuments, typeFilter, sort]);
  const pageCount = Math.max(1, Math.ceil(visible.length / DOCUMENT_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * DOCUMENT_PAGE_SIZE;
  const pageRows = visible.slice(pageStart, pageStart + DOCUMENT_PAGE_SIZE);

  const selectedDocs = useMemo(() => all.filter((document) => selectedIds.includes(document.id)), [all, selectedIds]);
  // The panel shows details for a single selected file, a summary for several, and the category summary for none.
  const focused = selectedDocs.length === 1 ? selectedDocs[0] : null;
  const handleDeleted = (ids: string[]) => {
    setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
  };
  const toggleSelected = (id: string) => {
    setSelectedIds((current) => (current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]));
  };
  const detail = useDocument(focused?.id ?? "");
  const tileLabel =
    activeTile === null ? "All documents" : tiles.find((tile) => tile.id === activeTile)?.label ?? "Documents";
  const visibleIds = new Set(visible.map((document) => document.id));
  const allVisibleSelected = visible.length > 0 && visible.every((document) => selectedIds.includes(document.id));

  if (documents.isError) {
    const apiError = parseApiError(documents.error);
    return (
      <PageShell>
        <ErrorState
          compact
          title="Unable to load your documents"
          message={apiError.message}
          code={apiError.status === 401 ? "SESSION_EXPIRED" : apiError.status === 403 ? "FORBIDDEN" : "UNKNOWN"}
          status={apiError.status}
          onRetry={() => {
            void documents.refetch();
          }}
        />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="head" data-testid="document-dashboard">
        <div>
          <h1>Documents</h1>
          <p>Upload, organize, view and manage your documents in one place.</p>
          <p className="muted" data-testid="document-upload-rule">Accepted files: {UPLOAD_RULE_TEXT}.</p>
        </div>
        <div className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-md bg-muted p-[3px]" role="group" aria-label="Dashboard view">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={view === option.id}
              onClick={() => setView(option.id)}
              className={cn(
                "inline-flex h-7 shrink-0 items-center rounded-sm px-3 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground",
                view === option.id && "bg-card text-foreground shadow-sm",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {view === "documents" ? (
      <>
      <TileScroller label="Document categories" count={tiles.length + 1}>
        <CategoryTile
          label="All"
          count={all.length}
          active={activeTile === null}
          onSelect={() => {
            setTileOverride(null);
            setTypeFilter("ALL");
            setPage(0);
          }}
        />
        {tiles.map((tile) => (
          <CategoryTile
            key={tile.id}
            label={tile.label}
            count={counts[tile.id] ?? 0}
            active={activeTile === tile.id}
            onSelect={() => {
              setTileOverride(tile.id);
              setTypeFilter("ALL");
              setPage(0);
            }}
          />
        ))}
      </TileScroller>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card min-w-0 p-0" aria-label={`${tileLabel} documents`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <h2 className="mr-auto text-[15px] font-semibold text-foreground">
              {tileLabel} <span className="text-muted-foreground">({tileDocuments.length})</span>
            </h2>
            {activeTile !== null ? (
            <Select
              value={typeFilter}
              onValueChange={(value) => {
                setTypeFilter(value);
                setPage(0);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[170px] rounded-[7px] border-border/60 px-3 text-[13px] hover:border-border data-[state=open]:border-border/60" aria-label="Filter by document type">
                <SelectValue placeholder="Document type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All types</SelectItem>
                {typeOptions.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            ) : null}
            <button
              type="button"
              className="btn p"
              onClick={() => setUploadOpen(true)}
            >
              <Upload aria-hidden="true" />
              Upload
            </button>
            <Select
              value={sort}
              onValueChange={(value) => {
                setSort(value as WorkspaceSort);
                setPage(0);
              }}
            >
              <SelectTrigger className="h-9 w-auto min-w-[120px] rounded-[7px] border-border/60 px-3 text-[13px] hover:border-border data-[state=open]:border-border/60" aria-label="Sort documents">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedIds.length > 0 ? (
            <div className="flex items-center justify-between gap-3 border-b border-border bg-primary-soft px-4 py-2 text-[13px] font-semibold text-primary-soft-foreground" role="status">
              <span>{selectedIds.length} selected</span>
              <button type="button" className="btn sm" onClick={() => setSelectedIds([])}>
                Clear
              </button>
            </div>
          ) : null}

          {loading ? (
            <div className="p-4">
              <BlockSkeleton label="Loading documents" />
            </div>
          ) : all.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title="No documents yet"
              description="Upload your first document and it will appear here, grouped by category."
              action={
                <button type="button" className="btn p" onClick={() => setUploadOpen(true)}>
                  <Upload aria-hidden="true" />
                  Upload a document
                </button>
              }
            />
          ) : visible.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-muted-foreground">No documents in this category yet.</p>
          ) : (
            <div className="scroll overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead className="bg-muted/50 text-[12px] font-semibold text-muted-foreground">
                  <tr>
                    <th className="w-10 px-3 py-2">
                      <Checkbox
                        checked={allVisibleSelected}
                        onCheckedChange={(checked) => {
                          setSelectedIds((current) => {
                            const hidden = current.filter((id) => !visibleIds.has(id));
                            return checked === true ? [...hidden, ...visible.map((document) => document.id)] : hidden;
                          });
                        }}
                        aria-label="Select all documents in this category"
                        className="h-4 w-4"
                      />
                    </th>
                    <th className="px-3 py-2 font-semibold">Document name</th>
                    <th className="px-3 py-2 font-semibold">Updated on</th>
                    <th className="px-3 py-2 font-semibold">Version</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((document) => (
                    <DocumentRow
                      key={document.id}
                      document={document}
                      selected={selectedIds.includes(document.id)}
                      onToggle={() => {
                        setPanelTab("details");
                        toggleSelected(document.id);
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {visible.length > DOCUMENT_PAGE_SIZE ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5">
              <p className="text-[13px] text-muted-foreground" role="status">
                Showing {pageStart + 1}–{pageStart + pageRows.length} of {visible.length} documents
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="btn sm"
                  aria-label="Previous page"
                  disabled={currentPage <= 0}
                  onClick={() => setPage(Math.max(0, currentPage - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="min-w-14 text-center text-[13px] tabular-nums text-muted-foreground" aria-live="polite">
                  {currentPage + 1} of {pageCount}
                </span>
                <button
                  type="button"
                  className="btn sm"
                  aria-label="Next page"
                  disabled={currentPage + 1 >= pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <aside className="card flex min-w-0 flex-col gap-4" aria-label="Document panel">
          {selectedDocs.length > 1 ? (
            <SelectionPanel
              documents={selectedDocs}
              onClear={() => setSelectedIds([])}
              onDeleted={handleDeleted}
            />
          ) : (
          <>
          {focused ? (
          <div role="tablist" aria-label="Document panel sections" className="flex gap-4 border-b border-border">
            {PANEL_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={panelTab === tab.id}
                onClick={() => setPanelTab(tab.id)}
                className={cn(
                  "-mb-px border-b-2 pb-2 text-[13px] font-semibold transition-colors duration-150",
                  panelTab === tab.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          ) : null}

          {!focused ? (
            <CategorySummary label={tileLabel} documents={tileDocuments} />
          ) : (
            <>
              <div className="flex items-start gap-3">
                <FileIcon kind={fileKindOf(focused.fileName)} />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-foreground">{displayName(focused)}</p>
                  <Link href={`/documents/${encodeURIComponent(focused.id)}`} className="text-[12px] font-medium text-primary hover:underline">
                    Open document
                  </Link>
                </div>
              </div>
              {panelTab === "details" ? <DetailsTab document={focused} /> : null}
              {panelTab === "activity" ? (
                <>
                  <ActivityTab detail={detail.data} loading={detail.isLoading && !detail.data} failed={detail.isError} />
                  {detail.data ? <SharingHistory documentId={detail.data.id} /> : null}
                </>
              ) : null}
              {panelTab === "operations" ? <OperationsTab /> : null}
              <SelectionPanel
                mode="single"
                documents={[focused]}
                onClear={() => setSelectedIds([])}
                onDeleted={handleDeleted}
              />
            </>
          )}
          </>
          )}
        </aside>
      </div>

      </>
      ) : (
        <ConsentSharingPanel documents={all} documentsLoading={loading} />
      )}

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        initialCategory={activeTile ?? undefined}
        initialTypeId={typeFilter !== "ALL" ? typeFilter : undefined}
      />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onUploadInstead={() => {
          setImportOpen(false);
          setUploadOpen(true);
        }}
      />
    </PageShell>
  );
}
