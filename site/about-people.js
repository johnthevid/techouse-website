/* Company profiles: replace empty entries with approved names, bios and local photos. */
window.TechouseAbout = (() => {
  const profiles = [
    { title: 'Leadership', role: 'Chief Executive Officer', name: '', bio: '', image: '' },
    { title: 'Our team', role: 'The people behind Techouse', name: '', bio: '', image: '' },
  ];
  const esc = (value) =>
    String(value || '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  // Phones only: each chapter is a colour block with a few words and a drawing. Its photo, longer
  // text and links show on wider screens (about-story.css, phone-elevators.css).
  const blocks = [
    [
      'Supplied and serviced through manufacturers in China.',
      '0 0 146 150',
      '<path fill="none" stroke="#fff" stroke-width="3" d="M50 2h46v46h-46zM50 52h46v46h-46zM50 102h46v46h-46z"/><path fill="#f0cd85" d="M57 59h32v34h-32z"/><path fill="#182522" d="M72 59h2v34h-2z"/><path fill="#fff" d="M0 46h48v3h-48zM98 46h48v3h-48zM0 96h48v3h-48zM98 96h48v3h-48zM0 146h48v3h-48zM98 146h48v3h-48z"/>',
    ],
    [
      'Steel-mould building: precast modules and walls poured on site.',
      '0 0 156 150',
      '<path fill="#fffdf6" d="M0 112h50v36h-50z"/><path fill="#173b30" d="M8 122h14v17h-14zM28 122h14v17h-14z"/><path fill="#fffdf6" d="M52 112h50v36h-50z"/><path fill="#173b30" d="M60 122h14v17h-14zM80 122h14v17h-14z"/><path fill="#fffdf6" d="M104 112h50v36h-50z"/><path fill="#173b30" d="M112 122h14v17h-14zM132 122h14v17h-14z"/><path fill="#fffdf6" d="M0 74h50v36h-50z"/><path fill="#173b30" d="M8 84h14v17h-14zM28 84h14v17h-14z"/><path fill="#fffdf6" d="M52 74h50v36h-50z"/><path fill="#173b30" d="M60 84h14v17h-14zM80 84h14v17h-14z"/><path fill="#fffdf6" d="M52 36h50v36h-50z"/><path fill="#173b30" d="M60 46h14v17h-14zM80 46h14v17h-14z"/>',
    ],
    [
      'Skyworth panels, inverters and batteries for homes and businesses.',
      '0 0 190 150',
      '<circle cx="150" cy="42" r="30" fill="#fff6dd"/><path d="M20 78 H170 L190 150 H0 Z" fill="#173b30"/><path d="M15 96 H175 M8 122 H182 M57 78 L47 150 M95 78 V150 M133 78 L143 150" stroke="#fff6dd" stroke-width="3" fill="none"/>',
    ],
    [
      'One team for the whole project.',
      '0 0 152 150',
      '<path fill="#fffdf6" d="M24 142h104v7h-104zM30 126h6v16h-6zM72 126h6v16h-6zM116 126h6v16h-6zM24 119h104v7h-104zM30 103h6v16h-6zM72 103h6v16h-6zM116 103h6v16h-6zM24 96h104v7h-104zM30 80h6v16h-6zM72 80h6v16h-6zM116 80h6v16h-6zM24 73h104v7h-104zM30 57h6v16h-6zM72 57h6v16h-6zM116 57h6v16h-6zM24 50h104v7h-104zM30 34h6v16h-6zM72 34h6v16h-6zM116 34h6v16h-6zM24 27h104v7h-104z"/><path fill="#f0cd85" d="M32 12h3v15h-3zM52 12h3v15h-3zM73 12h3v15h-3zM94 12h3v15h-3zM118 12h3v15h-3z"/>',
    ],
  ];
  function block(i) {
    if (!blocks[i]) return '';
    const [text, box, art] = blocks[i];
    return `<p class="about-phone">${text}</p><svg class="about-drawing about-phone" viewBox="${box}" preserveAspectRatio="xMaxYMax" aria-hidden="true">${art}</svg>`;
  }
  // Phones only: the principles as rows that open, one at a time.
  function folds(beliefs) {
    const icon = window.TechouseIcons.icon;
    return `<div class="about-phone"><div class="pd-heading"><h2>What we hold to</h2></div><div class="pd-folds">${beliefs.map(([title, text]) => `<details name="about-beliefs"><summary>${title}${icon('add')}${icon('remove')}</summary><p>${text}</p></details>`).join('')}</div></div>`;
  }
  const partnerCard = () =>
    `<aside class="about-partner about-phone" aria-label="Partner program"><h2>Know someone going solar?</h2><p>Introduce them. You earn ${window.TechouseContent.commissionText()} within 7 days of their final payment.</p><a class="button" href="/partnership">Become a partner</a></aside>`;
  function panel() {
    const { address, tel, mapQuery } = window.TechouseContent.contact();
    const query = encodeURIComponent(address);
    return `<div class="about-people-panel"><h2><span class="about-wide">People. Purpose.<br>A place to connect.</span><span class="about-phone">People and purpose</span></h2><div class="about-people-tabs pd-tabs" role="tablist" aria-label="People and office">${['Our team', 'Leadership', 'Our office'].map((name, i) => `<button type="button" role="tab" id="about-people-tab-${i}" aria-controls="about-people-panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-about-tab="${i}">${name}</button>`).join('')}</div><section id="about-people-panel-0" role="tabpanel" aria-labelledby="about-people-tab-0"><div class="about-team-stage"><div class="about-team-caption"><h3>Meet the team</h3><p>Get to know the people working across our construction and energy divisions.</p><p class="about-profile-pending">Team photographs will be added here.</p></div></div></section><section id="about-people-panel-1" role="tabpanel" aria-labelledby="about-people-tab-1" hidden><div class="about-leader"><div><span class="scope-label">${esc(profiles[0].role)}</span><h3>${esc(profiles[0].name || 'Techouse leadership')}</h3><p>${esc(profiles[0].bio || 'Meet the leadership behind our vision for construction and energy in the Philippines.')}</p><p class="about-profile-pending">Leadership profile to follow.</p></div></div></section><section id="about-people-panel-2" role="tabpanel" aria-labelledby="about-people-tab-2" hidden><h3>Visit our office</h3><address>${esc(address)}</address><div class="about-office-visuals"><iframe title="Google Maps: Techouse office" src="https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe><a class="text-link" href="https://www.google.com/maps/search/?api=1&query=${query}" target="_blank" rel="noopener">Open Google Maps ${window.TechouseIcons.icon('arrow_outward')}</a></div><a class="text-link" href="${tel}">Call ahead to plan your visit ${window.TechouseIcons.icon('call')}</a></section></div>${partnerCard()}`;
  }
  function activate(button) {
    const host = button.closest('.about-people-panel');
    host.querySelectorAll('[role="tab"]').forEach((tab) => {
      const active = tab === button;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      host.querySelector('#' + tab.getAttribute('aria-controls')).hidden = !active;
    });
  }
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-about-tab]');
    if (button) activate(button);
  });
  document.addEventListener('keydown', (event) => {
    const button = event.target.closest('[data-about-tab]');
    if (!button || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...button.parentElement.children];
    const i =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (tabs.indexOf(button) + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) %
            tabs.length;
    activate(tabs[i]);
    tabs[i].focus();
  });
  return { panel, block, folds };
})();
