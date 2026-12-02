import type { RefObject } from "react";
import { ArrowDownUp, FolderOpen, LayoutGrid, Rows3, Search, Upload, X } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Select } from "@/components/ui/Select";
import { cx } from "@/lib/cx";
import { revealLabel } from "@/lib/fileManager";
import type { LibraryMode, LibrarySort, LibraryView } from "@/state/settings";

const SORTS: { value: LibrarySort; label: string }[] = [
  { value: "recent", label: "Recently read" },
  { value: "name", label: "Name" },
  { value: "added", label: "Date added" },
  { value: "progress", label: "Progress" },
];

const MODES: { value: LibraryMode; label: string }[] = [
  { value: "recent", label: "Recent" },
  { value: "folders", label: "Folders" },
];

interface Props {
  q: string;
  onQ: (value: string) => void;
  view: LibraryView;
  onView: (view: LibraryView) => void;
  sort: LibrarySort;
  onSort: (sort: LibrarySort) => void;
  /** Recent or Folders; the Sort select only shows in Folders, because Recent's order is fixed. */
  mode: LibraryMode;
  onMode: (mode: LibraryMode) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  /** Pick files to add to the folder being looked at. Left out where files can't change (a phone). */
  onUpload?: () => void;
  /** Show the folder being looked at in the computer's file manager. Left out without a backend or on a phone. */
  onReveal?: () => void;
}

/** The search bar, Upload and Show in Finder, and the view toggle; under them, Recent | Folders and, in Folders, the order. */
export function LibraryToolbar({ q, onQ, view, onView, sort, onSort, mode, onMode, searchRef, onUpload, onReveal }: Props) {
  return (
    <div className="flex flex-col gap-2 px-3 pt-4 pb-3 max-md:px-4 max-md:pt-3">
      <div className="flex items-center gap-2">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Search your library</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-2" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={q}
            onChange={(e) => onQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && q) {
                e.preventDefault();
                onQ("");
              }
            }}
            placeholder="Search your library"
            autoComplete="off"
            className="h-10 w-full rounded-sm bg-surface pr-9 pl-9 text-[15px] shadow-[inset_0_0_0_1px_var(--detail)] placeholder:text-fg-3 focus-visible:shadow-[inset_0_0_0_1px_var(--accent),var(--focus-ring)] [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <IconButton
              icon={X}
              label="Clear search"
              size="sm"
              variant="quaternary"
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => onQ("")}
            />
          )}
        </label>
        {(onUpload || onReveal) && (
          <div
            role="group"
            aria-label="Files"
            className="flex h-10 shrink-0 items-center rounded-sm p-0.5 shadow-[inset_0_0_0_1px_var(--detail)]"
          >
            {onUpload && <IconButton icon={Upload} label="Upload files" size="sm" variant="tertiary" onClick={onUpload} className="size-9" />}
            {onReveal && <IconButton icon={FolderOpen} label={revealLabel()} size="sm" variant="tertiary" onClick={onReveal} className="size-9" />}
          </div>
        )}
        <div
          role="group"
          aria-label="View"
          className="flex h-10 shrink-0 items-center rounded-sm p-0.5 shadow-[inset_0_0_0_1px_var(--detail)]"
        >
          <IconButton
            icon={Rows3}
            label="Compact view"
            size="sm"
            variant="tertiary"
            aria-pressed={view === "compact"}
            onClick={() => onView("compact")}
            className={cx("size-9", view === "compact" && "bg-surface-2 text-fg")}
          />
          <IconButton
            icon={LayoutGrid}
            label="Detailed view"
            size="sm"
            variant="tertiary"
            aria-pressed={view === "detailed"}
            onClick={() => onView("detailed")}
            className={cx("size-9", view === "detailed" && "bg-surface-2 text-fg")}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <SegmentedTabs<LibraryMode> label="Library" value={mode} onChange={onMode} options={MODES} />
        {mode === "folders" && (
          <Select
            label="Sort by"
            icon={ArrowDownUp}
            options={SORTS}
            value={sort}
            onChange={(e) => onSort(e.target.value as LibrarySort)}
          />
        )}
      </div>
    </div>
  );
}
