import pdf from 'pdf-parse/lib/pdf-parse.js';

export async function extractPdfText(buffer: Buffer): Promise<string> {
  try {
    const data = await pdf(buffer);
    return (data.text ?? '').trim();
  } catch {
    return '';
  }
}
