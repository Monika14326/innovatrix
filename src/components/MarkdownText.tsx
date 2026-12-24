import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

interface MarkdownTextProps {
  content: string;
}

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold text-[#F1F5F9]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          className="font-mono text-[12px] text-cyan-300 bg-cyan-950/50 border border-cyan-500/20 px-1.5 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key++} className="italic text-[#CBD5E1]">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-2.5 rounded-md border border-[#1E2633] bg-[#070A0E] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#1E2633] bg-[#0E131B]">
        <span className="font-mono text-[11px] text-[#7E8DA3] lowercase">
          {language || "code"}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 text-[11px] text-[#9AA6B8] hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12px] leading-relaxed font-mono text-[#D6E1EE]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownText({ content }: MarkdownTextProps) {
  if (!content) return null;

  // Split by fenced code blocks first
  const segments = content.split(/(```[\w-]*\n[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-[13.5px] leading-[1.6] text-[#CBD5E1]">
      {segments.map((seg, segIdx) => {
        if (seg.startsWith("```") && seg.endsWith("```")) {
          const firstNewline = seg.indexOf("\n");
          const language = seg.slice(3, firstNewline).trim();
          const code = seg.slice(firstNewline + 1, -3).replace(/\n$/, "");
          return <CodeBlock key={segIdx} language={language} code={code} />;
        }

        const lines = seg.split("\n");
        const nodes: React.ReactNode[] = [];
        let listItems: React.ReactNode[] = [];
        let ordered = false;
        let blockKey = 0;

        const flushList = () => {
          if (listItems.length === 0) return;
          if (ordered) {
            nodes.push(
              <ol key={`l-${blockKey++}`} className="list-decimal pl-5 space-y-1">
                {listItems}
              </ol>
            );
          } else {
            nodes.push(
              <ul key={`l-${blockKey++}`} className="list-disc pl-5 space-y-1 marker:text-cyan-400/70">
                {listItems}
              </ul>
            );
          }
          listItems = [];
        };

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line.trim()) {
            flushList();
            continue;
          }

          const headingMatch = line.match(/^(#{1,4})\s+(.+)/);
          if (headingMatch) {
            flushList();
            nodes.push(
              <h4
                key={`h-${blockKey++}`}
                className="text-[13.5px] font-semibold text-[#F1F5F9] pt-1"
              >
                {renderInline(headingMatch[2])}
              </h4>
            );
            continue;
          }

          const ulMatch = line.match(/^\s*[-*]\s+(.+)/);
          if (ulMatch) {
            if (listItems.length > 0 && ordered) flushList();
            ordered = false;
            listItems.push(<li key={`li-${blockKey++}`}>{renderInline(ulMatch[1])}</li>);
            continue;
          }

          const olMatch = line.match(/^\s*\d+[.)]\s+(.+)/);
          if (olMatch) {
            if (listItems.length > 0 && !ordered) flushList();
            ordered = true;
            listItems.push(<li key={`li-${blockKey++}`}>{renderInline(olMatch[1])}</li>);
            continue;
          }

          flushList();
          nodes.push(
            <p key={`p-${blockKey++}`} className="text-[#CBD5E1]">
              {renderInline(line)}
            </p>
          );
        }

        flushList();
        return <React.Fragment key={segIdx}>{nodes}</React.Fragment>;
      })}
    </div>
  );
}
