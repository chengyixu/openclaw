/**
 * Generate JSON documentation from ApiDoc.
 */

import { ApiDoc } from '../types';

/**
 * Generate a formatted JSON document.
 */
export function generateJson(doc: ApiDoc): string {
  return JSON.stringify(doc, null, 2);
}
