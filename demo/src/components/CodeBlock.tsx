import { useEffect, useRef, useState } from 'react';

export interface CodeBlockProps {
  code: string;
  filename?: string;
}

/** Lightweight code block with a clipboard copy button. */
export function CodeBlock({ code, filename = 'Example' }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API can be blocked in insecure contexts; silently ignore.
    }
  };

  return (
    <div className="codeblock">
      <div className="codeblock-head">
        <span>{filename}</span>
        <button type="button" onClick={() => void handleCopy()}>
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}
