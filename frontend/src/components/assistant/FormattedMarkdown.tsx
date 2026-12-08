import React from 'react';

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#174D3A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2 && !part.startsWith('**')) {
      return (
        <em key={idx} className="italic text-[#20352B]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#E8EFE5] px-1.5 py-0.5 font-mono text-[11px] text-[#174D3A]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isNumericCell(val: string): boolean {
  return /^[+-]?[₹$]?\s*[\d,]+(?:\.\d+)?%?(\s*(?:Cr|days?|pts|MW|km))?$/i.test(val.trim());
}

export const FormattedMarkdown: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <pre
          key={`code-${i}`}
          className="overflow-x-auto rounded-lg border border-[#E2E8DE] bg-[#F8F8F2] p-3 font-mono text-[11px] text-[#20352B]"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Setext-style headings: Title followed by ===== or -----
    if (i + 1 < lines.length && /^(=+|-{3,})$/.test(lines[i + 1].trim()) && !trimmed.includes('|')) {
      const isMajor = lines[i + 1].trim().startsWith('=');
      const cleanTitle = trimmed.replace(/^\*\*(.+)\*\*$/, '$1');
      blocks.push(
        isMajor ? (
          <h3
            key={`sh-${i}`}
            className="text-sm font-bold text-[#174D3A] border-b border-[#E2E8DE] pb-1.5 mt-1 first:mt-0"
          >
            {renderInline(cleanTitle)}
          </h3>
        ) : (
          <h4 key={`sh-${i}`} className="text-[13px] font-bold text-[#174D3A] mt-2 first:mt-0">
            {renderInline(cleanTitle)}
          </h4>
        )
      );
      i += 2;
      continue;
    }

    // GFM Tables: | col | col | followed by | --- | --- |
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && !isTableSeparator(lines[i])) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-lg border border-[#E2E8DE] bg-white"
        >
          <table className="min-w-full border-collapse text-left text-[11px]">
            <thead className="bg-[#E8EFE5] text-[#174D3A]">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="border-b border-[#E2E8DE] px-3 py-2 font-semibold whitespace-nowrap"
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8DE]">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-[#F8F8F2]/70' : 'bg-white'}>
                  {headers.map((_, cIdx) => {
                    const cell = row[cIdx] ?? '';
                    const numeric = isNumericCell(cell);
                    return (
                      <td
                        key={cIdx}
                        className={`px-3 py-2 text-[#20352B] align-top ${
                          numeric ? 'font-mono tabular-nums whitespace-nowrap' : ''
                        }`}
                      >
                        {renderInline(cell)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // ATX Headings (# through ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2].replace(/\s+#+\s*$/, '');
      if (level <= 2) {
        blocks.push(
          <h3 key={`h-${i}`} className="text-[13px] font-bold text-[#174D3A] mt-2.5 first:mt-0">
            {renderInline(content)}
          </h3>
        );
      } else {
        blocks.push(
          <h4 key={`h-${i}`} className="text-xs font-bold text-[#174D3A] mt-2 first:mt-0">
            {renderInline(content)}
          </h4>
        );
      }
      i += 1;
      continue;
    }

    // Blockquotes (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="rounded-md border-l-2 border-[#477E60] bg-[#F8F8F2] px-3 py-2 text-[11px] text-[#20352B]"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>
      );
      continue;
    }

    // Bullet lists (including indented sub-bullets with * / - / + / •)
    if (/^\s*[-*+•]\s+/.test(line)) {
      const items: { text: string; nested: boolean }[] = [];
      while (i < lines.length && /^\s*[-*+•]\s+/.test(lines[i])) {
        const rawLine = lines[i];
        const nested = /^\s{2,}/.test(rawLine);
        items.push({
          text: rawLine.trim().replace(/^[-*+•]\s+/, ''),
          nested,
        });
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-4 space-y-1">
          {items.map((item, idx) => (
            <li key={idx} className={item.nested ? 'ml-4 list-[circle] text-[#718276]' : ''}>
              {renderInline(item.text)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered lists
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-4 space-y-1">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Standalone divider
    if (/^(---|===|\*\*\*)$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="border-[#E2E8DE] my-1.5" />);
      i += 1;
      continue;
    }

    // Regular paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,6}\s+|>\s?|```|[-*+•]\s+|\d+[.)]\s+|---|===|\*\*\*)/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) &&
      !(i + 1 < lines.length && /^(=+|-{3,})$/.test(lines[i + 1].trim()))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${i}`} className="leading-relaxed">
          {renderInline(paraLines.join(' '))}
        </p>
      );
    } else {
      blocks.push(
        <p key={`p-raw-${i}`} className="leading-relaxed">
          {renderInline(trimmed)}
        </p>
      );
      i += 1;
    }
  }

  return <div className="space-y-2">{blocks}</div>;
};
