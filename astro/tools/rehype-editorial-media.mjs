import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const metadata = fileURLToPath(new URL('../.generated/attachment-dimensions.json', import.meta.url));
const matchPath = value => {
  try { return encodeURI(decodeURIComponent(value)); } catch { return value; }
};
let cached;
function dimensions() {
  const mtime = fs.statSync(metadata).mtimeMs;
  if (cached?.mtime !== mtime) cached = {mtime, sizes: JSON.parse(fs.readFileSync(metadata, 'utf8'))};
  return cached.sizes;
}

// Preserve original links; only add load and layout hints to images whose
// bytes were reviewed by prepare. No browser script is needed.
export default function editorialMedia() {
  return (tree, file) => {
    const astro = file.data.astro;
    if (!astro?.frontmatter) return;
    const isPost = path.dirname(file.path ?? '') === path.dirname(metadata) + path.sep + 'posts';
    let firstImage = true;
    let math = false;
    function walk(node) {
      if (node.type === 'element') {
        const props = node.properties ?? (node.properties = {});
        if (Array.isArray(props.className) && props.className.includes('katex')) math = true;
        if (isPost && node.tagName === 'img' && typeof props.src === 'string' && props.src.startsWith('/')) {
          const size = dimensions()[matchPath(props.src)];
          if (size) {
            if (props.width === undefined && props.height === undefined) {
              [props.width, props.height] = size;
            }
            props.decoding ??= 'async';
            if (!firstImage) props.loading ??= 'lazy';
            firstImage = false;
          }
        }
      }
      for (const child of node.children ?? []) walk(child);
    }
    walk(tree);
    astro.frontmatter.editorialMath = math;
  };
}
