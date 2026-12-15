// Ref callback for banners rendered far from the button that triggered them:
// scrolls the banner into view when it mounts (pair with key={message} to re-run on a new message).
export const revealOnMount = (el: HTMLElement | null) =>
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
