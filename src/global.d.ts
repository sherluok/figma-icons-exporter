declare module 'virtual:inline-html' {
  const html: string;
  export default html;
}

declare module '*.html?inline' {
  const html: string;
  export default html;
}
