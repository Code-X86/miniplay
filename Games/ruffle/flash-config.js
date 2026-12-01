// Ruffle settings for the Flash games on this site. Everything comes from this server:
// Ruffle's own files (publicPath) and the game. The games may not reach the network or open links.
window.RufflePlayer = window.RufflePlayer || {};
window.RufflePlayer.config = {
  publicPath: new URL('.', document.currentScript.src).href,
  polyfills: false,            // only the players this page creates
  autoplay: 'on',
  unmuteOverlay: 'hidden',
  splashScreen: false,
  letterbox: 'on',
  backgroundColor: '#000000',
  allowNetworking: 'none',     // no requests anywhere (old sponsor/score APIs just stay quiet)
  openUrlMode: 'deny',         // in-game links (sponsor logos) do nothing
  showSwfDownload: false,
  warnOnUnsupportedContent: false,
  contextMenu: 'rightClickOnly',
  logLevel: 'error',
};
