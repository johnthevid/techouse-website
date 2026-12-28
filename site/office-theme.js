/**
 * Look of the back office: morning, afternoon or night, by the clock on this device. Settings can
 * keep one look. The look changes when a page opens, never while someone is typing.
 * Public pages and the back office's preview frames keep the website's own colors.
 */
window.TechouseLook = (() => {
  const KEY = 'techouse.office.look';
  const LOOKS = ['morning', 'afternoon', 'night'];
  // Older saves used Light, Dark and Grey; Dark is the only one that maps to a fixed look.
  function preferenceFrom(saved) {
    if (LOOKS.includes(saved)) return saved;
    return saved === 'dark' ? 'night' : 'auto';
  }
  function lookFor(preference, hour) {
    const wanted = preferenceFrom(preference);
    if (wanted !== 'auto') return wanted;
    if (hour >= 5 && hour < 12) return 'morning';
    return hour >= 12 && hour < 18 ? 'afternoon' : 'night';
  }
  const schemeFor = (look) => (look === 'night' ? 'dark' : 'light');
  return { KEY, LOOKS, preferenceFrom, lookFor, schemeFor };
})();
if (typeof document !== 'undefined' && !/[?&](office-preview|products-preview)\b/.test(location.search)) {
  (() => {
    const look = window.TechouseLook;
    let preference = 'auto';
    try {
      preference = look.preferenceFrom(
        localStorage.getItem(look.KEY) ?? localStorage.getItem('techouse.office.theme'),
      );
    } catch {}
    function apply() {
      const now = look.lookFor(preference, new Date().getHours());
      document.documentElement.dataset.officeLook = now;
      document.documentElement.dataset.officeTheme = look.schemeFor(now);
      document.querySelectorAll('[data-look-choice]').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.lookChoice === preference));
      });
    }
    document.addEventListener('click', (event) => {
      const button = event.target.closest('[data-look-choice]');
      if (!button) return;
      preference = look.preferenceFrom(button.dataset.lookChoice);
      try {
        localStorage.setItem(look.KEY, preference);
      } catch {}
      apply();
    });
    look.apply = apply;
    look.preference = () => preference;
    apply();
  })();
}
