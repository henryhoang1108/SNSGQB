import { useEffect, useState } from "react";
import { AppTextInput } from "@/components/ui";
import type { Proposal } from "./proposal.model";

export function ProposalFields({ draft, disabled, titleError, onEdit, showSource = true }: {
  draft: Proposal; disabled: boolean; titleError?: string;
  onEdit: (edit: (draft: Proposal) => Proposal) => void;
  showSource?: boolean;
}) {
  return <>
    <AppTextInput label="Tiêu đề phiên *" value={draft.title} editable={!disabled} error={titleError} onChangeText={title => onEdit(d => ({ ...d, title }))} />
    <AppTextInput label="Mô tả phiên" multiline value={draft.content} editable={!disabled} onChangeText={content => onEdit(d => ({ ...d, content }))} />
    {showSource && <AppTextInput label="Nguồn tài liệu (tùy chọn)" value={draft.source_url} autoCapitalize="none" editable={!disabled} onChangeText={source_url => onEdit(d => ({ ...d, source_url }))} />}
  </>;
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
