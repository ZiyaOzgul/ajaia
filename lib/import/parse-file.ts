import path from "node:path";
import { marked } from "marked";
import mammoth from "mammoth";
import { escapeHtml, sanitizeRichHtml } from "./sanitize";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const SUPPORTED_EXTENSIONS = [".txt", ".md", ".docx"] as const;

export class ImportValidationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = "ImportValidationError";
  }
}

export interface ParsedFileResult {
  title: string;
  html: string;
  sourceFileName: string;
}

function titleFromFileName(fileName: string): string {
  const base = path.basename(fileName, path.extname(fileName));
  const cleaned = base.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Imported Document";
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "<p></p>";

  const paragraphs = normalized.split(/\n\s*\n/);
  return paragraphs
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br />")}</p>`)
    .join("\n");
}

export async function parseUploadedFile(input: {
  fileName: string;
  byteLength: number;
  buffer: Buffer;
}): Promise<ParsedFileResult> {
  const { fileName, byteLength, buffer } = input;
  const cleanName = path.basename(fileName || "").trim();

  if (!cleanName) {
    throw new ImportValidationError("Please choose a file to import.", 400);
  }

  if (byteLength === 0 || buffer.length === 0) {
    throw new ImportValidationError("The uploaded file is empty.", 400);
  }

  if (byteLength > MAX_UPLOAD_BYTES || buffer.length > MAX_UPLOAD_BYTES) {
    throw new ImportValidationError(
      "File exceeds the 5 MB upload limit.",
      413
    );
  }

  const ext = path.extname(cleanName).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(ext as (typeof SUPPORTED_EXTENSIONS)[number])) {
    throw new ImportValidationError(
      `Unsupported file type "${ext || "unknown"}". Supported formats: .txt, .md, and .docx.`,
      400
    );
  }

  const title = titleFromFileName(cleanName);

  if (ext === ".txt") {
    const text = buffer.toString("utf-8");
    return {
      title,
      html: sanitizeRichHtml(plainTextToHtml(text)),
      sourceFileName: cleanName,
    };
  }

  if (ext === ".md") {
    const markdown = buffer.toString("utf-8");
    const parsed = marked.parse(markdown, { async: false, gfm: true });
    return {
      title,
      html: sanitizeRichHtml(typeof parsed === "string" ? parsed : ""),
      sourceFileName: cleanName,
    };
  }

  // .docx
  try {
    const result = await mammoth.convertToHtml({ buffer });
    const html = sanitizeRichHtml(result.value || "<p></p>");
    return {
      title,
      html,
      sourceFileName: cleanName,
    };
  } catch {
    throw new ImportValidationError(
      "Could not parse this .docx file. Please verify it is a valid Word document.",
      400
    );
  }
}
