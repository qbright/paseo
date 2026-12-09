import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import { Text, View, type View as ViewType } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import FolderOpen from "lucide-react-native/icons/folder-open";

import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { HostDirectoryBrowserSheet } from "@/components/host-directory-browser-sheet";
import { getIsElectronRuntime } from "@/constants/layout";
import { pickDirectory } from "@/desktop/pick-directory";
import { useHostDirectorySearch } from "@/hooks/use-host-directory-search";
import { useIsLocalDaemon } from "@/hooks/use-is-local-daemon";
import { useHosts } from "@/runtime/host-runtime";
import { shortenPath } from "@/utils/shorten-path";
import { FieldTrigger, type FieldTriggerVariant } from "./field-trigger";
import { folderIcon } from "./icons";

interface AdditionalDirectoriesControlProps {
  variant: FieldTriggerVariant;
  serverId: string;
  primaryDirectory: string | null;
  directories: string[];
  onChange: (directories: string[]) => void;
  disabled: boolean;
  restoreFocusRef?: RefObject<unknown>;
  label?: string;
  tooltip?: string;
  testID?: string;
  showLabel?: boolean;
}

function comparablePath(path: string): string {
  const folded = path.replace(/\\/gu, "/").replace(/\/+$/u, "");
  return /^[A-Za-z]:\//u.test(folded) ? folded.toLowerCase() : folded;
}

export function AdditionalDirectoriesControl({
  variant,
  serverId,
  primaryDirectory,
  directories,
  onChange,
  disabled,
  restoreFocusRef,
  label,
  tooltip,
  testID,
  showLabel = true,
}: AdditionalDirectoriesControlProps) {
  const { t } = useTranslation();
  const anchorRef = useRef<ViewType>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const hosts = useHosts();
  const isLocalDaemon = useIsLocalDaemon(serverId);
  const hostLabel = hosts.find((host) => host.serverId === serverId)?.label ?? serverId;
  const fieldLabel = label ?? t("newWorkspace.additionalDirectories.label");
  const canBrowse = Boolean(serverId);
  const search = useHostDirectorySearch({
    hostId: serverId,
    query,
    enabled: open && query.trim().length > 0,
  });

  const options = useMemo<ComboboxOption[]>(() => {
    const selected = directories.map((path) => ({
      id: path,
      label: shortenPath(path),
      description: t("newWorkspace.additionalDirectories.selected"),
      kind: "directory" as const,
    }));
    const seen = new Set(selected.map((option) => comparablePath(option.id)));
    const matches = search.items.flatMap((path) => {
      const comparable = comparablePath(path);
      if (seen.has(comparable)) return [];
      seen.add(comparable);
      return [{ id: path, label: shortenPath(path), kind: "directory" as const }];
    });
    return [...selected, ...matches];
  }, [directories, search.items, t]);

  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
      setSelectionError(null);
    }
  }, []);

  const handleOpen = useCallback(() => setOpen(true), []);

  const addDirectory = useCallback(
    (selected: string): boolean => {
      const existing = directories.find(
        (directory) => comparablePath(directory) === comparablePath(selected),
      );
      if (existing) {
        setSelectionError(null);
        return true;
      }
      if (primaryDirectory && comparablePath(primaryDirectory) === comparablePath(selected)) {
        setSelectionError(t("newWorkspace.additionalDirectories.sameAsMain"));
        return false;
      }
      onChange([...directories, selected]);
      setSelectionError(null);
      return true;
    },
    [directories, onChange, primaryDirectory, t],
  );

  const handleSelect = useCallback(
    (selected: string) => {
      const existing = directories.find(
        (directory) => comparablePath(directory) === comparablePath(selected),
      );
      if (existing) {
        onChange(directories.filter((directory) => directory !== existing));
        setSelectionError(null);
      } else {
        addDirectory(selected);
      }
      setQuery("");
    },
    [addDirectory, directories, onChange],
  );

  const handleBrowse = useCallback(() => {
    if (!canBrowse || isBrowsing) return;
    setOpen(false);
    setQuery("");
    if (!getIsElectronRuntime() || !isLocalDaemon) {
      setBrowseOpen(true);
      return;
    }
    setIsBrowsing(true);
    void (async () => {
      try {
        const selected = await pickDirectory();
        if (!selected) return;
        addDirectory(selected);
        setQuery("");
      } catch {
        setSelectionError(t("newWorkspace.additionalDirectories.browseFailed"));
      } finally {
        setIsBrowsing(false);
      }
    })();
  }, [addDirectory, canBrowse, isBrowsing, isLocalDaemon, t]);

  const handleBrowseSelect = useCallback(
    (selected: string) => {
      setBrowseOpen(false);
      addDirectory(selected);
    },
    [addDirectory],
  );
  const closeBrowser = useCallback(() => setBrowseOpen(false), []);

  const value = useMemo(() => {
    if (directories.length === 0) return t("newWorkspace.additionalDirectories.none");
    if (directories.length === 1) return shortenPath(directories[0]!);
    return t("newWorkspace.additionalDirectories.count", { count: directories.length });
  }, [directories, t]);
  const emptyText =
    selectionError ??
    search.error ??
    (search.pending
      ? t("newWorkspace.additionalDirectories.searching")
      : t("newWorkspace.additionalDirectories.empty"));
  const toolbar = useMemo(
    () => (
      <View style={styles.pickerInfo}>
        <Text style={styles.primaryPath} numberOfLines={1}>
          {t("newWorkspace.additionalDirectories.mainDirectory", {
            path: primaryDirectory ? shortenPath(primaryDirectory) : "—",
          })}
        </Text>
        <Text style={selectionError ? styles.errorText : styles.hintText}>
          {selectionError ?? t("newWorkspace.additionalDirectories.hint")}
        </Text>
      </View>
    ),
    [primaryDirectory, selectionError, t],
  );

  const footer = useMemo(
    () =>
      canBrowse ? (
        <View style={styles.footer}>
          <Button
            variant="secondary"
            leftIcon={FolderOpen}
            loading={isBrowsing}
            onPress={handleBrowse}
            disabled={disabled || isBrowsing}
            style={styles.browseButton}
            testID="new-workspace-additional-directories-browse"
          >
            {t("newWorkspace.additionalDirectories.browse")}
          </Button>
        </View>
      ) : undefined,
    [canBrowse, disabled, handleBrowse, isBrowsing, t],
  );

  return (
    <>
      <FieldTrigger
        ref={anchorRef}
        variant={variant}
        label={showLabel ? fieldLabel : ""}
        accessibilityLabel={fieldLabel}
        tooltip={tooltip ?? t("newWorkspace.additionalDirectories.tooltip")}
        icon={folderIcon}
        value={value}
        onPress={handleOpen}
        disabled={disabled}
        testID={testID ?? "new-workspace-additional-directories-trigger"}
      />
      <Combobox
        options={options}
        value=""
        onSelect={handleSelect}
        searchable
        remoteSearch
        remoteSearchPending={search.pending}
        onSearchQueryChange={setQuery}
        searchPlaceholder={t("newWorkspace.additionalDirectories.searchPlaceholder")}
        title={fieldLabel}
        open={open}
        onOpenChange={handleOpenChange}
        anchorRef={anchorRef}
        restoreFocusRef={restoreFocusRef}
        desktopPlacement="bottom-start"
        desktopMinWidth={440}
        keepOpenOnSelect
        allowCustomValue
        customValuePrefix={t("newWorkspace.additionalDirectories.usePath")}
        customValueDescription={t("newWorkspace.additionalDirectories.usePathDescription")}
        customValueKind="directory"
        emptyText={emptyText}
        toolbar={toolbar}
        footer={footer}
      />
      {browseOpen ? (
        <HostDirectoryBrowserSheet
          hostId={serverId}
          hostLabel={hostLabel}
          initialPath={primaryDirectory ?? "~"}
          title={fieldLabel}
          selectLabel={t("newWorkspace.additionalDirectories.browseSelect")}
          onClose={closeBrowser}
          onSelect={handleBrowseSelect}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create((theme) => ({
  pickerInfo: {
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[2],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  primaryPath: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
  },
  hintText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  errorText: {
    color: theme.colors.destructive,
    fontSize: theme.fontSize.sm,
  },
  footer: {
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
  },
  browseButton: {
    width: "100%",
  },
}));
