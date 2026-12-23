import { ExternalLink, Link2 } from 'lucide-react';
import { Fragment } from 'react';

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;

function cleanUrl(raw: string): string {
  return raw.replace(/[.,);!?]+$/, '');
}

export function extractAllUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(URL_REGEX) || [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const cleaned = cleanUrl(raw);
    if (cleaned.startsWith('https://') || cleaned.startsWith('http://')) {
      unique.add(cleaned);
    }
  }
  return Array.from(unique);
}

export function extractFirstUrl(text: string): string | null {
  return extractAllUrls(text)[0] || null;
}

export function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl;
  }
}

function formatReadablePath(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const path = decodeURIComponent(parsed.pathname || '/').replace(/\/+/g, '/');
    if (path === '/' || !path) {
      return parsed.hostname.replace(/^www\./i, '');
    }
    const lastSegment = path.split('/').filter(Boolean).pop() || path;
    const humanized = lastSegment.replace(/[-_]+/g, ' ').replace(/\.[a-z0-9]{1,6}$/i, '').trim();
    if (humanized.length >= 3) {
      return humanized.charAt(0).toUpperCase() + humanized.slice(1);
    }
    return path.slice(0, 64);
  } catch {
    return rawUrl.slice(0, 64);
  }
}

export function LinkifiedText({ text }: { text: string }) {
  const parts: { type: 'text' | 'url'; value: string }[] = [];
  let lastIndex = 0;
  const regex = new RegExp(URL_REGEX.source, 'gi');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const raw = match[0];
    const cleaned = cleanUrl(raw);
    const trailing = raw.slice(cleaned.length);
    if (start > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, start) });
    }
    if (cleaned.startsWith('https://') || cleaned.startsWith('http://')) {
      parts.push({ type: 'url', value: cleaned });
      if (trailing) {
        parts.push({ type: 'text', value: trailing });
      }
    } else {
      parts.push({ type: 'text', value: raw });
    }
    lastIndex = start + raw.length;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return (
    <>
      {parts.map((part, idx) =>
        part.type === 'url' ? (
          <a
            key={`${idx}-${part.value}`}
            href={part.value}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="underline decoration-current/40 underline-offset-2 hover:decoration-current break-all"
            style={{ color: 'var(--vc-link-blue, #34B7F1)' }}
          >
            {part.value}
          </a>
        ) : (
          <Fragment key={idx}>{part.value}</Fragment>
        ),
      )}
    </>
  );
}

export function LinkPreviewCard({ url }: { url: string }) {
  const domain = extractDomain(url);
  const title = formatReadablePath(url);
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="mt-1.5 flex items-center gap-2.5 rounded-lg border border-black/8 dark:border-white/10 bg-black/[0.04] dark:bg-black/25 px-2.5 py-2 text-left transition-colors hover:bg-black/[0.07] dark:hover:bg-black/35"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white dark:bg-[#182229] border border-black/5 dark:border-white/10">
        <img
          src={faviconUrl}
          alt={domain}
          referrerPolicy="no-referrer"
          className="h-5 w-5 object-contain"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        <Link2 className="h-4 w-4 text-[#667781] hidden" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-[#667781] dark:text-[#8696A0]">
          {domain}
        </p>
        <p className="truncate text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
          {title}
        </p>
        <p
          className="truncate text-[11px]"
          style={{ color: 'var(--vc-link-blue, #34B7F1)' }}
        >
          {url}
        </p>
      </div>
      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#667781] dark:text-[#8696A0]" />
    </a>
  );
}
