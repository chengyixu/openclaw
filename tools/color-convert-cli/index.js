#!/usr/bin/env node
'use strict';

// Named CSS colors map (subset of common ones + full X11 set)
const NAMED_COLORS = {
  aliceblue: '#f0f8ff', antiquewhite: '#faebd7', aqua: '#00ffff',
  aquamarine: '#7fffd4', azure: '#f0ffff', beige: '#f5f5dc',
  bisque: '#ffe4c4', black: '#000000', blanchedalmond: '#ffebcd',
  blue: '#0000ff', blueviolet: '#8a2be2', brown: '#a52a2a',
  burlywood: '#deb887', cadetblue: '#5f9ea0', chartreuse: '#7fff00',
  chocolate: '#d2691e', coral: '#ff7f50', cornflowerblue: '#6495ed',
  cornsilk: '#fff8dc', crimson: '#dc143c', cyan: '#00ffff',
  darkblue: '#00008b', darkcyan: '#008b8b', darkgoldenrod: '#b8860b',
  darkgray: '#a9a9a9', darkgreen: '#006400', darkgrey: '#a9a9a9',
  darkkhaki: '#bdb76b', darkmagenta: '#8b008b', darkolivegreen: '#556b2f',
  darkorange: '#ff8c00', darkorchid: '#9932cc', darkred: '#8b0000',
  darksalmon: '#e9967a', darkseagreen: '#8fbc8f', darkslateblue: '#483d8b',
  darkslategray: '#2f4f4f', darkslategrey: '#2f4f4f', darkturquoise: '#00ced1',
  darkviolet: '#9400d3', deeppink: '#ff1493', deepskyblue: '#00bfff',
  dimgray: '#696969', dimgrey: '#696969', dodgerblue: '#1e90ff',
  firebrick: '#b22222', floralwhite: '#fffaf0', forestgreen: '#228b22',
  fuchsia: '#ff00ff', gainsboro: '#dcdcdc', ghostwhite: '#f8f8ff',
  gold: '#ffd700', goldenrod: '#daa520', gray: '#808080',
  green: '#008000', greenyellow: '#adff2f', grey: '#808080',
  honeydew: '#f0fff0', hotpink: '#ff69b4', indianred: '#cd5c5c',
  indigo: '#4b0082', ivory: '#fffff0', khaki: '#f0e68c',
  lavender: '#e6e6fa', lavenderblush: '#fff0f5', lawngreen: '#7cfc00',
  lemonchiffon: '#fffacd', lightblue: '#add8e6', lightcoral: '#f08080',
  lightcyan: '#e0ffff', lightgoldenrodyellow: '#fafad2', lightgray: '#d3d3d3',
  lightgreen: '#90ee90', lightgrey: '#d3d3d3', lightpink: '#ffb6c1',
  lightsalmon: '#ffa07a', lightseagreen: '#20b2aa', lightskyblue: '#87cefa',
  lightslategray: '#778899', lightslategrey: '#778899', lightsteelblue: '#b0c4de',
  lightyellow: '#ffffe0', lime: '#00ff00', limegreen: '#32cd32',
  linen: '#faf0e6', magenta: '#ff00ff', maroon: '#800000',
  mediumaquamarine: '#66cdaa', mediumblue: '#0000cd', mediumorchid: '#ba55d3',
  mediumpurple: '#9370db', mediumseagreen: '#3cb371', mediumslateblue: '#7b68ee',
  mediumspringgreen: '#00fa9a', mediumturquoise: '#48d1cc', mediumvioletred: '#c71585',
  midnightblue: '#191970', mintcream: '#f5fffa', mistyrose: '#ffe4e1',
  moccasin: '#ffe4b5', navajowhite: '#ffdead', navy: '#000080',
  oldlace: '#fdf5e6', olive: '#808000', olivedrab: '#6b8e23',
  orange: '#ffa500', orangered: '#ff4500', orchid: '#da70d6',
  palegoldenrod: '#eee8aa', palegreen: '#98fb98', paleturquoise: '#afeeee',
  palevioletred: '#db7093', papayawhip: '#ffefd5', peachpuff: '#ffdab9',
  peru: '#cd853f', pink: '#ffc0cb', plum: '#dda0dd',
  powderblue: '#b0e0e6', purple: '#800080', red: '#ff0000',
  rosybrown: '#bc8f8f', royalblue: '#4169e1', saddlebrown: '#8b4513',
  salmon: '#fa8072', sandybrown: '#f4a460', seagreen: '#2e8b57',
  seashell: '#fff5ee', sienna: '#a0522d', silver: '#c0c0c0',
  skyblue: '#87ceeb', slateblue: '#6a5acd', slategray: '#708090',
  slategrey: '#708090', snow: '#fffafa', springgreen: '#00ff7f',
  steelblue: '#4682b4', tan: '#d2b48c', teal: '#008080',
  thistle: '#d8bfd8', tomato: '#ff6347', turquoise: '#40e0d0',
  violet: '#ee82ee', wheat: '#f5deb3', white: '#ffffff',
  whitesmoke: '#f5f5f5', yellow: '#ffff00', yellowgreen: '#9acd32'
};

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = { input: null, to: null, help: false, list: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help' || args[i] === '-h') opts.help = true;
    else if (args[i] === '--list' || args[i] === '-l') opts.list = true;
    else if ((args[i] === '--to' || args[i] === '-t') && args[i + 1]) opts.to = args[++i].toLowerCase();
    else if (!opts.input && !args[i].startsWith('--')) opts.input = args[i];
  }
  return opts;
}

// Parsers
function parseHex(str) {
  str = str.replace(/^#/, '');
  if (str.length === 3) str = str.split('').map(c => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(str)) return null;
  return {
    r: parseInt(str.slice(0, 2), 16),
    g: parseInt(str.slice(2, 4), 16),
    b: parseInt(str.slice(4, 6), 16)
  };
}

function parseRgb(str) {
  const m = str.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (!m) return null;
  return { r: parseInt(m[1]), g: parseInt(m[2]), b: parseInt(m[3]) };
}

function parseHsl(str) {
  const m = str.match(/^hsl\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*\)$/i);
  if (!m) return null;
  return hslToRgb(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
}

function parseNamed(str) {
  const hex = NAMED_COLORS[str.toLowerCase()];
  if (!hex) return null;
  return parseHex(hex);
}

function parseColor(str) {
  if (!str) return null;
  str = str.trim();
  if (str.startsWith('#')) return { rgb: parseHex(str), type: 'hex' };
  if (/^rgb\(/i.test(str)) return { rgb: parseRgb(str), type: 'rgb' };
  if (/^hsl\(/i.test(str)) return { rgb: parseHsl(str), type: 'hsl' };
  const named = parseNamed(str);
  if (named) return { rgb: named, type: 'named' };
  // Try bare hex without #
  const bareHex = parseHex(str);
  if (bareHex) return { rgb: bareHex, type: 'hex' };
  return null;
}

// Converters
function rgbToHex({ r, g, b }) {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;
  if (max === min) {
    h = s = 0;
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return { r: f(0), g: f(8), b: f(4) };
}

function rgbToNamed({ r, g, b }) {
  const hex = rgbToHex({ r, g, b }).toLowerCase();
  for (const [name, val] of Object.entries(NAMED_COLORS)) {
    if (val === hex) return name;
  }
  return null;
}

function colorize(str, code) {
  return `\x1b[${code}m${str}\x1b[0m`;
}

function swatch(r, g, b) {
  return `\x1b[48;2;${r};${g};${b}m   \x1b[0m`;
}

function formatOutput(rgb, format) {
  switch (format) {
    case 'hex': return rgbToHex(rgb);
    case 'rgb': return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    case 'hsl': { const { h, s, l } = rgbToHsl(rgb); return `hsl(${h}, ${s}%, ${l}%)`; }
    case 'named': return rgbToNamed(rgb) || '(no named color match)';
    default: return null;
  }
}

function printAllFormats(rgb) {
  const hex = rgbToHex(rgb);
  const { h, s, l } = rgbToHsl(rgb);
  const named = rgbToNamed(rgb);
  console.log(`\n  ${swatch(rgb.r, rgb.g, rgb.b)}  ${colorize(hex, '1;37')}\n`);
  console.log(`  ${colorize('HEX  ', '1;33')} ${hex}`);
  console.log(`  ${colorize('RGB  ', '1;33')} rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`);
  console.log(`  ${colorize('HSL  ', '1;33')} hsl(${h}, ${s}%, ${l}%)`);
  if (named) console.log(`  ${colorize('NAME ', '1;33')} ${named}`);
  console.log('');
}

function printHelp() {
  console.log(`
${colorize('color-convert-cli', '1;36')} — Convert colors between formats

${colorize('USAGE', '1;33')}
  color-convert-cli <color> [--to <format>]
  color-convert-cli --list

${colorize('FORMATS', '1;33')}
  hex    #ff6b35 or ff6b35
  rgb    rgb(255, 107, 53)
  hsl    hsl(18, 100%, 60%)
  named  coral, tomato, steelblue, ...

${colorize('OPTIONS', '1;33')}
  --to <format>   Target format: hex | rgb | hsl | named
  --list, -l      List all named CSS colors
  -h, --help      Show this help

${colorize('EXAMPLES', '1;33')}
  color-convert-cli "#ff6b35"
  color-convert-cli "#ff6b35" --to hsl
  color-convert-cli "rgb(255, 107, 53)" --to hex
  color-convert-cli coral --to rgb
  color-convert-cli "hsl(18, 100%, 60%)" --to named
`);
}

function main() {
  const opts = parseArgs(process.argv);

  if (opts.help) { printHelp(); process.exit(0); }

  if (opts.list) {
    console.log(colorize('\nNamed CSS Colors\n', '1;33'));
    const names = Object.keys(NAMED_COLORS).sort();
    const cols = 4;
    const colWidth = 22;
    for (let i = 0; i < names.length; i += cols) {
      const row = names.slice(i, i + cols).map(name => {
        const rgb = parseHex(NAMED_COLORS[name]);
        return `${swatch(rgb.r, rgb.g, rgb.b)} ${name.padEnd(colWidth - 4)}`;
      }).join('');
      console.log('  ' + row);
    }
    console.log('');
    process.exit(0);
  }

  if (!opts.input) {
    console.error(colorize('Error: No color provided.', '1;31'));
    printHelp();
    process.exit(1);
  }

  const parsed = parseColor(opts.input);
  if (!parsed || !parsed.rgb) {
    console.error(colorize(`Error: Could not parse color: ${opts.input}`, '1;31'));
    process.exit(1);
  }

  const { rgb } = parsed;

  if (!opts.to) {
    printAllFormats(rgb);
    return;
  }

  const validFormats = ['hex', 'rgb', 'hsl', 'named'];
  if (!validFormats.includes(opts.to)) {
    console.error(colorize(`Error: Unknown format "${opts.to}". Use: hex, rgb, hsl, named`, '1;31'));
    process.exit(1);
  }

  const result = formatOutput(rgb, opts.to);
  const sw = swatch(rgb.r, rgb.g, rgb.b);
  console.log(`\n  ${sw}  ${colorize(opts.input, '90')} → ${colorize(result, '1;37')}\n`);
}

main();
