import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/auth.store";
import { readCatalogForScope, retryCatalog, useCatalogScope } from "./queries";
import { questionBankScope } from "./selection.store";
import { getManagedTopics, getSubjectTopics, saveTopic, type TopicChange } from "./topics";

function topicKey(scope: string | null, subjectId: number | null) {
  return ["question-bank", scope, "topics", subjectId] as const;
}

export function useSubjectTopics(subjectId: number | null) {
  const scope = useCatalogScope();
  return useQuery({
    queryKey: [...topicKey(scope, subjectId), "active"],
    enabled: scope != null && subjectId != null, retry: retryCatalog,
    queryFn: ({ signal }) => readCatalogForScope(scope, () => getSubjectTopics(subjectId!, signal)),
  });
}

export function useManagedTopics(subjectId: number) {
  const scope = useCatalogScope();
  const role = useAuthStore(s => s.user?.role);
  return useQuery({
    queryKey: [...topicKey(scope, subjectId), "managed"],
    enabled: scope != null && role === "LECTURER", staleTime: 0, retry: retryCatalog,
    queryFn: ({ signal }) => readCatalogForScope(scope, () => getManagedTopics(subjectId, signal)),
  });
}

export function useSaveTopic(subjectId: number) {
  const scope = useCatalogScope();
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (change: TopicChange) => readCatalogForScope(scope, () => saveTopic(subjectId, change)),
    onSettled: () => {
      if (scope && scope === questionBankScope()) {
        return client.invalidateQueries({ queryKey: topicKey(scope, subjectId) });
      }
    },
  });
}
