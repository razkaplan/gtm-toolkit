// The address a piece of content is served at. A file that names its own
// address (slug or permalink in the frontmatter) keeps it. Otherwise the file
// name is the address, which is how file-based routers serve it.
export function contentAddress(filename: string, frontmatter: Record<string, unknown> = {}): string {
  const own = frontmatter.slug ?? frontmatter.permalink;
  if (typeof own === 'string' && own.trim()) {
    return own.trim().replace(/^\/+|\/+$/g, '');
  }
  return filename.replace(/\.(md|mdx)$/, '');
}

// Content folders and the part of the site they are served under.
export const CONTENT_SECTIONS: { folder: string; prefix: string; heading: string }[] = [
  { folder: 'blog', prefix: '/blog/', heading: 'Posts' },
  { folder: 'service', prefix: '/services/', heading: 'Services' },
  { folder: 'project', prefix: '/projects/', heading: 'Projects' }
];
