/** The longer text RootsMagic keeps with a citation, such as what the record says, folded away until asked for */
export function CitationText({ label, text }: { label: string; text: string }) {
  return (
    <details className="mt-0.5 text-xs text-muted">
      <summary className="cursor-pointer hover:text-[var(--text)]">{label}</summary>
      <p className="mt-1 whitespace-pre-line border-l-2 border-line pl-2">{text}</p>
    </details>
  )
}
