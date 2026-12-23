import {defineConfig} from 'vite';
// Drive62 lane10: single-chunk panel bundle — the modulepreload polyfill
// is dead weight (no dynamic imports/chunks; it also carried a fetch()).
// es2022 matches tsconfig target and every browser with
// DecompressionStream (gzip GLBs, assets.ts). -12,714 B JS measured.
export default defineConfig({base:'./',build:{target:'es2022',
  modulePreload:{polyfill:false}}})
