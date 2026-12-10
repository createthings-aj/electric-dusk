// Binary art assets resolve to a URL: a hashed file on the site, or a data: URL in Play.html.
declare module '*.bin' {
  const url: string
  export default url
}
declare module '*.mp3' {
  const url: string
  export default url
}
declare module '*.jpg' {
  const url: string
  export default url
}
