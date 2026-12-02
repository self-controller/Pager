import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { ArrowDownToLine, CircleX, FilePlus2, FolderPlus, FolderX, LayoutGrid, PencilLine, Plus, Rows3, Trash2, ArrowRightToLine, BookOpen, FolderOpen, FolderSearch } from "lucide-react";
import { api, offline } from "@/api";
import { useCanChangeFiles, useSearchDocuments, useTree } from "@/api/hooks";
import { ACCEPT, AddBookDialog } from "@/components/library/AddBookDialog";
import { Breadcrumbs } from "@/components/library/Breadcrumbs";
import { DeleteDialog, MoveDialog, NewFileDialog, NewFolderDialog, RenameDialog } from "@/components/library/dialogs";
import { FolderSkeleton, FolderView, type Target } from "@/components/library/FolderView";
import type { ItemCommand, Point } from "@/components/library/items";
import { LibraryToolbar } from "@/components/library/LibraryToolbar";
import { RecentView } from "@/components/library/RecentView";
import { SearchResults } from "@/components/library/SearchResults";
import { cleanRel, describeFolder, folderAt, parentOf, recentFiles } from "@/components/library/tree";
import { useFileDrop } from "@/components/library/useFileDrop";
import { OfflineLine } from "@/components/shell/OfflineLine";
import { PageHeader, WideColumn } from "@/components/shell/Page";
import { Button } from "@/components/ui/Button";
import { ContextMenu, type MenuEntry, type MenuState } from "@/components/ui/ContextMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { ServiceError } from "@/components/ui/ServiceError";
import { useToast } from "@/components/ui/Toast";
import { revealLabel } from "@/lib/fileManager";
import { readHref } from "@/lib/links";
import { markTransition } from "@/lib/pageTransition";
import { canOpen, keptState, useOffline } from "@/offline";
import { updateSettings, useSettings, type LibraryMode } from "@/state/settings";

type DialogState =
  | { kind: "add"; files: File[] }
  | { kind: "newFile" }
  | { kind: "newFolder" }
  | { kind: "rename"; target: Target }
  | { kind: "move"; target: Target }
  | { kind: "delete"; target: Target };

/**
 * What a menu's sheet says it acts on: a book by its title, with its author (its file name when
 * unknown); a file with no document by its name alone; a folder by its name, with what it holds.
 */
function menuHeading(target: Target): { label: string; subtitle?: string } {
  if (target.kind === "folder") return { label: target.name, subtitle: describeFolder(target.folder) };
  const doc = target.file.doc;
  if (!doc) return { label: target.name };
  return { label: doc.title, subtitle: doc.author ?? target.name };
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable='true'], dialog[open]"));
}

/** The library: the books read lately, or your reads folder browsed folder by folder, with search across every file. */
export function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const settings = useSettings();
  const path = cleanRel(params.get("path") ?? "");
  const q = params.get("q") ?? "";
  const [draft, setDraft] = useState(q);
  const searchRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  // From a phone the library is read-only: files are added, renamed, moved and deleted on the computer.
  const canChange = useCanChangeFiles();
  // In the iPhone app: which books are on the phone, and whether the computer can be reached.
  const copy = useOffline();
  const { toast } = useToast();

  const tree = useTree();
  const searching = q.trim().length > 0;
  const search = useSearchDocuments(q);
  // The saved mode wins: in Recent, ?path= stays in the URL unused, so Folders returns to that folder.
  const mode: LibraryMode = settings.libraryMode;
  const recent = mode === "recent";
  // New files and folders land in the folder being looked at; in Recent, the library's root.
  const dir = recent ? "" : path;
  const folder = tree.data ? folderAt(tree.data.root, path) : undefined;
  const recentList = useMemo(() => (tree.data ? recentFiles(tree.data.root) : []), [tree.data]);

  // Typing goes into ?q= after a pause; the folder stays in the URL for when the search is cleared.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const value = draft.trim();
      if (value === q.trim()) return;
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set("q", value);
          else next.delete("q");
          return next;
        },
        { replace: true },
      );
    }, 250);
    return () => window.clearTimeout(t);
  }, [draft, q, setParams]);

  const goTo = useCallback(
    (next: string) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (next) p.set("path", next);
          else p.delete("path");
          p.delete("q");
          return p;
        },
        { replace: false },
      );
      setDraft("");
    },
    [setParams],
  );

  // Dropping files anywhere on the page adds them to the folder being looked at.
  const onDropFiles = useCallback((files: File[]) => canChange && setDialog({ kind: "add", files }), [canChange]);
  const dragging = useFileDrop(onDropFiles) && canChange;

  // The toolbar's Upload button: the system file picker, then the Add dialog shows each file's progress.
  const uploadRef = useRef<HTMLInputElement>(null);
  const pickFiles = useCallback(() => uploadRef.current?.click(), []);

  // Show in Finder: the backend opens the file manager on this computer. Not in preview mode, which has no disk.
  const canReveal = canChange && api.mode === "http";
  const reveal = useCallback(
    (rel: string) => void api.revealPath(rel).catch(() => toast({ message: "Couldn't open that in the file manager." })),
    [toast],
  );

  // Keys a file manager answers to: "/" searches, Backspace goes up a folder.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || menu || dialog) return;
      if (e.key === "/" && !isTyping(e.target)) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Backspace" && !isTyping(e.target) && path && !searching && !recent) {
        e.preventDefault();
        goTo(parentOf(path));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu, dialog, path, searching, recent, goTo]);

  useEffect(() => {
    document.title = path && !recent ? `${path.split("/").pop()} · Pager` : "Pager";
    return () => {
      document.title = "Pager";
    };
  }, [path, recent]);

  const setMode = useCallback((libraryMode: LibraryMode) => updateSettings({ libraryMode }), []);

  const closeMenu = useCallback(() => setMenu(null), []);

  const backgroundItems = useMemo<MenuEntry[]>(
    () => [
      ...(canChange
        ? ([
            { id: "add", label: "Add a book…", icon: Plus, onSelect: () => setDialog({ kind: "add", files: [] }) },
            { id: "newFile", label: "New file…", icon: FilePlus2, onSelect: () => setDialog({ kind: "newFile" }) },
            { id: "newFolder", label: "New folder…", icon: FolderPlus, onSelect: () => setDialog({ kind: "newFolder" }) },
            "separator",
          ] satisfies MenuEntry[])
        : []),
      ...(canReveal ? ([{ id: "reveal", label: revealLabel(), icon: FolderSearch, onSelect: () => reveal(dir) }, "separator"] satisfies MenuEntry[]) : []),
      { id: "compact", label: "Compact view", icon: Rows3, checked: settings.libraryView === "compact", onSelect: () => updateSettings({ libraryView: "compact" }) },
      { id: "detailed", label: "Detailed view", icon: LayoutGrid, checked: settings.libraryView === "detailed", onSelect: () => updateSettings({ libraryView: "detailed" }) },
    ],
    [settings.libraryView, canChange, canReveal, reveal, dir],
  );

  const sayAway = useCallback(
    () => toast({ message: "Not on this iPhone. Download it when your computer can be reached." }),
    [toast],
  );

  const openTarget = useCallback(
    (target: Target) => {
      if (target.kind === "folder") goTo(target.path);
      else if (target.file.doc && !canOpen(copy, target.file.doc.id)) sayAway();
      else if (target.file.doc) {
        markTransition("push");
        navigate(readHref(target.file.doc), { viewTransition: true });
      }
    },
    [goTo, navigate, copy, sayAway],
  );

  // Download and Remove download: only in the iPhone app, and only for a book that was read in.
  const downloadItems = useCallback(
    (target: Target): MenuEntry[] => {
      const doc = target.kind === "file" ? target.file.doc : undefined;
      if (!offline || !copy.available || !doc) return [];
      if (keptState(copy, doc.id)) {
        return [
          {
            id: "removeDownload",
            label: "Remove download",
            icon: CircleX,
            onSelect: () => void offline!.removeDownload(doc.id).catch(() => toast({ message: `Couldn't remove “${doc.title}” from this iPhone.` })),
          },
        ];
      }
      return [
        {
          id: "download",
          label: "Download",
          icon: ArrowDownToLine,
          disabled: copy.online === false || Boolean(copy.downloads[doc.id]),
          onSelect: () =>
            void offline!
              .download(doc.id)
              .catch(() => toast({ message: `Couldn't download “${doc.title}”. Try again when your computer can be reached.` })),
        },
      ];
    },
    [copy, toast],
  );

  const itemsFor = useCallback(
    (target: Target): MenuEntry[] => [
      {
        id: "open",
        label: "Open",
        icon: target.kind === "folder" ? FolderOpen : BookOpen,
        onSelect: () => openTarget(target),
        disabled: target.kind === "file" && (!target.file.doc || !canOpen(copy, target.file.doc.id)),
      },
      ...downloadItems(target),
      ...(canReveal ? ([{ id: "reveal", label: revealLabel(), icon: FolderSearch, onSelect: () => reveal(target.path) }] satisfies MenuEntry[]) : []),
      ...(canChange
        ? ([
            { id: "rename", label: "Rename…", icon: PencilLine, hint: "F2", onSelect: () => setDialog({ kind: "rename", target }) },
            { id: "move", label: "Move to…", icon: ArrowRightToLine, onSelect: () => setDialog({ kind: "move", target }) },
            "separator",
            { id: "delete", label: "Delete…", icon: Trash2, hint: "Del", danger: true, onSelect: () => setDialog({ kind: "delete", target }) },
          ] satisfies MenuEntry[])
        : []),
    ],
    [openTarget, canChange, canReveal, reveal, copy, downloadItems],
  );

  const onCommand = useCallback(
    (command: ItemCommand, target: Target, at?: Point) => {
      if (command === "open") openTarget(target);
      else if (command === "away") sayAway();
      else if (command === "rename") canChange && setDialog({ kind: "rename", target });
      else if (command === "delete") canChange && setDialog({ kind: "delete", target });
      else if (at) setMenu({ ...menuHeading(target), at, items: itemsFor(target) });
    },
    [openTarget, itemsFor, canChange, sayAway],
  );

  // The background menu acts on the folder being looked at: named when it isn't the root.
  const openBackgroundMenu = (at: Point) => {
    const inFolder = !recent && path ? path.split("/").pop() : undefined;
    setMenu({ label: "Library", ...(inFolder ? { subtitle: inFolder } : {}), at, items: backgroundItems });
  };

  const emptyActions = canChange && (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="primary" icon={Plus} onClick={() => setDialog({ kind: "add", files: [] })}>
        Add a book
      </Button>
      <Button variant="secondary" icon={FilePlus2} onClick={() => setDialog({ kind: "newFile" })}>
        New file
      </Button>
      <Button variant="secondary" icon={FolderPlus} onClick={() => setDialog({ kind: "newFolder" })}>
        New folder
      </Button>
    </div>
  );

  const dialogTarget = dialog && "target" in dialog ? dialog.target : null;

  return (
    <WideColumn className="pb-10">
      <PageHeader title="Library" hideTitleOnDesktop />
      <OfflineLine className="px-4 pt-3 md:px-3" />
      <LibraryToolbar
        q={draft}
        onQ={setDraft}
        view={settings.libraryView}
        onView={(view) => updateSettings({ libraryView: view })}
        sort={settings.librarySort}
        onSort={(sort) => updateSettings({ librarySort: sort })}
        mode={mode}
        onMode={setMode}
        searchRef={searchRef}
        onUpload={canChange ? pickFiles : undefined}
        onReveal={canReveal ? () => reveal(dir) : undefined}
      />
      {canChange && (
        <input
          ref={uploadRef}
          type="file"
          multiple
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) setDialog({ kind: "add", files });
          }}
        />
      )}

      {searching ? (
        <SearchResults q={q} results={search.data} isPending={search.isPending} error={search.error} onRetry={() => void search.refetch()} />
      ) : tree.error ? (
        <ServiceError error={tree.error} onRetry={() => void tree.refetch()} />
      ) : tree.isPending ? (
        <>
          {!recent && <Breadcrumbs path={path} onNavigate={goTo} />}
          <FolderSkeleton view={settings.libraryView} />
        </>
      ) : recent ? (
        <RecentView
          files={recentList}
          view={settings.libraryView}
          onCommand={onCommand}
          onBackgroundMenu={openBackgroundMenu}
          onBrowse={() => setMode("folders")}
        />
      ) : !folder ? (
        <EmptyState
          icon={FolderX}
          title="This folder is gone"
          action={
            <Button variant="secondary" onClick={() => goTo("")}>
              Back to the library
            </Button>
          }
        >
          It may have been renamed or moved outside Pager.
        </EmptyState>
      ) : (
        <>
          <Breadcrumbs path={path} onNavigate={goTo} trailing={describeFolder(folder)} />
          <FolderView
            folder={folder}
            view={settings.libraryView}
            sort={settings.librarySort}
            onCommand={onCommand}
            onBackgroundMenu={openBackgroundMenu}
            emptyActions={emptyActions}
            readOnly={!canChange}
          />
        </>
      )}

      {menu && <ContextMenu {...menu} onClose={closeMenu} />}

      {canChange && (
        <>
          <AddBookDialog
            open={dialog?.kind === "add"}
            onClose={() => setDialog(null)}
            dir={dir}
            pendingFiles={dialog?.kind === "add" ? dialog.files : []}
            onPendingTaken={() => setDialog((d) => (d?.kind === "add" ? { kind: "add", files: [] } : d))}
          />
          <NewFileDialog open={dialog?.kind === "newFile"} dir={dir} onClose={() => setDialog(null)} />
          <NewFolderDialog open={dialog?.kind === "newFolder"} dir={dir} onClose={() => setDialog(null)} />
          <RenameDialog open={dialog?.kind === "rename"} target={dialogTarget} onClose={() => setDialog(null)} />
          <MoveDialog open={dialog?.kind === "move"} target={dialogTarget} root={tree.data?.root} onClose={() => setDialog(null)} />
          <DeleteDialog open={dialog?.kind === "delete"} target={dialogTarget} onClose={() => setDialog(null)} />
        </>
      )}

      {dragging && dialog?.kind !== "add" && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-scrim">
          <div className="rounded-md bg-elevated px-6 py-4 text-[15px] font-semibold elevation">
            Drop to add to {dir ? `“${dir.split("/").pop()}”` : "your library"}
          </div>
        </div>
      )}
    </WideColumn>
  );
}
