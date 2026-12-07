export const PABLO_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

const SUPPORTED_EXTENSION =
  /\.(png|jpe?g|gif|webp|pdf|docx|xlsx|xls|xlsm|txt|md|markdown|csv|json|xml|html|log)$/i;

export function getPabloAttachmentError(file: Pick<File, "name" | "type" | "size">): string | null {
  if (file.size > PABLO_ATTACHMENT_MAX_BYTES) return "Files must be 10 MB or smaller.";
  const mime = file.type.toLowerCase();
  if (
    /^image\/(png|jpeg|gif|webp)$/.test(mime)
    || mime === "application/pdf"
    || mime.startsWith("text/")
    || SUPPORTED_EXTENSION.test(file.name)
  ) {
    return null;
  }
  return "Use an image, PDF, DOCX, spreadsheet, or text file.";
}

export function getPabloAttachmentName(file: Pick<File, "name" | "type">): string {
  if (file.name.trim()) return file.name.replace(/[\r\n]/g, " ").slice(0, 180);
  if (file.type === "image/jpeg") return "clipboard-image.jpg";
  if (file.type === "image/gif") return "clipboard-image.gif";
  if (file.type === "image/webp") return "clipboard-image.webp";
  if (file.type === "image/png") return "clipboard-image.png";
  return "attachment";
}

export function getPastedPabloFile(clipboard: DataTransfer): File | null {
  const itemFile = Array.from(clipboard.items ?? [])
    .find((item) => item.kind === "file")
    ?.getAsFile();
  return itemFile ?? Array.from(clipboard.files ?? [])[0] ?? null;
}
