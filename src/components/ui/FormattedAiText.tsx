import type { ReactNode } from "react";

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  // Match `code`, **bold**, __bold__, or *italic*
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|(?<!\*)\*(?!\s)[^*]+?(?<!\s)\*(?!\*))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="rounded bg-[#E5E5E2]/70 px-1 py-0.5 font-mono text-[11px] text-[#343A40]">
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-[#1F2328]">
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^\s*[*-]\s+/gm, "• ")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

export function FormattedAiText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);

  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-[#343A40]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        if (/^[-*_]{3,}$/.test(trimmed)) {
          return <hr key={idx} className="my-2 border-[#E5E5E2]" />;
        }

        const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          return (
            <p
              key={idx}
              className={`pt-1 font-semibold text-[#1F2328] ${level <= 2 ? "text-[13px]" : "text-xs"}`}
            >
              {renderInline(headingMatch[2], `h-${idx}`)}
            </p>
          );
        }

        const bulletMatch = line.match(/^(\s*)[*-]\s+(.+)$/);
        if (bulletMatch) {
          const indentLevel = Math.min(Math.floor(bulletMatch[1].length / 2), 2);
          return (
            <div
              key={idx}
              className={`flex items-start gap-2 ${indentLevel === 1 ? "pl-4" : indentLevel >= 2 ? "pl-8" : ""}`}
            >
              <span className="mt-0.5 select-none text-[#B8202D]">•</span>
              <span className="flex-1">{renderInline(bulletMatch[2], `ul-${idx}`)}</span>
            </div>
          );
        }

        const orderedMatch = line.match(/^(\s*)(\d+[.)])\s+(.+)$/);
        if (orderedMatch) {
          const indentLevel = Math.min(Math.floor(orderedMatch[1].length / 2), 2);
          return (
            <div
              key={idx}
              className={`flex items-start gap-2 ${indentLevel === 1 ? "pl-4" : indentLevel >= 2 ? "pl-8" : ""}`}
            >
              <span className="min-w-[1.25rem] font-mono-tabular font-medium text-[#73777D]">
                {orderedMatch[2]}
              </span>
              <span className="flex-1">{renderInline(orderedMatch[3], `ol-${idx}`)}</span>
            </div>
          );
        }

        return <p key={idx}>{renderInline(trimmed, `p-${idx}`)}</p>;
      })}
    </div>
  );
}
