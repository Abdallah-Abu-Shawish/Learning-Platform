import {
  SCANNED_PDF_MESSAGE,
  assessArabicExtractionQuality,
  classifyCurriculumPage,
  cleanExtractedBookText,
  cleanExtractedPdfText,
  inferSourceType,
  removeRepeatedHeadersFooters,
  type ArabicExtractionQuality,
  type BookExtractionStatus,
  type ExtractedBook,
  type ExtractedBookPage,
} from "@/lib/curriculum";

// Client-side extractors for Notebook and curriculum sources.
// They run in the browser so the app keeps working without a custom backend.
export type ExtractedSource = {
  title: string;
  content: string;
  source_type: "text" | "url" | "youtube" | "pdf" | "docx";
  url: string | null;
};

const YT_REGEX =
  /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/;
const URL_TIMEOUT_MS = 12000;

export function detectYouTubeId(url: string): string | null {
  const m = url.match(YT_REGEX);
  return m ? m[1] : null;
}

export async function extractFromYouTube(rawUrl: string): Promise<ExtractedSource> {
  const url = rawUrl.trim();
  const id = detectYouTubeId(url);
  if (!id) throw new Error("رابط YouTube غير صالح.");

  let title = "فيديو YouTube";
  let author = "";

  try {
    const oembed = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${id}`,
      )}&format=json`,
      { signal: AbortSignal.timeout(7000) },
    );
    if (oembed.ok) {
      const j = (await oembed.json()) as { title?: string; author_name?: string };
      title = j.title ?? title;
      author = j.author_name ?? "";
    }
  } catch {
    // Metadata is helpful, but not required.
  }

  let transcript = "";
  for (const lang of ["ar", "en"]) {
    try {
      const r = await fetch(`https://video.google.com/timedtext?lang=${lang}&v=${id}`, {
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) continue;
      const xml = await r.text();
      const text = decodeHtmlEntities(xml)
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (text.length > 50) {
        transcript = text;
        break;
      }
    } catch {
      // Browser CORS restrictions are common for YouTube transcript endpoints.
    }
  }

  const content = [
    `العنوان: ${title}`,
    author ? `بواسطة: ${author}` : "",
    `الرابط: ${url}`,
    "",
    transcript
      ? `النص المستخرج:\n${transcript}`
      : "لم يتم العثور على ترجمة نصية تلقائية لهذا الفيديو. يمكن تلخيص العنوان والرابط فقط، ولإجابات دقيقة الصق نص الفيديو أو ملاحظاتك في حقل الملاحظات.",
  ]
    .filter(Boolean)
    .join("\n");

  return { title, content, source_type: "youtube", url };
}

export async function extractFromUrl(rawUrl: string): Promise<ExtractedSource> {
  const url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) {
    throw new Error("يرجى إدخال رابط صحيح يبدأ بـ http أو https.");
  }

  try {
    const html = await fetchReadableHtml(url);
    const doc = new DOMParser().parseFromString(html, "text/html");

    doc
      .querySelectorAll("script, style, nav, footer, header, aside, form, iframe, noscript, svg")
      .forEach((node) => node.remove());

    const title =
      doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim() ||
      doc.querySelector("h1")?.textContent?.trim() ||
      doc.title ||
      "صفحة ويب";
    const root =
      doc.querySelector("main") ||
      doc.querySelector("article") ||
      doc.querySelector("[role='main']") ||
      doc.body;

    const chunks = Array.from(root.querySelectorAll("h1,h2,h3,h4,p,li,pre,code,blockquote"))
      .map((node) => readableNodeText(node))
      .filter(Boolean);

    const textContent = chunks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
    if (textContent.length < 100) {
      throw new Error("المحتوى المستخرج قصير جدًا أو الصفحة محمية.");
    }

    return {
      title,
      content: `المصدر: ${url}\n\nالمحتوى المستخرج:\n${textContent.slice(0, 50000)}`,
      source_type: "url",
      url,
    };
  } catch (error) {
    console.error("[extract:url]", error);
    throw new Error(
      "تعذّر استخراج محتوى كافٍ من هذا الرابط. قد تكون الصفحة محمية أو تمنع القراءة من المتصفح؛ انسخ النص يدويًا كبديل.",
    );
  }
}

function readableNodeText(node: Element): string {
  const tag = node.tagName.toLowerCase();
  const text = (node.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (tag === "h1") return `# ${text}`;
  if (tag === "h2") return `## ${text}`;
  if (tag === "h3" || tag === "h4") return `### ${text}`;
  if (tag === "li") return `- ${text}`;
  if (tag === "pre" || tag === "code") return `\n${text}\n`;
  if (tag === "blockquote") return `> ${text}`;
  return text;
}

async function fetchReadableHtml(url: string): Promise<string> {
  const attempts = [
    url,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    toJinaReaderUrl(url),
  ].filter(Boolean) as string[];

  for (const target of attempts) {
    try {
      const response = await fetch(target, { signal: AbortSignal.timeout(URL_TIMEOUT_MS) });
      if (!response.ok) continue;
      const text = await response.text();
      return target.includes("r.jina.ai") ? markdownToHtml(text) : text;
    } catch {
      // Try the next extraction path.
    }
  }

  throw new Error("fetch failed");
}

function toJinaReaderUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    return `https://r.jina.ai/http://${parsed.hostname}${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function markdownToHtml(markdown: string) {
  return `<article>${markdown
    .split(/\n{2,}/)
    .map((block) => {
      const escaped = block.replace(/[&<>]/g, (ch) => {
        const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
        return map[ch] ?? ch;
      });
      if (escaped.startsWith("# ")) return `<h1>${escaped.slice(2)}</h1>`;
      if (escaped.startsWith("## ")) return `<h2>${escaped.slice(3)}</h2>`;
      if (escaped.startsWith("### ")) return `<h3>${escaped.slice(4)}</h3>`;
      return `<p>${escaped.replace(/\n/g, "<br>")}</p>`;
    })
    .join("")}</article>`;
}

function decodeHtmlEntities(text: string) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
}

let _workerSrcSet = false;

async function ensurePdfjsWorker() {
  if (_workerSrcSet) return;
  const pdfjs = await import("pdfjs-dist");
  const pdfjsGlobal = pdfjs as unknown as {
    GlobalWorkerOptions: { workerSrc: string };
    version: string;
  };

  try {
    const workerMod = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")) as {
      default: string;
    };
    pdfjsGlobal.GlobalWorkerOptions.workerSrc = workerMod.default;
  } catch {
    const version = pdfjsGlobal.version ?? "5.7.284";
    pdfjsGlobal.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${version}/pdf.worker.min.mjs`;
  }
  _workerSrcSet = true;
}

export async function extractBookFromFile(file: File): Promise<ExtractedBook> {
  const sourceType = inferSourceType(file);
  if (sourceType === "pdf") return extractBookFromPdf(file);
  if (sourceType === "docx") {
    const source = await extractFromDocx(file);
    return singlePageBook(file.name.replace(/\.docx$/i, ""), source.content, "docx");
  }
  if (sourceType === "txt" || sourceType === "md") {
    const text = (await file.text()).trim();
    if (!text) throw new Error("الملف فارغ.");
    return singlePageBook(file.name.replace(/\.(txt|md)$/i, ""), text, sourceType);
  }
  if (sourceType === "image") {
    const imageDataUrl = await fileToDataUrl(file);
    return {
      title: file.name.replace(/\.[^.]+$/i, ""),
      sourceType: "image",
      pages: [
        {
          pageNumber: 1,
          rawText: "",
          cleanedText: "",
          imageDataUrl,
          extractionStatus: "needs_manual_review",
          extractionConfidence: 0.2,
          pageType: "image_based_activity",
          qualityFlags: ["image_only"],
          needsManualReview: true,
        },
      ],
      rawText: "",
      cleanedText: "",
      pageCount: 1,
      extractionStatus: "manual_required",
      extractionError:
        "هذا الملف صورة. تمت المحافظة على الصورة، ويمكن إضافة النص يدويًا أثناء المراجعة.",
    };
  }

  throw new Error("نوع الملف غير مدعوم. المدعوم: PDF وDOCX وTXT وMD وصور الصفحات.");
}

export async function extractBookFromPdf(file: File): Promise<ExtractedBook> {
  if (file.size > 60 * 1024 * 1024) {
    throw new Error("حجم الملف كبير جدًا؛ الحد الأقصى 60MB.");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let pdfjs: any;
  try {
    pdfjs = await import("pdfjs-dist");
    await ensurePdfjsWorker();
  } catch {
    throw new Error("تعذّر تهيئة مكتبة PDF. أعد المحاولة أو استخدم ملفًا نصيًا.");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let pdf: any;
  try {
    pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch {
    throw new Error("تعذّر فتح ملف PDF. قد يكون الملف تالفًا أو محميًا بكلمة مرور.");
  }

  const maxPages = Math.min(pdf.numPages, 160);
  const rawPages: string[] = [];
  const images: Array<string | null> = [];

  for (let i = 1; i <= maxPages; i++) {
    try {
      const page = await pdf.getPage(i);
      const [rawText, imageDataUrl] = await Promise.all([
        extractPdfPageText(page),
        renderPdfPagePreview(page),
      ]);
      rawPages.push(rawText);
      images.push(imageDataUrl);
    } catch {
      rawPages.push("");
      images.push(null);
    }
  }

  const withoutHeaders = removeRepeatedHeadersFooters(rawPages);
  const cleanedPages = Array.isArray(withoutHeaders)
    ? withoutHeaders.map((page) => cleanExtractedPdfText(page))
    : rawPages.map((page) => cleanExtractedPdfText(page));

  const pages: ExtractedBookPage[] = cleanedPages.map((cleanedText, index) => {
    const rawText = rawPages[index] ?? "";
    const imageDataUrl = images[index] ?? null;
    const quality = assessArabicExtractionQuality(rawText, cleanedText, Boolean(imageDataUrl));
    const extractionStatus = pageExtractionStatus(quality.cleanedText, imageDataUrl, quality);
    return {
      pageNumber: index + 1,
      rawText,
      cleanedText: quality.cleanedText,
      imageDataUrl,
      extractionStatus,
      extractionConfidence: quality.confidence,
      pageType: classifyCurriculumPage(quality.cleanedText),
      qualityFlags: quality.flags,
      needsManualReview: quality.needsManualReview,
    };
  });

  const cleanedText = pages
    .map((page) => page.cleanedText)
    .filter(Boolean)
    .join("\n\n")
    .trim();
  const rawText = rawPages.filter(Boolean).join("\n\n").trim();
  const hasImages = pages.some((page) => Boolean(page.imageDataUrl));
  const extractionStatus: BookExtractionStatus = cleanedText
    ? "extracted"
    : hasImages
      ? "manual_required"
      : "failed";

  return {
    title: file.name.replace(/\.pdf$/i, ""),
    sourceType: "pdf",
    pages,
    rawText,
    cleanedText,
    pageCount: pdf.numPages,
    extractionStatus,
    extractionError: cleanedText ? null : SCANNED_PDF_MESSAGE,
  };
}

export async function extractFromPdf(file: File): Promise<ExtractedSource> {
  if (file.size > 30 * 1024 * 1024) {
    throw new Error("حجم الملف كبير جدًا؛ الحد الأقصى 30MB.");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let pdfjs: any;
  try {
    pdfjs = await import("pdfjs-dist");
    await ensurePdfjsWorker();
  } catch {
    throw new Error("تعذّر تهيئة مكتبة PDF. أعد المحاولة أو استخدم ملفًا نصيًا.");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let pdf: any;
  try {
    pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch {
    throw new Error("تعذّر فتح ملف PDF. قد يكون الملف تالفًا أو محميًا بكلمة مرور.");
  }

  const pages: string[] = [];
  const max = Math.min(pdf.numPages, 60);
  for (let i = 1; i <= max; i++) {
    try {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      const pageText = (tc.items as Array<{ str?: string }>)
        .map((it) => it.str ?? "")
        .join(" ");
      pages.push(pageText.trim());
    } catch {
      pages.push("");
    }
  }

  const content = pages.filter(Boolean).join("\n\n").replace(/\s{3,}/g, "  ").trim();
  if (!content) {
    throw new Error("يبدو أن الملف عبارة عن صور ممسوحة ولا يحتوي على نص قابل للاستخراج.");
  }

  return {
    title: file.name.replace(/\.pdf$/i, ""),
    content,
    source_type: "pdf",
    url: null,
  };
}

export async function extractFromDocx(file: File): Promise<ExtractedSource> {
  let mammoth: {
    extractRawText: (opts: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
  };

  try {
    mammoth = (await import(/* @vite-ignore */ "mammoth/mammoth.browser" as string)) as typeof mammoth;
  } catch {
    throw new Error("تعذّر تحميل مكتبة DOCX. تحقق من الاتصال وأعد المحاولة.");
  }

  let result: { value: string };
  try {
    result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  } catch {
    throw new Error("تعذّر فتح ملف DOCX. قد يكون الملف تالفًا أو بتنسيق غير مدعوم.");
  }

  const content = (result.value ?? "").trim();
  if (!content) throw new Error("الملف فارغ أو لا يحتوي على نص قابل للقراءة.");

  return {
    title: file.name.replace(/\.docx$/i, ""),
    content,
    source_type: "docx",
    url: null,
  };
}

export async function extractFromFile(file: File): Promise<ExtractedSource> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return extractFromPdf(file);
  if (name.endsWith(".docx")) return extractFromDocx(file);
  if (name.endsWith(".txt") || name.endsWith(".md")) {
    const text = (await file.text()).trim();
    if (!text) throw new Error("الملف فارغ.");
    return {
      title: file.name.replace(/\.(txt|md)$/i, ""),
      content: text,
      source_type: "text",
      url: null,
    };
  }
  throw new Error("نوع الملف غير مدعوم. المدعوم: PDF وDOCX وTXT وMD.");
}

function singlePageBook(
  title: string,
  rawContent: string,
  sourceType: ExtractedBook["sourceType"],
): ExtractedBook {
  const cleanedText = cleanExtractedBookText(rawContent);
  const quality = assessArabicExtractionQuality(rawContent, cleanedText, false);
  const page: ExtractedBookPage = {
    pageNumber: 1,
    rawText: rawContent,
    cleanedText: quality.cleanedText,
    imageDataUrl: null,
    extractionStatus: pageExtractionStatus(quality.cleanedText, null, quality),
    extractionConfidence: quality.confidence,
    pageType: classifyCurriculumPage(quality.cleanedText),
    qualityFlags: quality.flags,
    needsManualReview: quality.needsManualReview,
  };
  return {
    title,
    sourceType,
    pages: [page],
    rawText: rawContent,
    cleanedText: quality.cleanedText,
    pageCount: 1,
    extractionStatus: page.extractionStatus === "failed" ? "failed" : "extracted",
    extractionError: quality.cleanedText ? null : "لم يتم العثور على نص كافٍ داخل الملف.",
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function extractPdfPageText(page: any) {
  const textContent = await page.getTextContent();
  return (textContent.items as Array<{ str?: string; hasEOL?: boolean }>)
    .map((item) => `${item.str ?? ""}${item.hasEOL ? "\n" : " "}`)
    .join("")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function renderPdfPagePreview(page: any): Promise<string | null> {
  if (typeof document === "undefined") return null;
  try {
    const viewport = page.getViewport({ scale: 0.82 });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) return null;
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvasContext: context, viewport }).promise;
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return null;
  }
}

function pageExtractionStatus(
  text: string,
  imageDataUrl: string | null,
  quality?: ArabicExtractionQuality,
): BookExtractionStatus {
  if (quality?.needsManualReview && imageDataUrl) return "needs_manual_review";
  if (text.trim().length > 20 && !quality?.needsManualReview) return "extracted";
  if (text.trim().length > 20) return "needs_manual_review";
  if (imageDataUrl) return "manual_required";
  return "failed";
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذّر قراءة الصورة."));
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.readAsDataURL(file);
  });
}
