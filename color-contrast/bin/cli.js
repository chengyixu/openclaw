#!/usr/bin/env node
'use strict';

const { program } = require('commander');
const chalk = require('chalk');

program
  .name('color-contrast')
  .description('Check WCAG color contrast ratios — input hex colors, get ratio and AA/AAA grade')
  .version('1.0.0')
  .argument('[fg]', 'foreground color hex (e.g. #1a1a1a)')
  .argument('[bg]', 'background color hex (e.g. #ffffff)')
  .option('-f, --fg <hex>', 'foreground color hex')
  .option('-b, --bg <hex>', 'background color hex')
  .option('--batch <pairs>', 'JSON array of {fg,bg} pairs to check in bulk')
  .option('--min-ratio <n>', 'exit code 1 if ratio below this value')
  .option('-j, --json', 'output JSON')
  .addHelpText('after', `
Examples:
  color-contrast "#1a1a1a" "#ffffff"
  color-contrast --fg "#ffffff" --bg "#0057b7"
  color-contrast --batch '[{"fg":"#fff","bg":"#000"},{"fg":"#888","bg":"#fff"}]'

WCAG 2.1 thresholds:
  AA  : 4.5:1 for normal text, 3:1 for large text (18pt+ or 14pt bold)
  AAA : 7:1 for normal text, 4.5:1 for large text
`)
  .parse(process.argv);

const opts = program.opts();
const [argFg, argBg] = program.args;

// Parse hex color to RGB
function hexToRgb(hex) {
  hex = hex.trim().replace(/^#/, '');
  if (hex.length === 3) {
    hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
  }
  if (hex.length !== 6) return null;
  const num = parseInt(hex, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

// Calculate relative luminance (WCAG 2.1 formula)
function relativeLuminance(rgb) {
  const sRGB = (c) => {
    const cs = c / 255;
    return cs <= 0.04045 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4);
  };
  const R = sRGB(rgb.r);
  const G = sRGB(rgb.g);
  const B = sRGB(rgb.b);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

// Calculate contrast ratio
function contrastRatio(color1, color2) {
  const L1 = relativeLuminance(color1);
  const L2 = relativeLuminance(color2);
  const lighter = Math.max(L1, L2);
  const darker = Math.min(L1, L2);
  return (lighter + 0.05) / (darker + 0.05);
}

function wcagGrade(ratio) {
  const grades = [];
  if (ratio >= 7.0)   grades.push({ level: 'AAA', type: 'normal text', pass: true });
  else                grades.push({ level: 'AAA', type: 'normal text', pass: false });

  if (ratio >= 4.5)   grades.push({ level: 'AA', type: 'normal text', pass: true });
  else                grades.push({ level: 'AA', type: 'normal text', pass: false });

  if (ratio >= 4.5)   grades.push({ level: 'AAA', type: 'large text', pass: true });
  else                grades.push({ level: 'AAA', type: 'large text', pass: false });

  if (ratio >= 3.0)   grades.push({ level: 'AA', type: 'large text', pass: true });
  else                grades.push({ level: 'AA', type: 'large text', pass: false });

  if (ratio >= 3.0)   grades.push({ level: 'AA', type: 'UI components', pass: true });
  else                grades.push({ level: 'AA', type: 'UI components', pass: false });

  return grades;
}

function checkPair(fg, bg) {
  const fgRgb = hexToRgb(fg);
  const bgRgb = hexToRgb(bg);

  if (!fgRgb) return { error: `Invalid foreground color: ${fg}` };
  if (!bgRgb) return { error: `Invalid background color: ${bg}` };

  const ratio = contrastRatio(fgRgb, bgRgb);
  const grades = wcagGrade(ratio);

  return { fg, bg, fgRgb, bgRgb, ratio, grades };
}

function printResult(result) {
  if (result.error) {
    console.error(chalk.red(`Error: ${result.error}`));
    return;
  }

  const { fg, bg, ratio, grades } = result;

  // Color swatch simulation using chalk
  const fgDisplay = chalk.hex(fg.startsWith('#') ? fg : '#' + fg);
  const bgDisplay = chalk.bgHex(bg.startsWith('#') ? bg : '#' + bg);

  console.log(chalk.bold('\nColor Contrast Report'));
  console.log(chalk.gray('─'.repeat(45)));
  console.log(`  Foreground : ${fgDisplay(fg.padEnd(10))} (RGB: ${result.fgRgb.r}, ${result.fgRgb.g}, ${result.fgRgb.b})`);
  console.log(`  Background : ${bg.padEnd(10)}  (RGB: ${result.bgRgb.r}, ${result.bgRgb.g}, ${result.bgRgb.b})`);
  console.log('');

  const ratioStr = ratio.toFixed(2) + ':1';
  let ratioColor = chalk.red;
  if (ratio >= 7) ratioColor = chalk.green;
  else if (ratio >= 4.5) ratioColor = chalk.yellow;
  else if (ratio >= 3) ratioColor = chalk.keyword('orange');

  console.log(`  Contrast Ratio : ${ratioColor(chalk.bold(ratioStr))}`);
  console.log('');

  // Visual bar
  const barWidth = 40;
  const maxRatio = 21; // max possible is 21:1
  const filled = Math.min(Math.round((ratio / maxRatio) * barWidth), barWidth);
  const barColor = ratio >= 4.5 ? chalk.green : ratio >= 3 ? chalk.yellow : chalk.red;
  console.log(`  ${barColor('█'.repeat(filled))}${chalk.gray('░'.repeat(barWidth - filled))} ${ratioColor(ratio.toFixed(2))}`);
  console.log('');

  console.log('  WCAG 2.1 Compliance:');
  const uniqueChecks = [
    { label: 'AA  — normal text (≥4.5:1)', pass: ratio >= 4.5 },
    { label: 'AA  — large text  (≥3.0:1)', pass: ratio >= 3.0 },
    { label: 'AA  — UI components (≥3.0:1)', pass: ratio >= 3.0 },
    { label: 'AAA — normal text (≥7.0:1)',  pass: ratio >= 7.0 },
    { label: 'AAA — large text  (≥4.5:1)', pass: ratio >= 4.5 },
  ];

  for (const check of uniqueChecks) {
    const icon = check.pass ? chalk.green('✔') : chalk.red('✖');
    const label = check.pass ? check.label : chalk.gray(check.label);
    console.log(`    ${icon}  ${label}`);
  }

  // Overall verdict
  console.log('');
  if (ratio >= 7) {
    console.log(`  ${chalk.bgGreen.black(' PASS ')} Excellent — meets AAA for all text sizes`);
  } else if (ratio >= 4.5) {
    console.log(`  ${chalk.bgYellow.black(' PASS ')} Good — meets AA for normal text, AAA for large text`);
  } else if (ratio >= 3) {
    console.log(`  ${chalk.keyword('orange')('⚠ PARTIAL')} — meets AA only for large text and UI components`);
  } else {
    console.log(`  ${chalk.bgRed.white(' FAIL ')} Does not meet any WCAG contrast requirements`);
  }
  console.log('');
}

// Main logic
let failed = false;

if (opts.batch) {
  let pairs;
  try {
    pairs = JSON.parse(opts.batch);
  } catch (e) {
    console.error(chalk.red(`Invalid JSON for --batch: ${e.message}`));
    process.exit(1);
  }

  const results = pairs.map(p => checkPair(p.fg, p.bg));

  if (opts.json) {
    console.log(JSON.stringify(results.map(r => ({
      fg: r.fg,
      bg: r.bg,
      ratio: r.ratio ? parseFloat(r.ratio.toFixed(2)) : null,
      aa_normal: r.ratio >= 4.5,
      aa_large: r.ratio >= 3.0,
      aaa_normal: r.ratio >= 7.0,
      aaa_large: r.ratio >= 4.5,
    })), null, 2));
  } else {
    for (const r of results) {
      printResult(r);
    }
    // Table summary
    console.log(chalk.bold('Batch Summary:'));
    console.log(chalk.gray('─'.repeat(60)));
    console.log(`${'FG'.padEnd(10)} ${'BG'.padEnd(10)} ${'Ratio'.padEnd(8)} ${'AA'.padEnd(6)} ${'AAA'.padEnd(6)} Status`);
    console.log(chalk.gray('─'.repeat(60)));
    for (const r of results) {
      if (r.error) {
        console.log(chalk.red(`Error: ${r.error}`));
        continue;
      }
      const aa = r.ratio >= 4.5 ? chalk.green('PASS') : chalk.red('FAIL');
      const aaa = r.ratio >= 7.0 ? chalk.green('PASS') : chalk.red('FAIL');
      const ratioStr = r.ratio.toFixed(2) + ':1';
      console.log(`${r.fg.padEnd(10)} ${r.bg.padEnd(10)} ${ratioStr.padEnd(8)} ${aa.padEnd(15)} ${aaa.padEnd(15)}`);
    }
    const passingAA = results.filter(r => !r.error && r.ratio >= 4.5).length;
    console.log(chalk.gray('─'.repeat(60)));
    console.log(`Checked: ${results.length}, AA Pass: ${chalk.green(passingAA)}, AA Fail: ${chalk.red(results.length - passingAA)}`);
  }

  if (results.some(r => r.error || r.ratio < (opts.minRatio || 0))) failed = true;
} else {
  const fg = opts.fg || argFg;
  const bg = opts.bg || argBg;

  if (!fg || !bg) {
    console.error(chalk.red('Error: foreground and background colors required.'));
    console.error('Usage: color-contrast "#1a1a1a" "#ffffff"');
    console.error('       color-contrast --fg "#fff" --bg "#0057b7"');
    process.exit(1);
  }

  const result = checkPair(fg, bg);

  if (opts.json) {
    console.log(JSON.stringify({
      fg: result.fg,
      bg: result.bg,
      ratio: result.ratio ? parseFloat(result.ratio.toFixed(2)) : null,
      aa_normal: result.ratio >= 4.5,
      aa_large: result.ratio >= 3.0,
      aaa_normal: result.ratio >= 7.0,
      aaa_large: result.ratio >= 4.5,
    }, null, 2));
  } else {
    printResult(result);
  }

  if (opts.minRatio && result.ratio < parseFloat(opts.minRatio)) failed = true;
}

process.exit(failed ? 1 : 0);
