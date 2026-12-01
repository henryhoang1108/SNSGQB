import { useEffect, useState } from "react";
import { AppCard, AppTextInput } from "@/components/ui";
import { ProposalSection } from "./ProposalHeading";
import type { Proposal } from "./proposal.model";

export function ProposalFields({ draft, disabled, titleError, onEdit, sourceLabel }: {
  draft: Proposal; disabled: boolean; titleError?: string;
  onEdit: (edit: (draft: Proposal) => Proposal) => void;
  sourceLabel?: string;
}) {
  return <AppCard style={{ padding: 18, gap: 18 }}>
    <ProposalSection title="Thông tin phiên" icon="exam" />
    <AppTextInput label="Tiêu đề phiên *" placeholder="Tên chủ đề hoặc nội dung ôn tập" value={draft.title} editable={!disabled} error={titleError} onChangeText={title => onEdit(d => ({ ...d, title }))} />
    <AppTextInput label="Mô tả phiên" placeholder="Nội dung chính của bộ câu hỏi…" style={{ minHeight: 90 }} multiline value={draft.content} editable={!disabled} onChangeText={content => onEdit(d => ({ ...d, content }))} />
    <AppTextInput label={sourceLabel ?? "Nguồn tài liệu (tùy chọn)"} placeholder="Đường dẫn tài liệu tham khảo"
      value={draft.source_url} autoCapitalize="none" editable={!disabled} onChangeText={source_url => onEdit(d => ({ ...d, source_url }))} />
  </AppCard>;
}

export function ConfidenceInput({ value, disabled, error, onChange }: {
  value: number; disabled: boolean; error?: string; onChange: (value: number) => void;
}) {
  // Keep intermediate decimal input ("3." / "3,") intact while editing.
  const [input, setInput] = useState(Number.isNaN(value) ? "" : String(value));
  useEffect(() => {
    const parsed = input.trim() ? Number(input.replace(",", ".")) : NaN;
    if (!Object.is(parsed, value)) setInput(Number.isNaN(value) ? "" : String(value));
  }, [value]);
  return <AppTextInput label="Độ tự tin * (0–4, cho phép số thập phân)" keyboardType="decimal-pad"
    value={input} error={error} editable={!disabled} onChangeText={text => {
      setInput(text); onChange(text.trim() ? Number(text.replace(",", ".")) : NaN);
    }} />;
}
