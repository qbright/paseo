import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import Folder from "lucide-react-native/icons/folder";
import HardDrive from "lucide-react-native/icons/hard-drive";
import Home from "lucide-react-native/icons/house";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { Button } from "@/components/ui/button";
import { FormTextInput } from "@/components/ui/form-field";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ToolbarButton } from "@/components/ui/pane-content-toolbar";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ScrollView } from "@/components/ui/scroll-view";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import type { Theme } from "@/styles/theme";
import { directoryRoot, joinDirectoryPath, parentDirectory } from "@/utils/directory-path";

interface HostDirectoryBrowserSheetProps {
  hostId: string;
  hostLabel: string;
  initialPath?: string;
  title: string;
  selectLabel: string;
  onClose: () => void;
  onSelect: (path: string) => void;
}

interface BrowserDirectory {
  name: string;
  path: string;
}

const SNAP_POINTS = ["92%"];
const DESKTOP_HEIGHT = 620;
const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);
const foregroundMutedColorMapping = (theme: Theme) => ({
  color: theme.colors.foregroundMuted,
});

function DirectoryRow({
  directory,
  showBorder,
  onNavigate,
}: {
  directory: BrowserDirectory;
  showBorder: boolean;
  onNavigate: (path: string) => void;
}) {
  const handlePress = useCallback(() => onNavigate(directory.path), [directory.path, onNavigate]);
  return (
    <PressHighlight
      onPress={handlePress}
      style={[styles.row, showBorder && styles.rowBorder]}
      highlightStyle={styles.rowActive}
      testID={`host-directory-browser-folder-${encodeURIComponent(directory.path)}`}
    >
      <Folder size={16} />
      <Text style={styles.rowText} numberOfLines={1}>
        {directory.name}
      </Text>
    </PressHighlight>
  );
}

/** Browses folders on the selected daemon, so remote hosts choose paths on their own filesystem. */
export function HostDirectoryBrowserSheet({
  hostId,
  hostLabel,
  initialPath = "~",
  title,
  selectLabel,
  onClose,
  onSelect,
}: HostDirectoryBrowserSheetProps) {
  const client = useHostRuntimeClient(hostId);
  const [pathInput, setPathInput] = useState(initialPath);
  const [path, setPath] = useState(initialPath);
  const [directories, setDirectories] = useState<BrowserDirectory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!client) {
      setDirectories([]);
      setLoading(false);
      setError("Host is unavailable");
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError(null);
    void (async () => {
      try {
        const directory = await client.listDirectory(path, ".");
        if (!active) return;
        setDirectories(
          directory.entries
            .filter((entry) => entry.kind === "directory")
            .map((entry) => ({ name: entry.name, path: joinDirectoryPath(path, entry.name) }))
            .sort((left, right) => left.name.localeCompare(right.name)),
        );
      } catch (cause: unknown) {
        if (!active) return;
        setDirectories([]);
        setError(
          cause instanceof Error && cause.message ? cause.message : "Unable to list folders",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [client, path, reloadToken]);

  const navigate = useCallback((nextPath: string) => {
    const trimmed = nextPath.trim();
    if (!trimmed) return;
    setPathInput(trimmed);
    setPath(trimmed);
    setReloadToken((token) => token + 1);
  }, []);

  const parent = useMemo(() => parentDirectory(path), [path]);
  const root = useMemo(() => directoryRoot(path), [path]);
  const handleParent = useCallback(() => {
    if (parent) navigate(parent);
  }, [navigate, parent]);
  const handlePathSubmit = useCallback(() => navigate(pathInput), [navigate, pathInput]);
  const handleHome = useCallback(() => navigate("~"), [navigate]);
  const handleRoot = useCallback(() => {
    if (root) navigate(root);
  }, [navigate, root]);
  const handleRetry = useCallback(() => setReloadToken((token) => token + 1), []);
  const handleSelect = useCallback(() => onSelect(path), [onSelect, path]);
  const header = useMemo(() => ({ title, subtitle: hostLabel }), [hostLabel, title]);

  const footer = useMemo(
    () => (
      <>
        <Button variant="secondary" onPress={onClose}>
          Cancel
        </Button>
        <Button onPress={handleSelect} disabled={loading || error !== null}>
          {selectLabel}
        </Button>
      </>
    ),
    [error, handleSelect, loading, onClose, selectLabel],
  );

  let content: ReactNode;
  if (loading) {
    content = (
      <View style={styles.notice}>
        <ThemedLoadingSpinner size="small" uniProps={foregroundMutedColorMapping} />
        <Text style={styles.noticeText}>Loading folders…</Text>
      </View>
    );
  } else if (error) {
    content = (
      <View style={styles.notice}>
        <Text style={styles.errorText}>{error}</Text>
        <Button variant="secondary" onPress={handleRetry}>
          Retry
        </Button>
      </View>
    );
  } else {
    content = (
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.listCard}>
          {directories.length > 0 ? (
            directories.map((directory, index) => (
              <DirectoryRow
                key={directory.path}
                directory={directory}
                showBorder={index > 0}
                onNavigate={navigate}
              />
            ))
          ) : (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>No subfolders.</Text>
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  return (
    <AdaptiveModalSheet
      visible
      onClose={onClose}
      header={header}
      footer={footer}
      snapPoints={SNAP_POINTS}
      desktopHeight={DESKTOP_HEIGHT}
      scrollable={false}
      contentStyle={styles.content}
      testID="host-directory-browser"
    >
      <View style={styles.pathRow}>
        <ToolbarButton
          label="Parent folder"
          disabled={!parent || loading}
          onPress={handleParent}
          testID="host-directory-browser-up"
        >
          <ArrowUp size={16} />
        </ToolbarButton>
        <FormTextInput
          initialValue={pathInput}
          resetKey={path}
          onChangeText={setPathInput}
          onSubmitEditing={handlePathSubmit}
          accessibilityLabel="Folder path"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          testID="host-directory-browser-path"
        />
        <ToolbarButton
          label="Home folder"
          disabled={loading || path === "~"}
          onPress={handleHome}
          testID="host-directory-browser-home"
        >
          <Home size={16} />
        </ToolbarButton>
        {root ? (
          <ToolbarButton
            label="Filesystem root"
            disabled={loading || path === root}
            onPress={handleRoot}
            testID="host-directory-browser-root"
          >
            <HardDrive size={16} />
          </ToolbarButton>
        ) : null}
      </View>

      <View style={styles.listFrame}>{content}</View>
    </AdaptiveModalSheet>
  );
}

const styles = StyleSheet.create((theme) => ({
  content: {
    flex: 1,
    minHeight: 0,
  },
  pathRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  listFrame: {
    flex: 1,
    minHeight: 0,
  },
  listCard: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.lg,
  },
  row: {
    minHeight: 48,
    paddingHorizontal: theme.spacing[4],
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  rowActive: {
    backgroundColor: theme.colors.surface2,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
  },
  notice: {
    minHeight: 72,
    padding: theme.spacing[4],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[2],
  },
  noticeText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
  },
  errorText: {
    flex: 1,
    color: theme.colors.statusDanger,
    fontSize: theme.fontSize.base,
  },
}));
