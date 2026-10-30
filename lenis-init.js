(function () {
  if (!window.Lenis || document.documentElement.classList.contains('has-scroll-smooth')) return;

  const lenis = new Lenis({
    autoRaf: true,
    anchors: true,
    autoToggle: true,
    stopInertiaOnNavigate: true
  });

  window.lenis = lenis;
  if (window.ScrollTrigger) lenis.on('scroll', ScrollTrigger.update);
})();