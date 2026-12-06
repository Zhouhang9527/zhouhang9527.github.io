import {defineCollection} from 'astro:content';
import {glob} from 'astro/loaders';
import {z} from 'astro/zod';
const posts=defineCollection({
  loader:glob({base:'./.generated/posts',pattern:'*.md',generateId:({entry})=>entry.slice(0,-3)}),
  schema:z.object({title:z.string(),route:z.string(),day:z.string(),published:z.string(),updated:z.string(),description:z.string().optional(),categories:z.array(z.string()),tags:z.array(z.string())}),
});
const pages=defineCollection({loader:glob({base:'./.generated/pages',pattern:'*.md'}),schema:z.object({title:z.string()})});
export const collections={posts,pages};
