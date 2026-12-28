type RevealOptions = {
  delay?: number;
};

export function reveal(options: RevealOptions = {}) {
  return (node: HTMLElement) => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (typeof IntersectionObserver === 'undefined' || reduceMotion) {
      node.classList.add('is-visible');
      return;
    }

    node.style.setProperty('--reveal-delay', `${options.delay ?? 0}ms`);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            node.classList.add('is-visible');
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.08 }
    );

    observer.observe(node);

    return () => observer.disconnect();
  };
}
