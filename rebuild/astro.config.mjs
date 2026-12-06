import {defineConfig} from 'astro/config';
import {satteri} from '@astrojs/markdown-satteri';
import articleCompatibility from './scripts/article-compatibility.mjs';

export default defineConfig({
  site:'https://www.mm9527.top',trailingSlash:'always',output:'static',
  markdown:{
    processor:satteri({hastPlugins:[articleCompatibility]}),
    shikiConfig:{themes:{light:'github-light',dark:'github-dark-high-contrast'},defaultColor:false},
  },
});
