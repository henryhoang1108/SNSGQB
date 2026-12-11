import { useEffect, useRef, useState } from "react";
import { useIsFocused } from "expo-router";
import { Text, View } from "react-native";
import { AppButton, Feedback } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { cancelLectureUpload, pickLectureUpload, uploadLectureVideo, type LectureUpload } from "./lecture-upload";
import type { Media } from "./model";
import { socialError } from "./service";
import { confirmAction } from "@/utils/confirm";

export function LectureVideoPicker({ owner, disabled, hasVideo, onPending, onReady }: {
  owner: string; disabled: boolean; hasVideo: boolean; onPending: (pending: boolean) => void; onReady: (video: Media) => void;
}) {
  const { colors } = useAppTheme();
  const focused = useIsFocused();
  const active = useRef(focused);
  const mounted = useRef(true);
  active.current = focused;
  const controller = useRef<AbortController | null>(null);
  const draft = useRef<LectureUpload | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const current = () => mounted.current && active.current && questionBankScope() === owner;

  useEffect(() => {
    mounted.current = true;
    const unsubscribe = useAuthStore.subscribe(() => {
      if (questionBankScope() !== owner) controller.current?.abort();
    });
    return () => {
      mounted.current = false;
      controller.current?.abort();
      unsubscribe();
      if (draft.current && owner === questionBankScope()) void cancelLectureUpload(owner, draft.current.id).catch(() => {});
    };
  }, [owner]);
  useEffect(() => {
    if (!focused) controller.current?.abort();
  }, [focused]);

  const run = async (discard = false) => {
    if (controller.current || disabled || !current()) return;
    const operation = new AbortController();
    controller.current = operation;
    setRunning(true); onPending(true); setError(null); setProgress("");
    try {
      if (discard && draft.current) {
        await cancelLectureUpload(owner, draft.current.id);
        draft.current = null;
      } else {
        draft.current ??= await pickLectureUpload(owner, operation.signal);
        if (!draft.current || operation.signal.aborted || !current()) return;
        const video = await uploadLectureVideo(owner, draft.current, operation.signal, (done, total) => {
          if (current()) setProgress(`Đã tải ${done}/${total} phần`);
        });
        if (current() && !operation.signal.aborted) {
          draft.current = null;
          onReady(video);
        }
      }
    } catch (failure) {
      if (current() && !operation.signal.aborted) setError(socialError(failure));
    } finally {
      controller.current = null;
      if (mounted.current && questionBankScope() === owner) {
        onPending(!!draft.current); setRunning(false); setProgress("");
      }
    }
  };
  return <View style={{ gap: 8 }}>
    <AppButton icon="play" variant="secondary" disabled={disabled || running}
      title={draft.current ? "Tiếp tục tải video" : hasVideo ? "Thay video bài giảng" : "Chọn video MP4 hoặc WebM"} onPress={() => void run()} />
    {!!progress && <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>{progress}</Text>}
    {running && <AppButton title="Dừng tải" variant="ghost" onPress={() => controller.current?.abort()} />}
    {!running && draft.current && <AppButton title="Hủy phiên tải video" variant="ghost" onPress={() => confirmAction("Hủy phiên tải video?", "Phần video đã tải lên sẽ bị bỏ và phải tải lại từ đầu.", "Hủy phiên", () => void run(true))} />}
    <Feedback tone="error" message={error} />
  </View>;
}
