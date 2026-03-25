/**
 * Generator module: produce output in various formats.
 */

import { ApiDoc, OutputFormat } from '../types';
import { generateMarkdown } from './markdown';
import { generateHtml } from './html';
import { generateJson } from './json-output';

const GENERATORS: Record<OutputFormat, (doc: ApiDoc) => string> = {
  markdown: generateMarkdown,
  html: generateHtml,
  json: generateJson,
};

const EXTENSIONS: Record<OutputFormat, string> = {
  markdown: '.md',
  html: '.html',
  json: '.json',
};

/**
 * Generate documentation in the specified format.
 */
export function generate(doc: ApiDoc, format: OutputFormat): string {
  const generator = GENERATORS[format];
  if (!generator) {
    throw new Error(`Unsupported output format: ${format}`);
  }
  return generator(doc);
}

/**
 * Get the file extension for an output format.
 */
export function getExtension(format: OutputFormat): string {
  return EXTENSIONS[format] || '.txt';
}
