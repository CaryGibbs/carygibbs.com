// On a phone, the on-screen keyboard covers the bottom of the page. This keeps --kb
// at its height, so a bar of buttons fixed to the bottom can sit just above it.
const vv = typeof window !== 'undefined' ? window.visualViewport : null;
if (vv && !window.__llKb) {
  window.__llKb = true;
  const set = () => {
    // Zoomed in with two fingers isn't a keyboard; nor is a few pixels of browser bar
    const h = vv.scale > 1.02 ? 0 : Math.round(window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--kb', `${h > 80 ? h : 0}px`);
  };
  vv.addEventListener('resize', set); vv.addEventListener('scroll', set); set();
}
