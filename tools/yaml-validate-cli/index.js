// yaml-validate-cli — programmatic API
'use strict';

const fs = require('fs');

function validateYAML(content) {
  const lines = content.split('\n');
  const errors = [];
  const warnings = [];
  const keyTracker = [{}];
  let inBlockScalar = false;
  let blockScalarIndent = -1;
  let prevIndent = 0;
  let indentUnit = null;

  if (content.charCodeAt(0) === 0xFEFF) {
    warnings.push({ line: 1, msg: 'File starts with BOM' });
  }

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const raw = lines[i];
    const trimmed = raw.trimEnd();
    const isEmptyOrComment = trimmed.trim() === '' || trimmed.trim().startsWith('#');

    if (/^\t/.test(raw)) {
      errors.push({ line: lineNum, msg: 'Tabs not allowed as indentation' });
      continue;
    }

    if (!isEmptyOrComment) {
      const leadingSpaces = raw.match(/^( +)/);
      if (leadingSpaces && indentUnit === null) indentUnit = leadingSpaces[1].length;
    }

    if (!isEmptyOrComment) {
      const indent = raw.search(/\S/);
      if (inBlockScalar) {
        if (indent <= blockScalarIndent && trimmed.trim() !== '') inBlockScalar = false;
        else continue;
      }
      if (/:\s*[|>][-+]?\s*$/.test(trimmed)) { inBlockScalar = true; blockScalarIndent = indent; }
    }

    if (isEmptyOrComment) continue;

    const indent = raw.search(/\S/);
    const content_part = raw.trim();

    if (content_part === '---') { keyTracker.length = 0; keyTracker.push({}); prevIndent = 0; continue; }
    if (content_part === '...') { prevIndent = 0; continue; }

    const keyMatch = content_part.match(/^([^:'"{\[]+?):\s*(.*)?$/);
    if (keyMatch) {
      const keyName = keyMatch[1].trim();
      const level = indentUnit ? Math.round(indent / indentUnit) : indent;
      while (keyTracker.length <= level) keyTracker.push({});
      if (indent < prevIndent) for (let l = level + 1; l < keyTracker.length; l++) keyTracker[l] = {};
      if (keyTracker[level][keyName]) errors.push({ line: lineNum, msg: `Duplicate key "${keyName}"` });
      else keyTracker[level][keyName] = lineNum;
      prevIndent = indent;
    }
  }

  return { errors, warnings, valid: errors.length === 0 };
}

function validateFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  return validateYAML(content);
}

module.exports = { validateYAML, validateFile };
