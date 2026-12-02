import { useMemo } from "react";

import { useFetchQuery } from "@/data/query";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

const SEARCH_DEBOUNCE_MS = 250;
const EMPTY_PATHS: string[] = [];

export interface HostDirectorySearchResult {
  items: string[];
  error: string | null;
  pending: boolean;
}

/** Search directories on a host, keeping the last settled result while a new query runs. */
export function useHostDirectorySearch(input: {
  hostId: string | null;
  query: string;
  enabled: boolean;
}): HostDirectorySearchResult {
  const client = useHostRuntimeClient(input.hostId ?? "");
  const debouncedQuery = useDebouncedValue(input.query, SEARCH_DEBOUNCE_MS);
  const enabled = Boolean(client && input.enabled);
  const search = useFetchQuery({
    queryKey: ["host-directory-search", input.hostId, debouncedQuery],
    queryFn: async () => {
      if (!client) throw new Error("Host is unavailable");
      const payload = await client.getDirectorySuggestions({
        query: debouncedQuery,
        includeDirectories: true,
        includeFiles: false,
        // Additional directories are chosen by their final path segment. Exact suffix
        // matching avoids returning every descendant of a matching clone and lets the
        // host search continue far enough to find same-named directories in other roots.
        matchMode: "suffix",
        limit: 30,
      });
      return {
        hostId: input.hostId,
        query: debouncedQuery,
        items:
          payload.entries?.flatMap((entry) => (entry.kind === "directory" ? [entry.path] : [])) ??
          EMPTY_PATHS,
        error: payload.error ?? null,
      };
    },
    enabled,
    dataShape: "list",
    retry: false,
    staleTimeMs: 15_000,
  });

  return useMemo(() => {
    const data = search.data;
    if (!enabled) return { items: EMPTY_PATHS, error: null, pending: false };
    if (search.isError) {
      return { items: EMPTY_PATHS, error: "Unable to search folders", pending: false };
    }
    if (!data || data.hostId !== input.hostId || data.query !== debouncedQuery) {
      return { items: EMPTY_PATHS, error: null, pending: true };
    }
    return {
      items: data.items,
      error: data.error,
      pending: input.query.trim() !== debouncedQuery || search.isFetching,
    };
  }, [
    debouncedQuery,
    enabled,
    input.hostId,
    input.query,
    search.data,
    search.isError,
    search.isFetching,
  ]);
}
