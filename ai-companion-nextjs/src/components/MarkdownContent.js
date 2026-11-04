"use client";

import { Fragment } from 'react';

function renderInline(text) {
  const parts = [];
  let cursor = 0;
  const pattern = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_)/g;

  for (const match of String(text).matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push(text.slice(cursor, index));
    const token = match[0];
    if (token.startsWith('**') || token.startsWith('__')) {
      parts.push(<strong key={`strong-${index}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`')) {
      parts.push(<code key={`code-${index}`}>{token.slice(1, -1)}</code>);
    } else {
      parts.push(<em key={`em-${index}`}>{token.slice(1, -1)}</em>);
    }
    cursor = index + token.length;
  }

  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts.length ? parts : [text];
}

function renderParagraph(lines, key) {
  return (
    <p key={key}>
      {lines.map((line, index) => (
        <Fragment key={`${key}-${index}`}>
          {index > 0 && <br />}
          {renderInline(line)}
        </Fragment>
      ))}
    </p>
  );
}

export default function MarkdownContent({ content = '' }) {
  const blocks = String(content).replace(/\r\n?/g, '\n').split(/\n\s*\n/).filter(Boolean);

  return (
    <div className="markdownContent">
      {blocks.map((block, blockIndex) => {
        const lines = block.split('\n');
        const heading = lines.length === 1 && lines[0].match(/^(#{1,3})\s+(.+)$/);
        if (heading) {
          const Heading = `h${heading[1].length}`;
          return <Heading key={blockIndex}>{renderInline(heading[2])}</Heading>;
        }

        if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
          return (
            <ul key={blockIndex}>
              {lines.map((line, index) => <li key={index}>{renderInline(line.replace(/^\s*[-*]\s+/, ''))}</li>)}
            </ul>
          );
        }

        if (lines.every((line) => /^\s*\d+[.)]\s+/.test(line))) {
          return (
            <ol key={blockIndex}>
              {lines.map((line, index) => <li key={index}>{renderInline(line.replace(/^\s*\d+[.)]\s+/, ''))}</li>)}
            </ol>
          );
        }

        if (lines.every((line) => /^\s*>/.test(line))) {
          return <blockquote key={blockIndex}>{renderParagraph(lines.map((line) => line.replace(/^\s*>\s?/, '')), `quote-${blockIndex}`)}</blockquote>;
        }

        return renderParagraph(lines, blockIndex);
      })}
    </div>
  );
}
