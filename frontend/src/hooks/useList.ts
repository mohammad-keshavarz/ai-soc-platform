import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api, buildListParams, type ListParams } from "@/services/api";
import type { Page } from "@/services/types";

export function useList<T>(key: string, path: string, params: ListParams = {}) {
  return useQuery({
    queryKey: [key, params],
    queryFn: () => api.get<Page<T>>(path, buildListParams(params)),
    placeholderData: keepPreviousData,
  });
}

export function useDetail<T>(key: string, path: string | null, enabled = true) {
  return useQuery({
    queryKey: [key, path],
    queryFn: () => api.get<T>(path as string),
    enabled: enabled && Boolean(path),
  });
}
