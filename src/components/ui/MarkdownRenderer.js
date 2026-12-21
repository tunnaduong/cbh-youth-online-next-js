"use client";

import React from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import { safeLinkHref } from "@/utils/externalLink";
import { sanitizeIframeSrc } from "@/utils/htmlSanitizer";

const MarkdownRenderer = ({ content, className = "" }) => {
  if (!content || content.trim() === "") {
    return (
      <div className="text-gray-400 text-center py-8">
        Không có nội dung để xem trước
      </div>
    );
  }

  // Process content to extract allowlisted iframe src URLs safely (no raw HTML injection)
  const processContent = (markdown) => {
    let processedContent = markdown;

    const iframeRegex = /<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>[\s\S]*?<\/iframe>/gis;
    const iframeSrcs = [];
    let match;

    while ((match = iframeRegex.exec(markdown)) !== null) {
      const rawSrc = match[1] || match[2] || "";
      const safeSrc = sanitizeIframeSrc(rawSrc);
      if (safeSrc) {
        iframeSrcs.push(safeSrc);
      }
    }

    // Remove raw iframe tags from markdown before passing to ReactMarkdown
    processedContent = markdown.replace(/<iframe\b[\s\S]*?<\/iframe>/gis, "");

    return { processedContent, iframeSrcs };
  };

  // Best-effort hashtag + @mention highlighting for the composer preview.
  // Skips fenced/inline code blocks so "#123" or "@user" inside code isn't touched.
  const linkifyHashtagsInMarkdown = (markdown) => {
    const codeSplitRegex = /(```[\s\S]*?```|`[^`\n]*`)/g;
    // No lookbehind ((?<!...)): Safari only has it from 16.4, and a regex
    // literal using it is a syntax error that stops the whole chunk on
    // iOS 15. The character before is captured instead and put back.
    const hashtagRegex = /(^|[^\w&])#([\p{L}\p{N}_]+)/gu;
    const mentionRegex = /(^|[^[\w])@([\w.-]{2,})/g;

    return markdown
      .split(codeSplitRegex)
      .map((segment, index) => {
        // Odd indices are the captured code segments - leave them untouched.
        if (index % 2 === 1) return segment;
        return segment
          .replace(hashtagRegex, (_match, before, tag) => `${before}[#${tag}](##hashtag:${tag})`)
          .replace(mentionRegex, (_match, before, username) => `${before}[@${username}](##mention:${username})`);
      })
      .join("");
  };

  const { processedContent: iframeStrippedContent, iframeSrcs } =
    processContent(content);
  const processedContent = linkifyHashtagsInMarkdown(iframeStrippedContent);

  return (
    <div className={`markdown-preview prose dark:prose-invert ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          a: ({ node, href, children, ...props }) => {
            if (typeof href === "string" && href.startsWith("##hashtag:")) {
              return (
                <span className="text-blue-600 dark:text-blue-400 font-medium">
                  {children}
                </span>
              );
            }
            if (typeof href === "string" && href.startsWith("##mention:")) {
              const username = href.slice("##mention:".length);
              if (username.toLowerCase() === "all") {
                return (
                  <span className="text-[#319527] dark:text-[#6bcf60] font-medium">
                    {children}
                  </span>
                );
              }
              return (
                <Link
                  href={`/${username}`}
                  className="text-[#319527] dark:text-[#6bcf60] font-medium underline underline-offset-2 hover:opacity-75"
                >
                  {children}
                </Link>
              );
            }
            // Outbound links go through the /link interstitial so the reader
            // sees where they're actually headed before leaving the site.
            return (
              <a
                {...props}
                href={safeLinkHref(href)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {children}
              </a>
            );
          },
          code: ({
            node,
            inline,
            className: codeClassName,
            children,
            ...props
          }) => {
            if (inline) {
              return (
                <code
                  className="bg-gray-100 dark:bg-gray-700 px-1 py-0.5 rounded text-sm font-mono"
                  {...props}
                >
                  {children}
                </code>
              );
            }
            return (
              <code className={`${codeClassName || ""} `} {...props}>
                {children}
              </code>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-gray-300 dark:border-gray-600 pl-4 py-2 bg-gray-50 dark:bg-gray-800 italic">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto max-w-full w-full">
              <table className="min-w-full border-collapse border border-gray-300 dark:border-gray-600">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-gray-300 dark:border-gray-600 px-4 py-2 bg-gray-100 dark:bg-gray-700 font-semibold text-left">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-gray-300 dark:border-gray-600 px-4 py-2">
              {children}
            </td>
          ),
        }}
      >
        {processedContent}
      </ReactMarkdown>

      {/* Render whitelisted iframes cleanly without raw HTML injection */}
      {iframeSrcs.length > 0 && (
        <div className="mt-4">
          {iframeSrcs.map((safeSrc, index) => (
            <div key={index} className="my-4 responsive-iframe-container">
              <iframe
                src={safeSrc}
                title={`Embedded media ${index + 1}`}
                loading="lazy"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MarkdownRenderer;
